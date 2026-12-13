# 护研智核管理后台 1.3 · 本机联调

## 登录

1. 双击「护研智核管理后台.exe」，保持服务窗口开启。浏览器会自动打开 [本机后台](http://127.0.0.1:18788/admin)。如果没有自动打开，请在同一台电脑上使用此链接。
2. 第一次打开时创建管理员账号和密码。账号为 3 至 32 位英文字母、数字、点、短横线或下划线，联调版密码为 4 至 128 个字符，建议使用长密码。公网版密码最少 12 个字符。请自己设置并妥善保管，无需发给他人。后续使用同一账号密码登录，仍在会话有效期内可直接进入。管理员设置中可更改账号和密码，修改后需重新登录。
3. 点击「添加授权」或「批量授权」。可填写科室备注和有效期，留空为长期授权。批量时每行一个手机号，最多 100 个。演示号 `13900000000` 在首次创建账号时已预置，可以删除。
4. 在名单中「生成登录码」。打开「护研智核 本机联调.exe」，输入演示手机号及 8 位登录码。每个码最长 5 分钟有效，成功一次即失效。新码替换旧码，系统不会自动发短信。
5. Windows 和 Android 共用两个绑定名额。「强制下线」保留绑定，换机选择「解绑」。可按手机号、尾号、科室或授权状态筛选。操作日志中手机号会脱敏。
6. 退出管理网页只结束当前管理员会话。需要停止服务时，在服务窗口中输入 `stop` 并回车。账号、密码校验信息、授权、设备和日志会保留。

## 数据和版本

- 请仅使用演示信息。账号配置通过当前 Windows 用户的 DPAPI 保护。数据在 `%LOCALAPPDATA%\NurseSeed-Admin`，包括 `settings.dpapi` 和 `accounts.sqlite3`。备份时先停止服务后复制整个目录。更换系统账户或重装系统可能无法解密。删除配置会影响访问已有数据。
- 客户端工作区单独放在 `%LOCALAPPDATA%\NurseSeed-Demo`。联调环境与正式服务器独立。演示数据不会自动同步到正式环境。
- 1.2 本机后台数据仅在进程内存在。旧版还在运行时，请先记录要保留的号码，关闭旧服务后在 1.3 重新添加。不要同时启动两版。1.3 管理页面在 18788，客户端接口在 18787。若旧版仍占用 18787，新后台可先管理账号，待原端口释放后会自动接入用户端。旧会话需重新发码登录。
- 启动器仅绑定本机 IPv4 回环地址，拒绝其他来源的页面请求。无需管理员权限、安装证书或开放入站端口。正式服务使用独立 HTTPS 地址，部署详见 [服务端说明](../../server/README.md)。

## 可选的 Android USB 联调

安装同目录的「护研智核 本机联调.apk」。包名为 `com.nurseseed.studio.demo`，可与正式包并存。使用可信的测试手机和电脑连接 USB 数据线，手机开启 USB 调试并确认本机授权。使用 [Android Platform Tools](https://developer.android.com/tools/releases/platform-tools) 中的 adb 将手机回环端口转到本机。参考 [Android 本地服务连接说明](https://developer.android.com/develop/ui/views/layout/webapps/access-local-server)。

```powershell
adb devices
adb reverse tcp:18787 tcp:18787
```

多部设备时为命令加 `-s 设备序列号`。打开手机「护研智核联调」，在电脑后台为同一演示号重新发码，在手机输入。请勿转发管理端口。结束后执行 `adb reverse --remove tcp:18787` 并按需关闭手机 USB 调试。手机仅连接同一 Wi-Fi 无法访问本机后台。

## 构建和测试

在 Windows x64 仓库根目录，使用 Python 3.12、PowerShell 7、.NET 10、JDK 17、Android SDK 35。打包后使用者无需安装 Python。启动器先生成在 `交付/本机联调 1.3`。Windows 和安卓联调客户端仍为 1.2 版，兼容新版后台，将联调客户端和许可复制到后台所在目录即可。

```powershell
py -3.12 -m venv build/localdemo-venv
$python = 'build/localdemo-venv/Scripts/python.exe'
& $python -m pip install --only-binary=:all: -r server/requirements.txt PyInstaller==6.22.3
& $python tests/localdemo/build.py
./build.ps1 -LocalDemo
./build-android.ps1 -LocalDemo -SdkRoot $env:ANDROID_HOME
```

`--no-open` 只启动后台。下列自动化测试在一次性测试目录运行两次 EXE，使用独立端口 18987 和 18988，不修改正在使用的配置。需要 Node.js、Playwright 和本机 Microsoft Edge。

```powershell
npm install --prefix build/localdemo-browser playwright
$env:NODE_PATH = (Resolve-Path build/localdemo-browser/node_modules).Path
node tests/localdemo/check.cjs
```
