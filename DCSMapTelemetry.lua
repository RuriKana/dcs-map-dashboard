-- DCSMapTelemetry.lua - 服务端地图采集器及网页聊天桥接
-- 默认每 1 秒采集玩家、机场和武器，并刷新 AI 单位，输出到 Saved Games 本实例的 Logs 目录。
-- 双击「打开地图.cmd」时，网页服务会读取下方的 WEB_PORT。修改端口时只改数字。
-- WEB_PORT = 9088
-- 以下时间单位为秒，允许 1 到 300 的整数；修改后重启地图服务和 DCS 专服。
local SAMPLE_INTERVAL = 1 -- 玩家位置、在线名单、机场、地图标记、武器、AI 单位及静态物体的采集间隔（秒）
local WEB_REFRESH_INTERVAL = 1 -- 网页获取地图数据的刷新间隔（秒）

local function checkedInterval(name, value)
    assert(type(value) == "number" and value >= 1 and value <= 300 and value == math.floor(value),
        name .. " must be an integer from 1 to 300 seconds")
    return value
end
local interval = checkedInterval("SAMPLE_INTERVAL", SAMPLE_INTERVAL)
checkedInterval("WEB_REFRESH_INTERVAL", WEB_REFRESH_INTERVAL)

local okLfs, lfs = pcall(require, "lfs")
if not okLfs or type(lfs.writedir) ~= "function" then return end
local logDir = lfs.writedir() .. "Logs\\"
local prefix = logDir .. "DCSMapSnapshotV2."
local rosterPrefix = logDir .. "DCSMapRoster."
local sequence, nextAt, lastErrorAt = 0, 0, nil
local rosterSequence, nextRosterAt = 0, 0
local suspended = false
local historyStarted = os.time()
local historySession = tostring(historyStarted) .. "_" .. tostring({}):gsub("[^%w]", "")
local combatGeneration, combatCursor, combatHistoryReady = 1, 0, false
local combatStarted = historyStarted
local function currentPauseState()
    if type(DCS.getPause) ~= "function" then return nil end
    local ok, value = pcall(DCS.getPause)
    if ok and type(value) == "boolean" then return value end
end
local paused = currentPauseState() or false

local mapSource = [==[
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

local coordinatesReady = false
local function geoFields(point)
    local ok, lat, lon = pcall(coord.LOtoLL, point)
    if ok and type(lat) == "number" and type(lon) == "number"
            and lat >= -85 and lat <= 85 and lon >= -180 and lon <= 180 then
        coordinatesReady = true
        return string.format("\t%.9f\t%.9f", lat, lon)
    end
    return "\t\t"
end

local knownGroundRoles = {
    ["2s6 tunguska"]="sam",
    ["aa8"]="truck",
    ["atz-5"]="truck",
    ["atz-60_maz"]="truck",
    ["bedford_mwd"]="truck",
    ["blitz_36-6700a"]="truck",
    ["bmp-3"]="armor",
    ["bofors40"]="aaa",
    ["boxcartrinity"]="train",
    ["brdm-2"]="armor",
    ["brdm-2_malyutka"]="armor",
    ["btr-60"]="armor",
    ["btr-70"]="armor",
    ["btr-80"]="armor",
    ["btr-82a"]="armor",
    ["chap_9k720_cluster"]="missile",
    ["chap_9k720_he"]="missile",
    ["chap_atlet"]="armor",
    ["chap_bmd2"]="armor",
    ["chap_bmp3_era"]="armor",
    ["chap_bmpt"]="armor",
    ["chap_fv101"]="tank",
    ["chap_fv107"]="armor",
    ["chap_hx77"]="truck",
    ["chap_hx81_tractor"]="truck",
    ["chap_iristslm_cp"]="command",
    ["chap_iristslm_ln"]="sam",
    ["chap_iristslm_str"]="radar",
    ["chap_m1083"]="truck",
    ["chap_m1130"]="armor",
    ["chap_m1296"]="armor",
    ["chap_m142_atacms_m39a1"]="armor",
    ["chap_m142_atacms_m48"]="armor",
    ["chap_m142_gmlrs_m30"]="rocket",
    ["chap_m142_gmlrs_m31"]="rocket",
    ["chap_matv"]="armor",
    ["chap_pantsirs1"]="sam",
    ["chap_pgz09"]="aaa",
    ["chap_slt50_tractor"]="truck",
    ["chap_t64bv"]="tank",
    ["chap_t84oplotm"]="tank",
    ["chap_t90m"]="tank",
    ["chap_titan"]="armor",
    ["chap_torm2"]="sam",
    ["chap_tos1a"]="rocket",
    ["chap_ural4320_zu232"]="aaa",
    ["chap_uraltyphoon"]="truck",
    ["chap_zil131"]="truck",
    ["chap_zil131_kung"]="truck",
    ["chap_ztq15"]="tank",
    ["chieftain_mk3"]="tank",
    ["es44ah"]="train",
    ["flak18"]="aaa",
    ["fps-117"]="radar",
    ["fps-117 dome"]="radar",
    ["fps-117 ecs"]="command",
    ["gaz-66_civil"]="truck",
    ["gci_station_mig29"]="truck",
    ["generator_5i57"]="truck",
    ["gepard"]="aaa",
    ["gps_spoofer_blue"]="truck",
    ["gps_spoofer_red"]="truck",
    ["hemtt_c-ram_phalanx"]="aaa",
    ["hl_b8m1"]="rocket",
    ["hl_dshk"]="armor",
    ["hl_kord"]="armor",
    ["hl_zu-23"]="aaa",
    ["hq-7_str_sp"]="radar",
    ["hy_launcher"]="missile",
    ["kamaz_tent_civil"]="truck",
    ["ks-19"]="aaa",
    ["l118_unit"]="artillery",
    ["land_rover_101_fc"]="truck",
    ["land_rover_109_s3"]="truck",
    ["larc-v"]="armor",
    ["leopard-2"]="tank",
    ["leopard-2a4"]="tank",
    ["leopard-2a4_trs"]="tank",
    ["leopard-2a5"]="tank",
    ["m-1 abrams"]="tank",
    ["m1a2c_sep_v3"]="tank",
    ["m2a1_halftrack"]="armor",
    ["m4_sherman"]="tank",
    ["maxxpro_mrap"]="armor",
    ["merkava_mk4"]="tank",
    ["nasams_command_post"]="command",
    ["nasams_ln_b"]="sam",
    ["nasams_ln_c"]="sam",
    ["nasams_radar_mpq64f1"]="radar",
    ["osa 9a33 in"]="sam",
    ["osa 9a33 ln"]="sam",
    ["p14_sr"]="radar",
    ["pt_76"]="tank",
    ["pz_iv_h"]="tank",
    ["rapier_fsa_blindfire_radar"]="radar",
    ["rapier_fsa_launcher"]="sam",
    ["rapier_fsa_optical_tracker_unit"]="radar",
    ["rd_75"]="radar",
    ["rls_19j6"]="radar",
    ["rpc_5n62v"]="radar",
    ["s-200_launcher"]="sam",
    ["s-300ps 40b6m tr"]="radar",
    ["s-300ps 40b6md sr"]="radar",
    ["s-300ps 40b6md sr_19j6"]="radar",
    ["s-300ps 54k6 cp"]="command",
    ["s-300ps 5h63c 30h6_tr"]="radar",
    ["s-300ps 5p85c ln"]="sam",
    ["s-300ps 5p85d ln"]="sam",
    ["s-300ps 64h6e sr"]="radar",
    ["s-60_type59_artillery"]="aaa",
    ["s_75_zil"]="truck",
    ["s_75m_volhov"]="sam",
    ["scud_b"]="missile",
    ["sd_kfz_251"]="armor",
    ["silkworm_sr"]="armor",
    ["snr_75v"]="radar",
    ["son_9"]="aaa",
    ["strela-1 9p31"]="sam",
    ["t-34-85"]="tank",
    ["t-72b3"]="tank",
    ["t-80b"]="tank",
    ["t-80ud"]="tank",
    ["t-90"]="tank",
    ["t155_firtina"]="artillery",
    ["t62m"]="tank",
    ["tacr2a"]="armor",
    ["tankcartrinity"]="train",
    ["tor 9a331"]="sam",
    ["tt_b8m1"]="rocket",
    ["tt_dshk"]="armor",
    ["tt_kord"]="armor",
    ["tt_zu-23"]="aaa",
    ["tz-22_kraz"]="truck",
    ["ural_4230_civil_b"]="truck",
    ["ural_4230_civil_t"]="truck",
    ["ural_atz5_civil"]="truck",
    ["vab_mephisto"]="armor",
    ["wellcarnsc"]="train",
    ["zil-131_civil"]="truck",
    ["zil-135"]="truck",
    ["zsu_57_2"]="aaa",
}

local function iconRole(kind, object)
    local ok, desc = pcall(object.getDesc, object)
    local a = ok and type(desc) == "table" and desc.attributes or {}
    if type(a) ~= "table" then a = {} end
    if kind == "P" or kind == "F" or kind == "H" then
        if a.UAVs then return "uav" end
        if a.AWACS then return "awacs" end
        if a.Tankers then return "tanker" end
        if a.Bombers or a["Strategic bombers"] then return "bomber" end
        if a["Attack helicopters"] then return "attackHelicopter" end
        if a["Transport helicopters"] then return "transportHelicopter" end
        if a.Transports then return "transport" end
        if a.Fighters or a["Multirole fighters"] then return "fighter" end
        if a.Battleplanes then return "attack" end
    elseif kind == "S" then
        local got, name = pcall(object.getTypeName, object)
        name = got and type(name) == "string" and name:lower() or ""
        if name:match("^lha") or name:match("^lhd") or name:match("^lpd") or name:find("tarawa", 1, true) then return "amphibious" end
        if a["Aircraft Carriers"] then return "carrier" end
        if a.Cruisers then return "cruiser" end
        if a.Destroyers then return "destroyer" end
        if a.Frigates then return "frigate" end
        if a["Unarmed ships"] then return "civilianShip" end
    elseif kind == "T" then return "train"
    elseif kind == "G" then
        local got, name = pcall(object.getTypeName, object)
        local known = got and type(name) == "string" and knownGroundRoles[name:lower()]
        if known then return known end
        if a.Infantry then return "infantry" end
        if a["Command Center"] or a["SAM CC"] then return "command" end
        -- Weapons take precedence over their integral search/tracking radar.
        -- DCS SHORAD vehicles often have AA_missile but no SAM LL attribute.
        if a.AA_missile or a["SAM LL"] or a["SAM TEL"] or a["SAM TELAR"] or a["IR Guided SAM"] then return "sam" end
        if a.AA_flak or a.AAA or a["Mobile AAA"] or a["Static AAA"] or a["C-RAM"] then return "aaa" end
        if a.SSM or a.SS_missile then return "missile" end
        if a.EWR or a["SAM SR"] or a["SAM TR"] then return "radar" end
        if a.Tanks then return "tank" end
        if a.MLRS then return "rocket" end
        if a.Artillery then return "artillery" end
        if a.IFV or a.APC or a.ATGM then return "armor" end
        if a.Trucks or a["Unarmed vehicles"] or a["AD Auxillary Equipment"] then return "truck" end
        if a.RailwayCarriage or a.RailwayLocomotive then return "train" end
    end
    return ""
end

local nativeReference = {
    ["Cow"]="P_COW", ["big_smoke"]="P0091000353", ["wp_marker"]="P0091000353",
    [".Ammunition depot"]="P0091000072",
    [".Block"]="P0091000073",
    [".Block on road"]="P0091000073",
    [".Bunker"]="P0091000075",
    [".Command Center"]="P0091000071",
    [".Pill-box"]="P0091000075",
    ["1L13 EWR"]="P0091000036",
    ["2B11 mortar"]="P0091000006",
    ["2S6 Tunguska"]="SAM_SPAAA_RAD_APC",
    ["345 Excavator"]="P0091000076",
    ["463_Pallet"]="P0091000352",
    ["55G6 EWR"]="P0091000036",
    ["5p73 s-125 ln"]="P0091000082",
    ["A-10A"]="P0091000025",
    ["A-10C"]="P0091000025",
    ["A-10C_2"]="P0091000025",
    ["A-20G"]="P0091000027",
    ["A-50"]="P0091000056",
    ["A6E"]="P0091000025",
    ["AA8"]="P0091000212",
    ["AAV7"]="P0091000004",
    ["AH-1W"]="P0091000021",
    ["AH-64A"]="P0091000021",
    ["AH-64D"]="P0091000021",
    ["AH-64D_BLK_II"]="P0091000021",
    ["AJS37"]="P0091000025",
    ["ALBATROS"]="P0091000070",
    ["AM32a-60_01"]="P0091000076",
    ["AM32a-60_02"]="P0091000076",
    ["APFC fuel"]="P0091000076",
    ["AS32-31A"]="P0091000076",
    ["AS32-32A"]="P0091000076",
    ["AS32-36A"]="P0091000076",
    ["AS32-p25"]="P0091000076",
    ["ATMZ-5"]="P0091000212",
    ["ATZ-10"]="P0091000212",
    ["ATZ-5"]="P0091000212",
    ["ATZ-60_Maz"]="P0091000212",
    ["ATZ-60_TANK"]="P0091000212",
    ["AV8BNA"]="P0091000025",
    ["Airshow_Cone"]="P0091000076",
    ["Airshow_Crowd"]="P0091000076",
    ["Allies_Director"]="P0091000015",
    ["An-26B"]="P0091000029",
    ["An-30M"]="P0091000026",
    ["B-17G"]="P0091000027",
    ["B-1B"]="P0091000027",
    ["B-52H"]="P0091000027",
    ["B600"]="P0091000076",
    ["B600_drivable"]="P0091000005",
    ["BDK-775"]="P0091000070",
    ["BMD-1"]="P0091000002",
    ["BMP-1"]="P0091000002",
    ["BMP-2"]="P0091000002",
    ["BMP-3"]="P0091000002",
    ["BRDM-2"]="P0091000003",
    ["BRDM-2_malyutka"]="P0091000204",
    ["BTR-60"]="P0091000004",
    ["BTR-70"]="P0091000004",
    ["BTR-80"]="P0091000004",
    ["BTR-82A"]="P0091000004",
    ["BTR_D"]="P0091000203",
    ["Barracks 1"]="P0091000076",
    ["Barracks 2"]="P0091000076",
    ["Barrier A"]="P0091000076",
    ["Barrier B"]="P0091000076",
    ["Barrier C"]="P0091000076",
    ["Barrier D"]="P0091000076",
    ["Bedford_MWD"]="P0091000212",
    ["Beer Bomb"]="P0091000076",
    ["Belgian gate"]="P0091000076",
    ["Bf-109K-4"]="P0091000024",
    ["Black_Tyre_RF"]="P_small_marker_object",
    ["Black_Tyre_WF"]="P_small_marker_object",
    ["Blitz_36-6700A"]="P0091000212",
    ["Boiler-house A"]="P0091000076",
    ["BoomBarrier_closed"]="P0091000076",
    ["BoomBarrier_open"]="P0091000076",
    ["Boxcartrinity"]="P0091000212",
    ["Building01_PBR"]="P0091000076",
    ["Building02_PBR"]="P0091000076",
    ["Building03_PBR"]="P0091000076",
    ["Building04_PBR"]="P0091000076",
    ["Building05_PBR"]="P0091000076",
    ["Building06_PBR"]="P0091000076",
    ["Building07_PBR"]="P0091000076",
    ["Building08_PBR"]="P0091000076",
    ["Bullseye"]="P0091000347",
    ["Bunker"]="P0091000075",
    ["C-101CC"]="P0091000024",
    ["C-101EB"]="P0091000024",
    ["C-130"]="P0091000029",
    ["C-130J-30"]="P0091000029",
    ["C-17A"]="P0091000029",
    ["C-47"]="P0091000029",
    ["CCKW_353"]="P0091000212",
    ["CH-47D"]="P0091000020",
    ["CH-47Fbl1"]="P0091000020",
    ["CH-53E"]="P0091000020",
    ["CHAP_9K720_Cluster"]="P0091000208",
    ["CHAP_9K720_HE"]="P0091000208",
    ["CHAP_Atlet"]="P0091000004",
    ["CHAP_BMD2"]="P0091000002",
    ["CHAP_BMP3_ERA"]="P0091000002",
    ["CHAP_BMPT"]="P0091000002",
    ["CHAP_FV101"]="P0091000001",
    ["CHAP_FV107"]="P0091000002",
    ["CHAP_HX77"]="P0091000212",
    ["CHAP_HX81_Tractor"]="P0091000212",
    ["CHAP_IRISTSLM_CP"]="P0091000046",
    ["CHAP_IRISTSLM_LN"]="P0091000079",
    ["CHAP_IRISTSLM_STR"]="P0091000083",
    ["CHAP_M1083"]="P0091000212",
    ["CHAP_M1130"]="P0091000004",
    ["CHAP_M1296"]="P0091000002",
    ["CHAP_M142_ATACMS_M39A1"]="P0091000208",
    ["CHAP_M142_ATACMS_M48"]="P0091000208",
    ["CHAP_M142_GMLRS_M30"]="P0091000208",
    ["CHAP_M142_GMLRS_M31"]="P0091000208",
    ["CHAP_MATV"]="P0091000004",
    ["CHAP_PGZ09"]="P0091000017",
    ["CHAP_PantsirS1"]="P0091000014",
    ["CHAP_Project22160"]="P0091000069",
    ["CHAP_Project22160_TorM2KM"]="P0091000069",
    ["CHAP_SLT50_Tractor"]="P0091000212",
    ["CHAP_SLT50_Trailer"]="P0091000212",
    ["CHAP_T64BV"]="P0091000001",
    ["CHAP_T84OplotM"]="P0091000001",
    ["CHAP_T90M"]="P0091000001",
    ["CHAP_TOS1A"]="P0091000208",
    ["CHAP_TigerUHT"]="P0091000021",
    ["CHAP_Titan"]="P0091000004",
    ["CHAP_TorM2"]="P0091000087",
    ["CHAP_Ural4320_ZU232"]="P0091000205",
    ["CHAP_UralTyphoon"]="P0091000212",
    ["CHAP_ZIL131"]="P0091000212",
    ["CHAP_ZIL131_Kung"]="P0091000005",
    ["CHAP_ZTQ15"]="P0091000001",
    ["CVN_71"]="P0091000065",
    ["CVN_72"]="P0091000065",
    ["CVN_73"]="P0091000065",
    ["CVN_75"]="P0091000065",
    ["CV_1143_5"]="P0091000065",
    ["CV_59_H60"]="P0091000079",
    ["CV_59_Large_Forklift"]="P0091000079",
    ["CV_59_MD3"]="P0091000079",
    ["CV_59_NS60"]="P0091000079",
    ["Cafe"]="P0091000076",
    ["Camouflage01"]="P0091000076",
    ["Camouflage02"]="P0091000076",
    ["Camouflage03"]="P0091000076",
    ["Camouflage04"]="P0091000076",
    ["Camouflage05"]="P0091000076",
    ["Camouflage06"]="P0091000076",
    ["Camouflage07"]="P0091000076",
    ["Cargo01"]="P0091000076",
    ["Cargo02"]="P0091000076",
    ["Cargo03"]="P0091000076",
    ["Cargo04"]="P0091000076",
    ["Cargo05"]="P0091000076",
    ["Cargo06"]="P0091000076",
    ["Carrier Airboss"]="P0091000201",
    ["Carrier LSO Personell"]="P0091000201",
    ["Carrier LSO Personell 1"]="P0091000201",
    ["Carrier LSO Personell 2"]="P0091000201",
    ["Carrier LSO Personell 3"]="P0091000201",
    ["Carrier LSO Personell 4"]="P0091000201",
    ["Carrier LSO Personell 5"]="P0091000201",
    ["Carrier Seaman"]="P0091000201",
    ["CastleClass_01"]="P0091000070",
    ["Centaur_IV"]="P0091000001",
    ["Challenger2"]="P0091000001",
    ["Chemical tank A"]="P0091000076",
    ["Chieftain_mk3"]="P0091000001",
    ["Christen Eagle II"]="P0091000025",
    ["Churchill_VII"]="P0091000001",
    ["Coach a passenger"]="P0091000212",
    ["Coach a platform"]="P0091000212",
    ["Coach a tank blue"]="P0091000212",
    ["Coach a tank yellow"]="P0091000212",
    ["Coach cargo"]="P0091000212",
    ["Coach cargo open"]="P0091000212",
    ["Cobra"]="P0091000004",
    ["Comms tower M"]="P0091000076",
    ["Concertina wire"]="P0091000076",
    ["Cone01"]="P0091000076",
    ["Cone02"]="P0091000076",
    ["Container brown"]="P0091000076",
    ["Container red 1"]="P0091000076",
    ["Container red 2"]="P0091000076",
    ["Container red 3"]="P0091000076",
    ["Container white"]="P0091000076",
    ["Container_10ft"]="P0091000076",
    ["Container_generator"]="P0091000076",
    ["Container_office"]="P0091000076",
    ["Container_watchtower"]="P0091000076",
    ["Container_watchtower_lights"]="P0091000076",
    ["Cromwell_IV"]="P0091000001",
    ["Czech hedgehogs 1"]="P0091000076",
    ["Czech hedgehogs 2"]="P0091000076",
    ["DRG_Class_86"]="P91000108",
    ["DR_50Ton_Flat_Wagon"]="P0091000212",
    ["Daimler_AC"]="P0091000004",
    ["Dog Ear radar"]="P0091000046",
    ["Dragonteeth 1"]="P0091000076",
    ["Dragonteeth 2"]="P0091000076",
    ["Dragonteeth 3"]="P0091000076",
    ["Dragonteeth 4"]="P0091000076",
    ["Dragonteeth 5"]="P0091000076",
    ["Drop Zone Marker A"]="P0091000076",
    ["Drop Zone Marker B"]="P0091000076",
    ["Drop Zone Marker C"]="P0091000076",
    ["Drop Zone Marker D"]="P0091000076",
    ["Drop Zone Marker E"]="P0091000076",
    ["Dry-cargo ship-1"]="P0000000634",
    ["Dry-cargo ship-2"]="P0000000634",
    ["E-2C"]="P0091000056",
    ["E-3A"]="P0091000056",
    ["ELNYA"]="P0000000634",
    ["ES44AH"]="P91000108",
    ["Electric locomotive"]="P91000108",
    ["Electric power box"]="P0091000076",
    ["Elefant_SdKfz_184"]="P0091000001",
    ["ElevatedPlatform_down"]="P0091000076",
    ["ElevatedPlatform_up"]="P0091000076",
    ["Essex"]="P0091000065",
    ["F-100D"]="P0091000024",
    ["F-117A"]="P0091000027",
    ["F-14A"]="P0091000024",
    ["F-14A-135-GR"]="P0091000024",
    ["F-14A-135-GR-Early"]="P0091000024",
    ["F-14A-95-GR"]="P0091000024",
    ["F-14B"]="P0091000024",
    ["F-14BU"]="P0091000024",
    ["F-15C"]="P0091000024",
    ["F-15E"]="P0091000024",
    ["F-15ESE"]="P0091000024",
    ["F-16A"]="P0091000024",
    ["F-16A MLU"]="P0091000024",
    ["F-16C bl.50"]="P0091000024",
    ["F-16C bl.52d"]="P0091000024",
    ["F-16C_50"]="P0091000024",
    ["F-4E"]="P0091000024",
    ["F-4E-45MC"]="P0091000024",
    ["F-5E"]="P0091000024",
    ["F-5E-3"]="P0091000024",
    ["F-5E-3_FC"]="P0091000024",
    ["F-86F Sabre"]="P0091000024",
    ["F-86F_FC"]="P0091000024",
    ["F/A-18A"]="P0091000024",
    ["F/A-18C"]="P0091000024",
    ["F4U-1D"]="P0091000024",
    ["F4U-1D_CW"]="P0091000024",
    ["FA-18C_hornet"]="P0091000024",
    ["FARP"]="P0091000022",
    ["FARP Ammo Dump Coating"]="P0091000072",
    ["FARP CP Blindage"]="P0091000075",
    ["FARP Fuel Depot"]="P0091000207",
    ["FARP Tent"]="P0091000076",
    ["FARP_SINGLE_01"]="P0091000022",
    ["FPS-117"]="P0091000036",
    ["FPS-117 Dome"]="P0091000036",
    ["FPS-117 ECS"]="P0091000046",
    ["FW-190A8"]="P0091000024",
    ["FW-190D9"]="P0091000024",
    ["Falcon_Gyrocopter"]="P0091000023",
    ["Farm A"]="P0091000076",
    ["Farm B"]="P0091000076",
    ["FarpHide_Dmed"]="P0091000076",
    ["FarpHide_Dsmall"]="P0091000076",
    ["FarpHide_Med"]="P0091000076",
    ["FarpHide_small"]="P0091000076",
    ["Fire Control Bunker"]="P0091000076",
    ["FireExtinguisher01"]="P0091000076",
    ["FireExtinguisher02"]="P0091000076",
    ["FireExtinguisher03"]="P0091000076",
    ["FlagPole"]="P0091000076",
    ["Flakscheinwerfer_37"]="P0091000004",
    ["Forrestal"]="P0091000065",
    ["Freya_Shelter_Brick"]="P0091000076",
    ["Freya_Shelter_Concrete"]="P0091000076",
    ["FuMG-401"]="P0091000036",
    ["FuSe-65"]="P0091000036",
    ["Fuel tank"]="P0091000076",
    ["GAZ-3307"]="P0091000211",
    ["GAZ-3308"]="P0091000211",
    ["GAZ-66"]="P0091000005",
    ["GCI_station_MiG29"]="P0091000036",
    ["GD-20"]="P0091000005",
    ["GPS_Spoofer_Blue"]="P0091000036",
    ["GPS_Spoofer_Red"]="P0091000036",
    ["Garage A"]="P0091000076",
    ["Garage B"]="P0091000076",
    ["Garage small A"]="P0091000076",
    ["Garage small B"]="P0091000076",
    ["Gas platform"]="P0091000076",
    ["GeneratorF"]="P0091000076",
    ["Gepard"]="P0091000017",
    ["German_covered_wagon_G10"]="P0091000212",
    ["German_tank_wagon"]="P0091000212",
    ["Grad-URAL"]="P0091000208",
    ["Grad_FDDM"]="P0091000050",
    ["GrassAirfield"]="P_AirdromeGrass",
    ["H-6J"]="P0091000027",
    ["HEMTT TFFT"]="P0091000212",
    ["HEMTT_C-RAM_Phalanx"]="SPAAA_RAD_Truck",
    ["HESCO_generator"]="P0091000076",
    ["HESCO_post_1"]="P0091000076",
    ["HESCO_wallperimeter_1"]="P0091000076",
    ["HESCO_wallperimeter_2"]="P0091000076",
    ["HESCO_wallperimeter_3"]="P0091000076",
    ["HESCO_wallperimeter_4"]="P0091000076",
    ["HESCO_wallperimeter_5"]="P0091000076",
    ["HESCO_watchtower_1"]="P0091000076",
    ["HESCO_watchtower_2"]="P0091000076",
    ["HESCO_watchtower_3"]="P0091000076",
    ["HL_B8M1"]="P0091000208",
    ["HL_DSHK"]="P0091000004",
    ["HL_KORD"]="P0091000004",
    ["HL_ZU-23"]="P0091000205",
    ["HQ-7_LN_P"]="P0091000086",
    ["HQ-7_LN_SP"]="P0091000086",
    ["HQ-7_STR_SP"]="P0091000083",
    ["HandyWind"]="P0000000634",
    ["Hangar A"]="P0091000076",
    ["Hangar B"]="P0091000076",
    ["HarborTug"]="P0091000039",
    ["Hawk"]="P0091000025",
    ["Hawk cwar"]="P0091000083",
    ["Hawk ln"]="P0091000082",
    ["Hawk pcp"]="P0091000046",
    ["Hawk sr"]="P0091000083",
    ["Hawk tr"]="P0091000083",
    ["Haystack 1"]="P0091000076",
    ["Haystack 2"]="P0091000076",
    ["Haystack 3"]="P0091000076",
    ["Haystack 4"]="P0091000076",
    ["Hemmkurvenhindernis"]="P0091000076",
    ["Higgins_boat"]="P0091000039",
    ["Horch_901_typ_40_kfz_21"]="P0091000212",
    ["Hummer"]="P0091000005",
    ["I-16"]="P0091000024",
    ["IKARUS Bus"]="P0091000211",
    ["IL-76MD"]="P0091000029",
    ["IL-78M"]="P0091000064",
    ["IMPROVED_KILO"]="P0091000038",
    ["Igla manpad INS"]="P0091000202",
    ["Infantry AK"]="P0091000201",
    ["Infantry AK Ins"]="P0091000201",
    ["Infantry AK ver2"]="P0091000201",
    ["Infantry AK ver3"]="P0091000201",
    ["Invisible FARP"]="P0091000022",
    ["J-11A"]="P0091000024",
    ["JF-17"]="P0091000024",
    ["JTAC"]="P0091000003",
    ["JagdPz_IV"]="P0091000001",
    ["Jagdpanther_G1"]="P0091000001",
    ["Jerrycan"]="P0091000076",
    ["Ju-88A4"]="P0091000027",
    ["KAMAZ Truck"]="P0091000005",
    ["KC-135"]="P0091000064",
    ["KC130"]="P0091000064",
    ["KC135MPRS"]="P0091000064",
    ["KDO_Mod40"]="P0091000015",
    ["KILO"]="P0091000038",
    ["KJ-2000"]="P0091000056",
    ["KS-19"]="P0091000015",
    ["KUZNECOW"]="P0091000065",
    ["Ka-27"]="P0091000062",
    ["Ka-50"]="P0091000021",
    ["Ka-50_3"]="P0091000021",
    ["KrAZ6322"]="P0091000005",
    ["Kub 1S91 str"]="P0091000083",
    ["Kub 2P25 ln"]="P0091000080",
    ["Kubelwagen_82"]="P0091000212",
    ["L-39C"]="P0091000025",
    ["L-39ZA"]="P0091000025",
    ["L118_Unit"]="P0091000006",
    ["LARC-V"]="P0091000004",
    ["LAV-25"]="P0091000002",
    ["LAZ Bus"]="P0091000211",
    ["LHA_Tarawa"]="P0091000067",
    ["LHD_LHA"]="P0091000076",
    ["LST_Mk2"]="P0091000069",
    ["La-7"]="P0091000024",
    ["La_Combattante_II"]="P0091000070",
    ["Ladder"]="P0091000076",
    ["Land_Rover_101_FC"]="P0091000212",
    ["Land_Rover_109_S3"]="P0091000212",
    ["Landmine"]="P0091000218",
    ["LeFH_18-40-105"]="Field_Artillery",
    ["Leclerc"]="P0091000001",
    ["Leopard-2"]="P0091000001",
    ["Leopard-2A5"]="P0091000001",
    ["Leopard1A3"]="P0091000001",
    ["LiAZ Bus"]="P0091000211",
    ["Locomotive"]="P91000108",
    ["Log posts 1"]="P0091000076",
    ["Log posts 2"]="P0091000076",
    ["Log posts 3"]="P0091000076",
    ["Log ramps 1"]="P0091000076",
    ["Log ramps 2"]="P0091000076",
    ["Log ramps 3"]="P0091000076",
    ["M 818"]="P0091000005",
    ["M-1 Abrams"]="P0091000001",
    ["M-109"]="P0091000006",
    ["M-113"]="P0091000004",
    ["M-2 Bradley"]="P0091000002",
    ["M-2000C"]="P0091000024",
    ["M-60"]="P0091000001",
    ["M1043 HMMWV Armament"]="P0091000002",
    ["M1045 HMMWV TOW"]="P0091000204",
    ["M1097 Avenger"]="P0091000213",
    ["M10_GMC"]="P0091000001",
    ["M1126 Stryker ICV"]="P0091000004",
    ["M1128 Stryker MGS"]="P0091000001",
    ["M1134 Stryker ATGM"]="P0091000204",
    ["M12_GMC"]="P0091000001",
    ["M1A2C_SEP_V3"]="P0091000001",
    ["M1_37mm"]="P0091000015",
    ["M2A1-105"]="Field_Artillery",
    ["M2A1_halftrack"]="P0091000004",
    ["M30_CC"]="P0091000004",
    ["M32-10C_01"]="P0091000076",
    ["M32-10C_02"]="P0091000076",
    ["M32-10C_03"]="P0091000076",
    ["M32-10C_04"]="P0091000076",
    ["M45_Quadmount"]="P0091000015",
    ["M48 Chaparral"]="P0091000215",
    ["M4A4_Sherman_FF"]="P0091000001",
    ["M4_Sherman"]="P0091000001",
    ["M4_Tractor"]="P0091000004",
    ["M6 Linebacker"]="P0091000214",
    ["M8_Greyhound"]="P0091000004",
    ["M92_10Ft_Container"]="P0091000352",
    ["M92_Ammo_Pallet"]="P0091000352",
    ["M92_Concrete_Barrier_Cargo"]="P0091000352",
    ["M92_MRE_Pallet"]="P0091000352",
    ["M978 HEMTT Tanker"]="P0091000212",
    ["MAZ-6303"]="P0091000211",
    ["MB-339A"]="P0091000025",
    ["MB-339APAN"]="P0091000025",
    ["MCV-80"]="P0091000002",
    ["MJ-1_01"]="P0091000076",
    ["MJ-1_02"]="P0091000076",
    ["MJ-1_drivable"]="P0091000005",
    ["MLRS"]="P0091000208",
    ["MLRS FDDM"]="P0091000002",
    ["MOLNIYA"]="P0091000070",
    ["MOSCOW"]="P0091000067",
    ["MQ-9 Reaper"]="P0091000023",
    ["MTLB"]="P0091000004",
    ["Marder"]="P0091000002",
    ["Maschinensatz_33"]="P0091000004",
    ["MaxxPro_MRAP"]="P0091000002",
    ["Merkava_Mk4"]="P0091000001",
    ["Mi-24P"]="P0091000021",
    ["Mi-24V"]="P0091000021",
    ["Mi-26"]="P0091000020",
    ["Mi-28N"]="P0091000021",
    ["Mi-8MT"]="P0091000020",
    ["MiG-15bis"]="P0091000024",
    ["MiG-15bis_FC"]="P0091000024",
    ["MiG-19P"]="P0091000024",
    ["MiG-21Bis"]="P0091000024",
    ["MiG-23MLD"]="P0091000024",
    ["MiG-25PD"]="P0091000024",
    ["MiG-25RBT"]="P0091000026",
    ["MiG-27K"]="P0091000025",
    ["MiG-29 Fulcrum"]="P0091000024",
    ["MiG-29A"]="P0091000024",
    ["MiG-29G"]="P0091000024",
    ["MiG-29S"]="P0091000024",
    ["MiG-31"]="P0091000024",
    ["Military staff"]="P0091000076",
    ["Mirage 2000-5"]="P0091000024",
    ["Mirage-F1AD"]="P0091000024",
    ["Mirage-F1AZ"]="P0091000024",
    ["Mirage-F1B"]="P0091000024",
    ["Mirage-F1BD"]="P0091000024",
    ["Mirage-F1BE"]="P0091000024",
    ["Mirage-F1BQ"]="P0091000024",
    ["Mirage-F1C"]="P0091000024",
    ["Mirage-F1C-200"]="P0091000024",
    ["Mirage-F1CE"]="P0091000024",
    ["Mirage-F1CG"]="P0091000024",
    ["Mirage-F1CH"]="P0091000024",
    ["Mirage-F1CJ"]="P0091000024",
    ["Mirage-F1CK"]="P0091000024",
    ["Mirage-F1CR"]="P0091000024",
    ["Mirage-F1CT"]="P0091000024",
    ["Mirage-F1CZ"]="P0091000024",
    ["Mirage-F1DDA"]="P0091000024",
    ["Mirage-F1ED"]="P0091000024",
    ["Mirage-F1EDA"]="P0091000024",
    ["Mirage-F1EE"]="P0091000024",
    ["Mirage-F1EH"]="P0091000024",
    ["Mirage-F1EQ"]="P0091000024",
    ["Mirage-F1JA"]="P0091000024",
    ["Mirage-F1M-CE"]="P0091000024",
    ["Mirage-F1M-EE"]="P0091000024",
    ["MosquitoFBMkVI"]="P0091000025",
    ["NASAMS_Command_Post"]="P0091000046",
    ["NASAMS_LN_B"]="P0091000082",
    ["NASAMS_LN_C"]="P0091000082",
    ["NASAMS_Radar_MPQ64F1"]="P0091000083",
    ["NEUSTRASH"]="P0091000069",
    ["NF-2_LightOff01"]="P0091000076",
    ["NF-2_LightOff02"]="P0091000076",
    ["NF-2_LightOn"]="P0091000076",
    ["Nodding_Donkey_Pump"]="P0091000076",
    ["OH-58D"]="P0091000096",
    ["OH58D"]="P0091000096",
    ["Oil Barrel"]="P0091000076",
    ["Oil derrick"]="P0091000076",
    ["Oil platform"]="P0091000076",
    ["Oil rig"]="P0091000076",
    ["Orca"]="P0091000076",
    ["Osa 9A33 ln"]="P0091000084",
    ["P-47D-30"]="P0091000024",
    ["P-47D-30bl1"]="P0091000024",
    ["P-47D-40"]="P0091000024",
    ["P-51D"]="P0091000024",
    ["P-51D-30-NA"]="P0091000024",
    ["P14_SR"]="P0091000083",
    ["P20_01"]="P0091000076",
    ["P20_drivable"]="P0091000005",
    ["PERRY"]="P0091000069",
    ["PIOTR"]="P0091000066",
    ["PL5EII Loadout"]="P0091000035",
    ["PL8 Loadout"]="P0091000035",
    ["PLZ05"]="P0091000006",
    ["PT_76"]="P0091000002",
    ["Pak40"]="Field_Artillery",
    ["Paratrooper AKS-74"]="P0091000201",
    ["Paratrooper RPG-16"]="P0091000201",
    ["Patriot AMG"]="P0091000046",
    ["Patriot ECS"]="P0091000046",
    ["Patriot EPP"]="P0091000046",
    ["Patriot cp"]="P0091000046",
    ["Patriot ln"]="P0091000079",
    ["Patriot str"]="P0091000083",
    ["Pile of Woods"]="P0091000076",
    ["Predator GCS"]="P0091000036",
    ["Predator TrojanSpirit"]="P0091000045",
    ["Pump station"]="P0091000076",
    ["Pz_IV_H"]="P0091000001",
    ["Pz_V_Panther_G"]="P0091000001",
    ["QF-4E"]="P0091000023",
    ["QF_37_AA"]="P0091000015",
    ["RD_75"]="P0091000083",
    ["REZKY"]="P0091000069",
    ["RLS_19J6"]="P0091000083",
    ["RPC_5N62V"]="P0091000083",
    ["RQ-1A Predator"]="P0091000023",
    ["Railway crossing A"]="P0091000076",
    ["Railway crossing B"]="P0091000076",
    ["Railway station"]="P0091000076",
    ["Repair workshop"]="P0091000076",
    ["Restaurant 1"]="P0091000076",
    ["Revetment_x4"]="P0091000076",
    ["Revetment_x8"]="P0091000076",
    ["Roland ADS"]="P0091000086",
    ["Roland Radar"]="P0091000083",
    ["S-200_Launcher"]="P0091000082",
    ["S-300PS 40B6M tr"]="P0091000083",
    ["S-300PS 40B6MD sr"]="P0091000083",
    ["S-300PS 40B6MD sr_19J6"]="P0091000083",
    ["S-300PS 54K6 cp"]="P0091000046",
    ["S-300PS 5H63C 30H6_tr"]="P0091000083",
    ["S-300PS 5P85C ln"]="P0091000079",
    ["S-300PS 5P85D ln"]="P0091000079",
    ["S-300PS 64H6E sr"]="P0091000083",
    ["S-3B"]="P0091000063",
    ["S-3B Tanker"]="P0091000063",
    ["S-60_Type59_Artillery"]="P0091000015",
    ["SA Ski Ramp"]="P0091000076",
    ["SA-11 Buk CC 9S470M1"]="P0091000046",
    ["SA-11 Buk LN 9A310M1"]="P0091000081",
    ["SA-11 Buk SR 9S18M1"]="P0091000083",
    ["SA-18 Igla comm"]="P0091000201",
    ["SA-18 Igla manpad"]="P0091000202",
    ["SA-18 Igla-S comm"]="P0091000201",
    ["SA-18 Igla-S manpad"]="P0091000202",
    ["SA342L"]="P0091000021",
    ["SA342M"]="P0091000021",
    ["SA342Minigun"]="P0091000021",
    ["SA342Mistral"]="P0091000021",
    ["SAU 2-C9"]="P0091000006",
    ["SAU Akatsia"]="P0091000006",
    ["SAU Gvozdika"]="P0091000006",
    ["SAU Msta"]="P0091000006",
    ["SD10 Loadout"]="P0091000035",
    ["SH-3W"]="P0091000062",
    ["SH-60B"]="P0091000062",
    ["SINGLE_HELIPAD"]="P0091000022",
    ["SKP-11"]="P0091000045",
    ["SK_C_28_naval_gun"]="P0091000076",
    ["SNR_75V"]="P0091000083",
    ["SOM"]="P0091000038",
    ["SON_9"]="P0091000083",
    ["S_75M_Volhov"]="P0091000082",
    ["S_75_ZIL"]="P0091000005",
    ["S_75_Zil_Trailer"]="P0091000212",
    ["Sandbag_01"]="P0091000076",
    ["Sandbag_02"]="P0091000076",
    ["Sandbag_03"]="P0091000076",
    ["Sandbag_04"]="P0091000076",
    ["Sandbag_05"]="P0091000076",
    ["Sandbag_06"]="P0091000076",
    ["Sandbag_07"]="P0091000076",
    ["Sandbag_08"]="P0091000076",
    ["Sandbag_09"]="P0091000076",
    ["Sandbag_10"]="P0091000076",
    ["Sandbag_11"]="P0091000076",
    ["Sandbag_12"]="P0091000076",
    ["Sandbag_13"]="P0091000076",
    ["Sandbag_15"]="P0091000076",
    ["Sandbag_16"]="P0091000076",
    ["Sandbag_17"]="P0091000076",
    ["Sandbox"]="P0091000075",
    ["Schnellboot_type_S130"]="P0091000039",
    ["Scud_B"]="P0091000208",
    ["Sd_Kfz_2"]="P0091000004",
    ["Sd_Kfz_234_2_Puma"]="P0091000004",
    ["Sd_Kfz_251"]="P0091000004",
    ["Sd_Kfz_7"]="P0091000004",
    ["Seawise_Giant"]="P0000000634",
    ["Shelter"]="P0091000076",
    ["Shelter B"]="P0091000076",
    ["Shelter01"]="P0091000076",
    ["Shelter02"]="P0091000076",
    ["Ship_Tilde_Supply"]="P0000000634",
    ["Shop"]="P0091000076",
    ["Siegfried Line"]="P0091000076",
    ["Silkworm_SR"]="P0091000083",
    ["Ski Ramp"]="P0091000076",
    ["Small house 1A"]="P0091000076",
    ["Small house 1A area"]="P0091000076",
    ["Small house 1B"]="P0091000076",
    ["Small house 1B area"]="P0091000076",
    ["Small house 1C area"]="P0091000076",
    ["Small house 2C"]="P0091000076",
    ["Small werehouse 1"]="P0091000076",
    ["Small werehouse 2"]="P0091000076",
    ["Small werehouse 3"]="P0091000076",
    ["Small werehouse 4"]="P0091000076",
    ["Small_LightHouse"]="P0091000076",
    ["Smerch"]="P0091000209",
    ["Smerch_HE"]="P0091000209",
    ["Soldier AK"]="P0091000201",
    ["Soldier M249"]="P0091000201",
    ["Soldier M4"]="P0091000201",
    ["Soldier M4 GRG"]="P0091000201",
    ["Soldier RPG"]="P0091000201",
    ["Soldier stinger"]="P0091000216",
    ["SpGH_Dana"]="P0091000006",
    ["SpitfireLFMkIX"]="P0091000024",
    ["SpitfireLFMkIXCW"]="P0091000024",
    ["Stanley_LightHouse"]="P0091000076",
    ["Stennis"]="P0091000065",
    ["Stinger comm"]="P0091000201",
    ["Stinger comm dsr"]="P0091000201",
    ["Strela-1 9P31"]="P0091000085",
    ["Strela-10M3"]="P0091000086",
    ["Stug_III"]="P0091000001",
    ["Stug_IV"]="P0091000001",
    ["SturmPzIV"]="P0091000001",
    ["Su-17M4"]="P0091000025",
    ["Su-24M"]="P0091000027",
    ["Su-24MR"]="P0091000026",
    ["Su-25"]="P0091000025",
    ["Su-25T"]="P0091000025",
    ["Su-25TM"]="P0091000025",
    ["Su-27"]="P0091000024",
    ["Su-30"]="P0091000024",
    ["Su-33"]="P0091000024",
    ["Su-34"]="P0091000024",
    ["Subsidiary structure 1"]="P0091000076",
    ["Subsidiary structure 2"]="P0091000076",
    ["Subsidiary structure 3"]="P0091000076",
    ["Subsidiary structure A"]="P0091000076",
    ["Subsidiary structure B"]="P0091000076",
    ["Subsidiary structure C"]="P0091000076",
    ["Subsidiary structure D"]="P0091000076",
    ["Subsidiary structure E"]="P0091000076",
    ["Subsidiary structure F"]="P0091000076",
    ["Subsidiary structure G"]="P0091000076",
    ["Suidae"]="P0091000211",
    ["Supermarket A"]="P0091000076",
    ["T-34-85"]="P0091000001",
    ["T-55"]="P0091000001",
    ["T-72B"]="P0091000001",
    ["T-72B3"]="P0091000001",
    ["T-80B"]="P0091000001",
    ["T-80UD"]="P0091000001",
    ["T-90"]="P0091000001",
    ["T155_Firtina"]="P0091000006",
    ["T62M"]="P0091000001",
    ["TACAN_beacon"]="P0091000076",
    ["TF-51D"]="P0091000026",
    ["TICONDEROG"]="P0091000067",
    ["TPZ"]="P0091000004",
    ["TV tower"]="P0091000076",
    ["TYPE-59"]="P0091000001",
    ["TZ-22_KrAZ"]="P0091000212",
    ["TZ-22_TANK"]="P0091000212",
    ["Tank"]="P0091000207",
    ["Tank 2"]="P0091000207",
    ["Tank 3"]="P0091000207",
    ["Tankcartrinity"]="P0091000212",
    ["Tech combine"]="P0091000076",
    ["Tech hangar A"]="P0091000076",
    ["Tent01"]="P0091000076",
    ["Tent02"]="P0091000076",
    ["Tent03"]="P0091000076",
    ["Tent04"]="P0091000076",
    ["Tent05"]="P0091000076",
    ["Tetrahydra"]="P0091000076",
    ["Tetrarch"]="P0091000004",
    ["Tiger_I"]="P0091000001",
    ["Tiger_II_H"]="P0091000001",
    ["Tigr_233036"]="P0091000005",
    ["Toolbox01"]="P0091000076",
    ["Toolbox02"]="P0091000076",
    ["Tor 9A331"]="P0091000087",
    ["Tornado GR4"]="P0091000027",
    ["Tornado IDS"]="P0091000027",
    ["Tower Crane"]="P0091000076",
    ["Training Gate"]="P0091000076",
    ["Trolley bus"]="P0091000211",
    ["Tu-142"]="P0091000063",
    ["Tu-160"]="P0091000027",
    ["Tu-22M3"]="P0091000027",
    ["Tu-95MS"]="P0091000027",
    ["TugHarlan"]="P0091000076",
    ["TugHarlan_drivable"]="P0091000005",
    ["Twall_x1"]="P0091000076",
    ["Twall_x6"]="P0091000076",
    ["Twall_x6_3mts"]="P0091000076",
    ["Type_021_1"]="P0091000070",
    ["Type_052B"]="P0091000069",
    ["Type_052C"]="P0091000069",
    ["Type_054A"]="P0091000070",
    ["Type_071"]="P0091000067",
    ["Type_093"]="P0091000038",
    ["Type_3_80mm_AA"]="P0091000015",
    ["Type_88_75mm_AA"]="P0091000015",
    ["Type_89_I_Go"]="P0091000001",
    ["Type_94_25mm_AA_Truck"]="P0091000205",
    ["Type_94_Truck"]="P0091000212",
    ["Type_96_25mm_AA"]="P0091000015",
    ["Type_98_Ke_Ni"]="P0091000001",
    ["Type_98_So_Da"]="P0091000004",
    ["UAZ-469"]="P0091000005",
    ["UH-1H"]="P0091000021",
    ["UH-60A"]="P0091000020",
    ["USS_Arleigh_Burke_IIa"]="P0091000067",
    ["USS_Samuel_Chase"]="P0091000069",
    ["Uboat_VIIC"]="P0091000038",
    ["Uragan_BM-27"]="P0091000209",
    ["Ural ATsP-6"]="P0091000212",
    ["Ural-375"]="P0091000005",
    ["Ural-375 PBU"]="P0091000005",
    ["Ural-375 ZU-23"]="P0091000205",
    ["Ural-375 ZU-23 Insurgent"]="P0091000205",
    ["Ural-4320 APA-5D"]="P0091000212",
    ["Ural-4320-31"]="P0091000005",
    ["Ural-4320T"]="P0091000005",
    ["VAB_Mephisto"]="P0091000204",
    ["VAZ Car"]="P0091000211",
    ["VINSON"]="P0091000065",
    ["Vulcan"]="P0091000217",
    ["WC"]="P0091000076",
    ["Warehouse"]="P0091000072",
    ["Watchtower"]="P0091000076",
    ["Water tower A"]="P0091000076",
    ["Wellcarnsc"]="P0091000212",
    ["Wespe124"]="P0091000006",
    ["Willys_MB"]="P0091000212",
    ["WindTurbine"]="P0091000076",
    ["WindTurbine_11"]="P0091000076",
    ["Windsock"]="P_small_marker_object",
    ["WingLoong-I"]="P0091000023",
    ["Workshop A"]="P0091000076",
    ["Yak-40"]="P0091000029",
    ["Yak-52"]="P0091000026",
    ["ZBD04A"]="P0091000002",
    ["ZEL"]="ZEL",
    ["ZIL-131 KUNG"]="P0091000005",
    ["ZIL-135"]="P0091000005",
    ["ZIL-4331"]="P0091000005",
    ["ZSU-23-4 Shilka"]="P0091000017",
    ["ZSU_57_2"]="SPAAA_NoRAD_Tank",
    ["ZTZ96B"]="P0091000001",
    ["ZU-23 Closed Insurgent"]="P0091000015",
    ["ZU-23 Emplacement"]="P0091000015",
    ["ZU-23 Emplacement Closed"]="P0091000015",
    ["ZU-23 Insurgent"]="P0091000015",
    ["ZWEZDNY"]="P0000000634",
    ["Zell"]="ZEL",
    ["ZiL-131 APA-80"]="P0091000212",
    ["af_hq"]="P0091000076",
    ["ammo_cargo"]="P0091000352",
    ["anticyclone"]="P0091000350",
    ["ara_vdm"]="P0091000065",
    ["atconveyor"]="P0091000065",
    ["barrels_cargo"]="P0091000352",
    ["billboard_motorized"]="P0091000076",
    ["bofors40"]="P0091000015",
    ["cds_barrels"]="P0091000352",
    ["cds_crate"]="P0091000352",
    ["container_20ft"]="P0091000076",
    ["container_40ft"]="P0091000076",
    ["container_cargo"]="P0091000352",
    ["cyclone"]="P0091000349",
    ["f_bar_cargo"]="P0091000352",
    ["fire_control"]="P0091000075",
    ["flak18"]="P0091000015",
    ["flak30"]="P0091000015",
    ["flak36"]="P0091000015",
    ["flak37"]="P0091000015",
    ["flak38"]="P0091000015",
    ["flak41"]="P0091000015",
    ["fueltank_cargo"]="P0091000352",
    ["gaz-66_civil"]="P0091000005",
    ["gbu_43b_airdrop"]="P0091000352",
    ["generator_5i57"]="P0091000004",
    ["hms_invincible"]="P0091000065",
    ["house1arm"]="P0091000076",
    ["house2arm"]="P0091000076",
    ["houseA_arm"]="P0091000076",
    ["hy_launcher"]="P0091000079",
    ["ip_tower"]="P0091000076",
    ["iso_container"]="P0091000352",
    ["iso_container_small"]="P0091000352",
    ["kamaz_tent_civil"]="P0091000005",
    ["l118"]="P0091000352",
    ["leander-gun-achilles"]="P0091000070",
    ["leander-gun-andromeda"]="P0091000070",
    ["leander-gun-ariadne"]="P0091000070",
    ["leander-gun-condell"]="P0091000070",
    ["leander-gun-lynch"]="P0091000070",
    ["leopard-2A4"]="P0091000001",
    ["leopard-2A4_trs"]="P0091000001",
    ["m117_cargo"]="P0091000352",
    ["m1_vla"]="P91000109",
    ["offshore WindTurbine"]="P0091000076",
    ["offshore WindTurbine2"]="P0091000076",
    ["oiltank_cargo"]="P0091000352",
    ["outpost"]="P0091000076",
    ["outpost_road"]="P0091000076",
    ["outpost_road_l"]="P0091000076",
    ["outpost_road_r"]="P0091000076",
    ["p-19 s-125 sr"]="P0091000083",
    ["pipes_big_cargo"]="P0091000352",
    ["pipes_small_cargo"]="P0091000352",
    ["prmg_gp_beacon"]="P0091000005",
    ["prmg_loc_beacon"]="P0091000005",
    ["r11_volvo"]="P0091000076",
    ["r11_volvo_drivable"]="P0091000212",
    ["rapier_fsa_blindfire_radar"]="P0091000083",
    ["rapier_fsa_launcher"]="P0091000082",
    ["rapier_fsa_optical_tracker_unit"]="P0091000082",
    ["rsbn_beacon"]="P0091000005",
    ["santafe"]="P0091000038",
    ["snr s-125 tr"]="P0091000083",
    ["soldier_mauser98"]="P0091000201",
    ["soldier_wwii_br_01"]="P0091000201",
    ["soldier_wwii_us"]="P0091000201",
    ["speedboat"]="P0091000039",
    ["tacr2a"]="P0091000005",
    ["tetrapod_cargo"]="P0091000352",
    ["trunks_long_cargo"]="P0091000352",
    ["trunks_small_cargo"]="P0091000352",
    ["tt_B8M1"]="P0091000208",
    ["tt_DSHK"]="P0091000004",
    ["tt_KORD"]="P0091000004",
    ["tt_ZU-23"]="P0091000205",
    ["uh1h_cargo"]="P0091000352",
    ["ural_4230_civil_b"]="P0091000005",
    ["ural_4230_civil_t"]="P0091000005",
    ["ural_atz5_civil"]="P0091000212",
    ["us carrier shooter"]="P0091000201",
    ["us carrier tech"]="P0091000201",
    ["v1_launcher"]="P0091000079",
    ["warning_board_a"]="P0091000035",
    ["warning_board_b"]="P0091000035",
    ["zil-131_civil"]="P0091000005",
}
local nativeCargoTypes = {
    ["463_Pallet"]=true,
    ["M92_10Ft_Container"]=true,
    ["M92_Ammo_Pallet"]=true,
    ["M92_Concrete_Barrier_Cargo"]=true,
    ["M92_MRE_Pallet"]=true,
    ["ammo_cargo"]=true,
    ["barrels_cargo"]=true,
    ["cds_barrels"]=true,
    ["cds_crate"]=true,
    ["container_cargo"]=true,
    ["f_bar_cargo"]=true,
    ["fueltank_cargo"]=true,
    ["gbu_43b_airdrop"]=true,
    ["iso_container"]=true,
    ["iso_container_small"]=true,
    ["l118"]=true,
    ["m117_cargo"]=true,
    ["oiltank_cargo"]=true,
    ["pipes_big_cargo"]=true,
    ["pipes_small_cargo"]=true,
    ["tetrapod_cargo"]=true,
    ["trunks_long_cargo"]=true,
    ["trunks_small_cargo"]=true,
    ["uh1h_cargo"]=true,
}
local nativeState = _G.__DCSMapNativeIcons
if not nativeState or nativeState.theatre ~= theatre then
    nativeState = {theatre=theatre, byType={}, database={}}
    for _, database in ipairs({_G.db or {}, _G.__DCSMapRuntimeDB or {}}) do
        for _, group in pairs(type(database)=="table" and database.Units or {}) do
          if type(group)=="table" then
            for _, collection in pairs(group) do
                if type(collection) == "table" then
                    for _, definition in pairs(collection) do
                        if type(definition) == "table" and type(definition.type) == "string" and type(definition.mapclasskey) == "string" then
                            nativeState.database[definition.type] = definition.mapclasskey
                        end
                    end
                end
            end
          end
        end
    end
    for unitType,key in pairs(_G.__DCSMapRuntimeNativeKeys or {}) do nativeState.database[unitType]=key end
    nativeState.missionTypes = {}
    for _, side in pairs(env and env.mission and env.mission.coalition or {}) do
        for _, country in pairs(type(side)=="table" and side.country or {}) do
            for _, category in ipairs({"plane","helicopter","vehicle","ship","train","static"}) do
                local section=country[category]
                for _, group in pairs(type(section)=="table" and section.group or {}) do
                    for _, unit in pairs(group.units or {}) do
                        if type(unit.type)=="string" then nativeState.missionTypes[unit.type]=true end
                    end
                end
            end
        end
    end
    _G.__DCSMapNativeIcons = nativeState
end
local function nativeClass(object, subtype, cargo)
    if subtype=="机场" or subtype=="舰载起降点" then return "AirdromeClassNone","airbase-class" end
    if subtype=="直升机坪" then return "P0091000022","airbase-class" end
    local kind = object.getTypeName and object:getTypeName() or subtype or ""
    nativeState.missionTypes[kind]=true
    if nativeState.byType[kind] and nativeState.byType[kind][1]~="" then return unpack(nativeState.byType[kind]) end
    local ok, desc = pcall(object.getDesc, object)
    local key = ok and type(desc)=="table" and desc.mapclasskey
    local source = "descriptor"
    if type(key)~="string" or key=="" then key=nativeState.database[kind]; source="runtime-db" end
    if type(key)~="string" or key=="" then key=nativeReference[kind]; source="reference" end
    if (type(key)~="string" or key=="") and cargo then key="P0091000352";source="cargo-class" end
    if type(key)~="string" or not key:match("^[%w_%-]+$") then key="";source="unresolved" end
    nativeState.byType[kind]={key,source}
    return key,source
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
        -- A destroyed unit can still have a position until DCS removes its object.
        -- Exclude zero-life objects from the current live-unit sample.
        local gotLife, life = pcall(object.getLife, object)
        if gotLife and type(life)=="number" and life<=0 then return end
        local isFlying = kind == "P" or kind == "F" or kind == "H"
        name = (kind == "P" and object:getPlayerName()) or object:getName()
        subtype = object:getTypeName()
        velocity = objectVelocity(object)
        if isFlying then air = object:inAir() end
        local pos = object:getPosition()
        if pos and pos.x then heading = math.deg(math.atan2(pos.x.z, pos.x.x)) end
    end
    local nativeKey, nativeSource = nativeClass(object, subtype)
    return string.format("%s\t%d\t%d\t%.2f\t%.2f\t%s\t%s\t%.1f\t%d\t%.1f",
        kind, id, side or 0, p.x, p.z, enc(name), enc(subtype), p.y or 0, air and 1 or 0, heading or 0) .. positionFields(p, velocity) .. "\t" .. enc(iconRole(kind, object)) .. "\t" .. geoFields(p) .. "\t" .. enc(nativeKey) .. "\t" .. enc(nativeSource)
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
                            .. geoFields({x=p.x-dx,y=p.y or 0,z=p.z-dz}) .. geoFields({x=p.x+dx,y=p.y or 0,z=p.z+dz})
                    end
                end
                local okP, spots = pcall(base.getParking, base, false)
                for _, spot in ipairs(okP and type(spots) == "table" and spots or {}) do
                    local p = spot.vTerminalPos
                    if p and spot.Term_Type ~= 16 then
                        geometry[#geometry + 1] = string.format("K\t%d\t%.2f\t%.2f\t%s\t%s", id,p.x,p.z,
                            enc(spot.Term_Index),enc(spot.Term_Type)) .. geoFields(p)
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

local playerIDs, playerFailed, combatPlayers = {}, false, {}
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
                local player, model = unit:getPlayerName(), unit:getTypeName()
                if type(player) == "string" and player ~= "" and #player <= 512
                        and type(model) == "string" and model ~= "" and #model <= 512 then
                    combatPlayers[id] = {id = id, name = player, model = model, side = side, player = player, seen = now}
                end
            end)
        end
    elseif side ~= 0 then playerFailed = true end
end
if playerFailed then out[#out + 1] = "PLAYERS_UNAVAILABLE" end

local groupsByKind = {{0,"F"},{1,"H"},{2,"G"},{3,"S"},{4,"T"}}
do
    local failed = false
    local seenStatics = {}
    local function appendStatic(object, side, forceCargo)
        pcall(function()
            local p, id = object:getPoint(), tonumber(object:getID())
            if type(p)~="table" or type(p.x)~="number" or type(p.z)~="number" then return end
            local name, unitType = object:getName(), object:getTypeName()
            local alive, life = pcall(object.getLife, object)
            if alive and type(life)=="number" and life<=0 then return end
            if not id or id==0 then
                local hash=0;for index=1,#name do hash=(hash*33+name:byte(index))%2147483647 end
                id=-(hash+1)
            end
            if seenStatics[id] then return end
            local key, source = nativeClass(object)
            local cargo = forceCargo or nativeCargoTypes[unitType] or key=="P0091000351" or key=="P0091000352"
            if not cargo then
                local got, desc=pcall(object.getDesc,object)
                local attrs=got and type(desc)=="table" and desc.attributes
                cargo=type(attrs)=="table" and (attrs.Cargos or attrs.Cargo) or false
            end
            if cargo then key,source=nativeClass(object,nil,true) end
            out[#out+1]=string.format("%s\t%d\t%d\t%.2f\t%.2f\t%s\t%s\t%.1f\t0\t0",cargo and "C" or "O",id,side or 0,p.x,p.z,
                enc(name),enc(unitType),p.y or 0)..positionFields(p).."\t\t"..geoFields(p).."\t"..enc(key).."\t"..enc(source)
            seenStatics[id]=true
        end)
    end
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
                                    appendObject(category[2], unit, side, out, id)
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
        for _, object in ipairs(ok and type(statics)=="table" and statics or {}) do appendStatic(object,side,false) end
    end
    -- Cargo is a distinct DCS object category and may be absent from getStaticObjects.
    -- Query that category once per sample, deduplicating both sources.
    if world.searchObjects and world.VolumeType and Object and Object.Category and Object.Category.CARGO then
        local volume={id=world.VolumeType.SPHERE,params={point={x=0,y=0,z=0},radius=20000000}}
        local ok=pcall(world.searchObjects,Object.Category.CARGO,volume,function(object)
            local got,side=pcall(object.getCoalition,object)
            appendStatic(object,got and side or 0,true)
            return true
        end)
        if not ok then failed=true end
    end
    if failed then out[#out + 1] = "UNITS_UNAVAILABLE" end
end

-- Snapshot from the actual mission sandbox, bridged through user_event.
for id,smoke in pairs(_G.__DCSMapSmokeRows or {}) do
    local p={x=smoke.x,y=smoke.y,z=smoke.z}
    out[#out+1]=string.format("E\t%d\t0\t%.2f\t%.2f\t%s\t%s\t%.1f\t0\t0",
        id,p.x,p.z,enc(smoke.name),smoke.kind,p.y)..positionFields(p).."\t\t"..geoFields(p).."\tP0091000353\tmission-smoke"
end

-- Red and blue main reference points belong to the active mission.
-- Terrain may not exist during onMissionLoadEnd. Only convert the reference
-- points after a normal map object has used the terrain on this sample.
if coordinatesReady and type(coalition.getMainRefPoint) == "function" then
    for side = 1, 2 do
        local ok, point = pcall(coalition.getMainRefPoint, side)
        if ok and type(point) == "table" and type(point.x) == "number" and math.abs(point.x) < 1e9
                and type(point.z) == "number" and math.abs(point.z) < 1e9 then
            local p = {x = point.x, y = 0, z = point.z}
            out[#out + 1] = string.format("B\t%d\t%d\t%.3f\t%.3f\t\t\t0\t0\t0", side, side, p.x, p.z)
                .. positionFields(p) .. "\t\t" .. geoFields(p)
        end
    end
end

-- Keep the creator captured at MARK_ADDED, not whoever last edited the mark.
local authors = _G.__DCSMapMarkAuthors
if not authors then
    authors = {entries={}, pending={}}
    local handler = {}
    local function playerName(initiator, author)
        if type(author) == "string" and author ~= "" then return author end
        local ok, value = pcall(function() return initiator:getPlayerName() end)
        return ok and type(value) == "string" and value or ""
    end
    authors.playerName = playerName
    function handler:onEvent(event)
        if type(event) ~= "table" or type(event.idx) ~= "number" then return end
        local events = world.event or {}
        if events.S_EVENT_MARK_ADDED and event.id == events.S_EVENT_MARK_ADDED then
            authors.entries[event.idx] = playerName(event.initiator, event.author)
            authors.pending[event.idx] = authors.entries[event.idx] == "" or nil
        elseif events.S_EVENT_MARK_REMOVED and event.id == events.S_EVENT_MARK_REMOVED then
            authors.entries[event.idx] = nil
            authors.pending[event.idx] = nil
        elseif events.S_EVENT_MARK_CHANGE and event.id == events.S_EVENT_MARK_CHANGE then
            authors.pending[event.idx] = nil
            -- The creation was missed. Never label an editor as the creator.
            if authors.entries[event.idx] == nil then authors.entries[event.idx] = "" end
        end
    end
    if type(world.addEventHandler) == "function" then world.addEventHandler(handler) end
    authors.handler = handler
    _G.__DCSMapMarkAuthors = authors
end
authors.pending = authors.pending or {}
local activeMarks = {}
local okMarks, marks = pcall(function() return world.getMarkPanels() end)
for _, mark in ipairs(okMarks and type(marks) == "table" and marks or {}) do
    local p = mark.pos
    if p and type(mark.idx) == "number" then
        activeMarks[mark.idx] = true
        if authors.entries[mark.idx] == nil or authors.pending[mark.idx]
                or (authors.entries[mark.idx] == "" and type(mark.author) == "string" and mark.author ~= "") then
            local value = authors.playerName(mark.initiator, mark.author)
            authors.entries[mark.idx] = value
            if value ~= "" then authors.pending[mark.idx] = nil end
        end
        out[#out+1] = string.format("M\t%d\t%d\t%.2f\t%.2f\t%s\t%s\t%.1f\t0\t0", mark.idx,
            tonumber(mark.coalition) or 0,p.x,p.z,enc(mark.text),enc("地图标记"),p.y or 0) .. positionFields(p) .. "\t\t" .. enc(authors.entries[mark.idx]) .. geoFields(p)
    end
end
for id in pairs(authors.entries) do if not activeMarks[id] then authors.entries[id] = nil; authors.pending[id] = nil end end
local function weaponHeading(velocity)
    if velocity and velocity.x * velocity.x + velocity.z * velocity.z > 0.01 then
        return math.deg(math.atan2(velocity.z, velocity.x))
    end
end

-- Weapon lifetimes follow DCS object validity, not a fixed elapsed-time TTL.
-- Simulation time also keeps pause time out of launch/error grace periods.
local function weaponClock()
    local ok, value=pcall(function() return timer.getTime() end)
    return ok and type(value)=="number" and value==value and math.abs(value)<math.huge and value or os.time()
end
local function weaponPoint(weapon)
    local ok, point=pcall(function() return weapon:getPoint() end)
    if not ok or type(point)~="table" then return end
    for _,key in ipairs({"x","y","z"}) do
        local value=point[key]
        if type(value)~="number" or value~=value or math.abs(value)==math.huge then return end
    end
    return {x=point.x,y=point.y,z=point.z}
end
local shots = _G.__DCSMapTelemetryShots
if shots and shots.version~=2 then
    if shots.handler and world.removeEventHandler then pcall(world.removeEventHandler,shots.handler) end
    shots=nil
end
if not shots and world.event and world.event.S_EVENT_SHOT then
    shots = {version=2,rows={},serial=0}
    local handler = {}
    function handler:onEvent(event)
        if event.id ~= world.event.S_EVENT_SHOT or not event.weapon then return end
        pcall(function()
            local weapon=event.weapon
            local point=weaponPoint(weapon)
            local gotSide,side=pcall(function() return event.initiator and event.initiator:getCoalition() end)
            local gotName,name=pcall(function() return weapon:getTypeName() end)
            local stamp=weaponClock()
            shots.serial=shots.serial+1
            -- Never overwrite another weapon that is still in flight.
            shots.rows[shots.serial]={id=shots.serial,unit=weapon,at=stamp,
                launch=point,p=point,lastSeen=point and stamp or nil,
                side=gotSide and tonumber(side) or 0,
                heading=weaponHeading(objectVelocity(weapon)),
                name=gotName and type(name)=="string" and name or "已发射武器"}
        end)
    end
    world.addEventHandler(handler)
    shots.handler=handler
    _G.__DCSMapTelemetryShots=shots
end
if shots then
    local stamp=weaponClock()
    for id,shot in pairs(shots.rows) do
        local gotExists,exists=pcall(function() return shot.unit:isExist() end)
        local gone=gotExists and exists==false
        local point=not gone and weaponPoint(shot.unit) or nil
        local flying=point~=nil
        local position,label,velocity
        if flying then
            shot.p,shot.lastSeen=point,stamp
            velocity=objectVelocity(shot.unit)
            shot.heading=weaponHeading(velocity) or shot.heading
            position,label=point,"在途武器"
        elseif gone then
            -- Retain the existing short launch marker, not an in-flight ghost.
            if shot.launch and stamp-shot.at<=12 then position,label=shot.launch,"近期发射点" end
        else
            -- A confirmed live object remains tracked even if its position API
            -- is temporarily unreadable. Never extrapolate its frozen point.
            local readable=(gotExists and exists==true) or stamp-(shot.lastSeen or shot.at)<=12
            if readable then
                position,label=shot.p,"武器最近位置（暂未更新）"
            else
                shots.rows[id]=nil
            end
        end
        if gone and not position then shots.rows[id]=nil end
        if position then
            out[#out+1]=string.format("W\t%d\t%d\t%.2f\t%.2f\t%s\t%s\t%.1f\t%d\t%.1f",
                shot.id,shot.side,position.x,position.z,enc(shot.name),enc(label),
                position.y or 0,flying and 1 or 0,shot.heading or 0)..positionFields(position,velocity).."\t\t"..geoFields(position)
        end
    end
end

-- Collect while DCS still exposes the event objects. Remember recently
-- occupied player slots for ejection/crash callbacks delivered after exit.
local combat = _G.__DCSMapCombatFeed
if not combat and world.event then
    local kinds = {}
    local bindings = {
        S_EVENT_HIT = "hit", S_EVENT_KILL = "kill",
        S_EVENT_PILOT_DEAD = "death", S_EVENT_EJECTION = "ejection", S_EVENT_CRASH = "crash",
    }
    for eventName, kind in pairs(bindings) do
        local eventId = world.event[eventName]
        if eventId then kinds[eventId] = kind end
    end
    local serial = math.max(_G.__DCSMapCombatSerial or 0, _G.__DCSMapCombatCursor or 0)
    local feed = {rows = {}, first = serial + 1, serial = serial, players = {}, recent = {}}

    local function cleanText(value)
        return type(value) == "string" and value ~= "" and #value <= 512 and value or nil
    end
    local function objectId(object)
        local ok, value = pcall(function() return object:getID() end)
        local id = ok and tonumber(value)
        if id and id > 0 and id < 1e12 and math.floor(id) == id then return id end
    end
    local function actor(object, allowRecentPlayer)
        local id = objectId(object)
        local okType, unitType = pcall(function() return object:getTypeName() end)
        local model = okType and cleanText(unitType) or nil
        local okPlayer, playerName = pcall(function() return object:getPlayerName() end)
        local player = okPlayer and cleanText(playerName) or nil
        local prior = allowRecentPlayer and feed.players[id]
        local now = os.time()
        if not player and prior and now - prior.seen <= 12 and (not model or prior.model == model) then
            return prior
        end
        if not model then return nil end
        local name = player
        if not name then
            local okName, unitName = pcall(function() return object:getName() end)
            name = okName and cleanText(unitName) or nil
        end
        local okSide, side = pcall(function() return object:getCoalition() end)
        side = okSide and (side == 1 or side == 2) and side or 0
        return {id = id, name = name or "", model = model, side = side, player = player, seen = now}
    end

    local handler = {}
    function handler:onEvent(event)
        if not event.initiator then return end
        if event.id == world.event.S_EVENT_BIRTH then
            local id = objectId(event.initiator)
            if id then feed.players[id] = nil; feed.recent[id] = nil end
            return
        end
        local kind = kinds[event.id]
        if not kind then return end
        local pair = kind == "hit" or kind == "kill"
        if pair and (not event.target or event.initiator == event.target) then return end
        local first = actor(event.initiator, not pair)
        local second = pair and actor(event.target, false) or nil
        if not first or (pair and not second) or (not pair and not first.player) then return end

        local now = os.time()
        local modelTime = tonumber(event.time)
        local sim = modelTime and modelTime >= 0 and modelTime < 1e9 and string.format("%.3f", modelTime) or ""
        if not pair and first.id then
            local history = feed.recent[first.id] or {}
            local previous = history[kind]
            if previous and previous.name == first.name and now - previous.at <= 10 then return end
            history[kind] = {name = first.name, at = now}
            feed.recent[first.id] = history
        end

        feed.serial = feed.serial + 1
        local row = {"COMBAT", feed.serial, now, kind,
            first.side, enc(first.name), enc(first.model),
            second and second.side or "", second and enc(second.name) or "", second and enc(second.model) or "",
            first.id or "", second and second.id or "", sim}
        feed.rows[feed.serial] = table.concat(row, "\t")
    end
    if next(kinds) and pcall(world.addEventHandler, handler) then
        feed.handler = handler
        _G.__DCSMapCombatFeed = feed
        combat = feed
    end
end
if combat then
    for id, player in pairs(combatPlayers) do combat.players[id] = player end
    for id, player in pairs(combat.players) do
        if now - player.seen > 12 then combat.players[id] = nil end
    end
    for id, history in pairs(combat.recent) do
        for kind, entry in pairs(history) do
            if now - entry.at > 10 then history[kind] = nil end
        end
        if not next(history) then combat.recent[id] = nil end
    end
    out[#out + 1] = "COMBAT_READY"
    -- Drop only the rows which the Hook has successfully written to disk.
    local cursor = math.min(_G.__DCSMapCombatCursor or 0, combat.serial)
    for id = combat.first, cursor do combat.rows[id] = nil end
    combat.first = math.max(combat.first, cursor + 1)
    for id = combat.first, combat.serial do
        out[#out + 1] = combat.rows[id]
    end
end


local checkedTypes, unresolvedTypes = 0, {}
for unitType in pairs(nativeState.missionTypes) do
    checkedTypes=checkedTypes+1
    local resolved=nativeState.byType[unitType]
    if not (resolved and resolved[1]~="") and not nativeState.database[unitType] and not nativeReference[unitType] then
        unresolvedTypes[#unresolvedTypes+1]=enc(unitType)
    end
end
table.sort(unresolvedTypes)
out[#out+1]="ICON_CHECK\t"..checkedTypes.."\t"..table.concat(unresolvedTypes,"|")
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

local function writeHistory(name, header, rows)
    if not header and #rows == 0 then return true end
    local file, openErr = io.open(logDir .. name, header and "wb" or "ab")
    if not file then return nil, openErr or "无法打开 " .. name end
    -- On retry separate a possible incomplete previous write from the new rows.
    local payload = (header or "") .. "\n"
    if #rows > 0 then payload = payload .. table.concat(rows, "\n") .. "\n" end
    local written, writeErr = file:write(payload)
    local closed, closeErr = file:close()
    if fileOperationFailed(written, writeErr) or fileOperationFailed(closed, closeErr) then
        return nil, writeErr or closeErr or "无法写入 " .. name
    end
    return true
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
                        local side = tonumber(info.side) or 0
                        if side ~= 1 and side ~= 2 then side = 0 end
                        local slot = tostring(info.slot or "")
                        local spectator = side == 0 and (slot == "" or slot == "0")
                        rows[#rows + 1] = encode(info.name) .. "\t" .. encode(unit) .. "\t" .. encode(unitId)
                            .. "\t" .. side .. "\t" .. (spectator and "1" or "0")
                    end
                end
            end
        end
    end
    table.insert(rows, 1, table.concat({"DCSROSTER3", now, rosterSequence, state}, "\t"))
    local ok, err = writeCapture(rosterPrefix .. ((rosterSequence % 2) + 1), table.concat(rows, "\n"))
    if ok then rosterSequence = rosterSequence + 1 else report(now, err) end
end

local nativeDatabaseDirty, nextNativeRetry = true, 0
local function nativeDatabasePrelude()
    if not nativeDatabaseDirty then return "" end
    local types={}
    local function add(unitType,key)
        if type(unitType)=="string" and #unitType<=256 and type(key)=="string" and #key<=128 and key:match("^[%w_%-]+$") then
            types[unitType]=key
        end
    end
    -- Read only an already-loaded editor DB; never load the editor/database
    -- into a mission merely for this plugin.
    local api=package and package.loaded and package.loaded.me_db_api
    if type(api)=="table" then
        for unitType,definition in pairs(api.unit_by_type or {}) do
            if type(definition)=="table" then add(unitType,definition.mapclasskey) end
        end
    end
    for _,group in pairs(type(_G.db)=="table" and _G.db.Units or {}) do
        if type(group)=="table" then
            for _,collection in pairs(group) do
                if type(collection)=="table" then
                    for _,definition in pairs(collection) do
                        if type(definition)=="table" then add(definition.type,definition.mapclasskey) end
                    end
                end
            end
        end
    end
    if not next(types) then return "" end
    local rows={"_G.__DCSMapRuntimeNativeKeys={"}
    for unitType,key in pairs(types) do rows[#rows+1]=string.format("[%q]=%q,",unitType,key) end
    rows[#rows+1]="};_G.__DCSMapNativeIcons=nil;\n"
    return table.concat(rows)
end
local smokeToken,smokeRows,smokePending,smokeReady,smokeRetry = tostring(os.time()),{},{},false,0
local smokeSandbox = [====[
-- Runs in the real mission sandbox via a_do_script, not the server Lua state.
local state = _G.__DCSMapMissionSmokeV2
if not state then
    state={rows={},named={},serial=0,installed={},seeded=false}
    _G.__DCSMapMissionSmokeV2=state
end
local function clock() return timer.getTime() end
local function valid(value) return type(value)=="number" and value==value and math.abs(value)<1e9 end
local function remember(point,kind,name,expires)
    if type(point)~="table" or not valid(point.x) or not valid(point.y) or not valid(point.z) then return end
    local id=kind=="big_smoke" and state.named[name]
    if not id then state.serial=state.serial+1;id=state.serial end
    state.rows[id]={x=point.x,y=point.y,z=point.z,kind=kind,name=tostring(name):sub(1,500),expires=expires}
    if kind=="big_smoke" and name~="" then state.named[name]=id end
end
local function observe(method,point,value,density,name)
    if method=="effectSmokeStop" then
        local id=state.named[point];if id then state.rows[id]=nil;state.named[point]=nil end
    elseif method=="effectSmokeBig" then
        remember(point,"big_smoke",type(name)=="string" and name or "大型烟雾")
    else
        local colors={[0]="绿色烟雾",[1]="红色烟雾",[2]="白色烟雾",[3]="橙色烟雾",[4]="蓝色烟雾"}
        remember(point,"wp_marker",colors[value] or "烟雾标记",clock()+300)
    end
end
for _,method in ipairs({"smoke","effectSmokeBig","effectSmokeStop"}) do
    local action=trigger.action
    if type(action[method])=="function" and not state.installed[method] then
        local prior,operation=action[method],method
        local function packed(...)return{n=select("#",...),...}end
        local wrapper=function(...)
            local result=packed(prior(...)) -- Preserve all returns and propagate original errors.
            pcall(observe,operation,...)
            return unpack(result,1,result.n)
        end
        action[method]=wrapper;state.installed[method]=wrapper
    end
end
-- Mission-editor Effects are not returned by coalition.getStaticObjects().
-- Seed only explicit effect objects. Never infer smoke from damaged/dead units.
if not state.seeded then
    for _,side in pairs(env.mission.coalition or {}) do
        for _,country in pairs(type(side)=="table" and side.country or {}) do
            for _,group in pairs(type(country.static)=="table" and country.static.group or {}) do
                if not group.dead and not group.lateActivation then
                    for _,unit in pairs(group.units or {}) do
                        if not unit.dead and (unit.type=="big_smoke" or unit.type=="wp_marker")
                                and valid(unit.x) and valid(unit.y) and (tonumber(unit.effectTransparency) or 1)>0 then
                            local p={x=unit.x,z=unit.y,y=land.getHeight({x=unit.x,y=unit.y})}
                            remember(p,unit.type,unit.name or unit.type)
                        end
                    end
                end
            end
        end
    end
    state.seeded=true
end
function state.publish(token)
    local now=clock()
    trigger.action.userEvent("DCSMAP_SMOKE_V2",token,"begin")
    for id,row in pairs(state.rows) do
        if row.expires and now>=row.expires then state.rows[id]=nil
        else trigger.action.userEvent("DCSMAP_SMOKE_V2",token,"row",id,row.x,row.y,row.z,row.kind,row.name) end
    end
    trigger.action.userEvent("DCSMAP_SMOKE_V2",token,"end")
end

]====]
local function resetSmoke()
    smokeToken=smokeToken.."x";smokeRows={};smokePending={};smokeReady=false;smokeRetry=0
end
local function smokeEvent(name,tag,token,operation,id,x,y,z,kind,title)
    if name~="user_event" or tag~="DCSMAP_SMOKE_V2" or token~=smokeToken then return end
    if operation=="begin" then smokePending={}
    elseif operation=="end" then smokeRows=smokePending;smokeReady=true
    elseif operation=="row" and type(id)=="number" and id>0 and id<1e9
            and (kind=="big_smoke" or kind=="wp_marker") and type(title)=="string" and #title<=2000 then
        for _,v in ipairs({x,y,z}) do if type(v)~="number" or v~=v or math.abs(v)>=1e9 then return end end
        if type(x)~="number" or type(y)~="number" or type(z)~="number" then return end
        smokePending[id]={x=x,y=y,z=z,kind=kind,name=title}
    end
end
local function smokePrelude(now)
    local code
    if not smokeReady and now>=smokeRetry then code=smokeSandbox;smokeRetry=now+10 else code="" end
    code=code..string.format("\nif _G.__DCSMapMissionSmokeV2 then _G.__DCSMapMissionSmokeV2.publish(%q) end",smokeToken)
    -- a_do_script queues into the real mission sandbox; its return value is nil.
    -- Never evaluate text received from the website or a chat message here.
    pcall(net.dostring_in,"mission","a_do_script("..string.format("%q",code)..")")
    local rows={"_G.__DCSMapSmokeRows={"}
    for id,row in pairs(smokeRows) do
        rows[#rows+1]=string.format("[%d]={x=%.3f,y=%.3f,z=%.3f,kind=%q,name=%q},",id,row.x,row.y,row.z,row.kind,row.name)
    end
    rows[#rows+1]="};\n"
    return table.concat(rows)
end

local function sample()
    if suspended then return end
    local now = os.time()
    if now < nextAt then return end
    nextAt = now + interval
    local current = currentPauseState()
    if current ~= nil then paused = current end
    local okPrelude, prelude = pcall(nativeDatabasePrelude)
    if not okPrelude then prelude="" end
    local combatPrelude = "_G.__DCSMapCombatCursor=" .. combatCursor .. "\n"
    local ok, data, err = pcall(net.dostring_in, "server", prelude..smokePrelude(now)..combatPrelude..mapSource)
    if not ok or type(data) ~= "string" then report(now, err or data); return end
    if prelude~="" then nativeDatabaseDirty=false end
    local missing = data:match("\nICON_CHECK\t%d+\t([^\n]+)")
    if missing and now>=nextNativeRetry then nativeDatabaseDirty=true;nextNativeRetry=now+60 end
    local terrain, body = data:match("^([^\n]*)\n?(.*)$")
    if not terrain then report(now, "任务层数据格式无效"); return end
    local tagged = "\n" .. body .. "\n"
    if tagged:find("\nCOMBAT_READY\n", 1, true) then
        local rows, cursor = {}, combatCursor
        tagged = tagged:gsub("\n(COMBAT\t[^\n]+)", function(row)
            rows[#rows + 1] = row
            cursor = tonumber(row:match("^COMBAT\t(%d+)\t")) or cursor
            return ""
        end)
        local session = historySession .. "_" .. combatGeneration
        local header = not combatHistoryReady and ("DCSCOMBAT1\t" .. session) or nil
        local saved, historyErr = writeHistory("DCSMapCombatHistory", header, rows)
        if saved then combatHistoryReady, combatCursor = true, cursor else report(now, historyErr) end
        tagged = tagged:gsub("\nCOMBAT_READY\n", "\nCOMBAT_READY\t" .. session .. "\t" .. combatStarted .. "\n", 1)
        body = tagged:sub(2, -2)
    end
    local written, why = writeSnapshot(now, terrain, body)
    if not written then report(now, why) end
end

-- Chat text bridge: no evaluation of queued text.
local chatSession = historySession
local chatRows, chatResults, chatSequence, chatCounter = {}, {}, 0, 0
local chatHistoryReady = false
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
            players[#players+1] = {id=id, name=info.name, side=chatPlayerSide(id, info), key=peer.key, lang=info.lang}
        end
    end
    for id in pairs(chatPeerKeys) do if not active[id] then chatPeerKeys[id] = nil end end
    return players
end
local function chatPublish(stopped)
    local header = not chatHistoryReady and ("DCSCHATHISTORY1\t" .. chatSession) or nil
    local saved, historyErr = writeHistory("DCSMapChatHistory", header, chatRows)
    if saved then chatHistoryReady, chatRows = true, {} else report(os.time(), historyErr) end
    local rows = {table.concat({"DCSCHAT3", os.time(), chatSession, chatSequence, stopped and "STOPPED" or "ONLINE"}, "\t")}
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
    chatPublish(false)
end
local function chatAcknowledge(id, state)
    chatResults[#chatResults + 1] = "A\t" .. id .. "\t" .. state
    while #chatResults > 50 do table.remove(chatResults, 1) end
end
-- Language is read only from the receiving DCS client, never from the browser.
local function chatPrefix(language)
    local value = type(language) == "string" and language:lower():gsub("_", "-") or ""
    local chinese = value:match("^zh") or value == "cn" or value == "chinese" or value == "chs" or value == "cht"
    return chinese and "[网页消息] " or "[Web Message] "
end
local function chatDispatch(text, channel, target, recipientKey)
    local label, recipients = "所有人", {}
    if channel ~= "public" and channel ~= "coalition" and channel ~= "private" then return "invalid" end
    if channel == "coalition" then
        if target ~= 1 and target ~= 2 then return "invalid" end
        label = target == 1 and "红方" or "蓝方"
    end
    for _, player in ipairs(chatPlayers()) do
        if channel == "public" or (channel == "coalition" and player.side == target)
            or (channel == "private" and player.id == target and player.key == recipientKey) then
            recipients[#recipients+1] = player
            if channel == "private" then label = player.name; break end
        end
    end
    if #recipients == 0 then return channel == "private" and "target_missing" or "no_recipients" end
    chatSending = true
    local successes = 0
    for _, player in ipairs(recipients) do
        local ok, result = pcall(net.send_chat_to, chatPrefix(player.lang) .. text, player.id)
        if ok and result ~= false then successes = successes + 1 end
    end
    chatSending = false
    if successes == 0 then return "failed" end
    -- One canonical entry in the web log; per-client prefixes are presentation only.
    return successes < #recipients and "partial" or "sent", label, "[网页消息] " .. text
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


local function resetCombat()
    combatGeneration, combatCursor, combatHistoryReady = combatGeneration + 1, 0, false
    combatStarted = os.time()
    pcall(net.dostring_in, "server", [[
        local combat = _G.__DCSMapCombatFeed
        if combat then
            if world and world.removeEventHandler then pcall(world.removeEventHandler, combat.handler) end
            -- Preserve unique row IDs even if DCS reuses the Lua state.
            combat.rows = {}
            combat.first = combat.serial + 1
            _G.__DCSMapCombatSerial = combat.serial
            _G.__DCSMapCombatFeed = nil
        end
    ]])
end

DCS.setUserCallbacks({
    onGameEvent = smokeEvent,
    onSimulationStart = function()
        resetSmoke()
        nativeDatabaseDirty = true
        pcall(net.dostring_in,"server","_G.__DCSMapNativeIcons=nil;_G.__DCSMapRuntimeNativeKeys=nil;_G.__DCSMapTelemetryV2=nil;if _G.__DCSMapTelemetryShots then _G.__DCSMapTelemetryShots.rows={} end")
        suspended, nextAt = false, 0
        paused = currentPauseState() or false
        sample()
    end,
    onSimulationFrame = function() chatPoll(); sampleRoster(false); sample() end,
    onPlayerTrySendChat = chatPublicMessage,
    onSimulationPause = function() paused = true; sampleRoster(true); nextAt = 0; sample() end,
    onSimulationResume = function() paused = false; sampleRoster(true); nextAt = 0; sample() end,
    onPlayerConnect = function(id) chatPeerKeys[tonumber(id)] = nil; sampleRoster(true) end,
    onPlayerDisconnect = function(id) chatPeerKeys[tonumber(id)] = nil; sampleRoster(true, id) end,
    onPlayerChangeSlot = function() sampleRoster(true) end,
    onMissionLoadBegin = function()
        resetSmoke()
        resetCombat()
        suspended = true
        paused = false
        writeSnapshot(os.time(), "", "LOADING")
    end,
    onMissionLoadEnd = function()
        nativeDatabaseDirty = true
        pcall(net.dostring_in, "server", "_G.__DCSMapNativeIcons = nil; _G.__DCSMapRuntimeNativeKeys=nil; _G.__DCSMapTelemetryV2 = nil; if _G.__DCSMapMarkAuthors then _G.__DCSMapMarkAuthors.entries = {}; _G.__DCSMapMarkAuthors.pending = {} end; if _G.__DCSMapTelemetryShots then _G.__DCSMapTelemetryShots.rows = {} end")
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
    pcall(log.write, "DCSMapTelemetry", log.INFO or 3, "Loaded telemetry pause-state-v2 chat-v5 marks-roles-v4 geo-v1 native-icons-v3 cargo-v1 weapons-v2 roster-v3 smoke-v2 bullseye-v1 combat-feed-v3")
end
