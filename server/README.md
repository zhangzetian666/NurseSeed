# 护研智核网页版与授权服务 1.8

服务使用 Flask、Waitress 和 SQLite，部署在一台服务器上。网页版、Windows 与 Android 使用同一个授权库。管理员登记手机号后，用户输入已授权的手机号即可登录。客户端无需验证码或密码。服务不发送短信，不接受用户自行注册。

**手机号直接登录无法核验号码归属。** 知道有效手机号的人在有空余名额时也能登录并占用设备名额。限制名单的知悉范围，避免在设备名称、备注和项目中录入患者身份信息。需要确认使用者身份时，请另行接入身份验证。

## 浏览器入口

打开 `https://你的服务地址/app/`，也可以从网站根路径进入。Nginx 将网页静态资源与后台分开提供，管理员继续使用 `/admin`。部署脚本只发布打包好的 web 目录，使用新目录和原子链接切换版本。不需要额外的公网端口。

- 每个浏览器配置文件生成一个设备编号。正常刷新和重复登录使用相同编号，清除站点数据、使用不同浏览器或隐私窗口可能需要解绑。项目在当前浏览器的 IndexedDB 中分账号加密保存。清理前先导出所需成果，不要用共享电脑保存敏感资料。
- 网页文献检索经授权服务转发检索词、字段或标识至对应的公共文献索引。原始表格、文稿和模型密钥不发送至该后台。可选模型需允许 HTTPS 跨域访问，密钥仅在标签页内存保留。刷新页面后需重新输入。
- 1.4 版本机联调管理程序不提供网页客户端。浏览器自动化使用独立的回环 HTTPS 测试服务。

## 管理员账号与权限

1. 访问 `https://你的服务地址/admin`，使用安装时设置的主管理员账号和密码登录。管理会话固定 30 分钟。退出后，服务器撤销当前会话。
2. 添加第二位管理员时，在「管理员设置」选择「添加管理员」，填写新账号、初始密码、确认密码及主管理员当前密码。新账号不能与现有账号重名，重名判断忽略英文字母大小写。登录时请按原大小写输入账号。请通过私密渠道交付初始密码，建议首次登录后修改。
3. 所有管理员都能管理手机号和设备、查看日志、修改自己的账号和密码。修改需验证当前密码，成功后该账号的全部管理会话失效，其他管理员不受影响。
4. 仅主管理员能添加或删除普通管理员。删除需验证主管理员当前密码，会立即撤销被删除账号的所有管理会话，保留授权名单及历史操作日志。主管理员无法在网页上删除自己。

## 统一管理 nursebuddy 小程序码

1. 自有小程序在微信后台发布后，下载正式版小程序码。先用微信扫码确认主体、名称和页面。请勿使用第三方码、体验码、临时码或带个人信息的截图。未发布时保持「未设置」即可。
2. 主管理员打开「小程序码」或 `/admin?view=mini-code`，选择单张 PNG 或 JPEG，核对后勾选确认并提交。普通管理员只能预览。上传成功后，用微信扫描后台预览，再验证用户端的入口。服务只校验和处理图片，无法验证微信归属、发布状态或有效期。
3. 替换时提交新图并确认。移除时点击「移除小程序码」再确认。旧页面提交时如版本发生变化，刷新核对后再试。移除仅停止分发，不能撤销微信端的码或已保存到相册的图片。操作结果可在「操作日志」查看。
4. 仅 `/admin/mini-code/upload` 接受最大 2 MiB 的图片，另预留 16 KiB 的表单空间。宽高各限 2048 像素。后端剔除文件名和元数据，重新编码为最长边不超过 1024 像素、大小至多 1 MiB 的 PNG 或 JPEG。仅保留当前发布的图片，随 SQLite 数据库加密存储和备份。自定义网关需为该精确路径配置相同请求上限。

## 名单与设备管理

- 「添加授权」接受 11 位大陆手机号。「批量授权」一次最多 100 个号码，每行一个。重复号码跳过，格式不符的批次全部拒绝。可填写 80 字以内的科室备注。按手机号片段、备注、授权状态、7 天内到期或名额已满筛选，每页 20 条。
- 留空有效期代表长期授权。指定日期后有效至当日结束，采用北京时间。延期可增加 1 至 3650 天，从原到期日和今天中较晚的日期起算。到期后拒绝登录和会话验证。延期不会恢复失效的会话。
- 同一手机号在网页版、Windows 和 Android 合计最多绑定两台设备。同一设备重新登录只换发当前令牌，第三台收到 HTTP 409。设备页显示平台、上次验证和会话期限，有效会话不代表设备此刻在线。
- 退出登录、强制下线、全部下线和会话到期均保留绑定。换机时选择「解绑」并确认，旧设备会话失效，名额立即释放。**要阻止再次登录，请停用该手机号。** 停用撤销全部会话并保留绑定。删除需确认手机号后四位，删除后同时移除设备及令牌。
- 用户会话最长 30 天，且不超过授权有效期。撤销后下次验证返回 401。客户端在前台每 45 秒验证一次，实际下线时间受网络状态影响。系统用户或应用安装生成的随机标识无法证明硬件身份，清除应用数据或重装后可能需要解绑。
- 「操作日志」保留最近 10,000 条记录，显示北京时间、操作人、掩码手机号、操作、平台和结果。经验证的管理员操作记录当时的账号，设备登录和退出标记为「用户端」，无法确认操作人的历史记录显示「—」。不记录密码、密钥和令牌。

## Ubuntu 22.04 安装

在 Ubuntu 22.04 x86_64 主机上核对压缩包的 SHA-256，再解包并校验内部清单。包内含 Python 3.10 的二进制依赖，安装时 pip 从包内读取。操作系统组件和申请公开证书仍需联网。仅解压不会启动服务。

```bash
sha256sum NurseSeed-server-1.8-ubuntu22.04-x64.tar.gz
tar -xzf NurseSeed-server-1.8-ubuntu22.04-x64.tar.gz
cd nurseseed-auth
sha256sum --check SHA256SUMS
```

部署前先确认目标机器、域名、现有站点、证书和变更窗口。优先使用独立域名及已有证书。使用源码部署时，将 `server/` 中的版本库文件复制到受信任的目录。将 `python scripts/web_assets.py` 生成的 ZIP 中的 `app` 目录改名为 `web` 并与 deploy.sh 放在同一级。使用完整服务器压缩包时已包含网页文件。不要上传本机虚拟环境、数据库、口令或密钥。使用 Python 3.10 以上版本。若已有 Apache、容器入口或其他 TLS 代理占用端口，请由现有网关管理员配置独立反代，不要强行替换。

在干净的 Ubuntu 22.04 上安装依赖后，切换到包含本文件的目录。

```bash
sudo apt-get update
sudo apt-get install -y nginx python3-venv curl openssl iproute2 util-linux
sudo systemctl enable --now nginx
bash deploy.sh --help
```

脚本只配置 IPv4 监听。使用域名时，先让 A 记录指向目标服务器。仅当 IPv6 入口能正确转发到本站时才配置 AAAA。云安全组和主机防火墙允许客户端访问 TCP 443，自动申请证书还需让公众访问 TCP 80。**不要向公网开放 8787。** 可在入口为 `/admin`、`/admin/` 及其所有子路径增加管理网段白名单或 VPN 限制。

### 已有受信任证书

以下示例中证书文件应包含完整证书链，域名或 IPv4 必须出现在证书相应的 SAN 中。替换示例地址和绝对路径后执行。

```bash
sudo bash deploy.sh auth.example.com --cert /etc/ssl/auth/fullchain.pem /etc/ssl/auth/privkey.pem
```

脚本验证证书链与地址，使用现有证书文件，不复制私钥。证书签发及续期仍归现有系统负责。更新证书后执行 `sudo nginx -t && sudo systemctl reload nginx`。

### 需要 Let’s Encrypt 证书

按 [Certbot 官方安装说明](https://certbot.eff.org/instructions) 安装 5.4 或更高版本，检查 `certbot --version`。Ubuntu 22.04 系统包可能过旧。请保留现有站点正在使用的自动续期配置，避免混用不同的 Certbot 安装。新机器可采用官方 snap，并验证 `/snap/bin/certbot --version`。

仅在你有权申请该域名或 IP 的公开证书并已同意 [Let’s Encrypt 订户协议](https://letsencrypt.org/repository/) 后，选择下面**一条**命令。部署脚本会使用 `--agree-tos` 非交互式申请正式证书。联系邮箱可选，域名和公网 IPv4 两种模式均可在 `--letsencrypt` 后追加邮箱。使用 IPv4 时请先设置 `PUBLIC_IPV4` 环境变量。

```bash
sudo bash deploy.sh auth.example.com --letsencrypt contact@example.com
sudo bash deploy.sh "$PUBLIC_IPV4" --letsencrypt
```

裸 IP 模式要求独立公网 IPv4 和未被其他服务使用的 443 默认监听。按照 [Let’s Encrypt 的 Certbot IP 证书说明](https://letsencrypt.org/2026/03/11/shorter-certs-certbot)，脚本通过 `--webroot --ip-address` 和 `--preferred-profile shortlived` 签发约六天有效的短期证书。Certbot 负责签发，Nginx 由部署脚本单独配置。首次申请前会创建仅提供 ACME 验证文件的 80 端口站点，普通 HTTP 请求返回 404。

签发失败时，请核实公网路由、DNS 与 80 端口验证路径，修复后可用完全相同的命令重试。此时应用仅监听本机，切勿为临时使用而关闭 TLS 校验。自动续期模式创建 `nurseseed-cert.timer`，每日两次尝试该证书的续期，成功时通过部署钩子重载 Nginx。正式使用前检查续期，另设外部到期监测。脚本按 [Certbot 的续期文档](https://eff-certbot.readthedocs.io/en/stable/using.html#renewing-certificates) 安装专用钩子，内置 Certbot 定时器先完成续期也会执行。钩子仅处理本站证书。

```bash
sudo systemctl list-timers nurseseed-cert.timer
sudo certbot renew --dry-run --cert-name nurseseed-auth --deploy-hook /etc/letsencrypt/renewal-hooks/deploy/nurseseed-auth --run-deploy-hooks
sudo journalctl -u nurseseed-cert.service -n 30
```

### 初始化、升级与备份

首次安装设置主管理员账号和密码。账号使用 3 至 32 位英文字母、数字、点、短横线或下划线。正式服务的密码为 12 至 128 个字符，没有默认密码。非交互模式可使用 `sudo env NURSE_ADMIN_USERNAME=your_admin NURSE_ADMIN_PASSWORD_FILE=/root/nurseseed-pass bash deploy.sh ...`，文件必须只包含口令，归 root 所有且权限为 0600 或 0400。请使用受保护的临时文件，在安全记录口令后妥善清除明文副本。不要把口令直接放进命令行。

升级到 1.8 前，请备份完整配置和数据库。从 1.6 或 1.7 升到 1.8 没有新的数据表。若从 1.5 升级，首次启动自动增加独立的小程序码数据表，初始为空。1.4 版 Windows、Android 可继续登录，只有支持小程序码同步的客户端才会使用新字段。从更早版本升级时，设备表首次启动自动迁移以支持网页端。首次启动将原管理员迁移为主管理员，保留网页修改过的登录信息、授权、设备绑定和有效会话，移除旧验证码及错误次数限制字段。旧版未设置用户名的服务器使用 `admin` 和原密码登录，建议立即修改。升级后用户只需输入授权手机号，旧版客户端可能仍显示过时的登录步骤。

部署脚本会先检查站点和专用文件冲突，再安装服务环境和运行本地测试。脚本使用 `/opt/nurseseed-auth`、`/etc/nurseseed`、`/var/lib/nurseseed`、`/var/www/nurseseed-acme`、`/etc/nginx/conf.d/nurseseed-auth.conf` 和同名 systemd 服务。不会修改默认站点。更新时，备份数据库及配置后使用相同地址和相同证书模式重跑部署命令，原来的管理口令与数据保留。站点配置由脚本生成，手工修改前应另外备份。

```bash
sudo systemctl status nurseseed-auth.service
sudo nginx -t
# 仅在主管理员忘记凭据时重置。请选择未被其他管理员占用的账号。
sudo /opt/nurseseed-auth/venv/bin/python /opt/nurseseed-auth/app.py passwd --username your_admin
sudo chown root:nurseseed-auth /etc/nurseseed/config.json
sudo chmod 0640 /etc/nurseseed/config.json
sudo systemctl restart nurseseed-auth.service
```

命令行重置并重启后，所有管理员需重新登录。普通管理员的账号和密码保留。正式备份可停服务后复制整个 `/var/lib/nurseseed` 目录，或使用 SQLite 在线备份工具。不要仅复制正在写入的 SQLite 主文件。另行加密备份 `/etc/nurseseed/config.json`，其中含初始管理密码派生值和数据密钥。密钥丢失将无法解密账号和设备。恢复旧备份可能恢复已撤销的会话、管理员或授权，重新开放访问前应离线清空令牌和管理会话，并复核管理员及授权名单。轮换管理口令不会自动轮换数据密钥。

## HTTP 接口

仅接受 HTTPS POST 和 `Content-Type: application/json`。请求体上限 16 KiB。客户端禁止明文 HTTP 回退、跳过证书验证或将令牌加入 URL。时间字段 `expiresAt` 为 Unix 秒。下表中示例字段名区分大小写。

| 路径 | 请求体 | 200 响应 |
| --- | --- | --- |
| `/api/login` | `phone`、`deviceId`、`deviceName`、`platform` | `token`、`phone`、`expiresAt`、`miniCodeSha` |
| `/api/session` | `deviceId` | `phone`、`expiresAt`、`miniCodeSha` |
| `/api/mini-code` | `deviceId`、`sha256`，带 Bearer 令牌 | 当前版本的 PNG 或 JPEG 二进制数据 |
| `/api/logout` | `deviceId` | `{"ok":true}` |

所有请求字段均为字符串。`phone` 为 11 位大陆手机号。`deviceId` 为首次安装时用安全随机源生成并持久化的 32 位小写十六进制字符串。`deviceName` 长度为 1 到 64 个可显示字符，避免使用手机号或患者信息。`platform` 仅接受 `windows` 或 `android`。验证与退出需在请求头携带 `Authorization: Bearer <token>`。

错误响应为非 200 状态和 `{"error":"中文错误信息"}`。400 表示参数问题。未授权、已停用和已到期的号码统一返回 401。会话失效也返回 401。409 表示设备冲突或已绑满，429 表示频率限制。网络错误与服务暂不可用应单独提示。

### 浏览器接口

`/api/web/login` 传入 `phone`、`deviceId`、`deviceName`，平台由服务器写成 web。验证及退出使用 `/api/web/session`、`/api/web/logout`，传入 `deviceId`。令牌保存在独立的 Secure、HttpOnly、SameSite=Strict Cookie 内。所有网页接口只接受同源的 JSON POST。原生客户端保留旧的 Bearer 接口，令牌不互通。

`/api/web/search` 接收 `source`、`query`、`field`。指定 `page`（1 到 10）时返回含 `rows`、`hasMore`、`cursor` 的对象。查询 Europe PMC 的后续页需传回上页的 `cursor`，省略 `page` 时保留旧版的数组响应。`/api/web/verify` 接收 DOI 或 PMID。两者校验登录 Cookie 及 `X-Nurse-Device`，只能连接固定的 Crossref、OpenAlex、PubMed、Europe PMC 索引。每分钟每手机号最多 30 次，每 IP 最多 60 次。每次多库检索按来源分别计数。服务同时处理最多 4 项索引请求。

### 小程序码同步

原生和网页的登录、会话验证成功时都返回 `miniCodeSha`。空字符串表示未设置或已移除。非空时为当前发布图片字节的 64 位小写 SHA-256。客户端仅在版本改变或本地缺图时下载，并核验摘要。未设置时停止显示原来同步的码。对接旧服务时请兼容该字段缺失。

原生接口见上表。网页使用同源 POST `/api/web/mini-code`，带登录 Cookie、`X-Nurse-Device` 请求头和 `{"sha256":"当前版本"}`。所有取码请求均需有效的用户会话。成功响应的媒体类型为 `image/png` 或 `image/jpeg`。图片已移除或版本过期时返回 404，等下次会话验证更新版本。每个 IP 每分钟最多取码 120 次。

## 安全边界和测试

- 管理员密码使用随机盐和 PBKDF2-HMAC-SHA256 进行单向派生。数据库中的管理员账号、密码派生值、手机号、备注、设备名和日志中的掩码号码及操作人均使用 [Fernet](https://cryptography.io/en/latest/fernet/) 加密。设备标识、令牌和限流键仅持久化密钥摘要。口令和密钥不随程序分发。请保护好配置文件的访问权限。
- 管理页使用安全 Cookie、服务器端会话、同源校验和 CSRF 随机令牌。管理登录每 IP 每 15 分钟最多 5 次，全局最多 25 次。修改凭据及增删管理员需验证当前密码，每个管理会话 15 分钟内累计 5 次失败将触发限流。用户登录每 IP 每 5 分钟最多 30 次、每手机号最多 12 次。
- SQLite `BEGIN IMMEDIATE` 在一个事务内验证授权、分配设备名额和签发令牌。数据库同时通过绑定槽位约束限制每账号最多两台。适用于单机本地文件系统，多副本各用独立数据库会破坏统一名额限制。
- [Waitress](https://flask.palletsprojects.com/en/stable/deploying/waitress/) 仅信任单跳本机代理。Nginx 必须重写来源地址和 HTTPS 协议头。默认不记录访问日志，外接负载均衡、应用监控和错误日志也应排除请求体、认证头、Cookie 和手机号。
- 本地验收无需连接线上授权服务器。测试在临时目录创建隔离数据库，覆盖手机号登录、并发竞争最后一个名额、解绑后换机、过期、撤销、限流、多管理员权限、审计和 CSRF。正式上线还需在目标主机核验 TLS、续期、后台登录与两端真实登录。

```bash
python3 -m venv .venv
.venv/bin/python -m pip install --only-binary=:all: -r requirements.txt
.venv/bin/python -m unittest -v test_auth test_literature test_mini_code
bash -n deploy.sh
```

从仓库根目录运行 `python3 scripts/package-server.py` 可重新生成 1.8 压缩包。构建时需使用 pip 下载 Ubuntu 22.04 x86_64、Python 3.10 对应的二进制依赖。脚本校验压缩包内文件并输出 SHA-256，不会部署服务。
