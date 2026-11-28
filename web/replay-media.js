"use strict";
(() => {
  const routes = {Caucasus:"alt-caucasus",MarianaIslands:"alt-marianasislands",MarianaIslandsWWII:"alt-MarianaIslandsWWII",Nevada:"alt-nevada",PersianGulf:"alt-persiangulf",Syria:"alt-syria",Normandy:"alt-Normandy",GermanyCW:"alt-GermanyCW",GermanyColdWar:"alt-GermanyCW"};
  const sources = {topo:"https://a.tile.opentopomap.org/",street:"https://tile.openstreetmap.org/"};
  const nativeFetch = (window.DCSNativeFetch || window.fetch).bind(window);
  const encoder = new TextEncoder(), visible = new Map();
  let recording = false, generation = 0, startedAt = 0, tiles = new Map(), messages = [], seen = new Set(), jobs = new Map();
  let tileBytes = 0, chatBytes = 0, tileFailures = new Set(), tileLimited = false, chatLimited = false, mode = "local", terrain = "";
  let replayTiles = null;
  let activeDownloads=0;const waiting=[];
  async function slot(){if(activeDownloads>=60)await new Promise(resolve=>waiting.push(resolve));else activeDownloads++;}
  function releaseSlot(){const next=waiting.shift();if(next)next();else activeDownloads--;}
  const TILE_LIMIT = 32*1024*1024, CHAT_LIMIT = 8*1024*1024;
  function describe(provider, theatre, zoom, x, y) {
    if (!["topo","street","dcs"].includes(provider) || ![zoom,x,y].every(Number.isInteger) || zoom<1 || zoom>(provider==="dcs"?18:19) || x<0 || y<0 || x>=2**zoom || y>=2**zoom) return null;
    const file = `${zoom}/${x}/${y}.png`, area = provider==="dcs" ? theatre : "";
    const root = provider==="dcs" ? (routes[area] ? `https://maps.dcsolympus.com/maps/${routes[area]}/` : null) : sources[provider];
    return root ? {key:`${provider}/${area}/${file}`,url:root+file} : null;
  }
  function validTile(tile) {
    if (!tile || typeof tile.key!=="string" || typeof tile.data!=="string") return false;
    const parts=tile.key.split("/"), [provider,area,z,x,file]=parts;
    if(parts.length!==5 || !/^\d+\.png$/.test(file) || !describe(provider,area,Number(z),Number(x),Number(file.slice(0,-4))))return false;
    // Replay assets are inert PNG data, never SVG/HTML or arbitrary URLs.
    if(!/^data:image\/png;base64,[A-Za-z0-9+/]*={0,2}$/.test(tile.data) || tile.data.length>2800000)return false;
    try {const head=atob(tile.data.slice(22,70));return head.startsWith("\x89PNG\r\n\x1a\n") && head.slice(16,24)==="\x00\x00\x01\x00\x00\x00\x01\x00";}catch{return false;}
  }
  const toURL = blob => new Promise((resolve,reject) => {const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});
  function event() {document.dispatchEvent(new Event("dcsmap:media"));}
  async function collect(descriptor) {
    if(tiles.has(descriptor.key))return tiles.get(descriptor.key);
    if(jobs.has(descriptor.key))return jobs.get(descriptor.key);
    if(tileLimited)return null;
    if(jobs.size>=256){tileFailures.add(descriptor.key);return null;}
    const run=generation;
    const job=(async()=>{
      await slot();
      const controller = new AbortController();
      const timeoutMs = descriptor.key.startsWith("dcs/") ? 5000 : 10000;
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      try {
        if(run!==generation || tileLimited)return null;
        const response=await nativeFetch(descriptor.url,{mode:"cors",credentials:"omit",signal:controller.signal});
        if(!response.ok)throw Error();
        const blob=await response.blob();
        if(blob.size>2*1024*1024 || !blob.size)throw Error();
        const data=await toURL(new Blob([blob],{type:"image/png"}));
        if(!validTile({key:descriptor.key,data}))throw Error();
        if(run!==generation)return null;
        if(tileBytes+blob.size>TILE_LIMIT || tiles.size>=4096){tileLimited=true;return null;}
        tiles.set(descriptor.key,data);tileBytes+=blob.size;tileFailures.delete(descriptor.key);return data;
      }catch{if(run===generation)tileFailures.add(descriptor.key);return null;}
      finally{clearTimeout(timeout);releaseSlot();if(run===generation){jobs.delete(descriptor.key);event();}}
    })();
    jobs.set(descriptor.key,job);return job;
  }
  function load(image, descriptor) {
    if(!descriptor){image.removeAttribute("src");image.style.visibility="hidden";return;}
    visible.set(image,descriptor);image.tileKey=descriptor.key;
    const version=(image.tileLoadVersion||0)+1;image.tileLoadVersion=version;
    image.style.visibility="";
    const saved=replayTiles?.get(descriptor.key);
    if(saved){image.src=saved;return;}
    if(recording){
      return collect(descriptor).then(data=>{
        if(image.disposed||image.tileKey!==descriptor.key||image.tileLoadVersion!==version)return;
        if(!data&&!tileLimited&&descriptor.key.startsWith("dcs/")){image.dispatchEvent(new Event("error"));return;}
        image.src=data||descriptor.url;
      });
    }else image.src=descriptor.url;
  }
  function captureChat(state, at=Date.now()) {
    if(!recording || !state || !Array.isArray(state.messages))return;
    for(const raw of state.messages){
      const key=String(state.session||"")+"|"+String(raw.id);
      if(seen.has(key))continue;
      const message={id:String(raw.id),timestamp:Number(raw.timestamp),name:String(raw.name||""),message:String(raw.message||""),channel:String(raw.channel||"unknown"),target:String(raw.target||""),source:String(raw.source||"")};
      if(!Number.isFinite(message.timestamp) || [message.id,message.name,message.message,message.target].some(s=>s.length>8000))continue;
      const entry={t:Math.max(messages.at(-1)?.t||0,Math.min(86400000,Math.max(0,at-startedAt))),message};
      const size=encoder.encode(JSON.stringify(entry)).byteLength;
      if(chatBytes+size>CHAT_LIMIT || messages.length>=20000){chatLimited=true;break;}
      seen.add(key);messages.push(entry);chatBytes+=size;
    }
    event();
  }
  function start(at) {
    generation++;recording=true;startedAt=at;tiles=new Map();messages=[];seen=new Set();jobs=new Map();
    tileBytes=chatBytes=0;tileFailures=new Set();tileLimited=chatLimited=false;
    mode=window.DCSMapUI?.basemap?.()||"local";terrain=window.DCSMapUI?.snapshot()?.terrain||"";
    captureChat(window.DCSChatUI?.snapshot(),at);
    // The current view may already be loaded before Start was clicked.
    const run=generation;
    const current=[...visible].filter(([image])=>image.isConnected&&!image.disposed);
    const near=current.filter(([image])=>image.dataset?.tileRegion==="nearby");
    const viewport=current.filter(([image])=>image.dataset?.tileRegion!=="nearby");
    Promise.allSettled(viewport.map(([image,descriptor])=>load(image,descriptor))).then(()=>{
      if(!recording||generation!==run)return;
      for(const [image,descriptor]of near)if(image.isConnected&&!image.disposed&&visible.get(image)===descriptor)load(image,descriptor);
    });
    event();
  }
  async function finish() {
    recording=false;
    // Only requests initiated during recording belong to this file.
    let deadline;
    await Promise.race([Promise.allSettled([...jobs.values()]),new Promise(resolve=>{deadline=setTimeout(resolve,12000);})]);
    clearTimeout(deadline);
    if(jobs.size){for(const key of jobs.keys())tileFailures.add(key);generation++;jobs=new Map();event();}
    return {tiles:[...tiles].map(([key,data])=>({key,data})),chat:messages,mode,terrain,tileFailures:tileFailures.size,tileLimited,chatLimited};
  }
  function validateChat(entry) {
    return entry && Number.isFinite(entry.t) && entry.t>=0 && entry.t<=86400000 && entry.message && Number.isFinite(entry.message.timestamp)
      && ["id","name","message","channel","target","source"].every(key=>typeof entry.message[key]==="string" && entry.message[key].length<=8000);
  }
  window.DCSReplayMedia={describe,load,release:image=>visible.delete(image),start,pause:()=>{recording=false;},finish,captureChat,validTile,validateChat,
    setReplay:assets=>{replayTiles=assets?new Map(assets.tiles.map(tile=>[tile.key,tile.data])):null;},
    stats:()=>({tiles:tiles.size,messages:messages.length,failed:tileFailures.size,tileLimited,chatLimited}),
    get recording(){return recording;}};
})();
