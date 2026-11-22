# 隐私 / Privacy

## 公开文件 / Public files

公开版本按明确清单收集程序、静态参考数据、说明、第三方许可和演示截图。交接手册使用通用示例。未收集真实任务、专服设置、日志、地图快照、玩家名单、凭据、备份及私人历史。演示截图使用虚构名称。

The public version uses an explicit allowlist of application files, static reference data, documentation, third-party licenses and demo screenshots. The handoff guide uses generic examples. Real missions, server settings, logs, snapshots, rosters, credentials, backups and private history are excluded. Screenshots use fictional names.

## 运行数据 / Runtime data

Hook 在所选 Saved Games 实例的 Logs 中写入轮换地图和玩家名单快照，包含任务路径、单位位置、阵营和玩家名称等。Python 在本机读取这些文件及任务、服务器名称和暂停日志；Windows 进程信息用于按实例识别运行状态，不将进程命令行作为 API 字段公开。

The Hook writes rotating map and roster snapshots into the selected profile's Logs directory, including mission paths, unit positions, coalitions and player names. Python reads local snapshots, missions, server names and pause logs. Windows process information identifies the running instance; process command lines are not exposed as API fields.

地图 HTTP 服务无需登录；可连接者可读取双方单位及玩家名单。部署者负责决定访问范围。关闭接口仅限本机并校验 Host、Origin（如有）和随机令牌。在线瓦片由浏览器向第三方地图服务请求；离线海岸无需瓦片请求。

The HTTP viewer has no authentication. Reachable clients can read both coalitions and player names. Operators control the audience. Shutdown is local-only and checks Host, Origin when present and a random token. Browsers request online tiles from third-party map providers; the offline coast does not require tile requests.

## 再次发布检查 / Before publishing again

- 使用新目录和明确文件清单，避免把整个部署目录或旧 Git 历史上传。
- 扫描源码和 ZIP 内的用户名、绝对路径、实际 IP、任务名、玩家名、令牌和密钥；检查截图与图像元数据。
- 保留第三方许可，记录公开包 SHA-256，校验 ZIP 与发布文件逐字节一致。
- Use a clean directory and an explicit allowlist; do not upload whole deployments or old private Git history.
- Scan source and ZIP contents for usernames, absolute paths, real IPs, mission/player names, tokens and keys; inspect screenshots and image metadata.
- Preserve third-party licenses, record the package SHA-256 and compare ZIP entries with release files byte for byte.
