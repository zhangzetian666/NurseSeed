# 护研智核 1.6 · 本机联调

## 登录

1. 双击「护研智核管理后台.exe」，保持服务窗口开启。浏览器会自动打开 [本机后台](http://127.0.0.1:18788/admin)。如果没有自动打开，请在同一台电脑上使用此链接。
2. 第一次打开时创建主管理员账号和密码。账号为 3 至 32 位英文字母、数字、点、短横线或下划线，联调版密码为 4 至 128 个字符，建议使用长密码。正式版密码最少 12 个字符。请自己设置并妥善保管。后续使用同一账号和密码登录。
3. 首次创建账号时会自动添加演示手机号，可在「手机号管理」查看。若已删除，请使用「添加授权」或「批量授权」登记测试号码。可填写科室备注和有效期，留空为长期授权。批量时每行一个号码，最多 100 个，重复号码自动跳过。
4. 打开「护研智核 本机联调.exe」，输入名单中的有效手机号即可登录。无需验证码、短信或密码。**手机号本身无法证明使用者身份。** 知道有效手机号的人在有空余设备名额时也能登录。联调请仅用测试账号及模拟数据。
5. Windows 和 Android 共用两个绑定名额，同一设备再次登录不多占名额。第三台会被拒绝。换机时在「设备管理」解绑旧设备，再登录新设备。退出登录和强制下线保留设备绑定。需要阻止再次登录时，请停用该手机号。
6. 主管理员可在「小程序码」上传、替换或移除自有 nursebuddy 正式版小程序码。图片支持 PNG 或 JPEG，最大 2 MB，宽高均不超过 2048 像素。1.6 联调客户端在登录或会话检查时同步当前版本。联调后台的操作只影响本机联调环境。
7. 在网页点击「退出登录」仅结束当前管理会话。需要停止服务时，在服务窗口中输入 `stop` 并回车。账号、授权、设备和日志会保留。

## 添加第二位管理员

使用主管理员账号登录，进入「管理员设置」→「添加管理员」，填写同事的独立账号、初始密码、确认密码及自己的当前密码。点击「创建管理员账号」。可用同一台电脑上的浏览器隐私窗口测试新账号，避免沿用主管理员的会话。建议首次登录后在「我的登录信息」修改密码。

普通管理员可以管理手机号及设备、查看操作日志和修改自己的账号密码。只有主管理员可以新增或删除其他管理员。修改自己的登录信息会退出该账号的所有会话。删除管理员会立即撤销该账号的管理会话，保留已授权的用户与设备记录。

在「操作日志」可查看操作时间、操作人、掩码手机号、操作、平台和结果，最多保留最近 10,000 条。用户登录和退出显示为「用户端」。管理会话为 30 分钟，用户会话最长 30 天，且不超过授权有效期。到期或停用后原会话失效，延期或启用后需重新登录。

## 数据和版本

- 请仅使用演示信息。账号配置通过当前 Windows 用户的 DPAPI 保护。数据在 `%LOCALAPPDATA%\NurseSeed-Admin`，包括 `settings.dpapi` 和 `accounts.sqlite3`。备份时先停止服务后复制整个目录。更换系统账户或重装系统可能无法解密。删除配置会影响访问已有数据。
- 客户端工作区单独放在 `%LOCALAPPDATA%\NurseSeed-Demo`。联调环境与正式服务器独立。演示数据不会自动同步到正式环境。
- 从 1.3 或 1.4 升级时，请先停止旧后台、备份整个目录，再启动 1.6。1.3 的原管理员会成为主管理员，原有授权、绑定和有效会话保留。1.2 本机后台只在内存中保存数据，关闭旧服务前请记录要保留的测试号码，在新版中重新添加。请同时升级两端客户端，旧客户端可能仍显示验证码输入框。
- 管理页面在端口 18788，用户端接口在 18787。请避免同时启动两版。若旧版占用 18787，新后台可先管理账号，待原端口释放后会自动接入用户端。
- 启动器仅绑定本机 IPv4 回环地址，拒绝其他来源的页面请求。无需管理员权限、安装证书或开放入站端口。正式服务使用独立 HTTPS 地址，部署详见 [服务端说明](../../server/README.md)。

## 可选的 Android USB 联调

安装同目录的「护研智核 本机联调.apk」。包名为 `com.nurseseed.studio.demo`，可与正式包并存。使用可信的测试手机和电脑连接 USB 数据线，手机开启 USB 调试并确认本机授权。使用 [Android Platform Tools](https://developer.android.com/tools/releases/platform-tools) 中的 adb 将手机回环端口转到本机。参考 [Android 本地服务连接说明](https://developer.android.com/develop/ui/views/layout/webapps/access-local-server)。

```powershell
adb devices
adb reverse tcp:18787 tcp:18787
```

多部设备时为命令加 `-s 设备序列号`。打开手机「护研智核联调」，在手机上输入与 Windows 相同的演示手机号。若已有一台 Windows 设备绑定，手机会占用第二个名额。请勿转发管理端口。结束后执行 `adb reverse --remove tcp:18787` 并按需关闭手机 USB 调试。手机仅连接同一 Wi-Fi 无法访问本机后台。

## 构建和测试

在 Windows x64 仓库根目录，使用 Python 3.12、PowerShell 7、.NET 10、JDK 17、Android SDK 35。设置 `JAVA_HOME` 和 `ANDROID_HOME`。下列脚本将管理后台、Windows 联调客户端和 Android 联调 APK 写入 `交付/本机联调 1.6/`。管理后台通过 `server/requirements.txt` 安装 Pillow，用于校验和重新编码小程序码。最终使用者无需安装 Python。

```powershell
py -3.12 -m venv build/localdemo-venv
$python = 'build/localdemo-venv/Scripts/python.exe'
& $python -m pip install --only-binary=:all: -r server/requirements.txt PyInstaller==6.22.3
& $python tests/localdemo/build.py
./build.ps1 -LocalDemo
./build-android.ps1 -LocalDemo -SdkRoot $env:ANDROID_HOME
```

`--no-open` 只启动后台，不自动打开浏览器。下列测试需要 Node.js、Playwright 和本机 Microsoft Edge。后台浏览器测试使用独立的临时目录和端口 18987、18988，两次启动后台 EXE，检查首次设置、多管理员权限、双端登录、设备限制、重启后的数据保留和小程序码上传、取图与移除。.NET 登录测试使用 18997。Android 页面测试模拟客户端接口，USB 真机登录需单独验证。

```powershell
npm install --prefix build/localdemo-browser playwright
$env:NODE_PATH = (Resolve-Path build/localdemo-browser/node_modules).Path
node tests/localdemo/check.cjs
node tests/android.cjs '交付/本机联调 1.6/护研智核 本机联调.apk'
& $python -m unittest discover -s server -p test_auth.py
& $python tests/AccessCheck/check.py
```

若只需在临时目录构建并验证联调后台，可在同一环境中运行以下命令。此过程不覆盖交付目录。

```powershell
& $python tests/localdemo/build.py --dist build/localdemo-output
node tests/localdemo/check.cjs 'build/localdemo-output/护研智核管理后台.exe'
```
