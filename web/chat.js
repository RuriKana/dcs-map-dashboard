"use strict";
(() => {
  const i18n = window.DCSi18n, t = (...args) => i18n.t(...args);
  const el = id => document.getElementById(id);
  const button = el("chat-toggle"), panel = el("chat-panel"), list = el("chat-list");
  const input = el("chat-input"), send = el("chat-send"), notice = el("chat-notice");
  const channelSelect = el("chat-channel"), targetSelect = el("chat-target");
  const filterButton = el("chat-filter-toggle"), filterMenu = el("chat-filter-menu");
  const filterChannels = ["public", "coalition", "private"];
  const filterLabels = {public:"公开", coalition:"阵营", private:"私聊"};
  let displayChannels = new Set(filterChannels);
  try {
    const saved = JSON.parse(localStorage.getItem("dcsmap.chatFilters"));
    if (Array.isArray(saved) && saved.every(value => filterChannels.includes(value))) displayChannels = new Set(saved);
  } catch {}
  // Unknown channels remain visible by default; never guess their coalition or privacy.
  const visibleMessage = message => filterChannels.includes(message.channel)
    ? displayChannels.has(message.channel) : displayChannels.size === filterChannels.length;
  function showFilters(open) {
    filterMenu.hidden = !open;
    filterButton.setAttribute("aria-expanded", String(open));
  }
  filterButton.addEventListener("click", () => showFilters(filterMenu.hidden));
  document.addEventListener("click", event => {if (!el("chat-filter-group").contains(event.target)) showFilters(false);});
  for (const channel of filterChannels) {
    const checkbox = el("chat-filter-" + channel);
    checkbox.checked = displayChannels.has(channel);
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) displayChannels.add(channel); else displayChannels.delete(channel);
      try {localStorage.setItem("dcsmap.chatFilters", JSON.stringify([...displayChannels]));} catch {}
      const available = ready;
      if (lastState) render(lastState);
      if (!available) {ready = false; el("chat-state").textContent = t("聊天服务暂不可用"); controls();}
    });
  }
  let token = "", ready = false, busy = false, pending = null, cooldown = 0, signature = "";
  let sendInterval = 1;
  const validInterval = value => Number.isInteger(value) && value >= 1 && value <= 300;
  function waitToSend(seconds) {
    cooldown = Date.now() + seconds * 1000;
    setTimeout(controls, Math.ceil(seconds * 1000));
  }
  let channelSupport = false, players = [], targetSignature = "", lastState = null, noticeKey = "";
  let seen = new Set(), unread = 0, session = "", initialized = false;
  let clock = new Intl.DateTimeFormat(i18n.locale, {hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
  const sideCount = side => players.filter(player => player.side === Number(side)).length;
  function setNotice(key) { noticeKey = key; notice.textContent = i18n.apiText(key); }
  function controls() {
    const channel = channelSelect.value;
    send.disabled = !ready || busy || !!pending || Date.now() < cooldown
      || (channel !== "public" && (!channelSupport || !targetSelect.value))
      || (channel === "coalition" && sideCount(targetSelect.value) === 0);
    channelSelect.disabled = busy || !!pending;
    targetSelect.disabled = busy || !!pending;
    const noMembers = ready && channelSupport && channel === "coalition"
      && ((sideCount(1) + sideCount(2) === 0) || (targetSelect.value && !sideCount(targetSelect.value)));
    el("chat-target-hint").hidden = !noMembers;
    el("chat-target-hint").textContent = noMembers ? t("所选阵营暂无可投递成员，观战/未分配玩家不计入") : "";
  }
  function targets() {
    const channel = channelSelect.value, selected = targetSelect.value;
    const next = i18n.language + "|" + channel + "|" + JSON.stringify(players);
    targetSelect.hidden = channel === "public";
    input.placeholder = t(channel === "private" ? "发送私聊消息（最多 200 字）" : channel === "coalition" ? "发送给所选阵营（最多 200 字）" : "发送给所有人（最多 200 字）");
    input.setAttribute("aria-label", input.placeholder);
    if (next !== targetSignature) {
      const options = [{value:"", label:t(channel === "private" ? "选择在线玩家" : "选择阵营")},
        ...(channel === "private" ? players.map(p => ({value:p.key,label:p.name})) : [1, 2].map(side => ({
          value:String(side), label:t("{side}（{count} 人）", {side:t(side === 1 ? "红方" : "蓝方"),count:sideCount(side)}), disabled:sideCount(side) === 0,
        })))];
      const nodes = options.map(option => {
        const item = document.createElement("option"); item.value = option.value; item.textContent = option.label;
        item.disabled = Boolean(option.disabled); return item;
      });
      targetSelect.replaceChildren(...nodes);
      targetSelect.value = options.some(option => option.value === selected) ? selected : "";
      targetSignature = next;
    }
    controls();
  }
  channelSelect.addEventListener("change", () => {targetSignature = ""; targetSelect.value = ""; targets();});
  targetSelect.addEventListener("change", controls);
  function toggle(open) {
    if (!open) showFilters(false);
    panel.hidden = !open; button.setAttribute("aria-expanded", String(open));
    if (open) {unread = 0; el("chat-unread").hidden = true; list.scrollTop = list.scrollHeight; input.focus();}
  }
  button.onclick = () => toggle(panel.hidden);
  el("chat-close").onclick = () => toggle(false);
  panel.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    if (!filterMenu.hidden) {showFilters(false); filterButton.focus();}
    else {toggle(false); button.focus();}
  });
  function render(state) {
    lastState = state; token = state.token; ready = state.ready;
    if (validInterval(state.sendInterval)) sendInterval = state.sendInterval;
    channelSupport = Boolean(state.channels); players = state.players || [];
    for (const option of channelSelect.children) option.disabled = option.value !== "public" && !channelSupport;
    targets();
    el("chat-members").textContent = ready ? t("在线 {total} 人 · 红方 {red} · 蓝方 {blue} · 观战/未分配 {other}", {
      total:players.length, red:sideCount(1), blue:sideCount(2), other:sideCount(0),
    }) : t("在线名单暂不可用");
    if (session !== state.session) {session = state.session; seen = new Set(); initialized = false; signature = "";}
    const messages = state.messages || [], added = messages.filter(message => !seen.has(message.id));
    const visibleAdded = added.filter(visibleMessage);
    if (initialized && panel.hidden && visibleAdded.length) {
      unread += visibleAdded.length; el("chat-unread").textContent = unread > 99 ? "99+" : String(unread); el("chat-unread").hidden = false;
    }
    seen = new Set(messages.map(message => message.id)); initialized = true;
    const visible = messages.filter(visibleMessage);
    const nextSignature = [...displayChannels].sort().join(",") + "|" + i18n.language + "|" + session + "|" + messages.map(message => message.id).join("|");
    if (signature !== nextSignature) {
      const oldTop = list.scrollTop;
      const atBottom = el("chat-autoscroll").checked && list.scrollHeight - oldTop - list.clientHeight < 60;
      const nodes = visible.map(message => {
        const row = document.createElement("li"); row.className = message.source === "web" ? "chat-web" : "";
        const heading = document.createElement("div"); heading.className = "chat-meta";
        const time = document.createElement("time"); time.textContent = clock.format(new Date(message.timestamp * 1000));
        const name = document.createElement("strong");
        name.textContent = message.source === "web" && message.name === "网页访客" ? t("网页访客") : message.name;
        const text = document.createElement("p"); text.textContent = message.message;
        const channel = document.createElement("span"); channel.className = "chat-channel " + (message.channel || "unknown");
        const labels = {public:"公开", coalition:"阵营", private:"私聊", unknown:"频道未知"};
        // Player names and private recipient names are user data, not translation keys.
        const target = message.channel === "coalition" ? t(message.target || "阵营未知") : message.target;
        channel.textContent = t(labels[message.channel] || "频道未知")
          + (target && !(message.channel === "public" && message.target === "所有人") ? " · " + target : "");
        heading.append(time, channel, name); row.append(heading, text); return row;
      });
      list.replaceChildren(...nodes); signature = nextSignature;
      list.scrollTop = atBottom ? list.scrollHeight : oldTop;
    }
    el("chat-empty").hidden = visible.length > 0;
    el("chat-empty").textContent = t(!displayChannels.size ? "请至少选择一种消息类型" : messages.length ? "没有符合筛选条件的消息" : "暂无聊天记录，从加载新版 Hook 后开始记录");
    const channels = filterChannels.filter(channel => displayChannels.has(channel)).map(channel => t(filterLabels[channel])).join(" / ");
    el("chat-state").textContent = ready ? (channelSupport ? t("{channels} · 最近 200 条", {channels:channels || t("未选择消息类型")}) : t("公开发送已就绪 · 阵营/私聊发送需重启 DCS 加载新版 Hook")) : i18n.apiText(state.reason);
    if (pending) {
      const ack = (state.results || []).find(result => result.id === pending.id);
      if (ack || messages.some(message => message.requestId === pending.id)) {
        const errors = {expired:"消息等待超过 15 秒，未发送",session_changed:"DCS 已重启，旧消息未发送",invalid:"消息格式无效，未发送",target_missing:"收件人已离线或变化，未发送",no_recipients:"当前没有可投递的在线玩家，未发送",partial:"已发送，部分玩家未能发送"};
        setNotice(!ack || ack.status === "sent" ? "已交给 DCS 发送" : errors[ack.status] || "发送失败，请稍后重试");
        pending = null;
      } else if (Date.now() > pending.deadline) {setNotice("未收到服务器确认，请查看聊天记录后再决定是否重发"); pending = null;}
    }
    controls();
  }
  async function poll() {
    try {
      const response = await fetch("/api/chat", {cache:"no-store"});
      if (!response.ok) throw new Error("聊天服务暂不可用");
      render(await response.json());
    } catch {ready = false; el("chat-state").textContent = t("聊天服务暂不可用"); controls();}
    setTimeout(poll, panel.hidden ? 3000 : 1000);
  }
  el("chat-form").addEventListener("submit", async event => {
    event.preventDefault(); if (send.disabled || busy) return;
    const message = input.value.trim();
    if (!message || [...message].length > 200) {setNotice("请输入 1～200 字的消息"); return;}
    busy = true; controls(); setNotice("正在提交…");
    try {
      const channel = channelSelect.value;
      const recipient = channel === "private" ? players.find(player => player.key === targetSelect.value) : null;
      const payload = {message, channel};
      if (channel === "coalition") payload.target = Number(targetSelect.value);
      if (channel === "private") {
        if (!recipient) throw new Error("请重新选择在线玩家");
        payload.target = recipient.id; payload.recipientKey = recipient.key;
      }
      const response = await fetch("/api/chat", {method:"POST",headers:{"Content-Type":"application/json","X-DCSMap-Chat":token},body:JSON.stringify(payload)});
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 429 && Number.isFinite(result.retryAfter) && result.retryAfter > 0 && result.retryAfter <= 300) waitToSend(result.retryAfter);
        throw new Error(result.error || "提交失败");
      }
      pending = {id:result.id, deadline:Date.now() + 20000}; waitToSend(validInterval(result.sendInterval) ? result.sendInterval : sendInterval);
      input.value = ""; setNotice("已提交，等待服务器确认…");
    } catch (error) {setNotice(error.message || "网络中断，请检查记录后再决定是否重发");}
    finally {busy = false; controls();}
  });
  i18n.onChange(() => {
    clock = new Intl.DateTimeFormat(i18n.locale, {hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
    signature = ""; targetSignature = "";
    const available = ready;
    if (lastState) render(lastState);
    if (!available) {ready = false; el("chat-state").textContent = t("聊天服务暂不可用"); controls();}
    notice.textContent = i18n.apiText(noticeKey);
  });
  poll();
})();
