"use strict";
(() => {
  const english = {
  "界面效果预览 · 演示数据": "UI preview · demo data",
  "服务器聊天": "Server chat",
  "显示消息": "Show messages",
  "可多选": "Select multiple",
  "公开消息": "Public messages",
  "阵营消息": "Coalition messages",
  "私聊消息": "Private messages",
  "请至少选择一种消息类型": "Select at least one message type",
  "没有符合筛选条件的消息": "No messages match these filters",
  "未选择消息类型": "No message types selected",
  "{channels} · 最近 200 条": "{channels} · Last 200 messages",
  "关闭聊天": "Close chat",
  "公开 / 阵营 / 私聊 · 最近 200 条": "Public / Coalition / Private · Last 200 messages",
  "发送给所有人（最多 200 字）": "Message everyone (max 200 chars)",
  "发送给所选阵营（最多 200 字）": "Message coalition (max 200 chars)",
  "发送私聊消息（最多 200 字）": "Private message (max 200 chars)",
  "公开发送已就绪 · 阵营/私聊发送需重启 DCS 加载新版 Hook": "Public chat ready · Restart DCS for coalition/private sending",
  "暂无聊天记录，从加载新版 Hook 后开始记录": "No messages yet. Recording starts when the Hook loads.",
  "请选择公开、阵营或私聊": "Select Public, Coalition or Private",
  "发送频道": "Send channel",
  "接收阵营或玩家": "Recipient coalition or player",
  "聊天消息": "Chat message",
  "选择在线玩家": "Select an online player",
  "选择阵营": "Select coalition",
  "红方（1 人）": "Red (1 online)",
  "蓝方（2 人）": "Blue (2 online)",
  "阵营未知": "Unknown coalition",
  "频道未知": "Unknown channel",
  "已交给 DCS 发送": "Accepted by DCS",
  "自动滚动": "Auto-scroll",
  "聊天服务暂不可用": "Chat service unavailable",
  "正在连接聊天…": "Connecting to chat…",
  "请输入 1～200 字的消息": "Enter 1–200 characters",
  "正在提交…": "Submitting…",
  "已提交，等待服务器确认…": "Submitted. Waiting for server confirmation…",
  "未收到服务器确认，请查看聊天记录后再决定是否重发": "No confirmation. Check the log before sending again.",
  "收件人已离线或变化，未发送": "Recipient disconnected or changed. Not sent.",
  "当前没有可投递的在线玩家，未发送": "No online recipients. Message not sent.",
  "地图图层": "Layers",
  "地图对象": "Objects",
  "缩小地图": "Zoom out",
  "放大地图": "Zoom in",
  "地图缩放": "Map zoom",
  "地形选择": "Basemap",
  "当前任务": "Current mission",
  "DCS 演示服务器": "DCS Demo Server",
  "飞机 / 直升机": "Aircraft / Helicopters",
  "地面车辆 / 列车": "Vehicles / Trains",
  "机场 / 停机坪": "Airfields / Aprons",
  "已发射的武器": "Launched weapons",
  "在线玩家": "Online players",
  "等待服务器玩家数据": "Waiting for player data",
  "静态物体": "Static objects",
  "直升机": "Helicopters",
  "搜索地图对象": "Search objects",
  "任务开局预览": "Initial mission preview",
  "服务器已暂停": "Server paused",
  "服务器未开启": "DCS not running",
  "任务加载中": "Loading mission",
  "实时连接": "Live",
  "任务预览": "Mission preview",
  "遥测离线": "Telemetry offline",
  "网页服务运行中 · 等待服务器启动": "Map service running · Waiting for DCS",
  "等待服务器数据": "Waiting for server data",
  "网页服务不可用": "Map service unavailable",
  "正在等待本机地图服务。": "Waiting for the map service.",
  "服务器": "Server",
  "更新于 ": "Updated ",
  " 架在座玩家机 · ": " occupied aircraft · ",
  " 个其他地图对象 · ": " other objects · ",
  " 个起降点": " airfields",
  "公开": "Public",
  "阵营": "Coalition",
  "私聊": "Private",
  "聊天": "Chat",
  "玩家": "Players",
  "地形": "Terrain",
  "道路": "Roads",
  "离线海岸": "Offline coast",
  "全图": "Overview",
  "全部": "All",
  "蓝方": "Blue",
  "红方": "Red",
  "中立": "Neutral",
  "发送": "Send",
  "飞机": "Aircraft",
  "车辆": "Vehicles",
  "舰船": "Ships",
  "北向朝上": "North up",
  "界面语言": "Interface language",
  "DCS 服务器地图": "DCS Server Map",
  "DCS 服务器": "DCS Server",
  "地图状态": "Map status",
  "地图工具": "Map tools",
  "DCS 任务地图": "DCS mission map",
  "DCS 交互地图": "Interactive DCS map",
  "对象分类": "Object category",
  "聊天记录": "Chat log",
  "正在读取任务": "Reading mission",
  "读取中": "Loading",
  "舰载起降点": "Carrier landing point",
  "机场": "Airfield",
  "直升机坪": "Helipad",
  "地图标记": "Map mark",
  "任务区域": "Mission zone",
  "任务机位": "Mission slot",
  "在途武器": "Weapon in flight",
  "静态对象": "Static object",
  "DCS 停机位 ": "DCS parking ",
  "任务初始阵营 · ": "Initial coalition · ",
  "在空中": "Airborne",
  "在地面": "On the ground",
  " · 任务开局位置": " · Initial mission position",
  "关闭详情": "Close details",
  "MGRS 暂无": "MGRS unavailable",
  "速度 —": "Speed —",
  "米": "m",
  "英尺": "ft",
  "千米/时": "km/h",
  "节": "kt",
  "点击切换为英制": "Click to switch to imperial units",
  "点击切换为公制": "Click to switch to metric units",
  " 节": " kt",
  "放大舰船": "Zoom to ship",
  "放大机场": "Zoom to airfield",
  " 项": " results",
  "没有匹配的地图对象": "No matching map objects",
  "还有 ": "Another ",
  " 项，可用搜索定位。": " results; use search to locate them.",
  "等待地图数据": "Waiting for map data",
  " 人": " online",
  "当前没有在线玩家": "No players online",
  "定位 ": "Locate ",
  "未找到任务": "No mission found",
  " · 机场采用任务初始数据": " · Initial airfield ownership",
  " · 部分遥测待上线": " · Some telemetry unavailable",
  "任务开局预览 · ": "Initial mission preview · ",
  " 个起降点 · 仅显示开局激活的单位": " airfields · Initially active units only",
  "请输入消息文字": "Enter a text message",
  "消息须为 1～200 字，不能包含换行或控制字符": "Use 1–200 characters without line breaks or control characters",
  "等待新版聊天 Hook，请更新并重启 DCS": "Waiting for the chat Hook. Update it and restart DCS.",
  "服务器或聊天 Hook 未就绪，暂不能发送": "Server or chat Hook unavailable; sending is disabled",
  "阵营和私聊发送需要加载新版 Hook，请重启 DCS": "Restart DCS to load the Hook for coalition/private sending",
  "请选择红方或蓝方": "Select Red or Blue",
  "收件人已离线或发生变化，请重新选择": "Recipient disconnected or changed. Select again.",
  "发送过快，请稍后再试": "Sending too fast. Please try again shortly.",
  "聊天繁忙，请稍后再试": "Chat is busy. Try again shortly.",
  "待发送消息较多，请稍后再试": "The outbox is busy. Try again shortly.",
  "请从地图网页发送消息": "Send messages from the map page",
  "页面已更新，请刷新后发送": "The page has changed. Reload before sending.",
  "仅支持 JSON 消息": "Only JSON messages are supported",
  "消息长度无效": "Invalid message length",
  "消息未完整接收": "Message was not received completely",
  "消息格式无效": "Invalid message format",
  "消息格式无效或接收超时": "Invalid message format or receive timeout",
  "聊天文件暂不可写，请检查服务器日志目录": "Cannot write the chat outbox. Check the profile Logs directory.",
  "消息等待超过 15 秒，未发送": "Message expired after 15 seconds; not sent",
  "DCS 已重启，旧消息未发送": "DCS restarted; the old message was not sent",
  "消息格式无效，未发送": "Invalid message format; not sent",
  "已发送，部分玩家未能发送": "Sent, but some recipients could not be reached",
  "发送失败，请稍后重试": "Send failed. Try again shortly.",
  "请重新选择在线玩家": "Select an online player again",
  "提交失败": "Submission failed",
  "网络中断，请检查记录后再决定是否重发": "Connection interrupted. Check the log before sending again.",
  "网页访客": "Web visitor",
  "{name}（{type}）": "{name} ({type})",
  "{side}（{count} 人）": "{side} ({count} online)",
  "在线 {total} 人 · 红方 {red} · 蓝方 {blue} · 观战/未分配 {other}": "Online {total} · Red {red} · Blue {blue} · Spectators / unassigned {other}",
  "所选阵营暂无可投递成员，观战/未分配玩家不计入": "No recipients in this coalition. Spectators / unassigned players are not included.",
  "任务配置无法读取：": "Cannot read mission configuration: ",
  "在线名单暂不可用": "Online roster unavailable"
};
  const listeners = [], bindings = [];
  let language = "zh";
  try { if (localStorage.getItem("dcsmap.language") === "en") language = "en"; } catch {}
  function t(key, values = {}) {
    const translated = language === "en" ? (english[key] ?? key) : key;
    return String(translated).replace(/\{(\w+)\}/g, (match, name) => Object.hasOwn(values, name) ? String(values[name]) : match);
  }
  function apiText(value) {
    if (!value) return "";
    const prefix = "任务配置无法读取：";
    if (value.startsWith(prefix)) return t(prefix) + value.slice(prefix.length);
    return t(value);
  }
  function apply() {
    document.documentElement.lang = language === "en" ? "en" : "zh-Hans";
    document.title = t("DCS 服务器地图");
    for (const binding of bindings) {
      if (!binding.node.isConnected) continue;
      if (binding.attribute) binding.node.setAttribute(binding.attribute, t(binding.key));
      else binding.node.nodeValue = binding.before + t(binding.key) + binding.after;
    }
    const select = document.getElementById("language-switch");
    if (select) select.value = language;
  }
  function setLanguage(next) {
    if (!["zh", "en"].includes(next) || next === language) return;
    language = next;
    try { localStorage.setItem("dcsmap.language", language); } catch {}
    apply(); for (const listener of listeners) listener();
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode, raw = node.nodeValue, key = raw.trim();
    if (!Object.hasOwn(english, key) || ["SCRIPT", "STYLE"].includes(node.parentElement?.tagName)) continue;
    bindings.push({node, key, before:raw.slice(0,raw.indexOf(key)), after:raw.slice(raw.indexOf(key)+key.length)});
  }
  for (const node of document.querySelectorAll("[aria-label], [placeholder], [title]")) {
    for (const attribute of ["aria-label", "placeholder", "title"]) {
      const key = node.getAttribute(attribute);
      if (Object.hasOwn(english, key)) bindings.push({node,key,attribute});
    }
  }
  window.DCSi18n = {t, apiText, setLanguage, onChange:fn=>listeners.push(fn),
    get language(){return language}, get locale(){return language === "en" ? "en-GB" : "zh-HK"}};
  document.getElementById("language-switch").addEventListener("change", event => setLanguage(event.target.value));
  apply();
})();
