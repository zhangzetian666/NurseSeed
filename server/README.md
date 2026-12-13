# 护研智核授权服务

单机部署的 Flask、Waitress 和 SQLite 服务。Windows 与 Android 共同使用同一个授权库。管理员在网页上登记手机号，手动生成 8 位登录码，通过已核实的私密渠道交给使用者。服务不发送短信，不接受用户自行注册。手机号由管理员核实归属。

## 管理规则

1. 访问 `https://你的服务地址/admin`，输入安装时设置的固定管理员账号和密码。在「管理员设置」修改账号或密码后，所有管理员会话撤销，请使用新凭据重新登录。管理会话固定 30 分钟。退出后旧 Cookie 在服务器端失效。
2. 输入大陆手机号，选择「添加授权」和「生成登录码」。验证码只显示在当前响应中，5 分钟有效，成功一次即作废。重新生成或手动作废会让旧码失效。请勿截图、转发至群聊或保存到日志。
3. 同一手机号合计最多绑定两台设备。例如一台 Windows 和一台 Android 已占满两个名额。同一设备用新码再次登录只替换旧令牌。第三台设备会收到 409，原码在有效期内仍能使用。管理员解绑一台后即可重试。
4. 「强制下线」撤销选定的会话，保留绑定。「解绑并下线」同时释放名额。「全部下线」或停用还会撤销未使用的登录码。重新启用需发新码。删除前填写手机号后四位，删除将同时移除账号、设备及令牌。
5. 客户端令牌有效期固定 30 天，重新登录可换发。撤销后下次验证返回 401。实际界面下线的速度取决于客户端的验证间隔和网络状态。客户端自行保管随机设备标识，清除数据或重装可能需要解绑。该标识无法证明真实硬件身份，服务端也无法阻止修改过的客户端离线运行本地功能。

## 名单与设备管理

- 支持单条授权或一次粘贴最多 100 行手机号。重复号码跳过，格式不符的批次全部拒绝。备注可记录科室。按手机号片段、备注或状态筛选，列表每页 20 条。
- 留空有效期代表长期授权。指定日期后有效至当日结束，采用北京时间。即将到期可按天延期，到期会阻止登录和会话验证。延期不会恢复之前已经过期的登录码或会话。用户会话最长 30 天，可能提前到期。
- 设备管理页可按平台查看已绑定设备、上次验证及会话有效期。有效会话不代表设备此刻在线。
- 操作日志包括管理员登录、发码、账号和设备变更及用户登录结果。最多保留最近 10,000 条。手机号在日志中仅保留掩码形式，不记录口令、登录码、密钥和令牌。

## Ubuntu 22.04 安装

若收到 `NurseSeed-server-1.3-ubuntu22.04-x64.tar.gz`，在 Ubuntu 22.04 x86_64 主机上校验随包提供的散列值，再用以下命令解包。包内含 Python 3.10 的二进制依赖，安装时 pip 从包内读取。操作系统组件和申请公开证书仍需联网。仅解压不会启动服务。

```bash
tar -xzf NurseSeed-server-1.3-ubuntu22.04-x64.tar.gz
cd nurseseed-auth
sha256sum --check SHA256SUMS
```

部署前先确认目标机器、域名、现有站点、证书和变更窗口。优先使用独立域名及已有证书。只将 `server/` 中的版本库文件复制到受信任的目录，保留 `templates/`、`static/` 和 `test_auth.py`。不要上传本机虚拟环境、数据库、口令或密钥。使用 Python 3.10 以上版本。若已有 Apache、容器入口或其他 TLS 代理占用端口，请由现有网关管理员配置独立反代，不要强行替换。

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

仅在你有权申请该域名或 IP 的公开证书并已同意 [Let’s Encrypt 订户协议](https://letsencrypt.org/repository/) 后，选择下面**一条**命令。命令会用提供的邮箱及 `--agree-tos` 非交互式申请正式证书。

```bash
sudo bash deploy.sh auth.example.com --letsencrypt contact@example.com
sudo bash deploy.sh "$PUBLIC_IPV4" --letsencrypt contact@example.com
```

裸 IP 模式要求独立公网 IPv4 和未被其他服务使用的 443 默认监听。按照 [Let’s Encrypt 的 Certbot IP 证书说明](https://letsencrypt.org/2026/03/11/shorter-certs-certbot)，脚本通过 `--webroot --ip-address` 和 `--preferred-profile shortlived` 签发约六天有效的短期证书。Certbot 负责签发，Nginx 由部署脚本单独配置。首次申请前会创建仅提供 ACME 验证文件的 80 端口站点，普通 HTTP 请求返回 404。

签发失败时，请核实公网路由、DNS 与 80 端口验证路径，修复后可用完全相同的命令重试。此时应用仅监听本机，切勿为临时使用而关闭 TLS 校验。自动续期模式创建 `nurseseed-cert.timer`，每日两次尝试该证书的续期，成功时通过部署钩子重载 Nginx。正式使用前检查续期，另设外部到期监测。脚本按 [Certbot 的续期文档](https://eff-certbot.readthedocs.io/en/stable/using.html#renewing-certificates) 安装专用钩子，内置 Certbot 定时器先完成续期也会执行。钩子仅处理本站证书。

```bash
sudo systemctl list-timers nurseseed-cert.timer
sudo certbot renew --dry-run --cert-name nurseseed-auth --deploy-hook /etc/letsencrypt/renewal-hooks/deploy/nurseseed-auth --run-deploy-hooks
sudo journalctl -u nurseseed-cert.service -n 30
```

### 初始化、升级与备份

首次安装设置固定管理员账号和密码。账号使用 3 至 32 位英文字母、数字、点、短横线或下划线。密码为 12 至 128 个字符，没有默认密码。旧版未设置用户名的服务器升级后使用 admin 和原密码登录，建议立即修改。非交互模式可使用 `sudo env NURSE_ADMIN_USERNAME=your_admin NURSE_ADMIN_PASSWORD_FILE=/root/nurseseed-pass bash deploy.sh ...`，文件必须只包含口令，归 root 所有且权限为 0600 或 0400。请使用受保护的临时文件，在安全记录口令后妥善清除明文副本。不要把口令直接放进命令行。

部署脚本会先检查站点和专用文件冲突，再安装服务环境和运行本地测试。脚本使用 `/opt/nurseseed-auth`、`/etc/nurseseed`、`/var/lib/nurseseed`、`/var/www/nurseseed-acme`、`/etc/nginx/conf.d/nurseseed-auth.conf` 和同名 systemd 服务。不会修改默认站点。更新时，备份数据库及配置后使用相同地址和相同证书模式重跑部署命令，原来的管理口令与数据保留。站点配置由脚本生成，手工修改前应另外备份。

```bash
sudo systemctl status nurseseed-auth.service
sudo nginx -t
# 仅管理员忘记凭据时运行后续命令以重置账号和密码。
sudo /opt/nurseseed-auth/venv/bin/python /opt/nurseseed-auth/app.py passwd --username your_admin
sudo chown root:nurseseed-auth /etc/nurseseed/config.json
sudo chmod 0640 /etc/nurseseed/config.json
sudo systemctl restart nurseseed-auth.service
```

口令变更并重启后需重新登录管理页。正式备份可停服务后复制整个 `/var/lib/nurseseed` 目录，或使用 SQLite 在线备份工具。不要仅复制正在写入的 SQLite 主文件。另行加密备份 `/etc/nurseseed/config.json`，其中含管理密码派生值和数据密钥。密钥丢失将无法解密账号和设备，恢复旧备份还有可能恢复已撤销的会话和一次性码，恢复前应离线清空令牌、登录码与管理会话。轮换管理口令不会自动轮换数据密钥。

## HTTP 接口

仅接受 HTTPS POST 和 `Content-Type: application/json`。请求体上限 16 KiB。客户端禁止明文 HTTP 回退、跳过证书验证或将令牌加入 URL。时间字段 `expiresAt` 为 Unix 秒。下表中示例字段名区分大小写。

| 路径 | 请求体 | 200 响应 |
| --- | --- | --- |
| `/api/login` | `phone`、`code`、`deviceId`、`deviceName`、`platform` | `token`、`phone`、`expiresAt` |
| `/api/session` | `deviceId` | `phone`、`expiresAt` |
| `/api/logout` | `deviceId` | `{"ok":true}` |

所有请求字段均为字符串。`code` 保留前导零。`deviceId` 为首次安装时用安全随机源生成并持久化的 32 位小写十六进制字符串。`deviceName` 长度为 1 到 64 个可显示字符，避免使用手机号或患者信息。`platform` 仅接受 `windows` 或 `android`。验证与退出需在请求头携带 `Authorization: Bearer <token>`。错误响应为非 200 状态和 `{"error":"中文错误信息"}`。400 表示参数问题，401 表示无效授权或会话，409 表示设备冲突或已绑满，429 表示频率限制或锁定。网络错误与服务暂不可用应单独提示。

## 安全边界和测试

- 管理员口令使用随机盐和 PBKDF2-HMAC-SHA256 进行单向派生。手机号、设备名使用 [Fernet](https://cryptography.io/en/latest/fernet/) 加密，设备标识、验证码、令牌和限流键仅持久化密钥摘要。口令和密钥不随程序分发。密钥需要文件系统级别的保护。
- 管理页使用安全 Cookie、服务器端会话、同源校验和 CSRF 随机令牌。管理登录每 IP 每 15 分钟最多 5 次，全局最多 25 次。用户登录每 IP 每 5 分钟最多 30 次、每手机号最多 12 次。连续 5 次错误登录码使当前码作废并锁定 15 分钟。解锁仍受频率限制。管理端每账号 5 分钟最多生成 6 次登录码。
- SQLite `BEGIN IMMEDIATE` 在一个事务内校验、分配设备名额、消费验证码和签发令牌。数据库同时通过绑定槽位约束限制每账号最多两台。适用于单机本地文件系统，多副本各用独立数据库会破坏统一名额限制。
- [Waitress](https://flask.palletsprojects.com/en/stable/deploying/waitress/) 仅信任单跳本机代理。Nginx 必须重写来源地址和 HTTPS 协议头。默认不记录访问日志，外接负载均衡、应用监控和错误日志也应排除请求体、认证头、Cookie 和手机号。
- 本地验收无需连接任何线上服务器。测试在临时目录创建隔离数据库，覆盖两端共享设备名额、并发重放、第三台拒绝后解绑复用、过期、撤销、限流、口令和 CSRF 等行为。正式上线还需在目标主机核验 TLS、续期、后台登录与两端真实登录。

```bash
python3 -m venv .venv
.venv/bin/python -m pip install --only-binary=:all: -r requirements.txt
.venv/bin/python -m unittest -v test_auth
bash -n deploy.sh
```
