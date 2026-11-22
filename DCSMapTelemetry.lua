-- DCSMapTelemetry.lua - 服务端地图采集器及网页聊天桥接
-- 默认每 1 秒采集玩家、机场和武器，并刷新 AI 单位，输出到 Saved Games 本实例的 Logs 目录。
-- 双击「打开地图.cmd」时，网页服务会读取下方的 WEB_PORT。修改端口时只改数字。
-- WEB_PORT = 9088
-- 以下时间单位为秒，允许 1 到 300 的整数；修改后重启地图服务和 DCS 专服。
local SAMPLE_INTERVAL = 1 -- 玩家位置、在线名单、机场、地图标记和武器的采集间隔（秒）
local AI_REFRESH_INTERVAL = 1 -- AI 单位及静态物体的刷新间隔（秒）
local WEB_REFRESH_INTERVAL = 1 -- 网页获取地图数据的刷新间隔（秒）

local function checkedInterval(name, value)
    assert(type(value) == "number" and value >= 1 and value <= 300 and value == math.floor(value),
        name .. " must be an integer from 1 to 300 seconds")
    return value
end
local interval = checkedInterval("SAMPLE_INTERVAL", SAMPLE_INTERVAL)
local aiInterval = checkedInterval("AI_REFRESH_INTERVAL", AI_REFRESH_INTERVAL)
checkedInterval("WEB_REFRESH_INTERVAL", WEB_REFRESH_INTERVAL)

local okLfs, lfs = pcall(require, "lfs")
if not okLfs or type(lfs.writedir) ~= "function" then return end
local logDir = lfs.writedir() .. "Logs\\"
local prefix = logDir .. "DCSMapSnapshotV2."
local rosterPrefix = logDir .. "DCSMapRoster."
local sequence, nextAt, lastErrorAt = 0, 0, nil
local rosterSequence, nextRosterAt = 0, 0
local suspended = false
local function currentPauseState()
    if type(DCS.getPause) ~= "function" then return nil end
    local ok, value = pcall(DCS.getPause)
    if ok and type(value) == "boolean" then return value end
end
local paused = currentPauseState() or false

local mapSource = string.format("local aiRefreshInterval = %d\n", aiInterval) .. [==[
local function enc(v)
    return (tostring(v or ""):gsub("[%%\t\r\n]", function(c) return string.format("%%%02X", c:byte()) end))
end
local theatre = env and env.mission and env.mission.theatre or ""
local now = os.time()
local out = {enc(theatre)}
local function objectVelocity(object)
    local ok, velocity = pcall(object.getVelocity, object)
    if ok and type(velocity) == "table" and type(velocity.x) == "number"
            and type(velocity.y) == "number" and type(velocity.z) == "number" then
        return velocity
    end
end

local function positionFields(point, velocity)
    local speed = ""
    if velocity then
        local value = math.sqrt(velocity.x ^ 2 + velocity.y ^ 2 + velocity.z ^ 2)
        if value < math.huge then speed = string.format("%.2f", value) end
    end
    local ok, mgrs = pcall(function()
        local lat, lon = coord.LOtoLL(point)
        local grid = coord.LLtoMGRS(lat, lon)
        return string.format("%s %s %05d %05d", grid.UTMZone, grid.MGRSDigraph, grid.Easting, grid.Northing)
    end)
    return "\t" .. speed .. "\t" .. (ok and mgrs or "")
end

local function objectRow(kind, object, side, id)
    local p = object:getPoint()
    if type(p) ~= "table" then return end
    local name, subtype, air, heading, velocity
    if kind == "A" then
        local desc = object:getDesc()
        name = object:getName()
        if desc and desc.category == 2 then
            local ok, ship = pcall(object.getUnit, object)
            if not ok or not ship then ship = Unit.getByName(name) end
            if not ship or not ship:isExist() or not ship:isActive() then return end
            velocity = objectVelocity(ship)
        end
        subtype = desc and ({[0]="机场",[1]="直升机坪",[2]="舰载起降点"})[desc.category] or "机场"
    else
        local isFlying = kind == "P" or kind == "F" or kind == "H"
        name = (kind == "P" and object:getPlayerName()) or object:getName()
        subtype = object:getTypeName()
        velocity = objectVelocity(object)
        if isFlying then air = object:inAir() end
        local pos = object:getPosition()
        if pos and pos.x then heading = math.deg(math.atan2(pos.x.z, pos.x.x)) end
    end
    return string.format("%s\t%d\t%d\t%.2f\t%.2f\t%s\t%s\t%.1f\t%d\t%.1f",
        kind, id, side or 0, p.x, p.z, enc(name), enc(subtype), p.y or 0, air and 1 or 0, heading or 0) .. positionFields(p, velocity)
end

local function appendObject(kind, object, side, dest, id)
    local ok, row = pcall(objectRow, kind, object, side, id)
    if ok and row then dest[#dest + 1] = row end
end

local okBases, bases = pcall(function() return world.getAirbases() end)
local cache = _G.__DCSMapTelemetryV2
if not cache or cache.theatre ~= theatre or now < cache.created then
    cache = {theatre=theatre, created=now}
    _G.__DCSMapTelemetryV2 = cache
end
if okBases and type(bases) == "table" then
    local baseIDs = {}
    for _, base in ipairs(bases) do
        pcall(function()
            local id = tonumber(base:getID())
            if not id then return end
            baseIDs[#baseIDs + 1] = tostring(id)
            appendObject("A", base, base:getCoalition(), out, id)
        end)
    end
    table.sort(baseIDs)
    local key = table.concat(baseIDs, ",")
    if not cache.geoAt or now - cache.geoAt >= 180 or cache.baseKey ~= key then
        local geometry = {}
        for _, base in ipairs(bases) do
            pcall(function()
                local desc = base:getDesc()
                if not desc or desc.category ~= 0 then return end
                local id = base:getID()
                local okR, runways = pcall(base.getRunways, base)
                for _, r in ipairs(okR and type(runways) == "table" and runways or {}) do
                    local p, length, width = r.position, tonumber(r.length), tonumber(r.width)
                    if p and length and width and length > 0 and width > 0 then
                        local a = -(tonumber(r.course) or 0)
                        local dx, dz = math.cos(a) * length / 2, math.sin(a) * length / 2
                        geometry[#geometry + 1] = string.format("R\t%d\t%.2f\t%.2f\t%.2f\t%.2f\t%.2f\t%s",
                            id,p.x-dx,p.z-dz,p.x+dx,p.z+dz,width,enc(r.Name or r.name))
                    end
                end
                local okP, spots = pcall(base.getParking, base, false)
                for _, spot in ipairs(okP and type(spots) == "table" and spots or {}) do
                    local p = spot.vTerminalPos
                    if p and spot.Term_Type ~= 16 then
                        geometry[#geometry + 1] = string.format("K\t%d\t%.2f\t%.2f\t%s\t%s", id,p.x,p.z,
                            enc(spot.Term_Index),enc(spot.Term_Type))
                    end
                end
            end)
        end
        cache.geometry, cache.geoAt, cache.baseKey = geometry, now, key
    end
    for _, row in ipairs(cache.geometry) do out[#out + 1] = row end
else
    out[#out + 1] = "AIRBASES_UNAVAILABLE"
end

local playerIDs, playerFailed = {}, false
for side = 0, 2 do
    local ok, units = pcall(function() return coalition.getPlayers(side) end)
    if ok and type(units) == "table" then
        for _, unit in pairs(units) do
            pcall(function()
                -- DCS can return unit IDs as numeric strings.
                local id = tonumber(unit:getID())
                if not id or playerIDs[id] then return end
                playerIDs[id] = true
                appendObject("P", unit, side, out, id)
            end)
        end
    elseif side ~= 0 then playerFailed = true end
end
if playerFailed then out[#out + 1] = "PLAYERS_UNAVAILABLE" end

local groupsByKind = {{0,"F"},{1,"H"},{2,"G"},{3,"S"},{4,"T"}}
if not cache.unitAt or now - cache.unitAt >= aiRefreshInterval then
    local rows, failed = {}, false
    for side = 0, 2 do
        for _, category in ipairs(groupsByKind) do
            local ok, groups = pcall(function() return coalition.getGroups(side,category[1]) end)
            if ok and type(groups) == "table" then
                for _, group in pairs(groups) do
                    local okUnits, units = pcall(group.getUnits,group)
                    if okUnits and type(units) == "table" then
                        for _, unit in pairs(units) do
                            pcall(function()
                                if not unit:isExist() or not unit:isActive() then return end
                                local id = tonumber(unit:getID())
                                if id and not playerIDs[id] then
                                    appendObject(category[2], unit, side, rows, id)
                                end
                            end)
                        end
                    end
                end
            elseif side ~= 0 and category[1] ~= 4 then
                failed = true
            end
        end
        local ok, statics = pcall(function() return coalition.getStaticObjects(side) end)
        for _, object in ipairs(ok and type(statics) == "table" and statics or {}) do
            pcall(function()
                local p, id = object:getPoint(), object:getID()
                rows[#rows + 1] = string.format("O\t%d\t%d\t%.2f\t%.2f\t%s\t%s\t%.1f\t0\t0", id,side,p.x,p.z,
                    enc(object:getName()),enc(object:getTypeName()),p.y or 0) .. positionFields(p)
            end)
        end
    end
    cache.unitRows, cache.unitAt, cache.unitFailed = rows, now, failed
end
for _, row in ipairs(cache.unitRows) do
    local id = tonumber(row:match("^%u\t(%d+)"))
    if not playerIDs[id] or row:sub(1, 1) == "O" then out[#out + 1] = row end
end
if cache.unitFailed then out[#out + 1] = "UNITS_UNAVAILABLE" end

local okMarks, marks = pcall(function() return world.getMarkPanels() end)
for _, mark in ipairs(okMarks and type(marks) == "table" and marks or {}) do
    local p = mark.pos
    if p and type(mark.idx) == "number" then
        out[#out+1] = string.format("M\t%d\t%d\t%.2f\t%.2f\t%s\t%s\t%.1f\t0\t0", mark.idx,
            tonumber(mark.coalition) or 0,p.x,p.z,enc(mark.text),enc("地图标记"),p.y or 0) .. positionFields(p)
    end
end
local function weaponHeading(velocity)
    if velocity and velocity.x * velocity.x + velocity.z * velocity.z > 0.01 then
        return math.deg(math.atan2(velocity.z, velocity.x))
    end
end

local shots = _G.__DCSMapTelemetryShots
if not shots and world.event and world.event.S_EVENT_SHOT then
    shots = {rows={}, serial=0}
    local handler = {}
    function handler:onEvent(event)
        if event.id ~= world.event.S_EVENT_SHOT or not event.weapon then return end
        pcall(function()
            local weapon = event.weapon
            local p = weapon:getPoint()
            if not p then return end
            local side = event.initiator and event.initiator:getCoalition() or 0
            shots.serial = shots.serial + 1
            local index = (shots.serial - 1) % 320 + 1
            shots.rows[index] = {id=shots.serial, unit=weapon, at=os.time(), p=p, side=side,
                heading=weaponHeading(objectVelocity(weapon)),
                name=weapon:getTypeName() or "已发射武器"}
        end)
    end
    world.addEventHandler(handler)
    shots.handler = handler
    _G.__DCSMapTelemetryShots = shots
end
if shots then
    for i, shot in pairs(shots.rows) do
        local age = now - shot.at
        local ok, point = pcall(function()
            if shot.unit:isExist() then return shot.unit:getPoint() end
        end)
        local flying = ok and type(point) == "table"
        if age <= 240 and (flying or age <= 12) then
            local p = flying and point or shot.p
            local velocity = flying and objectVelocity(shot.unit)
            if flying then shot.heading = weaponHeading(velocity) or shot.heading end
            out[#out+1] = string.format("W\t%d\t%d\t%.2f\t%.2f\t%s\t%s\t%.1f\t%d\t%.1f",
                shot.id,shot.side,p.x,p.z,enc(shot.name),enc(flying and "在途武器" or "近期发射点"),
                p.y or 0,flying and 1 or 0,shot.heading or 0) .. positionFields(p, velocity)
        else
            shots.rows[i] = nil
        end
    end
end

return table.concat(out, "\n")

]==]

local function encode(v)
    return (tostring(v or ""):gsub("[%%\t\r\n]", function(c) return string.format("%%%02X", c:byte()) end))
end

local function missionPath()
    local ok, name = pcall(DCS.getMissionFilename)
    return ok and type(name) == "string" and name or ""
end

local function fileOperationFailed(result, err)
    return result == false or (result == nil and err ~= nil)
end

local function discardCapture(temp, operation, err)
    os.remove(temp)
    return nil, operation .. " " .. temp .. ": " .. tostring(err or "未返回错误详情")
end

local function writeCapture(path, data)
    local temp = path .. ".tmp"
    local payload = data .. "\nDONE\n"
    local file, openErr = io.open(temp, "wb")
    if not file then return nil, "打开 " .. temp .. ": " .. tostring(openErr or "未返回文件句柄") end

    local written, writeErr = file:write(payload)
    local closed, closeErr = file:close()
    if fileOperationFailed(written, writeErr) then return discardCapture(temp, "写入", writeErr) end
    if fileOperationFailed(closed, closeErr) then return discardCapture(temp, "关闭", closeErr) end

    -- DCS Hook file methods can return no values after a successful write or close.
    if written == nil or closed == nil then
        local check, checkErr = io.open(temp, "rb")
        if not check then return discardCapture(temp, "打开以供回读", checkErr) end
        local actual, readErr = check:read("*a")
        local checkClosed, checkCloseErr = check:close()
        if actual ~= payload then
            return discardCapture(temp, "回读校验", readErr or "内容不匹配")
        end
        if fileOperationFailed(checkClosed, checkCloseErr) then
            return discardCapture(temp, "关闭回读文件", checkCloseErr)
        end
    end

    os.remove(path)
    local renamed, renameErr = os.rename(temp, path)
    if not renamed then return discardCapture(temp, "发布到 " .. path, renameErr) end
    return true
end

local function writeSnapshot(now, terrain, body)
    local data = table.concat({"DCSMAP3", tostring(now), encode(missionPath()), terrain}, "\t")
    if body ~= "STOPPED" and body ~= "LOADING" then
        data = data .. (paused and "\nPAUSED" or "\nRUNNING")
    end
    if body and body ~= "" then data = data .. "\n" .. body end
    local ok, err = writeCapture(prefix .. ((sequence % 2) + 1), data)
    if ok then sequence = sequence + 1 end
    return ok, err
end

local function report(now, err)
    if lastErrorAt and now - lastErrorAt < 60 then return end
    lastErrorAt = now
    if type(log) == "table" and type(log.write) == "function" then
        pcall(log.write, "DCSMapTelemetry", log.WARNING or 2, tostring(err))
    end
end

local nonVehicleRoles = {observer=true, instructor=true, forward_observer=true, artillery_commander=true}

local function selectedUnit(slot)
    local value = tostring(slot or "")
    if value == "" or value == "0" then return "" end
    local query = DCS.getUnitType
    if type(query) ~= "function" and type(DCS.getUnitProperty) == "function" and DCS.UNIT_TYPE then
        query = function(id) return DCS.getUnitProperty(id, DCS.UNIT_TYPE) end
    end
    if type(query) ~= "function" then return "" end
    local ok, unit = pcall(query, slot)
    if not ok or type(unit) ~= "string" or unit == "" then
        local unitID = tonumber(value:match("^(%d+)_%d+$") or value)
        if unitID then ok, unit = pcall(query, unitID) end
    end
    if ok and type(unit) == "string" and not nonVehicleRoles[unit:lower()] then
        local unitId = value:match("^(%d+)_%d+$") or value:match("^%d+$")
        return unit, unitId
    end
    return ""
end

local function serverPlayerId()
    local ok, id = pcall(net.get_server_id)
    if ok and tonumber(id) then return tonumber(id) end
    ok, id = pcall(net.get_my_player_id)
    if ok and tonumber(id) then return tonumber(id) end
    return 1
end

local function sampleRoster(force, disconnected, stopped)
    local now = os.time()
    if not force and now < nextRosterAt then return end
    nextRosterAt = now + interval
    local rows = {}
    local state = stopped and "STOPPED" or "ONLINE"
    if not stopped then
        local ok, list = pcall(net.get_player_list)
        if not ok or type(list) ~= "table" then
            state = "UNAVAILABLE"
        else
            local host = serverPlayerId()
            for _, id in ipairs(list) do
                local pid = tonumber(id)
                if pid and pid ~= host and pid ~= tonumber(disconnected) then
                    local got, info = pcall(net.get_player_info, id)
                    if got and type(info) == "table" and type(info.name) == "string" and info.name ~= "" then
                        local unit, unitId
                        if tonumber(info.side) ~= 0 then unit, unitId = selectedUnit(info.slot) end
                        rows[#rows + 1] = encode(info.name) .. "\t" .. encode(unit) .. "\t" .. encode(unitId)
                    end
                end
            end
        end
    end
    table.insert(rows, 1, table.concat({"DCSROSTER2", now, rosterSequence, state}, "\t"))
    local ok, err = writeCapture(rosterPrefix .. ((rosterSequence % 2) + 1), table.concat(rows, "\n"))
    if ok then rosterSequence = rosterSequence + 1 else report(now, err) end
end

local function sample()
    if suspended then return end
    local now = os.time()
    if now < nextAt then return end
    nextAt = now + interval
    local current = currentPauseState()
    if current ~= nil then paused = current end
    local ok, data, err = pcall(net.dostring_in, "server", mapSource)
    if not ok or type(data) ~= "string" then report(now, err or data); return end
    local terrain, body = data:match("^([^\n]*)\n?(.*)$")
    if not terrain then report(now, "任务层数据格式无效"); return end
    local written, why = writeSnapshot(now, terrain, body)
    if not written then report(now, why) end
end

-- Chat text bridge: no evaluation of queued text.
local chatSession = tostring(os.time()) .. "_" .. tostring({}):gsub("[^%w]", "")
local chatRows, chatResults, chatSequence, chatCounter = {}, {}, 0, 0
local chatNextAt, chatSending = 0, false
local chatPeerKeys, chatPeerCounter = {}, 0
local function chatSide(value)
    local number = tonumber(value)
    if number == 0 or number == 1 or number == 2 then return number end
    if type(value) == "string" then
        local name = value:lower()
        if name == "red" then return 1 elseif name == "blue" then return 2
        elseif name == "spectator" or name == "spectators" or name == "neutral" then return 0 end
    end
end
local function chatPlayerSide(id, info)
    -- get_slot is authoritative when available; never infer coalition from chat text.
    local side, slot
    if type(net.get_slot) == "function" then
        local ok, value, currentSlot = pcall(net.get_slot, id)
        if ok then side, slot = chatSide(value), currentSlot end
    end
    if side == nil then
        local ok, value = pcall(net.get_player_info, id, "side")
        if ok then side = chatSide(value) end
        side = side or chatSide(info.side) or chatSide(info.coalition)
    end
    slot = slot or info.slot
    -- A numeric occupied slot can resolve a missing/stale side field through DCS.
    local unitId = tostring(slot or ""):match("^(%d+)_%d+$") or tostring(slot or ""):match("^%d+$")
    if (side == nil or side == 0) and unitId and tonumber(unitId) > 0
            and type(DCS.getUnitProperty) == "function" and DCS.UNIT_COALITION then
        local ok, value = pcall(DCS.getUnitProperty, tonumber(unitId), DCS.UNIT_COALITION)
        local resolved = ok and chatSide(value)
        if resolved == 1 or resolved == 2 then side = resolved end
    end
    return side or 0
end
local function chatPlayers()
    local players, active = {}, {}
    local ok, ids = pcall(net.get_player_list)
    if not ok or type(ids) ~= "table" then return players end
    local host = serverPlayerId()
    for _, rawId in pairs(ids) do
        local id = tonumber(rawId)
        local got, info = pcall(net.get_player_info, rawId)
        if id and id ~= host and got and type(info) == "table" and type(info.name) == "string" then
            local identity = info.name .. ":" .. tostring(info.ucid or "")
            local peer = chatPeerKeys[id]
            if not peer or peer.identity ~= identity then
                chatPeerCounter = chatPeerCounter + 1
                peer = {identity=identity, key=chatSession .. "_p" .. chatPeerCounter}
                chatPeerKeys[id] = peer
            end
            active[id] = true
            players[#players+1] = {id=id, name=info.name, side=chatPlayerSide(id, info), key=peer.key}
        end
    end
    for id in pairs(chatPeerKeys) do if not active[id] then chatPeerKeys[id] = nil end end
    return players
end
local function chatPublish(stopped)
    local rows = {table.concat({"DCSCHAT2", os.time(), chatSession, chatSequence, stopped and "STOPPED" or "ONLINE"}, "\t")}
    for _, row in ipairs(chatRows) do rows[#rows + 1] = row end
    for _, row in ipairs(chatResults) do rows[#rows + 1] = row end
    if not stopped then
        for _, player in ipairs(chatPlayers()) do
            rows[#rows+1] = table.concat({"P", player.id, encode(player.name), player.side, player.key}, "\t")
        end
    end
    local ok, err = writeCapture(logDir .. "DCSMapChat." .. ((chatSequence % 2) + 1), table.concat(rows, "\n"))
    if ok then chatSequence = chatSequence + 1 else report(os.time(), err) end
end
local function chatAdd(name, message, source, requestId, channel, target)
    chatCounter = chatCounter + 1
    chatRows[#chatRows + 1] = table.concat({"M", chatSession .. "_" .. chatCounter, os.time(), source,
        encode(tostring(name or "服务器"):sub(1, 200)), encode(tostring(message or ""):sub(1, 2000)), requestId or "",
        channel or "public", encode(target or "")}, "\t")
    while #chatRows > 200 do table.remove(chatRows, 1) end
    chatPublish(false)
end
local function chatAcknowledge(id, state)
    chatResults[#chatResults + 1] = "A\t" .. id .. "\t" .. state
    while #chatResults > 50 do table.remove(chatResults, 1) end
end
local function chatDispatch(text, channel, target, recipientKey)
    local label, recipients = "所有人", {}
    if channel == "coalition" then
        if target ~= 1 and target ~= 2 then return "invalid" end
        label = target == 1 and "红方" or "蓝方"
        for _, player in ipairs(chatPlayers()) do
            if player.side == target then recipients[#recipients+1] = player.id end
        end
        if #recipients == 0 then return "no_recipients" end
    elseif channel == "private" then
        for _, player in ipairs(chatPlayers()) do
            if player.id == target and player.key == recipientKey then
                label = player.name; recipients[1] = player.id; break
            end
        end
        if #recipients == 0 then return "target_missing" end
    elseif channel ~= "public" then return "invalid" end
    local message = "[网页消息] " .. text
    chatSending = true
    local successes = 0
    if channel == "public" then
        local ok, result = pcall(net.send_chat, message, true)
        if ok and result ~= false then successes = 1 end
    else
        for _, id in ipairs(recipients) do
            local ok, result = pcall(net.send_chat_to, message, id)
            if ok and result ~= false then successes = successes + 1 end
        end
    end
    chatSending = false
    if successes == 0 then return "failed" end
    return successes < #recipients and "partial" or "sent", label, message
end
local function chatPoll()
    local now = os.time()
    if now < chatNextAt then return end
    chatNextAt = now + 1
    local ok, err = pcall(function()
        local files = {}
        for name in lfs.dir(logDir) do
            if name:match("^DCSMapChatSend%.[0-9a-f]+%.txt$") then files[#files + 1] = name end
        end
        table.sort(files)
        for index, name in ipairs(files) do
            if index > 20 then break end
            local id = name:match("^DCSMapChatSend%.([0-9a-f]+)%.txt$")
            local path = logDir .. name
            local file = io.open(path, "rb")
            local data
            if file then data = file:read(2049); file:close() end
            local removed, removeError
            if data then removed, removeError = os.remove(path) end
            if data and removed == nil and removeError == nil then
                local probe = io.open(path, "rb")
                if probe then probe:close() else removed = true end
            end
            if data and removed then
                -- Accept both Windows CRLF and LF, including requests from the old web service.
                data = data:gsub("\r\n", "\n")
                local stamp, session, channel, target, recipientKey, text = data:match("^DCSCHATSEND2\t(%d+)\t([%w_-]+)\t(%a+)\t(%d+)\t([%w_-]*)\t([^\r\n]+)\n$")
                if not stamp then
                    stamp, session, text = data:match("^DCSCHATSEND1\t(%d+)\t([%w_-]+)\t([^\r\n]+)\n$")
                    channel, target, recipientKey = "public", "0", ""
                end
                stamp, target = tonumber(stamp), tonumber(target)
                if #id ~= 32 or not stamp then chatAcknowledge(id, "invalid")
                elseif session ~= chatSession then chatAcknowledge(id, "session_changed")
                elseif now - stamp > 15 or stamp > now + 2 then chatAcknowledge(id, "expired")
                else
                    text = text:gsub("%%(%x%x)", function(v) return string.char(tonumber(v, 16)) end)
                    if #text > 800 or #text == 0 or text:find("[%z\1-\31\127]") or suspended then
                        chatAcknowledge(id, "invalid")
                    else
                        local status, label, message = chatDispatch(text, channel, target, recipientKey)
                        if status == "sent" or status == "partial" then
                            chatAdd("网页访客", message, "web", id, channel, label)
                        end
                        chatAcknowledge(id, status)
                    end
                end
            end
        end
    end)
    if not ok then chatSending = false; report(now, err) end
    chatPublish(suspended)
end
local function chatPublicMessage(id, message, recipient)
    -- Legacy callbacks use a boolean; newer versions use -1/all, -2/allies or a player ID.
    if chatSending or type(message) ~= "string" or message == "" then return end
    local ok, info = pcall(net.get_player_info, id)
    local channel, target = "unknown", "频道未知"
    if recipient == true or recipient == -1 then channel, target = "public", "所有人"
    elseif recipient == false or recipient == -2 then
        local side = ok and type(info) == "table" and chatPlayerSide(tonumber(id), info)
        channel, target = "coalition", side == 1 and "红方" or side == 2 and "蓝方" or "阵营未知"
    elseif type(recipient) == "number" and recipient >= 0 then
        local got, receiver = pcall(net.get_player_info, recipient)
        channel, target = "private", got and type(receiver) == "table" and receiver.name or ("玩家 #" .. recipient)
    end
    chatAdd(ok and type(info) == "table" and info.name or "玩家", message, "game", "", channel, target)
    -- No return value: leave other Hooks and DCS chat behavior unchanged.
end


DCS.setUserCallbacks({
    onSimulationFrame = function() chatPoll(); sampleRoster(false); sample() end,
    onPlayerTrySendChat = chatPublicMessage,
    onSimulationPause = function() paused = true; sampleRoster(true); nextAt = 0; sample() end,
    onSimulationResume = function() paused = false; sampleRoster(true); nextAt = 0; sample() end,
    onPlayerConnect = function(id) chatPeerKeys[tonumber(id)] = nil; sampleRoster(true) end,
    onPlayerDisconnect = function(id) chatPeerKeys[tonumber(id)] = nil; sampleRoster(true, id) end,
    onPlayerChangeSlot = function() sampleRoster(true) end,
    onMissionLoadBegin = function()
        suspended = true
        paused = false
        writeSnapshot(os.time(), "", "LOADING")
    end,
    onMissionLoadEnd = function()
        pcall(net.dostring_in, "server", "_G.__DCSMapTelemetryV2 = nil; if _G.__DCSMapTelemetryShots then _G.__DCSMapTelemetryShots.rows = {} end")
        suspended, nextAt = false, 0
        paused = currentPauseState() or false
        sampleRoster(true)
        sample()
    end,
    onSimulationStop = function()
        suspended = true
        paused = false
        chatPublish(true)
        sampleRoster(true, nil, true)
        writeSnapshot(os.time(), "", "STOPPED")
    end
})

if type(log) == "table" and type(log.write) == "function" then
    pcall(log.write, "DCSMapTelemetry", log.INFO or 3, "Loaded telemetry pause-state-v2 chat-v3")
end
