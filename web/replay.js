"use strict";
(() => {
  const el = id => document.getElementById(id), t = (...args) => window.DCSi18n.t(...args);
  const toggle = el("record-toggle"), menu = el("record-menu"), notice = el("record-notice");
  let status = {recording:false, id:"", elapsed:0, frames:0, reason:"", gaps:[]}, busy = false, noticeKey = "";
  let replay = null, active = false, playing = false, position = 0, frameIndex = -1, shownChatCount = -1, raf = null, tickAt = null;
  let chunks = [], downloaded = true, latest = null, recordClock = 0;
  let sampler = null, workerURL = "", localEngine = null, recovery = null, ownsPolling = false, finishWorker = null;
  let fallbackMode = false;
  const clock = ms => {
    const seconds = Math.max(0, Math.floor(ms / 1000));
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
  };
  const elapsed = () => status.recording ? Math.min(86400000,Math.max(status.lastFrame || 0, Date.now() - recordClock, 0)) / 1000 : status.elapsed;
  function message(key) {noticeKey = key; notice.hidden = !key; notice.textContent = t(key);}

  // This self-contained engine runs in a dedicated local worker, or on the page
  // when workers are unavailable. Delta log lines and the latest snapshot are
  // posted back for saving, visible rendering and recovery after worker failure.
  function makeRecorder(seed) {
    const encoder = new TextEncoder(), limit = 120 * 1024 * 1024;
    let state = {startedAt:Date.now(), frames:0, bytes:0, gaps:[], lastAt:0, lastFrame:0, interval:1000, reason:"", ...seed};
    let previous = seed.previous || null, raw = previous ? JSON.stringify(previous) : "";
    const stamp = at => Math.max(state.lastFrame, Math.min(86400000, Math.max(0, at - state.startedAt)));
    function gap(at) {
      const end = stamp(at);
      if (end - state.lastAt > Math.max(5000, state.interval * 3)) {
        state.gaps.push({from:state.lastAt, to:end});
      }
    }
    function stats(at) {return {...state, elapsed:stamp(at)/1000, previous:undefined};}
    function push(data, at = Date.now()) {
      const lines = [];
      if (state.reason) return {lines, stats:stats(at)};
      gap(at); state.lastAt = stamp(at);
      const interval = Number(data.refreshInterval);
      if (Number.isFinite(interval) && interval >= 1 && interval <= 300) state.interval = interval * 1000;
      if (at - state.startedAt >= 86400000 || state.frames >= 100000) state.reason = "limit";
      if (state.reason) return {lines, stats:stats(at)};
      try {
        const next = JSON.stringify(data);
        if (next === raw) return {lines, stats:stats(at)};
        let frame;
        if (state.frames % 60 === 0) frame = {t:stamp(at), data};
        else {
          const patch = {}, collections = {};
          for (const [key,value] of Object.entries(data)) {
            if (JSON.stringify(value) === JSON.stringify(previous[key])) continue;
            if (["units","players","airbases","parking","combatEvents"].includes(key) && Array.isArray(value) && Array.isArray(previous[key])) {
              const old = new Map(previous[key].map(record => [record.id,record])), current = new Map(value.map(record => [record.id,record]));
              const change = {upsert:value.filter(record => JSON.stringify(record) !== JSON.stringify(old.get(record.id))), remove:[...old.keys()].filter(id => !current.has(id))};
              const naturalOrder = [...old.keys()].filter(id => current.has(id));
              for (const id of current.keys()) if (!old.has(id)) naturalOrder.push(id);
              const order = [...current.keys()];
              if (order.some((id,index) => id !== naturalOrder[index])) change.order = order;
              collections[key] = change;
            } else patch[key] = value;
          }
          frame = {t:stamp(at), patch, collections, removed:Object.keys(previous).filter(key => !(key in data))};
        }
        const line = JSON.stringify(frame) + "\n", size = encoder.encode(line).byteLength;
        if (state.bytes + size > limit) state.reason = "limit";
        else {lines.push(line); state.bytes += size; state.frames++; state.lastFrame = frame.t; previous = data; raw = next;}
      } catch {state.reason = "error";}
      return {lines, stats:stats(at)};
    }
    function finish(at = Date.now()) {gap(at); state.lastAt = stamp(at); return {lines:[], stats:stats(at)};}
    return {push, finish};
  }

  function workerMain(make) {
    let engine, endpoint, timer, controller, stopped = false, inFlight = false, nextAt = 0, interval = 1000;
    let chatEndpoint="",chatTimer=null,chatController=null,chatInFlight=false,chatOpen=false;
    async function pollChat(){
      if(stopped || chatInFlight || !chatEndpoint)return;
      chatInFlight=true;chatController=new AbortController();
      const timeout=setTimeout(()=>chatController.abort(),15000);
      try{const response=await fetch(chatEndpoint,{cache:"no-store",signal:chatController.signal});if(!response.ok)throw Error();const chat=await response.json();if(!stopped)self.postMessage({chat,chatAt:Date.now()});}
      catch{}finally{clearTimeout(timeout);chatInFlight=false;if(!stopped)chatTimer=setTimeout(pollChat,chatOpen?1000:3000);}
    }
    const send = update => {interval = update.stats.interval; self.postMessage(update);};
    const schedule = () => {clearTimeout(timer); if (!stopped) timer = setTimeout(poll, Math.max(0, nextAt - Date.now()));};
    async function poll() {
      if (stopped || inFlight) return;
      inFlight = true; controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      try {
        const response = await fetch(endpoint, {cache:"no-store", signal:controller.signal});
        if (!response.ok) throw Error("Map request failed");
        const data = await response.json();
        if (stopped) return;
        const update = engine.push(data); send({...update, data});
        if (update.stats.reason) {stopped = true;clearTimeout(chatTimer);chatController?.abort();self.close();}
      } catch {
        if (!stopped) self.postMessage({unavailable:true});
      } finally {
        clearTimeout(timeout); inFlight = false;
        nextAt = Date.now() + interval; schedule();
      }
    }
    self.onmessage = ({data}) => {
      if (data.kind === "start") {
        engine = make(data.seed); endpoint = data.endpoint; interval = data.seed.interval;
        chatEndpoint=data.chatEndpoint||"";chatOpen=Boolean(data.chatOpen);chatTimer=setTimeout(pollChat,chatOpen?1000:3000);
        nextAt = Date.now() + interval; schedule();
      } else if (data.kind === "wake" && !inFlight) schedule();
      else if(data.kind==="chatVisibility")chatOpen=Boolean(data.open);
      else if (data.kind === "stop") {
        stopped = true; clearTimeout(timer); controller?.abort();clearTimeout(chatTimer);chatController?.abort();
        self.postMessage({...engine.finish(), done:true}); self.close();
      }
    };
  }

  function health() {
    const node = el("record-health");
    const missing = status.recording && (elapsed()*1000 - (status.lastAt || 0)) > Math.max(5000, (status.interval || 1000)*3);
    const count = status.gaps.length + (missing ? 1 : 0);
    const duration = status.gaps.reduce((sum,gap) => sum + gap.to - gap.from, 0) + (missing ? elapsed()*1000 - status.lastAt : 0);
    node.hidden = !status.recording && !count;
    node.textContent = count ? t("采集出现 {count} 次中断，共 {seconds} s；缺失数据无法补录", {count,seconds:Math.ceil(duration/1000)})
      : t(fallbackMode ? "后台采集不可用，已使用页面采集" : document.hidden && sampler ? "正在后台采集" : "正在本地采集");
    node.classList.toggle("warning", Boolean(count || fallbackMode));
    const assets=window.DCSReplayMedia?.stats(),summary=el("record-assets");
    summary.hidden=!status.frames || !assets;
    if(assets)summary.textContent=t("底图 {tiles} 张 · 聊天 {messages} 条",assets)
      +(assets.failed ? " · "+t("{failed} 张底图未保存",assets):"")
      +(assets.tileLimited ? " · "+t("底图保存已达上限"):"")+(assets.chatLimited ? " · "+t("聊天保存已达上限"):"");
  }
  function controls() {
    const recording = status.recording;
    toggle.classList.toggle("recording", recording); toggle.querySelector(".record-dot").hidden = !recording;
    const available = Boolean(latest || window.DCSMapUI?.snapshot());
    el("record-start").disabled = busy || recording || active || !available || Boolean(window.DCSOffline);
    el("record-stop").disabled = busy || !recording;
    el("record-save").disabled = busy || !status.frames;
    el("replay-live").disabled = busy; el("replay-play").disabled = busy;
    el("replay-seek").disabled = busy; el("replay-speed").disabled = busy;
    document.querySelector(".replay-open").setAttribute("aria-disabled", String(busy || recording));
    el("record-elapsed").textContent = clock(elapsed()*1000);
    el("record-state").textContent = t(recording ? "录制中" : status.reason === "limit" ? "达到录制上限，可保存" : status.reason === "error" ? "录制已中断，可保存已有数据" : status.frames ? "已停止，可保存" : available ? "尚未开始录制" : "等待地图数据");
    el("record-state").classList.toggle("running", recording);
    el("replay-play").textContent = t(playing ? "暂停" : "播放"); health();
  }
  function showMenu(open) {menu.hidden = !open; toggle.setAttribute("aria-expanded", String(open));}
  toggle.onclick = () => {showMenu(menu.hidden); controls();};
  document.addEventListener("pointerdown", event => {if (!menu.contains(event.target) && !toggle.contains(event.target)) showMenu(false);});
  document.addEventListener("keydown", event => {if (event.key === "Escape" && !menu.hidden) {showMenu(false); toggle.focus();}});
  function releaseWorker() {
    const owned = ownsPolling;
    if (sampler) {sampler.onmessage = sampler.onerror = null; sampler.terminate(); sampler = null;}
    if (workerURL) {URL.revokeObjectURL(workerURL); workerURL = "";}
    ownsPolling = false; if(owned)window.DCSMapUI?.resume?.();
  }
  function apply(update) {
    if(update.chat)window.DCSChatUI?.receive(update.chat,update.chatAt);
    if (update.data) latest = update.data;
    if (update.lines) chunks.push(...update.lines);
    if (update.stats) {
      status = {...status, ...update.stats};
      recovery = {...update.stats, previous:latest};
    }
    if (update.stats?.reason && status.recording) {
      status.recording = false;window.DCSReplayMedia?.pause();releaseWorker(); localEngine = null;
    }
    if (update.data && !document.hidden && !active) window.DCSMapUI?.receive?.(update.data);
    if (update.unavailable && !document.hidden && !active) window.DCSMapUI?.unavailable();
    controls();
  }
  function useFallback() {
    releaseWorker(); fallbackMode = true;
    localEngine = makeRecorder(recovery); controls();
    const resolve = finishWorker; finishWorker = null; if (resolve) resolve();
  }
  function capture(data) {
    latest = data;
    if (!status.recording || active || ownsPolling) return;
    apply(localEngine.push(structuredClone(data)));
  }
  function start() {
    if (busy || active || status.recording || window.DCSOffline) return;
    const snapshot = latest || window.DCSMapUI?.snapshot(); if (!snapshot) return;
    if (status.frames && !downloaded && !window.confirm(t("本机有未保存的录制，开始新录制将替换它。是否继续？"))) return;
    chunks = []; downloaded = false; fallbackMode = false; recordClock = Date.now();
    status = {recording:true,id:new Date(recordClock).toISOString().replace(/[:.]/g,"-"),elapsed:0,frames:0,reason:"",gaps:[]};
    chunks.push(JSON.stringify({format:"DCSMapReplay",version:2,startedAt:recordClock/1000,interval:snapshot.refreshInterval || 1,source:"browser"})+"\n");
    localEngine = makeRecorder({startedAt:recordClock});
    apply({...localEngine.push(structuredClone(snapshot),recordClock), data:snapshot});
    window.DCSReplayMedia?.start(recordClock);
    message("");
    try {
      if (!window.Worker) throw Error("Worker unavailable");
      workerURL = URL.createObjectURL(new Blob(["(",workerMain.toString(),")(",makeRecorder.toString(),");"], {type:"text/javascript"}));
      sampler = new Worker(workerURL); ownsPolling = true; window.DCSMapUI?.suspend?.();
      sampler.onmessage = ({data}) => {apply(data); if(data.done){const resolve=finishWorker;finishWorker=null;if(resolve)resolve();}};
      sampler.onerror = event => {event.preventDefault();useFallback();};
      sampler.postMessage({kind:"start",seed:recovery,endpoint:new URL("/api/map",window.location.href).href,chatEndpoint:new URL("/api/chat",window.location.href).href,chatOpen:!el("chat-panel").hidden});
      localEngine = null;
    } catch {useFallback();}
    controls();
  }
  async function stopRecording() {
    if (sampler) {
      await new Promise(resolve => {
        let timeout;
        finishWorker = () => {clearTimeout(timeout);resolve();};
        timeout = setTimeout(() => {if(finishWorker)useFallback();},3000);
        sampler.postMessage({kind:"stop"});
      });
    }
    if (localEngine) apply(localEngine.finish());
    status.elapsed = elapsed(); status.recording = false;window.DCSReplayMedia?.pause();releaseWorker(); localEngine = null;
  }
  async function save() {
    if (busy || !status.frames) return;
    busy = true; controls(); message("正在保存本地回放…");
    try {
      if (status.recording) await stopRecording();
      const assets=await window.DCSReplayMedia?.finish();
      const extra=[];
      if(assets){
        extra.push(JSON.stringify({media:{mode:assets.mode,terrain:assets.terrain,tileFailures:assets.tileFailures,tileLimited:assets.tileLimited,chatLimited:assets.chatLimited}})+"\n");
        for(const tile of assets.tiles)extra.push(JSON.stringify({tile})+"\n");
        for(const chat of assets.chat)extra.push(JSON.stringify({chat:{...chat,t:Math.min(chat.t,Math.round(status.elapsed*1000))}})+"\n");
      }
      const footer = JSON.stringify({end:true,duration:Math.max(status.lastFrame || 0,Math.round(status.elapsed*1000)),frames:status.frames,reason:status.reason,gaps:status.gaps})+"\n";
      if (!window.DCSReplayViewer) throw Error("离线回放组件尚未加载，请刷新后重试");
      let blob = new Blob([...chunks,...extra,footer], {type:"application/x-ndjson"}), encoding = "jsonl-base64";
      if (window.CompressionStream) {blob = await new Response(blob.stream().pipeThrough(new CompressionStream("gzip"))).blob();encoding = "gzip-base64";}
      const bytes = new Uint8Array(await blob.arrayBuffer()), encoded = [];
      for(let offset=0;offset<bytes.length;offset+=32768) encoded.push(String.fromCharCode(...bytes.subarray(offset,offset+32768)));
      const payload = JSON.stringify({encoding,data:btoa(encoded.join("")),name:"DCSMap-"+status.id}).replace(/</g,"\\u003c");
      blob = new Blob([window.DCSReplayViewer.prefix,payload,window.DCSReplayViewer.suffix], {type:"text/html;charset=utf-8"});
      const url = URL.createObjectURL(blob), link = document.createElement("a");
      link.href = url; link.download = "DCSMap-"+status.id+".html"; document.body.append(link); link.click(); link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);downloaded=true;message("已生成回放，请查看浏览器下载");
    } catch(error) {message(error.message === "离线回放组件尚未加载，请刷新后重试" ? error.message : "本地保存失败，请重试");}
    finally {busy=false;controls();}
  }
  el("record-start").onclick = start; el("record-save").onclick = save;
  el("record-stop").onclick = async () => {
    if (busy || !status.recording) return;
    busy = true; controls();
    try {await stopRecording(); message("");}
    finally {busy = false; controls();}
  };
  window.addEventListener("beforeunload", event => {if(status.frames&&!downloaded){event.preventDefault();event.returnValue="";}});
  window.addEventListener("pagehide", () => {if(sampler)useFallback();});
  window.addEventListener("pageshow", () => {if(!active)window.DCSMapUI?.resume?.();});
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !active) {
      if (ownsPolling && latest) {window.DCSMapUI?.receive?.(latest);sampler?.postMessage({kind:"wake"});}
      else window.DCSMapUI?.resume?.();
    }
    controls();
  });
  window.addEventListener("online", () => {if(ownsPolling)sampler?.postMessage({kind:"wake"});else if(!active)window.DCSMapUI?.resume?.();});
  document.addEventListener("dcsmap:media",controls);
  document.addEventListener("dcsmap:chatvisibility",()=>{sampler?.postMessage({kind:"chatVisibility",open:!el("chat-panel").hidden});});
  window.DCSLocalRecording = {capture,get ownsPolling(){return ownsPolling;},get recording(){return status.recording;}};
  setInterval(() => {if(status.recording && !busy && elapsed()>=86400)stopRecording().then(()=>{status.reason="limit";controls();});controls();},1000);

  function validMap(data) {
    if (!data || typeof data !== "object" || typeof data.mission !== "string" || typeof data.terrain !== "string") throw Error("回放地图数据无效");
    for (const key of ["players", "units", "airbases", "parking", "runways", "aprons"]) {
      if (!Array.isArray(data[key]) || data[key].length > 50000) throw Error("回放地图数据无效");
    }
    if (data.playerRoster != null && !Array.isArray(data.playerRoster)) throw Error("回放地图数据无效");
    if (data.playerRoster?.some(player => !player || typeof player.name !== "string" || player.name.length > 2000)) throw Error("回放地图数据无效");
    if (data.combatEvents != null) {
      const validActor = actor => actor && [0, 1, 2].includes(actor.side)
        && typeof actor.name === "string" && actor.name.length <= 512
        && typeof actor.type === "string" && actor.type.length > 0 && actor.type.length <= 512;
      if (!Array.isArray(data.combatEvents)
          || data.combatEvents.some(event => !event || !["hit", "kill", "death", "ejection", "crash"].includes(event.kind)
            || typeof event.id !== "string" || !/^(?:log-)?[0-9]{1,11}-[0-9]{1,16}$/.test(event.id)
            || !Number.isInteger(event.timestamp) || event.timestamp <= 0 || event.timestamp >= 1e11
            || !validActor(event.attacker) || (["hit", "kill"].includes(event.kind) ? !validActor(event.target) : event.target != null))) throw Error("回放地图数据无效");
    }
    if (data.bullseyes !== undefined && (!Array.isArray(data.bullseyes) || data.bullseyes.length > 2)) throw Error("回放地图数据无效");
    for (const key of ["players", "units", "airbases", "parking", "bullseyes"]) {
      for (const record of data[key] || []) {
        if (!record || typeof record !== "object" || !Number.isFinite(record.north) || !Number.isFinite(record.east)
            || typeof record.id !== "string" || record.id.length > 256
            || typeof record.name !== "string" || record.name.length > 2000
            || (record.author != null && (typeof record.author !== "string" || record.author.length > 2000))
            || (record.iconRole != null && (typeof record.iconRole !== "string" || record.iconRole.length > 64))
            || (record.nativeKey != null && (typeof record.nativeKey !== "string" || record.nativeKey.length > 128))) throw Error("回放地图数据无效");
      }
    }
    for (const runway of data.runways) {
      if (!runway || ![runway.north,runway.east,runway.north2,runway.east2,runway.width].every(Number.isFinite)) throw Error("回放地图数据无效");
    }
    for (const apron of data.aprons) {
      if (!apron || !Array.isArray(apron.points) || !apron.points.length || apron.points.length > 10000
          || !apron.points.every(point => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite))) throw Error("回放地图数据无效");
    }
  }
  function patchMap(previous, frame) {
    const data = frame.data ? frame.data : {...previous, ...frame.patch};
    if (!frame.data) for (const key of frame.removed || []) delete data[key];
    if (!frame.data && frame.collections) {
      if (typeof frame.collections !== "object" || Array.isArray(frame.collections)) throw Error("回放地图数据无效");
      for (const [key,change] of Object.entries(frame.collections)) {
        if (key === "waypoints") continue; // Ignore removed legacy overlay in old local recordings.
        if (!["units","players","airbases","parking","combatEvents"].includes(key) || !Array.isArray(data[key]) || !change
            || !Array.isArray(change.upsert) || !Array.isArray(change.remove)
            || (key !== "combatEvents" && (change.upsert.length>50000 || change.remove.length>50000))
            || !change.upsert.every(record=>record && typeof record.id==="string") || !change.remove.every(id=>typeof id==="string")) throw Error("回放地图数据无效");
        const records = new Map(data[key].map(record=>[record.id,record]));
        for(const id of change.remove) records.delete(id);
        for(const record of change.upsert) records.set(record.id,record);
        if (change.order) {
          if (!Array.isArray(change.order) || change.order.length!==records.size || new Set(change.order).size!==records.size || !change.order.every(id=>records.has(id))) throw Error("回放地图数据无效");
          data[key] = change.order.map(id=>records.get(id));
        } else data[key] = [...records.values()];
      }
    }
    return data;
  }
  function embeddedReplay(text) {
    const marker = '<script ' + 'id="dcsmap-replay-data" type="application/json">';
    const start = text.indexOf(marker), end = text.indexOf('<' + '/script>', start + marker.length);
    if (start < 0 || end < 0) throw Error("不支持的回放格式");
    const payload = JSON.parse(text.slice(start+marker.length,end));
    if (!["gzip-base64","jsonl-base64"].includes(payload.encoding) || typeof payload.data!=="string") throw Error("不支持的回放格式");
    const parts=[];
    for(let i=0;i<payload.data.length;i+=65536){const raw=atob(payload.data.slice(i,i+65536));parts.push(Uint8Array.from(raw,char=>char.charCodeAt(0)));}
    return new File(parts,typeof payload.name==="string" ? payload.name.slice(0,200)+".html" : payload.encoding==="gzip-base64"?"embedded.dcsmap.gz":"embedded.jsonl");
  }
  async function readReplay(file) {
    if (file.size > 256 * 1024 * 1024) throw Error("回放文件过大");
    const beginning = await file.slice(0,80).text();
    if (/^\s*(?:<!doctype|<html)/i.test(beginning)) {
      const parsed = await readReplay(embeddedReplay(await file.text()));
      return {...parsed,name:file.name};
    }
    const prefix = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    let stream = file.stream();
    if (prefix[0] === 31 && prefix[1] === 139) {
      if (!window.DecompressionStream) throw Error("此浏览器不支持压缩回放，请使用新版 Edge 或 Chrome");
      stream = stream.pipeThrough(new DecompressionStream("gzip"));
    }
    const reader = stream.getReader(), decoder = new TextDecoder("utf-8", {fatal:true});
    let header = null, end = null, partial = "", bytes = 0, last = null, checkpoint = -1;
    const frames = [],tiles=[],chat=[],tileKeys=new Set();
    let media=null,assetBytes=0,chatBytes=0;
    function line(text) {
      if (!text.trim()) return;
      if (text.length > 16 * 1024 * 1024) throw Error("回放文件过大");
      const value = JSON.parse(text);
      if (!value || typeof value !== "object") throw Error("回放格式无效或文件不完整");
      if (!header) {
        if (value.format !== "DCSMapReplay" || ![1,2].includes(value.version)) throw Error("不支持的回放格式");
        header = value; return;
      }
      if (end) throw Error("回放格式无效或文件不完整");
      if (value.end === true) {end = value; return;}
      if(value.media || value.tile || value.chat){
        if(header.version!==2)throw Error("不支持的回放格式");
        if(value.media){
          if(media || !["local","topo","street","dcs"].includes(value.media.mode) || typeof value.media.terrain!=="string" || value.media.terrain.length>256
             || !Number.isInteger(value.media.tileFailures) || value.media.tileFailures<0 || typeof value.media.tileLimited!=="boolean" || typeof value.media.chatLimited!=="boolean")throw Error("回放格式无效或文件不完整");
          media=value.media;
        }else if(!media)throw Error("回放格式无效或文件不完整");
        else if(value.tile){
          if(!window.DCSReplayMedia?.validTile(value.tile) || tileKeys.has(value.tile.key) || tiles.length>=4096)throw Error("回放格式无效或文件不完整");
          assetBytes+=(value.tile.data.length-22)*3/4;
          if(assetBytes>32*1024*1024+8192)throw Error("回放文件过大");
          tileKeys.add(value.tile.key);tiles.push(value.tile);
        }else{
          if(!window.DCSReplayMedia?.validateChat(value.chat) || value.chat.t<(chat.at(-1)?.t||0))throw Error("回放格式无效或文件不完整");
          chatBytes+=new TextEncoder().encode(JSON.stringify(value.chat)).byteLength;
          if(chatBytes>8*1024*1024)throw Error("回放文件过大");
          chat.push(value.chat);
        }
        return;
      }
      if(media)throw Error("回放格式无效或文件不完整");
      if (!Number.isFinite(value.t) || value.t < 0 || value.t > 604800000 || value.t < (frames.at(-1)?.t || 0)
          || frames.length >= 100000 || (!value.data && (!value.patch || typeof value.patch !== "object" || Array.isArray(value.patch)))) throw Error("回放格式无效或文件不完整");
      if (value.data) checkpoint = frames.length;
      if (checkpoint < 0 || frames.length - checkpoint > 600 || (value.removed && (!Array.isArray(value.removed) || !value.removed.every(key => typeof key === "string")))) throw Error("回放格式无效或文件不完整");
      last = patchMap(last, value); validMap(last); frames.push(value);
    }
    try {
      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        bytes += value.byteLength; if (bytes > 544 * 1024 * 1024) throw Error("回放文件过大");
        partial += decoder.decode(value, {stream:true});
        let newline;
        while ((newline = partial.indexOf("\n")) !== -1) {line(partial.slice(0, newline)); partial = partial.slice(newline + 1);}
        if (partial.length > 16 * 1024 * 1024) throw Error("回放文件过大");
      }
      partial += decoder.decode(); if (partial.trim()) line(partial);
    } finally {reader.cancel().catch(() => {});}
    if (!header || !frames.length || !end || end.frames !== frames.length || !Number.isFinite(end.duration)
        || end.duration < frames.at(-1).t || end.duration > 604800000) throw Error("回放格式无效或文件不完整");
    const gaps = end.gaps ?? [];
    if (!Array.isArray(gaps) || gaps.length>100000 || gaps.some((gap,index) => !gap || !Number.isFinite(gap.from) || !Number.isFinite(gap.to)
        || gap.from<0 || gap.to<=gap.from || gap.to>end.duration || (index>0 && gap.from<gaps[index-1].to))) throw Error("回放格式无效或文件不完整");
    if(chat.some(entry=>entry.t>end.duration))throw Error("回放格式无效或文件不完整");
    return {frames, duration:end.duration, name:file.name, gaps,assets:{tiles,chat,media}};
  }
  function frameAt(ms) {
    let low = 0, high = replay.frames.length - 1;
    while (low < high) {const middle = Math.ceil((low + high) / 2); if (replay.frames[middle].t <= ms) low = middle; else high = middle - 1;}
    return low;
  }
  function decorate() {
    el("status").classList.remove("live", "paused", "offline"); el("status").classList.add("replaying");
    el("status").textContent = t("地图回放");
    el("connection-dot").classList.remove("live", "paused");
    const updated = el("updated");
    updated.hidden = false;
    updated.textContent = t("回放时间 ") + clock(position);
    updated.title = updated.textContent;
    el("replay-warning").hidden = !replay?.gaps.length;
    el("replay-warning").textContent = t("部分时段采集中断");
  }
  function seek(ms) {
    if (!replay) return;
    position = Math.max(0, Math.min(replay.duration, Number(ms) || 0));
    const index = frameAt(position);
    if (index !== frameIndex) {
      let first = index;
      while (first > 0 && !replay.frames[first].data) first--;
      let data = replay.frames[first].data;
      for (let i = first + 1; i <= index; i++) data = patchMap(data, replay.frames[i]);
      window.DCSMapUI.show(data); frameIndex = index;
    }
    el("replay-seek").value = position; el("replay-time").textContent = clock(position) + " / " + clock(replay.duration); decorate();
    const messages=replay.assets.chat;
    let low=0,high=messages.length;
    while(low<high){const middle=(low+high)>>1;if(messages[middle].t<=position)low=middle+1;else high=middle;}
    if (low !== shownChatCount) {
      shownChatCount = low;
      window.DCSChatUI?.showReplay(messages.slice(0,low));
    }
  }
  function play(value) {
    playing = Boolean(value && active);
    if (raf !== null) clearTimeout(raf);
    raf = null; tickAt = null;
    if (playing) raf = setTimeout(() => tick(performance.now()), 33);
    controls();
  }
  function tick(time) {
    if (!playing) return;
    if (tickAt !== null) seek(position + (time - tickAt) * Number(el("replay-speed").value));
    tickAt = time;
    if (position >= replay.duration) {play(false); return;}
    raf = setTimeout(() => tick(performance.now()), 33);
  }
  el("replay-play").onclick = () => {if (!playing && position >= replay.duration) {frameIndex = -1; seek(0);} play(!playing);};
  el("replay-seek").oninput = event => seek(event.target.value);
  el("replay-speed").onchange = () => {tickAt = null;};
  const fileInput = el("replay-file");
  document.querySelector(".replay-open").onclick = event => {if(status.recording || busy){event.preventDefault();message("请先保存当前录制再打开回放");}};
  document.querySelector(".replay-open").onkeydown = event => {if (["Enter", " "].includes(event.key)) {event.preventDefault(); if(!status.recording && !busy) fileInput.click(); else message("请先保存当前录制再打开回放");}};
  async function openFile(file) {
    if (!file) return;
    if (status.recording || busy) {message("请先保存当前录制再打开回放"); fileInput.value=""; return;}
    play(false); busy = true; controls(); message("正在读取回放…");
    try {
      const parsed = await readReplay(file);
      replay = parsed; active = true; frameIndex = -1; shownChatCount = -1; document.body.classList.add("replay-active");
      window.DCSReplayMedia?.setReplay(parsed.assets);
      window.DCSMapUI.replayBasemap?.(parsed.assets.media?.mode||"local");
      el("replay-bar").hidden = false; el("replay-name").textContent = parsed.name; el("replay-name").title = parsed.name;
      el("replay-seek").max = parsed.duration; el("replay-speed").value = "1";
      el("chat-toggle").disabled = false;
      window.DCSMapUI.reset(); seek(0); showMenu(false); message("");
      document.dispatchEvent(new Event("dcsmap:modechange"));
    } catch (error) {message(error.message && ["回放文件过大", "不支持的回放格式", "回放地图数据无效", "此浏览器不支持压缩回放，请使用新版 Edge 或 Chrome"].includes(error.message) ? error.message : "回放格式无效或文件不完整");}
    finally {fileInput.value = ""; busy = false; controls();}
  }
  fileInput.onchange = () => openFile(fileInput.files[0]);
  el("replay-live").onclick = async () => {
    if (busy || window.DCSOffline) return;
    play(false); busy = true; active = false; replay = null; document.body.classList.remove("replay-active"); el("replay-bar").hidden = true;
    window.DCSReplayMedia?.setReplay(null);window.DCSMapUI.replayBasemap?.(null);window.DCSChatUI?.restore();
    el("chat-toggle").disabled = false; el("status").classList.remove("replaying");
    document.dispatchEvent(new Event("dcsmap:modechange")); controls();
    try {const response = await fetch("/api/map", {cache:"no-store"}); if (!response.ok) throw Error(); const data = await response.json(); if (!active) {latest=data;window.DCSMapUI.show(data);}}
    catch {if (!active) window.DCSMapUI.unavailable();}
    finally {busy=false;controls();}
  };
  window.DCSReplay = {get active(){return active;}, decorate, openFile, embeddedFile:embeddedReplay};
  if (window.DCSOffline) el("replay-live").hidden=true;
  window.DCSi18n.onChange(() => {message(noticeKey); controls(); if (active) decorate();});
  controls();
})();
