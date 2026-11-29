"use strict";
const t = (...args) => window.DCSi18n.t(...args);
const $ = id => document.getElementById(id);
const svg = $("map");
const ns = "http://www.w3.org/2000/svg";
const signals = {blue:"#52b6ff",red:"#ff4f64",neutral:"#d1dde6"};
const names = {
  aircraft: "飞机 / 直升机",
  vehicle: "地面车辆 / 列车",
  ship: "舰船",
  airport: "机场 / 停机坪",
  weapon: "武器",
  mark: "标记",
  bullseye: "靶眼",
  cargo: "货箱",
  animal: "动物",
  smoke: "烟雾",
  static: "静态物体",
};
const factionColors = ["neutral", "red", "blue"];
const factionNames = ["中立", "红方", "蓝方"];
const factionId = n => n === 2 || n === 1 ? n : 0;
const side = n => t(factionNames[factionId(n)]);
const filters={...Object.fromEntries(Object.keys(names).map(k=>[k,true])),static:false};
const visibleFactions = new Set([0, 1, 2]);
const layerRows = new Map();
const view = {x:0,z:0,mpp:1000,w:1000,h:650};
let records = [], selection = "", current = "", drag = null, moved = false;
let fitted = false, fullMapView = null, airportFactions = new Map();
function initialiseFold(details,key){
  details.dataset.fold=key;
  details.open=false;
}
for(const details of document.querySelectorAll("details[data-fold]"))initialiseFold(details,details.dataset.fold);
function foldGroup(container,key,label,count,tag="div",color=null){
  let details=[...container.children].find(el=>el.dataset.fold===key);
  if(!details){
    details=node("details","fold-group");
    const summary=node("summary"),title=node("span","fold-title"),amount=node("small","fold-count");
    if(color){const dot=node("i","group-dot");dot.style.background=color;summary.append(dot);}
    summary.append(title,amount);details.append(summary,node(tag,"fold-content"+(tag==="ul"?" player-roster":"")));
    initialiseFold(details,key);container.append(details);
  }
  details.querySelector(".fold-title").textContent=t(label);
  details.querySelector(".fold-count").textContent=count;
  return details.lastElementChild;
}
let fmt = new Intl.NumberFormat(window.DCSi18n.locale, {maximumFractionDigits:1});
let updateTimeFormatter = new Intl.DateTimeFormat(window.DCSi18n.locale, {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
function node(tag, cls, label) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (label != null) el.textContent = label;
  return el;
}
function drawNode(tag, attrs, text) {
  const e = document.createElementNS(ns,tag);
  for (const [k,v] of Object.entries(attrs)) e.setAttribute(k,v);
  if (text != null) e.textContent = text;
  return e;
}

const menuButtons = [...document.querySelectorAll("[data-menu]")];
let openMenu = null;
function placeMenu() {
  if (!openMenu) return;
  const menu = $(openMenu.getAttribute("aria-controls"));
  const mapRect = $("map-frame").getBoundingClientRect();
  const left = openMenu.getBoundingClientRect().left - mapRect.left;
  menu.style.left = Math.max(8, Math.min(left, mapRect.width - menu.offsetWidth - 8)) + "px";
}

function setMenu(button) {
  openMenu = button;
  for (const trigger of menuButtons) {
    const expanded = trigger === button;
    trigger.setAttribute("aria-expanded", String(expanded));
    $(trigger.getAttribute("aria-controls")).hidden = !expanded;
  }
  placeMenu();
}

for (const button of menuButtons) {
  button.onclick = () => setMenu(openMenu === button ? null : button);
}
document.addEventListener("pointerdown", event => {
  if (!openMenu) return;
  const menu = $(openMenu.getAttribute("aria-controls"));
  if (!menu.contains(event.target) && !menuButtons.some(button => button.contains(event.target))) {
    setMenu(null);
  }
});
document.addEventListener("keydown", event => {
  if (event.key !== "Escape" || !openMenu) return;
  const trigger = openMenu;
  setMenu(null);
  trigger.focus();
});

const basemaps={topo:"https://a.tile.opentopomap.org/",street:"https://tile.openstreetmap.org/"};
const circumference=2*Math.PI*6378137;
const half=circumference/2;
let geographic=false, aprons=[], runways=[], land=[], baseMode=window.DCSOffline ? "local" : "dcs";
const DCS_TILE_TIMEOUT_MS = 5000;
const DCS_TILE_RETRY_DELAYS_MS = [1000, 2000, 5000, 10000, 20000, 30000, 60000, 120000, 200000];
const tileNodes=new Map();
let nearbyTimer=0;
function queueNearbyTiles(){
  clearTimeout(nearbyTimer);
  if (![...tileNodes.values()].some(tile=>!tile.viewport&&!tile.started&&!tile.disposed))return;
  nearbyTimer=setTimeout(()=>{
    const pending=[...tileNodes.values()].some(tile=>tile.viewport&&!tile.finished&&!tile.disposed&&Date.now()-tile.requestAt<DCS_TILE_TIMEOUT_MS);
    if(pending){queueNearbyTiles();return;}
    for(const tile of tileNodes.values())if(!tile.viewport&&!tile.disposed)tile.startLoad();
  },150);
}
try {
  const saved = localStorage.getItem("dcsmap.basemap");
  if (!window.DCSOffline && saved === "local") baseMode = saved;
} catch {}
$("basemap").value = baseMode;
function geo(lat,lon){
  const angle=Math.max(-85,Math.min(85,lat))*Math.PI/180;
  return [6378137*Math.asinh(Math.tan(angle)),6378137*lon*Math.PI/180];
}
fetch("/land.geojson").then(r=>r.ok?r.json():null).then(data=>{
  if(!data)return;
  for(const f of data.features){
    const polygons=f.geometry.type==="Polygon"?[f.geometry.coordinates]:f.geometry.coordinates;
    for(const poly of polygons){
      const paths=poly.map(ring=>ring.map(([lon,lat])=>geo(lat,lon)));
      const outline=paths[0];
      const xs=outline.map(p=>p[0]), zs=outline.map(p=>p[1]);
      land.push({paths,minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)});
    }
  }
  draw();
}).catch(()=>{});
function paintBase(){
  const backdrop=$("land"), tiler=$("tiles");
  backdrop.setAttribute("viewBox","0 0 "+view.w+" "+view.h);
  backdrop.replaceChildren();
  const needed=new Set();
  const low=view.x-view.h*view.mpp/2, high=view.x+view.h*view.mpp/2;
  const left=view.z-view.w*view.mpp/2, right=view.z+view.w*view.mpp/2;
  const useTiles=geographic&&baseMode!=="local";
  if(geographic){
    for(const p of land){
      if(p.maxX<low||p.minX>high||p.maxZ<left||p.minZ>right)continue;
      const path=p.paths.map(r=>"M"+r.map(([x,z])=>point(x,z).map(n=>n.toFixed(1)).join(",")).join("L")+"Z").join("");
      backdrop.append(drawNode("path",{d:path,fill:"#557454",stroke:"#adc399","stroke-width":1.2,"fill-rule":"evenodd"}));
    }
  }
  if(useTiles){
    const zoom=Math.min(baseMode==="dcs"?18:19,Math.max(2,Math.round(Math.log2(circumference/(256*view.mpp)))));
    const limit=2**zoom, span=circumference/limit;
    const candidates=[];
    const centerA=(view.z+half)/span, centerB=(half-view.x)/span;
    const minA=Math.max(0,Math.floor((left+half)/span)),maxA=Math.min(limit-1,Math.floor((right+half)/span));
    const minB=Math.max(0,Math.floor((half-high)/span)),maxB=Math.min(limit-1,Math.floor((half-low)/span));
    // Same-zoom look-ahead only for the DCS provider. Replays request missing
    // tiles only when viewed; other providers retain viewport-only loading.
    const margin=baseMode==="dcs"&&!window.DCSReplay?.active&&!window.DCSOffline?2:0;
    for(let a=Math.max(0,minA-margin);a<=Math.min(limit-1,maxA+margin);a++){
      for(let b=Math.max(0,minB-margin);b<=Math.min(limit-1,maxB+margin);b++){
        candidates.push({a,b,viewport:a>=minA&&a<=maxA&&b>=minB&&b<=maxB,distance:(a+.5-centerA)**2+(b+.5-centerB)**2});
      }
    }
    candidates.sort((a,b)=>Number(b.viewport)-Number(a.viewport)||a.distance-b.distance);
    for(const {a,b,viewport} of candidates){
      const file=zoom+"/"+a+"/"+b+".png";
      const localMode=baseMode==="topo"&&zoom>16?"street":baseMode;
      const descriptor=window.DCSReplayMedia?.describe(localMode,lastDashboard?.terrain,zoom,a,b);
      const key=localMode+"/"+(localMode==="dcs"?lastDashboard?.terrain+"/":"")+file; needed.add(key);
      let tile=tileNodes.get(key);
      if(!tile){
        tile=node("img","tile");tile.alt="";tile.draggable=false;tile.decoding="async";
        tile.started=false;tile.finished=false;tile.retryCount=0;tile.retryTimer=0;
        tile.referrerPolicy="strict-origin-when-cross-origin";
        const fallback=()=>{
          clearTimeout(tile.fallbackTimer);
          if(tile.disposed)return;
          if(localMode==="topo"&&!tile.dataset.fallback){tile.dataset.fallback="1";if(window.DCSReplayMedia)window.DCSReplayMedia.load(tile,window.DCSReplayMedia.describe("street",lastDashboard?.terrain,zoom,a,b));else tile.src=basemaps.street+file;}
          else {
            tile.style.visibility="hidden";tile.finished=true;queueNearbyTiles();
            if(localMode==="dcs"&&descriptor&&!tile.retryTimer){
              const delay=DCS_TILE_RETRY_DELAYS_MS[Math.min(tile.retryCount++,DCS_TILE_RETRY_DELAYS_MS.length-1)];
              tile.dataset.tileState="retrying";
              const retry=()=>{
                if(tile.disposed)return;
                const busy=!tile.viewport&&[...tileNodes.values()].some(other=>other.viewport&&!other.finished&&!other.disposed&&Date.now()-other.requestAt<DCS_TILE_TIMEOUT_MS);
                if(busy){tile.retryTimer=setTimeout(retry,500);return;}
                tile.retryTimer=0;tile.startLoad(true);
              };
              tile.retryTimer=setTimeout(retry,delay);
            }
          }
        };
        tile.onload=()=>{clearTimeout(tile.fallbackTimer);clearTimeout(tile.retryTimer);tile.retryTimer=0;tile.retryCount=0;tile.finished=true;tile.style.visibility="";tile.dataset.tileState="loaded";queueNearbyTiles();};
        tile.onerror=fallback;
        tile.startLoad=(retry=false)=>{
          if((tile.started&&!retry)||tile.disposed)return;
          clearTimeout(tile.fallbackTimer);
          if(retry){tile.tileLoadVersion=(tile.tileLoadVersion||0)+1;tile.removeAttribute("src");}
          tile.started=true;tile.finished=false;tile.requestAt=Date.now();tile.dataset.tileState="loading";
          const load=()=>{
            if(tile.disposed)return;
            if(window.DCSReplayMedia)window.DCSReplayMedia.load(tile,descriptor);else tile.src=basemaps[localMode]+file;
            if(!descriptor&&window.DCSReplayMedia)tile.finished=true;
            if(localMode==="topo")tile.fallbackTimer=setTimeout(()=>{
              if(!tile.complete||!tile.naturalWidth)fallback();
            },5000);
            if(localMode==="dcs"&&descriptor)tile.fallbackTimer=setTimeout(fallback,DCS_TILE_TIMEOUT_MS);
          };
          if(retry)setTimeout(load,0);else load();
        };
        tileNodes.set(key,tile);tiler.append(tile);
      }
      tile.viewport=viewport;
      tile.dataset.tileRegion=viewport?"visible":"nearby";
      tile.fetchPriority=viewport?"high":"low";
      if(viewport)tile.startLoad();
      const [x,y]=point(half-b*span,a*span-half);
      tile.style.transform="translate("+Math.floor(x)+"px,"+Math.floor(y)+"px)";
      const width=Math.ceil(span/view.mpp)+1;
      tile.style.width=tile.style.height=width+"px";
    }
  }
  for(const [key,tile] of tileNodes)if(!needed.has(key)){
    clearTimeout(tile.fallbackTimer);clearTimeout(tile.retryTimer);tile.disposed=true;tile.onload=tile.onerror=null;
    window.DCSReplayMedia?.release(tile);
    tile.removeAttribute("src");tile.remove();tileNodes.delete(key);
  }
  queueNearbyTiles();
  $("attribution").hidden=!geographic;
  $("topo-credit").hidden=baseMode!=="topo";
  $("street-credit").hidden=!["topo","street"].includes(baseMode);
  $("dcs-credit").hidden=baseMode!=="dcs";
  $("basemap-note").hidden=baseMode!=="dcs"||Boolean(window.DCSReplayMedia?.describe("dcs",lastDashboard?.terrain,2,0,0));
}
function region(r){
  const [x,y]=point(r.north,r.east);
  return [x,y,x>=-15&&x<=view.w+15&&y>=-15&&y<=view.h+15];
}
function paintAerodrome(){
  if(!filters.airport || view.mpp>14)return;
  for(const a of aprons){
    if (!visibleFactions.has(factionId(airportFactions.get(a.baseId)))) continue;
    const screen=a.points.map(([x,z])=>point(x,z));
    if(!screen.length)continue;
    const xs=screen.map(p=>p[0]),ys=screen.map(p=>p[1]);
    if(Math.max(...xs)<-60||Math.min(...xs)>view.w+60||Math.max(...ys)<-60||Math.min(...ys)>view.h+60)continue;
    if(screen.length>=3){
      svg.append(drawNode("polygon",{points:screen.map(p=>p.join(",")).join(" "),
        fill:"#e7bd7633",stroke:"#fbe098","stroke-width":1,"stroke-dasharray":"4 4","pointer-events":"none"}));
    }else if(screen.length){
      svg.append(drawNode("circle",{cx:screen[0][0],cy:screen[0][1],r:3,fill:"#e7bd7644",stroke:"#fbe098"}));
    }
  }
  for(const r of runways){
    if (!visibleFactions.has(factionId(airportFactions.get(r.baseId)))) continue;
    const [x1,y1]=point(r.north,r.east),[x2,y2]=point(r.north2,r.east2);
    const latitude=geographic?Math.atan(Math.sinh((r.north+r.north2)/2/6378137)):0;
    const width=Math.max(1,r.width/(view.mpp*Math.cos(latitude)));
    svg.append(drawNode("line",{x1,x2,y1,y2,stroke:"#293447","stroke-width":width+1}));
    svg.append(drawNode("line",{x1,x2,y1,y2,stroke:"#fafafa","stroke-width":1,"stroke-dasharray":"8 5"}));
  }
}
const flightDeckType = "舰载起降点";
const layerIcons = {
  aircraft: "P91000024", ship: "P91000069", vehicle: "P91000037", airport: "P91000072",
  bullseye: "P0091000347", weapon: "missile", cargo: "P0091000352", animal:"cow",smoke:"P0091000353", static: "P91000076", mark: "P91000071",
};

function isHelicopter(record) {
  return record.kind === "H" || /^(ka-|mi-|uh-|sa342|ch-|mh-|ah-|oh-|sh-|bo-105)/i.test(record.type || "");
}

function objectCategory(record) {
  if (record.layer === "aircraft") return isHelicopter(record) ? "helicopter" : "plane";
  return record.layer;
}

const roleIcons = {"uav":"P91000023","fighter":"P91000024","attack":"P91000025","transport":"P91000029","awacs":"P91000056","tanker":"P91000060","bomber":"P91000063","attackHelicopter":"P91000062","transportHelicopter":"P91000096","civilianShip":"P91000210","radar":"P91000083","truck":"P91000211","aaa":"P91000217","command":"P91000046","armor":"P91000037","rocket":"P91000002","artillery":"P91000002","tank":"P91000001","sam":"P91000018","missile":"P91000208","infantry":"P91000201","airport":"P91000072","carrier":"P91000065","amphibious":"P91000068","cruiser":"P91000067","destroyer":"P91000069","frigate":"P91000070","static":"P91000076","train":"P91000108"};
// Role reference from checked DCS vehicle definitions. Correct stale telemetry/replays too.
const knownGroundRoles = {"brdm-2":"armor","brdm-2_malyutka":"armor","btr-60":"armor","btr-70":"armor","strela-1 9p31":"sam","p14_sr":"radar","t-34-85":"tank","t62m":"tank","t-80b":"tank","chap_9k720_cluster":"missile","chap_9k720_he":"missile","chap_atlet":"armor","chap_bmd2":"armor","bmp-3":"armor","chap_bmp3_era":"armor","chap_bmpt":"armor","chap_fv101":"tank","chap_fv107":"armor","chap_hx77":"truck","chap_hx81_tractor":"truck","chap_iristslm_cp":"command","chap_iristslm_ln":"sam","chap_iristslm_str":"radar","chap_m1083":"truck","chap_m1130":"armor","chap_m1296":"armor","chap_m142_atacms_m39a1":"armor","chap_m142_atacms_m48":"armor","chap_m142_gmlrs_m30":"rocket","chap_m142_gmlrs_m31":"rocket","chap_matv":"armor","chap_pantsirs1":"sam","chap_pgz09":"aaa","chap_slt50_tractor":"truck","chap_t64bv":"tank","chap_t84oplotm":"tank","t-90":"tank","chap_t90m":"tank","chap_titan":"armor","chap_torm2":"sam","chap_tos1a":"rocket","chap_ural4320_zu232":"aaa","chap_uraltyphoon":"truck","chap_zil131":"truck","chap_zil131_kung":"truck","chap_ztq15":"tank","hemtt_c-ram_phalanx":"aaa","maxxpro_mrap":"armor","s-300ps 5p85c ln":"sam","s-300ps 5p85d ln":"sam","s-300ps 54k6 cp":"command","s-300ps 40b6md sr":"radar","s-300ps 40b6md sr_19j6":"radar","s-300ps 40b6m tr":"radar","s-300ps 64h6e sr":"radar","s-300ps 5h63c 30h6_tr":"radar","m-1 abrams":"tank","m1a2c_sep_v3":"tank","l118_unit":"artillery","larc-v":"armor","tacr2a":"armor","bofors40":"aaa","flak18":"aaa","gci_station_mig29":"truck","generator_5i57":"truck","ks-19":"aaa","s-60_type59_artillery":"aaa","son_9":"aaa","zsu_57_2":"aaa","hl_zu-23":"aaa","tt_zu-23":"aaa","t155_firtina":"artillery","btr-80":"armor","btr-82a":"armor","hl_dshk":"armor","hl_kord":"armor","m2a1_halftrack":"armor","sd_kfz_251":"armor","tt_dshk":"armor","tt_kord":"armor","vab_mephisto":"armor","hy_launcher":"missile","silkworm_sr":"armor","scud_b":"missile","hl_b8m1":"rocket","tt_b8m1":"rocket","boxcartrinity":"train","es44ah":"train","tankcartrinity":"train","wellcarnsc":"train","fps-117":"radar","fps-117 dome":"radar","fps-117 ecs":"command","nasams_command_post":"command","nasams_ln_b":"sam","nasams_ln_c":"sam","rapier_fsa_blindfire_radar":"radar","rapier_fsa_launcher":"sam","rapier_fsa_optical_tracker_unit":"radar","s-200_launcher":"sam","s_75m_volhov":"sam","rd_75":"radar","rls_19j6":"radar","nasams_radar_mpq64f1":"radar","rpc_5n62v":"radar","snr_75v":"radar","chieftain_mk3":"tank","leopard-2":"tank","leopard-2a4":"tank","leopard-2a4_trs":"tank","leopard-2a5":"tank","m4_sherman":"tank","pt_76":"tank","pz_iv_h":"tank","t-72b3":"tank","aa8":"truck","atz-5":"truck","atz-60_maz":"truck","bedford_mwd":"truck","blitz_36-6700a":"truck","gaz-66_civil":"truck","kamaz_tent_civil":"truck","land_rover_101_fc":"truck","land_rover_109_s3":"truck","gps_spoofer_blue":"truck","gps_spoofer_red":"truck","s_75_zil":"truck","tz-22_kraz":"truck","ural_4230_civil_b":"truck","ural_4230_civil_t":"truck","ural_atz5_civil":"truck","zil-131_civil":"truck","zil-135":"truck","osa 9a33 ln":"sam","osa 9a33 in":"sam","tor 9a331":"sam","2s6 tunguska":"sam","gepard":"aaa","hq-7_str_sp":"radar","merkava_mk4":"tank","t-80ud":"tank"};
function legacyArmorRole(type) {
  if (/^(?:t[-_ ]?(?:34|54|55|62|64|72|80|84|90)(?:[^0-9]|$)|m[-_ ]?1(?:a[12])?(?:[^0-9]|$)|m1a2c|m[-_ ]?(?:48|60)(?:patton|a[13]|[_ -])|leopard|leclerc|challenger|merkava|pt[-_ ]?76|pz[._ -]?iv|m4[_ -]?sherman|ztz|ztq)/i.test(type)) return "tank";
  if (/gmlrs|tos[-_ ]?1|bm[-_ ]?(?:21|27|30)(?:[^0-9]|$)|smerch|uragan|grad|m[-_ ]?270|mlrs|hl_b8m1|tt_b8m1/i.test(type) && !/atacms/i.test(type)) return "rocket";
  if (/^(?:2s[1379](?:[^0-9]|$)|2s19|m[-_ ]?109|m[-_ ]?110|m[-_ ]?107|m[-_ ]?119|l118|d[-_ ]?(?:20|30)|t155)|msta|akatsia|gvozdika|howitzer|artillery/i.test(type)) return "artillery";
  return "armor";
}
function iconFor(record) {
  if (record.layer === "bullseye") return layerIcons.bullseye;
  const native = window.DCSUnitIcons?.resolve(record);
  if (native) return native;
  if (window.DCSUnitIcons && !["weapon","mark","parking"].includes(record.layer)) {
    const generic={aircraft:isHelicopter(record)?"P91000020":"P91000024",ship:"P91000037",vehicle:"P91000002",cargo:"P0091000352",animal:"cow",smoke:"P0091000353",static:"P91000076"};
    return generic[record.layer] || null;
  }
  const type = record.type || "";
  if (record.layer === "vehicle") {
    const known = knownGroundRoles[String(type).trim().toLowerCase()];
    if (known) return roleIcons[known];
    if (record.iconRole === "armor") return roleIcons[legacyArmorRole(String(type))];
  }
  const allowed = {aircraft:["uav","fighter","attack","transport","awacs","tanker","bomber","attackHelicopter","transportHelicopter"],
    ship:["civilianShip","carrier","amphibious","cruiser","destroyer","frigate"],
    vehicle:["radar","truck","aaa","command","armor","rocket","artillery","tank","sam","missile","infantry","train"]};
  if (allowed[record.layer]?.includes(record.iconRole)) return roleIcons[record.iconRole];
  if (record.layer === "mark") return null;
  if (record.layer === "aircraft") {
    if (/(rq-|mq-|wingloong|wing.loong|drone|uav)/i.test(type)) return roleIcons.uav;
    if (/^(ka-(50|52)|mi-(24|28)|ah-|sa342)/i.test(type)) return roleIcons.attackHelicopter;
    if (isHelicopter(record)) return roleIcons.transportHelicopter;
    if (/^(e-[23]|a-50|kj-)/i.test(type)) return roleIcons.awacs;
    if (/^(kc-|il-78|s-3b tanker)/i.test(type)) return roleIcons.tanker;
    if (/^(b[-_ ]?(1b|2[5b]?|17|52)|tu-(16|22|95|160)|h-6)/i.test(type)) return roleIcons.bomber;
    if (/^(c-(130|17|5[a-z]?\b|2a|47)|il-76|an-(12|26|30)|yak-40)/i.test(type)) return roleIcons.transport;
    if (/^(a-10|a-20|a-6|ajs37|av8|su-(25|24)|f-117|s-3b|a-4)/i.test(type)) return roleIcons.attack;
    return roleIcons.fighter;
  }
  if (record.layer === "ship") {
    if (/^(lha|lhd|lpd)|tarawa|amphibious/i.test(type)) return roleIcons.amphibious;
    if (/^(cvn?[_ -]?\d|stennis|forrestal|hms.invincible|kuznec|ara.vdm)|aircraft.carrier/i.test(type)) return roleIcons.carrier;
    if (/piotr|p[ey]otr|kirov|moscow|moskva|ticonderog|slava|cruiser/i.test(type)) return roleIcons.cruiser;
    if (/burke|ddg|sovrem|type.?052|destroyer/i.test(type)) return roleIcons.destroyer;
    if (/neustrash|rezky|perry|type.?054|frigate/i.test(type)) return roleIcons.frigate;
    if (/elny[a-z]*|handywind|cargo|tanker|seawise|dry.cargo|ship_tilde|civil|boat|z[wv]ezdny/i.test(type)) return roleIcons.civilianShip;
    return roleIcons.destroyer;
  }
  if (record.layer === "vehicle") {
    const groundType = type.replace(/_/g," ");
    if (record.kind === "T" || /train|locomotive|wagon/i.test(groundType)) return roleIcons.train;
    if (/infantry|soldier|paratrooper|stinger|igla|manpad/i.test(groundType)) return roleIcons.infantry;
    if (/\bcp\b|command|s-300ps 54k6|s-300ps 5p85.*command/i.test(groundType)) return roleIcons.command;
    if (/\b(sr|tr|str|ewr)\b|radar|55g6|1l13|1l119|p-19|dog.ear|sborka/i.test(groundType)) return roleIcons.radar;
    if (/scud|ss-1c|iskander|bal_e|bastion|hy-2|silkworm|missile.launcher/i.test(groundType)) return roleIcons.missile;
    if (/c[-_ ]?ram|phalanx|pgz|zsu|zu-23|vulcan|gepard|shilka|bofors|s-60|flak|ks-19|aaa/i.test(groundType)) return roleIcons.aaa;
    if (/\bsam\b|s-300|s-200|buk|kub|patriot|hawk|nasams|rapier|roland|avenger|chaparral|tor[_ -]?(?:m?2|9)|pantsir|osa|strela|tunguska|9a3|9p3/i.test(groundType)) return roleIcons.sam;
    if (/blitz|bedford|opel|truck|ural|kamaz|zil|gaz-|kraz|maz-|m818|hemtt|fuel|ural|hummer|land.rover|uaz/i.test(groundType)) return roleIcons.truck;
    return roleIcons[legacyArmorRole(groundType)];
  }
  return layerIcons[record.layer];
}

const iconPath = icon => window.DCSOffline?.icons?.[icon] || "/icons/" + icon + ".png";
const factionClass = record => factionColors[factionId(record.side)];
const factionVisible = record => visibleFactions.has(factionId(record.side));
const layerOf = record => record.layer === "parking" ? "airport" : record.layer;
const recordVisible = record => filters[layerOf(record)] && factionVisible(record);

function rowIcon(record, useFactionColor) {
  if (record.layer === "mark") return node("i", "mark-layer-circle" + (useFactionColor ? " " + factionClass(record) : ""));
  const icon = iconFor(record);
  if (!icon) return node("i", "dot " + record.layer);
  const frame = window.DCSUnitIcons?.frame(record);
  if (frame) {
    const image = drawNode("svg", {viewBox:frame.rect.join(" "),width:20,height:20,
      class:"map-icon" + (useFactionColor ? " " + factionClass(record) : ""), "data-icon":icon, "aria-hidden":"true",overflow:"hidden"});
    image.append(drawNode("image", {href:iconPath(icon),width:frame.sheet[0],height:frame.sheet[1]}));
    return image;
  }
  const image = node("img", "map-icon" + (useFactionColor ? " " + factionClass(record) : ""));
  image.dataset.icon = icon;
  image.src = iconPath(icon);
  image.alt = "";
  return image;
}

function landAirfieldKind(record, icon) {
  if (record.layer === "airport") return record.type === "机场" ? "airport" : "helipad";
  if (record.layer === "static" && icon === "P91000022") return "helipad";
  return null;
}

function symbol(record, marker, icon, airfieldKind) {
  const color = record.layer === "parking" ? "#ffde71"
    : signals[factionClass(record)];
  if (record.layer === "mark") {
    marker.append(drawNode("circle", {r:6,fill:color,stroke:"#112330","stroke-width":1.5}));
    return color;
  }
  if (airfieldKind && !information[airfieldKind]) return color;
  if (icon) {
    const rotate = ["aircraft", "ship", "vehicle"].includes(record.layer)
      || (record.layer === "weapon" && record.air);
    if (record.layer === "airport") {
      marker.append(drawNode("circle", {r: 12, fill: "#132737", stroke: color, "stroke-width": 1.6}));
    }
    const size = 24;
    const frame = window.DCSUnitIcons?.frame(record);
    const attrs = {x:-size/2,y:-size/2,width:size,height:size,
      class:"map-icon "+factionClass(record),"data-icon":icon,
      transform:rotate?"rotate("+(record.heading||0)+")":""};
    if (frame) {
      const image = drawNode("svg", {...attrs,viewBox:frame.rect.join(" "),overflow:"hidden"});
      image.append(drawNode("image", {href:iconPath(icon),width:frame.sheet[0],height:frame.sheet[1]}));
      marker.append(image);
    } else marker.append(drawNode("image", {...attrs,href:iconPath(icon)}));
  } else {
    marker.append(drawNode("circle", {r: record.layer === "parking" ? 3 : 4, fill: color, stroke: "#17212a"}));
  }
  return color;
}

function showLayers() {
  const container = $("layers");
  const countByLayer = {};
  for (const record of records) {
    if (record.layer !== "parking" && factionVisible(record)) {
      countByLayer[record.layer] = (countByLayer[record.layer] || 0) + 1;
    }
  }
  for (const [key,label] of Object.entries(names)) {
    if (!layerRows.has(key)) {
      const row = node("label", "layer");
      const input = node("input");
      const count = node("small");
      input.type = "checkbox";
      input.addEventListener("change", () => {
        filters[key] = input.checked;
        refreshView();
      });
      row.append(rowIcon({layer: key}, false), node("span", null, t(label)), count, input);
      layerRows.set(key, {input, count});
      container.append(row);
    }
    const {input, count} = layerRows.get(key);
    input.checked = filters[key];
    count.textContent = countByLayer[key] || 0;
  }
}
function displayType(r) {
  const builtIn = ["机场", "直升机坪", "舰载起降点", "地图标记", "任务区域", "任务机位", "在途武器", "近期发射点", "武器最近位置（暂未更新）", "静态对象"];
  return builtIn.includes(r.type) ? t(r.type) : r.type;
}
function detail(r, includeAltitude = true) {
  if(r.layer==="parking") return t("DCS 停机位 ")+r.name;
  if(r.layer==="bullseye") return t("阵营参考点");
  if(r.layer==="airport"&&r.planned) return (r.ownershipKnown?t("任务初始阵营 · ")+side(r.side):t("阵营未知"))+" · "+displayType(r);
  if (r.layer === "aircraft" && !r.planned) {
    const description = side(r.side) + " · " + displayType(r) + " · " + (r.air ? t("在空中") : t("在地面"));
    if (!includeAltitude) return description;
    const altitude = detailMeasurement(r.alt, "altitude");
    return description + " · " + altitude.value + " " + altitude.unit;
  }
  const type = r.flightDeck && r.type !== flightDeckType ? displayType(r) + " · " + t(flightDeckType) : displayType(r);
  if(r.planned) return side(r.side)+" · "+type+t(" · 任务开局位置");
  return side(r.side)+" · "+type;
}
function selectedUnitName(record) {
  return record.kind === "P" && record.type ? t("{name}（{type}）", {name:record.name,type:record.type}) : record.name;
}
// Shared measurement preference: telemetry stays in SI units and coordinates stay unchanged.
let detailUnits = "metric";
try {if (localStorage.getItem("dcsmap.detailUnits") === "imperial") detailUnits = "imperial";} catch {}
function detailMeasurement(value, quantity) {
  const imperial = detailUnits === "imperial";
  const altitude = quantity === "altitude";
  const converted = !Number.isFinite(value) ? null : altitude
    ? (imperial ? value / 0.3048 : value)
    : Math.round(value * (imperial ? 3600 / 1852 : 3.6));
  return {value:converted === null ? "—" : fmt.format(converted),
    unit:altitude ? (imperial ? "ft" : "m") : (imperial ? "kt" : "km/h")};
}
function appendDetailMeasurement(line, value, quantity) {
  const measurement = detailMeasurement(value, quantity);
  const unit = node("button", "unit-toggle", measurement.unit);
  unit.type = "button"; unit.dataset.quantity = quantity;
  const hint = t(detailUnits === "metric" ? "点击切换为英制" : "点击切换为公制");
  unit.title = hint; unit.setAttribute("aria-label", measurement.unit + "，" + hint);
  unit.onclick = () => {
    detailUnits = detailUnits === "metric" ? "imperial" : "metric";
    try {localStorage.setItem("dcsmap.detailUnits", detailUnits);} catch {}
    showSelection();
    listing();
    refreshUnitInformation();
    $("selection").querySelector('[data-quantity="' + quantity + '"]')?.focus({preventScroll:true});
  };
  line.append(measurement.value + " ", unit);
}
const informationDefaults = {
  air:false, ground:false, ship:false, name:true, altitude:true, speed:true,
  mark:true, animal:true, smoke:true, cargo:true, weapon:true,
  airport:true, helipad:true, airportName:true, helipadName:true,
};
const information = {...informationDefaults};
const unitLabelEntries = [];
try {
  const saved = JSON.parse(localStorage.getItem("dcsmap.unitInfo"));
  if (saved && typeof saved === "object" && !Array.isArray(saved)) {
    for (const key of Object.keys(information)) if (typeof saved[key] === "boolean") information[key] = saved[key];
    if (typeof saved.helipad !== "boolean") information.helipad = information.airport;
  }
} catch {}
for (const key of Object.keys(information)) {
  const input = $("info-" + key);
  input.checked = information[key];
  input.addEventListener("change", () => {
    information[key] = input.checked;
    try {localStorage.setItem("dcsmap.unitInfo", JSON.stringify(information));} catch {}
    if(key==="airport" || key==="helipad")draw();else refreshUnitInformation();
  });
}
const smokeNames = new Set(["绿色烟雾", "红色烟雾", "白色烟雾", "橙色烟雾", "蓝色烟雾", "大型烟雾", "烟雾标记"]);
function informationLines(record) {
  const category = {aircraft:"air", vehicle:"ground", ship:"ship",animal:"animal",smoke:"smoke",cargo:"cargo",weapon:"weapon"}[record.layer];
  if (!category || !information[category]) return null;
  const lines = [];
  if (information.name) {
    const label=record.layer==="smoke"&&smokeNames.has(record.name)?t(record.name):record.name;
    const model = record.layer==="weapon"&&record.type==="在途武器"?"":displayType(record);
    lines.push(model && model !== label ? t("{name}（{type}）", {name:label, type:model}) : label);
  }
  if (["animal","smoke","cargo"].includes(record.layer)) return lines;
  const measurements = [];
  for (const [key, value] of [["altitude",record.alt],["speed",record.speed]]) {
    if (!information[key]) continue;
    const measure = detailMeasurement(value, key);
    measurements.push(measure.value + " " + measure.unit);
  }
  if (measurements.length) lines.push(measurements.join(" · "));
  return lines;
}
function renderUnitInformation(entry) {
  const {group, record, color, fallback, airfieldKind} = entry;
  group.replaceChildren();
  if (airfieldKind && !information[airfieldKind + "Name"]) return;
  if (record.layer === "mark") {
    if (!information.mark && record.id !== selection) return;
    const author = typeof record.author === "string" && record.author ? record.author : t("未知标记者");
    const lines = [author, ...String(record.name || "").split(/\r?\n/)];
    lines.forEach((line,index) => group.append(drawNode("text", {x:12,y:-7+index*19,fill:color,"font-size":index?13:14},line)));
    return;
  }
  if(["animal","smoke","cargo","weapon"].includes(record.layer)&&!information[record.layer]&&record.id!==selection)return;
  const lines = informationLines(record) ?? (fallback === null ? [] : [fallback]);
  lines.forEach((line, index) => group.append(drawNode("text", {x:9, y:-6 + index * 16, fill:color, "font-size":11}, line)));
}
function refreshUnitInformation() {
  for (const entry of unitLabelEntries) renderUnitInformation(entry);
}
function showSelection() {
  const pane=$("selection"), r=records.find(r=>r.id===selection && recordVisible(r));
  const focusedQuantity = pane.contains(document.activeElement) ? document.activeElement?.dataset?.quantity : null;
  pane.hidden=!r; pane.replaceChildren();
  if (!r) return;
  const close=node("button","close","×"); close.setAttribute("aria-label",t("关闭详情"));
  close.onclick=()=>{selection=""; draw();};
  const position = r.mgrs || t("MGRS 暂无");
  const showSpeed = ["aircraft", "vehicle", "ship", "weapon"].includes(r.layer);
  const description = node("p", null, detail(r, false));
  if (["aircraft", "vehicle", "ship", "weapon"].includes(r.layer) && !r.planned) {
    description.append(" · "); appendDetailMeasurement(description, r.alt, "altitude");
  }
  const location = node("p", null, position);
  if (showSpeed) {location.append(" · "); appendDetailMeasurement(location, r.speed, "speed");}
  pane.append(close, node("strong", null, selectedUnitName(r)), description, location);
  if (r.layer === "mark") pane.append(node("p", "mark-author", t("标记者：{name}", {name:typeof r.author === "string" && r.author ? r.author : t("未知标记者")})));
  if(r.layer==="airport"||r.flightDeck){
    const focus=node("button","airport-focus",r.flightDeck?t("放大舰船"):t("放大机场"));
    focus.onclick=()=>focusRecord(r, 7);
    pane.append(focus);
  }
  if (focusedQuantity) pane.querySelector('[data-quantity="' + focusedQuantity + '"]')?.focus({preventScroll:true});
}
const objectGroups = [["plane","飞机"],["helicopter","直升机"],["vehicle","车辆"],["ship","舰船"],
  ["airport","机场 / 停机坪"],["weapon","武器"],["mark","标记"],["bullseye","靶眼"],["cargo","货箱"],["animal","动物"],["smoke","烟雾"],["static","静态物体"]];
function listing() {
  const search=$("search").value.trim().toLowerCase();
  const matches=records.filter(record=>record.layer!=="parking"&&factionVisible(record)
    &&(search||filters[layerOf(record)])&&(record.name+" "+detail(record)).toLowerCase().includes(search));
  $("resultCount").textContent=matches.length+t(" 项");
  const container=$("objects");
  for(const [key,label]of objectGroups){
    const items=matches.filter(record=>objectCategory(record)===key);
    const content=foldGroup(container,"objects/"+key,label,items.length);
    content.replaceChildren();
    if(!items.length)content.append(node("div","empty",t("没有匹配的地图对象")));
    for(const r of items.slice(0,180)){
      const button=node("button","item"),text=node("span");button.type="button";
      text.append(node("strong",null,r.name),node("small",null,detail(r)));button.append(rowIcon(r,true),text);
      button.onclick=()=>{
        const layer=layerOf(r);if(!filters[layer]){filters[layer]=true;showLayers();}
        selection=r.id;setMenu(null);focusRecord(r,Math.min(view.mpp,r.layer==="airport"||r.flightDeck?9:420));
      };
      content.append(button);
    }
    if(items.length>180)content.append(node("div","empty",t("还有 ")+(items.length-180)+t(" 项，可用搜索定位。")));
  }
}
// Numeric theatre extents referenced from DCS Olympus c3b23dc, constants.ts.
const theatreBounds = {"Syria":[31.8472222,29.8975,37.7177778,42.3716667],"MarianaIslands":[10.5777778,135.7477778,22.5127778,149.5427778],"MarianaIslandsWWII":[10.5777778,135.7477778,22.5127778,149.5427778],"Nevada":[34.4037128,-119.7806729,39.7372411,-112.1130805],"PersianGulf":[21.729393,47.572675,33.131584,64.7313594],"Caucasus":[40.8,36.4,45.5,46.3],"Falklands":[-56.874517,-79.418267,-49.097217,-43.316433],"Normandy":[48.12,-3.29,50.44,3.7],"SinaiMap":[25.946944,28.523333,34.312222,36.897778],"Afghanistan":[30.42,61.21,36.22,68.05],"GermanyCW":[49.28214,5.570068,54.72462,16.413574],"Iraq":[29.798943,39.413452,36.672825,53.201294],"Kola":[64.0,11.0,73.0,43.0],"GermanyColdWar":[49.28214,5.570068,54.72462,16.413574]};
function overviewRange(){const b=theatreBounds[lastDashboard?.terrain];if(!geographic||!b)return null;const lo=geo(b[0],b[1]),hi=geo(b[2],b[3]);return {lo,hi,max:1.03*Math.max((hi[0]-lo[0])/view.h,(hi[1]-lo[1])/view.w)};}
function constrainView(){const b=overviewRange();$("minus").disabled=false;if(!b)return;view.mpp=Math.min(view.mpp,b.max);for(const [key,low,high,size]of [["x",b.lo[0],b.hi[0],view.h],["z",b.lo[1],b.hi[1],view.w]]){const pad=size*view.mpp/2;view[key]=2*pad>=high-low?(high+low)/2:Math.min(high-pad,Math.max(low+pad,view[key]));}$("minus").disabled=view.mpp>=b.max-.01;}
function fitOverview() {
  const extent = geographic && theatreBounds[lastDashboard?.terrain];
  let points;
  if (extent) points = [geo(extent[0],extent[1]),geo(extent[2],extent[3])];
  else {
    // Unknown theatres keep a stable reference footprint; stray moving units
    // or remote player marks must not expand the overview to the whole globe.
    let reference = records.filter(r => r.layer === "airport");
    if (!reference.length) reference = records.filter(r => !["parking","weapon","mark","bullseye"].includes(r.layer));
    if (!reference.length) reference = records.filter(r => r.layer === "bullseye");
    if (!reference.length) return false;
    points = reference.map(r => [r.north,r.east]);
  }
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
  const x1=Math.min(...xs),x2=Math.max(...xs),z1=Math.min(...zs),z2=Math.max(...zs);
  view.x=(x1+x2)/2;view.z=(z1+z2)/2;
  view.mpp=Math.max(7,1.03*Math.max((x2-x1)/view.h,(z2-z1)/view.w));
  return true;
}

function setFullMap(previousView) {
  fullMapView = previousView;
  $("fit").setAttribute("aria-pressed", String(Boolean(previousView)));
}

function toggleFullMap() {
  if (fullMapView) {
    Object.assign(view, fullMapView);
    setFullMap(null);
  } else {
    const previous = {x: view.x, z: view.z, mpp: view.mpp};
    if (!fitOverview()) return;
    setFullMap(previous);
  }
  draw();
}

function refreshView() {
  if (selection && !records.some(record => record.id === selection && recordVisible(record))) {
    selection = "";
  }
  if (fullMapView) fitOverview();
  showLayers();
  listing();
  draw();
}

function focusRecord(record, scale) {
  setFullMap(null);
  view.x = record.north;
  view.z = record.east;
  view.mpp = scale;
  draw();
}
const point=(x,z)=>[view.w/2+(z-view.z)/view.mpp,view.h/2-(x-view.x)/view.mpp];
const nice=(n)=>{const p=10**Math.floor(Math.log10(n));return ([1,2,5,10].find(x=>x*p>=n))*p;};
function draw() {
  constrainView();
  paintBase();
  svg.replaceChildren();
  unitLabelEntries.length = 0;
  svg.setAttribute("viewBox","0 0 "+view.w+" "+view.h);
  const lat=geographic?Math.atan(Math.sinh(view.x/6378137)):0;
  const scale=Math.cos(lat);
  const step=nice(view.mpp*70*scale);
  if(!geographic||baseMode==="local"){
    for(let z=Math.ceil((view.z-view.w*view.mpp/2)/step)*step;z<view.z+view.w*view.mpp/2;z+=step){
      const [a]=point(0,z);svg.append(drawNode("line",{x1:a,x2:a,y1:0,y2:view.h,stroke:"#d5ebff","stroke-opacity":.17}));
    }
    for(let x=Math.ceil((view.x-view.h*view.mpp/2)/step)*step;x<view.x+view.h*view.mpp/2;x+=step){
      const [,b]=point(x,0);svg.append(drawNode("line",{x1:0,x2:view.w,y1:b,y2:b,stroke:"#d5ebff","stroke-opacity":.17}));
    }
  }
  $("scale").textContent=step>=1000?fmt.format(step/1000)+" km":fmt.format(step)+" m";
  $("scale").style.width=(step/(view.mpp*scale))+"px";
  paintAerodrome();
  const active=records.filter(recordVisible);
  // Draw fixed reference icons above nearby units.
  const markerOrder = {airport:1, bullseye:2};
  active.sort((a,b)=>(markerOrder[a.layer]||0)-(markerOrder[b.layer]||0));
  for(const r of active){
    if(r.layer==="parking"&&view.mpp>14)continue;
    const [x,y,onScreen]=region(r);
    if(!onScreen)continue;
    const chosen=selection===r.id;
    const m=drawNode("g",{class:"marker",transform:"translate("+x+" "+y+")",tabindex:"0",role:"button","aria-label":r.name+" "+detail(r)});
    m.append(drawNode("title",{},r.name+" · "+detail(r)));
    if(chosen)m.append(drawNode("circle",{r:13,fill:"none",stroke:"#f5faff","stroke-width":2}));
    const icon = iconFor(r);
    const airfieldKind = landAirfieldKind(r, icon);
    const color = symbol(r, m, icon, airfieldKind);
    const showLabel = chosen || r.layer === "bullseye" || (r.layer !== "ship" && (r.layer === "airport"
      || (r.layer === "parking" && view.mpp < 6) || (view.mpp < 45 && active.length < 400)));
    const group = drawNode("g", {class:"unit-information", "pointer-events":"none"});
    const entry = {group, record:r, color, airfieldKind, fallback:showLabel ? (chosen ? selectedUnitName(r) : r.name) : null};
    unitLabelEntries.push(entry);
    renderUnitInformation(entry);
    m.append(group);
    const select=()=>{if(moved)return;selection=r.id;draw();};
    m.addEventListener("click",select);
    m.addEventListener("dblclick",()=>{if(r.layer==="airport"||r.flightDeck) focusRecord(r, 9);});
    m.addEventListener("keydown",ev=>{if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();moved=false;select();}});
    svg.append(m);
  }
  if(!records.length)svg.append(drawNode("text",{x:view.w/2,y:view.h/2,fill:"#a3bace","text-anchor":"middle","font-size":16},t("等待地图数据")));
  showSelection();
}
function zoom(factor, x=view.w/2, y=view.h/2){
  setFullMap(null);
  const old=view.mpp;
  view.mpp=Math.max(.65,Math.min(overviewRange()?.max||22000,old*factor));
  view.z+=(x-view.w/2)*(old-view.mpp);view.x-=(y-view.h/2)*(old-view.mpp);draw();
}
$("plus").onclick=()=>zoom(.7);$("minus").onclick=()=>zoom(1.4);$("fit").onclick=toggleFullMap;
$("search").addEventListener("input",listing);
$("basemap").addEventListener("change",e=>{
  baseMode=e.target.value;
  try { if(!window.DCSReplay?.active)localStorage.setItem("dcsmap.basemap",baseMode); } catch {}
  draw();
});
for (const input of document.querySelectorAll("[data-faction]")) {
  input.addEventListener("change", () => {
    const id = Number(input.dataset.faction);
    if (input.checked) visibleFactions.add(id);
    else visibleFactions.delete(id);
    refreshView();
  });
}
svg.addEventListener("wheel",ev=>{
  ev.preventDefault(); const rect=svg.getBoundingClientRect();zoom(ev.deltaY>0?1.24:.8,ev.clientX-rect.left,ev.clientY-rect.top);
},{passive:false});
svg.addEventListener("pointerdown",ev=>{
  if (ev.button!==0) return;
  drag={x:ev.clientX,y:ev.clientY};moved=false;
});
window.addEventListener("pointermove",ev=>{
  if(!drag)return;const dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;
  if(!moved&&Math.abs(dx)+Math.abs(dy)<4)return;
  if (!moved) setFullMap(null);
  moved=true;svg.classList.add("drag");view.z-=dx*view.mpp;view.x+=dy*view.mpp;drag={x:ev.clientX,y:ev.clientY};draw();
});
function finishDrag(){drag=null;svg.classList.remove("drag");}
window.addEventListener("pointerup",finishDrag);window.addEventListener("pointercancel",finishDrag);
new ResizeObserver(entries=>{const rect=entries[0].contentRect;
  if(rect.width&&rect.height){
    view.w=rect.width;
    view.h=rect.height;
    if (fullMapView) fitOverview();
    placeMenu();
    draw();
  }
}).observe(svg);

function rosterGroup(player){
  if(player.spectator===true)return "spectator";
  if(player.side===2)return "blue";
  if(player.side===1)return "red";
  if(player.side===0&&player.spectator===false)return "neutral";
  // Older Hook/replay data has no coalition field: only infer from a matching unit.
  const target=records.find(r=>(r.kind==="P"&&r.name===player.name)||(player.unitId&&r.id.slice(1)===String(player.unitId)&&["aircraft","vehicle","ship"].includes(r.layer)));
  return target?(["neutral","red","blue"][factionId(target.side)]):"spectator";
}
function renderPlayers(roster) {
  const list=$("player-roster"),empty=$("player-empty"),available=Array.isArray(roster);
  list.hidden=!available;
  $("player-count").textContent=available?roster.length+t(" 人"):"";
  empty.textContent=t(available?"当前没有在线玩家":"等待服务器玩家数据");empty.hidden=available&&roster.length>0;
  if(!available)return;
  for(const [key,label,color]of [["spectator","观众","#91a6b7"],["neutral","中立",signals.neutral],["blue","蓝方",signals.blue],["red","红方",signals.red]]){
    const players=roster.filter(p=>rosterGroup(p)===key).sort((a,b)=>a.name.localeCompare(b.name,window.DCSi18n.locale));
    const content=foldGroup(list,"players/"+key,label,players.length+t(" 人"),"ul",color);content.replaceChildren();
    if(!players.length)content.append(node("li","empty",t("当前没有在线玩家")));
    for(const player of players){
      const label = player.unit ? t("{name}（{type}）", {name:player.name,type:player.unit}) : player.name;
      const row = node("li");
      const target = records.find(record => record.kind === "P" && record.name === player.name)
        || (player.unitId && records.find(record =>
          ["aircraft", "vehicle", "ship"].includes(record.layer) && record.id.slice(1) === player.unitId));
      if (target) {
        const button = node("button", "player-focus", label);
        button.type = "button";
        button.title = t("定位 ") + player.name;
        button.onclick = () => {
          filters[layerOf(target)] = true;
          const faction = factionId(target.side);
          visibleFactions.add(faction);
          const input = document.querySelector('[data-faction="' + faction + '"]');
          if (input) input.checked = true;
          selection = target.id;
          setMenu(null);
          focusRecord(target, view.mpp);
          showLayers();
          listing();
        };
        row.append(button);
      } else {
        row.textContent = label;
      }
      content.append(row);
    }
  }
}

function mapRecords(data, airbaseFactions) {
  const layers = {F:"aircraft", H:"aircraft", S:"ship", G:"vehicle", T:"vehicle", O:"static", C:"cargo", E:"smoke", W:"weapon", M:"mark"};
  const units = data.units.map(unit => ({...unit, layer: window.DCSUnitIcons?.specialLayer(unit) || layers[unit.kind]}));
  const ships = units.filter(unit => unit.layer === "ship");
  const shipsById = new Map(ships.map(ship => [ship.id, ship]));
  const shipsByName = new Map(ships.map(ship => [ship.name, ship]));
  const bases = [];
  for (const base of data.airbases) {
    if (base.type !== flightDeckType) {
      bases.push({...base, layer: "airport"});
      continue;
    }
    const ship = shipsById.get("S" + base.id.slice(1)) || shipsByName.get(base.name);
    if (ship) {
      ship.flightDeck = true;
    } else {
      bases.push({...base, layer: "ship", flightDeck: true});
    }
  }
  return [
    ...bases,
    ...data.players.map(player => ({...player, layer: "aircraft"})),
    ...units,
    ...(data.bullseyes || []).map(record => ({...record, name:t(record.name), layer:"bullseye"})),
    ...data.parking.map(spot => ({...spot, layer: "parking", side: airbaseFactions.get(spot.baseId)})),
  ];
}

let lastDashboard = null, mapUnavailable = false;
function renderDashboard(d) {
    lastDashboard = d;
    const stale=d.timestamp&&!d.live, name=d.mission+"|"+d.terrain;
    if (Number.isInteger(d.refreshInterval) && d.refreshInterval >= 1 && d.refreshInterval <= 300) {
      refreshIntervalMs = d.refreshInterval * 1000;
    }
    $("server-name").textContent=d.serverName || t("DCS 服务器");
    $("server-name").title=$("server-name").textContent;
    $("mission").textContent=d.mission === "未找到任务" ? t(d.mission) : d.mission;
    $("mission").title=$("mission").textContent;
    const paused = Boolean(d.paused), stopped = d.serverRunning === false;
    const active = d.live && !paused && !stopped;
    $("status").classList.toggle("live",active);
    $("connection-dot").classList.toggle("live",active);
    $("status").classList.toggle("paused",paused);
    $("connection-dot").classList.toggle("paused",paused);
    $("status").classList.toggle("offline",stopped);
    $("status").textContent=stopped?t("服务器未开启"):paused?t("服务器已暂停"):d.loading?t("任务加载中"):d.live?t("实时连接"):d.missionStopped?t("任务预览"):stale?t("遥测离线"):t("任务预览");
    const updated = $("updated");
    updated.hidden = stopped || !d.timestamp;
    updated.textContent = updated.hidden ? "" : t("更新于 ") + updateTimeFormatter.format(d.timestamp * 1000);
    updated.title = updated.textContent;
    geographic=d.geographic;runways=d.runways;aprons=d.aprons;
    const connected = Array.isArray(d.playerRoster) ? d.playerRoster.length : stopped ? 0 : "—";
    const description = $("description");
    description.textContent = window.DCSi18n.apiText(d.warning) ||
      t("{players}位玩家·{aircraft}架在座玩家机", {players:connected, aircraft:d.players.length});
    description.title = description.textContent;
    const counts = $("description-counts");
    const detail = t("{objects}个地图对象·{airfields}个起降点", {objects:d.units.length, airfields:d.airbases.length});
    counts.hidden = false;
    counts.textContent = detail
      + (d.live && d.airbasesFromMission ? t(" · 机场采用任务初始数据") : "")
      + (d.live && (d.unitsUnavailable || !d.expanded) ? t(" · 部分遥测待上线") : "");
    counts.title = d.live ? counts.textContent
      : t("任务开局预览 · ") + d.airbases.length + t(" 个起降点 · 仅显示开局激活的单位");
    airportFactions = new Map(d.airbases.map(airport => [airport.id, airport.side]));
    records = mapRecords(d, airportFactions);
    window.DCSMapIconAudit = window.DCSUnitIcons?.audit(records);
    renderPlayers(d.playerRoster);
    window.DCSChatUI?.showCombat(d.combatEvents);
    // Header text can change its height before ResizeObserver runs. Fit using
    // the current map rectangle to avoid transient requests outside the view.
    const rect = svg.getBoundingClientRect();
    if (rect.width && rect.height) {view.w = rect.width; view.h = rect.height;}
    if(!fitted||current!==name){current=name;selection="";setFullMap(null);fitted=fitOverview();}
    refreshView();
    if (window.DCSReplay?.active) window.DCSReplay.decorate();
}

let refreshIntervalMs = 1000;
let pollTimer = null, polling = false, pollSoon = false, pollController = null, pollVersion = 0;
function schedulePoll(delay = refreshIntervalMs){
  clearTimeout(pollTimer);pollTimer = setTimeout(poll,delay);
}
function resumePolling(){pollSoon=true;if(!polling)schedulePoll(0);}
function suspendPolling(){pollVersion++;pollController?.abort();}
async function poll(){
  if(polling)return;
  polling=true;pollSoon=false;clearTimeout(pollTimer);
  const version=pollVersion;
  try{
    if (window.DCSReplay?.active || window.DCSLocalRecording?.ownsPolling) return;
    pollController=new AbortController();
    const res=await fetch("/api/map",{cache:"no-store",signal:pollController.signal});if(!res.ok)throw new Error("HTTP "+res.status);
    const data = await res.json();
    if (version!==pollVersion || window.DCSReplay?.active || window.DCSLocalRecording?.ownsPolling) return;
    window.DCSLocalRecording?.capture(data);
    if(!document.hidden || !window.DCSLocalRecording?.recording)renderDashboard(data);
    mapUnavailable = false;
  }catch{
    if(version!==pollVersion || window.DCSLocalRecording?.ownsPolling)return;
    mapUnavailable = true;
    if (!window.DCSReplay?.active) renderUnavailable();
  }finally{polling=false;pollController=null;schedulePoll(pollSoon?0:refreshIntervalMs);}
}
function renderUnavailable(){
    renderPlayers(null);
    $("status").classList.remove("live", "paused", "offline");$("connection-dot").classList.remove("live", "paused");
    $("status").textContent=t("网页服务不可用");
    $("description").textContent=t("正在等待本机地图服务。");
    $("description").title=$("description").textContent;
    $("description-counts").hidden=true;
}
window.DCSi18n.onChange(() => {
  fmt = new Intl.NumberFormat(window.DCSi18n.locale, {maximumFractionDigits:1});
  updateTimeFormatter = new Intl.DateTimeFormat(window.DCSi18n.locale, {hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
  layerRows.clear(); $("layers").replaceChildren();
  if (lastDashboard) renderDashboard(lastDashboard);
  if (mapUnavailable) renderUnavailable();
  placeMenu();
});
let liveBaseMode=null;
const recordedBasemapOption = node("option");
function replayBasemap(mode) {
  recordedBasemapOption.remove();
  if (mode === null) {
    baseMode = liveBaseMode ?? baseMode;
    liveBaseMode = null;
  } else {
    liveBaseMode ??= baseMode;
    baseMode = ["topo","street","dcs","local"].includes(mode) ? mode : "local";
    if (baseMode === "topo" || baseMode === "street") {
      recordedBasemapOption.value = baseMode;
      recordedBasemapOption.textContent = t("录制底图");
      $("basemap").append(recordedBasemapOption);
    }
  }
  $("basemap").value = baseMode;
  for (const tile of tileNodes.values()) {
    tile.disposed = true;
    clearTimeout(tile.fallbackTimer);
    clearTimeout(tile.retryTimer);
    window.DCSReplayMedia?.release(tile);
    tile.remove();
  }
  tileNodes.clear();
}
window.DCSi18n.onChange(() => { recordedBasemapOption.textContent = t("录制底图"); });
window.DCSMapUI = {basemap:()=>baseMode,replayBasemap,show:data=>{mapUnavailable=false;renderDashboard(data);}, receive:data=>{mapUnavailable=false;renderDashboard(data);}, resume:resumePolling, suspend:suspendPolling, snapshot:()=>lastDashboard, reset:()=>{const rect=svg.getBoundingClientRect();if(rect.width&&rect.height){view.w=rect.width;view.h=rect.height;}fitted=false;}, unavailable:()=>{mapUnavailable=true;renderUnavailable();}};
poll();
