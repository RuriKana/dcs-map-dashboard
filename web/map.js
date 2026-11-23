"use strict";
const t = (...args) => window.DCSi18n.t(...args);
const $ = id => document.getElementById(id);
const svg = $("map");
const ns = "http://www.w3.org/2000/svg";
const signals = {blue:"#52b6ff",red:"#ff777a",neutral:"#ddd7c6"};
const names = {
  aircraft: "飞机 / 直升机",
  vehicle: "地面车辆 / 列车",
  ship: "舰船",
  airport: "机场 / 停机坪",
  weapon: "已发射的武器",
  mark: "地图对象",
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
let objectFilter = "all";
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
let geographic=false, aprons=[], runways=[], land=[], baseMode="topo";
const tileNodes=new Map();
try {
  const saved = localStorage.getItem("dcsmap.basemap");
  if (["topo", "street", "local"].includes(saved)) baseMode = saved;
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
    const zoom=Math.min(19,Math.max(2,Math.round(Math.log2(circumference/(256*view.mpp)))));
    const limit=2**zoom, span=circumference/limit;
    const candidates=[];
    const centerA=(view.z+half)/span, centerB=(half-view.x)/span;
    for(let a=Math.max(0,Math.floor((left+half)/span));a<=Math.min(limit-1,Math.floor((right+half)/span));a++){
      for(let b=Math.max(0,Math.floor((half-high)/span));b<=Math.min(limit-1,Math.floor((half-low)/span));b++){
        candidates.push({a,b,distance:(a+.5-centerA)**2+(b+.5-centerB)**2});
      }
    }
    candidates.sort((a,b)=>a.distance-b.distance);
    for(const [index,{a,b}] of candidates.entries()){
      const file=zoom+"/"+a+"/"+b+".png";
      const localMode=baseMode==="topo"&&zoom>16?"street":baseMode;
      const key=localMode+"/"+file; needed.add(key);
      let tile=tileNodes.get(key);
      if(!tile){
        tile=node("img","tile");tile.alt="";tile.draggable=false;tile.decoding="async";
        tile.fetchPriority=index<4?"high":"low";
        tile.referrerPolicy="strict-origin-when-cross-origin";
        const fallback=()=>{
          clearTimeout(tile.fallbackTimer);
          if(tile.disposed)return;
          if(localMode==="topo"&&!tile.dataset.fallback){tile.dataset.fallback="1";tile.src=basemaps.street+file;}
          else tile.style.visibility="hidden";
        };
        tile.onload=()=>clearTimeout(tile.fallbackTimer);
        tile.onerror=fallback;
        tile.src=basemaps[localMode]+file;
        if(localMode==="topo")tile.fallbackTimer=setTimeout(()=>{
          if(!tile.complete||!tile.naturalWidth)fallback();
        },5000);
        tileNodes.set(key,tile);tiler.append(tile);
      }
      const [x,y]=point(half-b*span,a*span-half);
      tile.style.transform="translate("+Math.floor(x)+"px,"+Math.floor(y)+"px)";
      const width=Math.ceil(span/view.mpp)+1;
      tile.style.width=tile.style.height=width+"px";
    }
  }
  for(const [key,tile] of tileNodes)if(!needed.has(key)){
    clearTimeout(tile.fallbackTimer);tile.disposed=true;tile.onload=tile.onerror=null;
    tile.removeAttribute("src");tile.remove();tileNodes.delete(key);
  }
  $("attribution").hidden=!geographic;
  $("topo-credit").hidden=baseMode!=="topo";
  $("street-credit").hidden=baseMode==="local";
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
    if(!screen.some(([x,y])=>x> -60&&x<view.w+60&&y>-60&&y<view.h+60))continue;
    if(screen.length>1){
      const xs=screen.map(p=>p[0]), ys=screen.map(p=>p[1]), pad=Math.max(4,16/view.mpp);
      const x=Math.min(...xs)-pad,y=Math.min(...ys)-pad;
      svg.append(drawNode("rect",{x,y,width:Math.max(...xs)-x+pad,height:Math.max(...ys)-y+pad,
        fill:"#e7bd7633",stroke:"#fbe098","stroke-width":1,"stroke-dasharray":"4 4","pointer-events":"none"}));
    }else{
      svg.append(drawNode("circle",{cx:screen[0][0],cy:screen[0][1],r:Math.max(4,16/view.mpp),
        fill:"#e7bd7644",stroke:"#fbe098","stroke-dasharray":"3 3","pointer-events":"none"}));
    }
  }
  for(const r of runways){
    if (!visibleFactions.has(factionId(airportFactions.get(r.baseId)))) continue;
    const [x1,y1]=point(r.north,r.east),[x2,y2]=point(r.north2,r.east2);
    const width=Math.max(2,r.width/view.mpp);
    svg.append(drawNode("line",{x1,x2,y1,y2,stroke:"#293447","stroke-width":width+1}));
    svg.append(drawNode("line",{x1,x2,y1,y2,stroke:"#fafafa","stroke-width":1,"stroke-dasharray":"8 5"}));
  }
}
const flightDeckType = "舰载起降点";
const layerIcons = {
  aircraft: "P91000024", ship: "P91000069", vehicle: "P91000001", airport: "P91000072",
  weapon: "missile", static: "P91000076", mark: "P91000071",
};

function isHelicopter(record) {
  return record.kind === "H" || /^(ka-|mi-|uh-|sa342|ch-|mh-|ah-|oh-|sh-|bo-105)/i.test(record.type || "");
}

function objectCategory(record) {
  if (record.layer === "aircraft") return isHelicopter(record) ? "helicopter" : "plane";
  return record.layer;
}

function iconFor(record) {
  const type = record.type || "";
  if (record.layer === "aircraft") {
    if (/^(ka-50|mi-24|ah-64|ah-1)/i.test(type)) return "P91000021";
    if (isHelicopter(record)) return "P91000020";
    if (/(rq-|mq-|drone|uav)/i.test(type)) return "P91000023";
    if (/^(e-[23]|a-50|kj-)/i.test(type)) return "P91000056";
    if (/^(kc-|il-78|s-3b tanker)/i.test(type)) return "P91000060";
    if (/^(b-[125]|tu-(22|95|160)|h-6)/i.test(type)) return "P91000027";
    if (/^(c-1|il-76|an-(12|26)|yak-40)/i.test(type)) return "P91000029";
  }
  if (record.layer === "ship") {
    // Sizes and classes follow the Russian map legend. Unknown types use the medium ship icon.
    if (/^(cvn?[_ -]?\d|stennis|forrestal|hms.invincible|kuznec|ara.vdm)/i.test(type)) return "P91000065";
    if (/\bpiotr\b|p[ey]otr|kirov|heavy.cruiser/i.test(type)) return "P91000066";
    if (/moscow|moskva|ticonderog|slava|cruiser/i.test(type)) return "P91000067";
    if (/burke|ddg|sovrem|type.052|destroyer|^(lha|lhd|tarawa|lpd)|seawise.giant/i.test(type)) return "P91000068";
    if (/z[wv]ezdny|patrol|speedboat|small.boat/i.test(type)) return "P91000070";
  }
  if (record.layer === "vehicle") {
    if (record.kind === "T") return "P91000108";
    if (/^(bmp|bmd|bradley|m2a|marder|warrior)/i.test(type)) return "P91000002";
    if (/^(btr|stryker|lav|m113|mtlb)/i.test(type)) return "P91000004";
    if (/(truck|ural|kamaz|zil|m818|hemtt|fuel)/i.test(type)) return "P91000005";
  }
  return layerIcons[record.layer];
}

const iconPath = icon => "/icons/" + icon + ".png";
const factionClass = record => factionColors[factionId(record.side)];
const factionVisible = record => visibleFactions.has(factionId(record.side));
const layerOf = record => record.layer === "parking" ? "airport" : record.layer;
const recordVisible = record => filters[layerOf(record)] && factionVisible(record);

function rowIcon(record, useFactionColor) {
  const icon = iconFor(record);
  if (!icon) return node("i", "dot " + record.layer);
  const image = node("img", "map-icon" + (useFactionColor ? " " + factionClass(record) : ""));
  image.src = iconPath(icon);
  image.alt = "";
  return image;
}

function symbol(record, marker) {
  const color = record.layer === "parking" ? "#ffde71"
    : signals[factionClass(record)];
  const icon = iconFor(record);
  if (icon) {
    const rotate = ["aircraft", "ship", "vehicle"].includes(record.layer)
      || (record.layer === "weapon" && record.air);
    if (record.layer === "airport") {
      marker.append(drawNode("circle", {r: 12, fill: "#132737", stroke: color, "stroke-width": 1.6}));
    }
    const size = record.layer === "weapon" ? 36 : 24;
    marker.append(drawNode("image", {
      href: iconPath(icon), x: -size / 2, y: -size / 2, width: size, height: size,
      class: "map-icon " + factionClass(record),
      transform: rotate ? "rotate(" + (record.heading || 0) + ")" : "",
    }));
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
  const builtIn = ["机场", "直升机坪", "舰载起降点", "地图标记", "任务区域", "任务机位", "在途武器", "静态对象"];
  return builtIn.includes(r.type) ? t(r.type) : r.type;
}
function detail(r, includeAltitude = true) {
  if(r.layer==="parking") return t("DCS 停机位 ")+r.name;
  if(r.layer==="airport"&&r.planned) return (r.ownershipKnown?t("任务初始阵营 · ")+side(r.side):t("阵营未知"))+" · "+displayType(r);
  if(r.layer==="aircraft"&&!r.planned) return side(r.side)+" · "+displayType(r)+" · "+(r.air?t("在空中"):t("在地面"))+(includeAltitude ? " · "+fmt.format(r.alt)+" m" : "");
  const type = r.flightDeck && r.type !== flightDeckType ? displayType(r) + " · " + t(flightDeckType) : displayType(r);
  if(r.planned) return side(r.side)+" · "+type+t(" · 任务开局位置");
  return side(r.side)+" · "+type;
}
function selectedUnitName(record) {
  return record.kind === "P" && record.type ? t("{name}（{type}）", {name:record.name,type:record.type}) : record.name;
}
// Detail-only preference: telemetry stays in SI units and coordinates stay unchanged.
let detailUnits = "metric";
try {if (localStorage.getItem("dcsmap.detailUnits") === "imperial") detailUnits = "imperial";} catch {}
function detailMeasurement(value, quantity) {
  const imperial = detailUnits === "imperial";
  const altitude = quantity === "altitude";
  const converted = !Number.isFinite(value) ? null : altitude
    ? (imperial ? value / 0.3048 : value)
    : Math.round(value * (imperial ? 3600 / 1852 : 3.6));
  return {value:converted === null ? "—" : fmt.format(converted),
    unit:t(altitude ? (imperial ? "英尺" : "米") : (imperial ? "节" : "千米/时"))};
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
    $("selection").querySelector('[data-quantity="' + quantity + '"]')?.focus({preventScroll:true});
  };
  line.append(measurement.value + " ", unit);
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
  if (r.layer === "aircraft" && !r.planned) {
    description.append(" · "); appendDetailMeasurement(description, r.alt, "altitude");
  }
  const location = node("p", null, position);
  if (showSpeed) {location.append(" · "); appendDetailMeasurement(location, r.speed, "speed");}
  pane.append(close, node("strong", null, selectedUnitName(r)), description, location);
  if(r.layer==="airport"||r.flightDeck){
    const focus=node("button","airport-focus",r.flightDeck?t("放大舰船"):t("放大机场"));
    focus.onclick=()=>focusRecord(r, 7);
    pane.append(focus);
  }
  if (focusedQuantity) pane.querySelector('[data-quantity="' + focusedQuantity + '"]')?.focus({preventScroll:true});
}
function listing() {
  const search=$("search").value.trim().toLowerCase();
  const matches = records.filter(record =>
    record.layer !== "parking" && factionVisible(record) &&
    (objectFilter === "all" ? (search || filters[layerOf(record)]) : objectCategory(record) === objectFilter) &&
    (record.name + " " + detail(record)).toLowerCase().includes(search));
  $("resultCount").textContent=matches.length+t(" 项");
  const container=$("objects"); container.replaceChildren();
  if (!matches.length) {container.append(node("div","empty",t("没有匹配的地图对象"))); return;}
  for (const r of matches.slice(0,180)) {
    const button=node("button","item"), text=node("span");
    text.append(node("strong",null,r.name),node("small",null,detail(r)));
    button.append(rowIcon(r, true),text);
    button.onclick=()=>{
      const layer = layerOf(r);
      if(!filters[layer]){filters[layer]=true;showLayers();}
      selection=r.id;
      setMenu(null);
      focusRecord(r, Math.min(view.mpp, r.layer==="airport" || r.flightDeck ? 9 : 420));
    };
    container.append(button);
  }
  if(matches.length>180) container.append(node("div","empty",t("还有 ")+(matches.length-180)+t(" 项，可用搜索定位。")));
}
function fitOverview() {
  const active = records.filter(r=>recordVisible(r)&&r.layer!=="parking"&&r.layer!=="weapon");
  if (!active.length) return false;
  const xs=active.map(r=>r.north), zs=active.map(r=>r.east);
  const x1=Math.min(...xs), x2=Math.max(...xs), z1=Math.min(...zs), z2=Math.max(...zs);
  view.x=(x1+x2)/2;view.z=(z1+z2)/2;
  view.mpp=Math.max(7,1.24*Math.max((x2-x1)/view.h,(z2-z1)/view.w));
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
  paintBase();
  svg.replaceChildren();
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
  // Airport markers sit above dense ground units.
  active.sort((a,b)=>Number(a.layer==="airport")-Number(b.layer==="airport"));
  for(const r of active){
    if(r.layer==="parking"&&view.mpp>14)continue;
    const [x,y,onScreen]=region(r);
    if(!onScreen)continue;
    const chosen=selection===r.id;
    const m=drawNode("g",{class:"marker",transform:"translate("+x+" "+y+")",tabindex:"0",role:"button","aria-label":r.name+" "+detail(r)});
    m.append(drawNode("title",{},r.name+" · "+detail(r)));
    if(chosen)m.append(drawNode("circle",{r:13,fill:"none",stroke:"#f5faff","stroke-width":2}));
    const color=symbol(r,m);
    const showLabel = chosen || (r.layer !== "ship" && (r.layer === "airport"
      || (r.layer === "parking" && view.mpp < 6) || (view.mpp < 45 && active.length < 400)));
    if (showLabel) {
      const label = chosen ? selectedUnitName(r) : r.name;
      m.append(drawNode("text", {x:9, y:-6, fill:color, "font-size":11}, label));
    }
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
  view.mpp=Math.max(.65,Math.min(22000,old*factor));
  view.z+=(x-view.w/2)*(old-view.mpp);view.x-=(y-view.h/2)*(old-view.mpp);draw();
}
$("plus").onclick=()=>zoom(.7);$("minus").onclick=()=>zoom(1.4);$("fit").onclick=toggleFullMap;
$("search").addEventListener("input",listing);
const objectCategoryButtons = [...document.querySelectorAll("[data-object-category]")];
for (const button of objectCategoryButtons) {
  button.addEventListener("click", () => {
    objectFilter = button.dataset.objectCategory;
    for (const option of objectCategoryButtons) {
      option.setAttribute("aria-pressed", String(option === button));
    }
    listing();
  });
}
$("basemap").addEventListener("change",e=>{
  baseMode=e.target.value;
  try { localStorage.setItem("dcsmap.basemap",baseMode); } catch {}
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

function renderPlayers(roster) {
  const list = $("player-roster");
  const empty = $("player-empty");
  list.replaceChildren();
  if (!Array.isArray(roster)) {
    $("player-count").textContent = "";
    empty.textContent = t("等待服务器玩家数据");
    empty.hidden = false;
    return;
  }
  $("player-count").textContent = roster.length + t(" 人");
  empty.textContent = t("当前没有在线玩家");
  empty.hidden = roster.length > 0;
  for (const player of [...roster].sort((a, b) => a.name.localeCompare(b.name, window.DCSi18n.locale))) {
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
    list.append(row);
  }
}

function mapRecords(data, airbaseFactions) {
  const layers = {F:"aircraft", H:"aircraft", S:"ship", G:"vehicle", T:"vehicle", O:"static", W:"weapon", M:"mark"};
  const units = data.units.map(unit => ({...unit, layer: layers[unit.kind]}));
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
    $("updated").hidden=false;
    $("updated").textContent = stopped ? t("网页服务运行中 · 等待服务器启动") : d.timestamp ? t("更新于 ") + updateTimeFormatter.format(d.timestamp * 1000) : t("等待服务器数据");
    geographic=d.geographic;runways=d.runways;aprons=d.aprons;
    $("description").textContent=window.DCSi18n.apiText(d.warning)||(d.live?
      d.players.length+t(" 架在座玩家机 · ")+d.units.length+t(" 个其他地图对象 · ")+d.airbases.length+t(" 个起降点")+
      (d.airbasesFromMission?t(" · 机场采用任务初始数据"):"")+
      (d.unitsUnavailable||!d.expanded?t(" · 部分遥测待上线"):"")
      : t("任务开局预览 · ")+d.airbases.length+t(" 个起降点 · 仅显示开局激活的单位"));
    airportFactions = new Map(d.airbases.map(airport => [airport.id, airport.side]));
    records = mapRecords(d, airportFactions);
    renderPlayers(d.playerRoster);
    if(!fitted||current!==name){current=name;selection="";setFullMap(null);fitted=fitOverview();}
    refreshView();
}

let refreshIntervalMs = 1000;
async function poll(){
  try{
    const res=await fetch("/api/map",{cache:"no-store"});if(!res.ok)throw new Error("HTTP "+res.status);
    renderDashboard(await res.json());
    mapUnavailable = false;
  }catch{
    mapUnavailable = true;
    renderUnavailable();
  }finally{setTimeout(poll,refreshIntervalMs);}
}
function renderUnavailable(){
    renderPlayers(null);
    $("status").classList.remove("live", "paused", "offline");$("connection-dot").classList.remove("live", "paused");
    $("status").textContent=t("网页服务不可用");
    $("description").textContent=t("正在等待本机地图服务。");
}
window.DCSi18n.onChange(() => {
  fmt = new Intl.NumberFormat(window.DCSi18n.locale, {maximumFractionDigits:1});
  updateTimeFormatter = new Intl.DateTimeFormat(window.DCSi18n.locale, {hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
  layerRows.clear(); $("layers").replaceChildren();
  if (lastDashboard) renderDashboard(lastDashboard);
  if (mapUnavailable) renderUnavailable();
  placeMenu();
});
poll();
