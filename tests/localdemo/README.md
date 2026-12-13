# Windows 本机联调后台

## 使用方法

1. 将 `启动授权后台.exe` 和 `护研智核 本机联调.exe` 放在同一目录。双击前者，保持控制台窗口打开，无需管理员权限。首次运行时解压内置运行环境需要几秒钟。
2. 等待后台完成自检。默认浏览器会打开 <http://127.0.0.1:18787/admin>，同时启动联调客户端。若浏览器或客户端未打开，请手动打开上述地址或启动同一目录内的客户端。
3. 在管理页输入控制台中本次生成的临时管理口令。使用预授权的 `13900000000` 点击「生成登录码」。在客户端输入该手机号及 8 位登录码。码有效期为 5 分钟，一次成功使用后失效。
4. 可在管理页测试停用、解绑、强制下线等操作。结束时关闭后台控制台、按 Ctrl+C 或输入 `stop` 回车。后端使用内存 SQLite，退出即丢弃账号、登录码及会话。再次运行会生成全新的口令和密钥，仍预置测试号。客户端如保留旧登录状态，重新验证时会失效。

此程序只监听本机 IPv4 回环地址，拒绝不同来源的网页请求。演示端的 HTTP 适配、独立 Cookie 和测试号仅存在于本目录的包装器中。正式服务保留 HTTPS 和持久化数据库。无需安装证书、开放防火墙或配置代理。请仅使用模拟数据，不要将本程序通过端口转发或反向代理对外提供服务。

## 可选的 Android USB 联调

安装同目录的「护研智核 本机联调.apk」。此包名为 `com.nurseseed.studio.demo`，可与正式包并存。电脑保持后台窗口开启。使用可信的测试手机和电脑，通过 USB 数据线连接，手机开启 USB 调试并确认本机授权。使用 [Android Platform Tools](https://developer.android.com/tools/releases/platform-tools) 中的 adb 将手机回环端口转到本机，避免把后台开放到局域网。参考 [Android 本地服务连接说明](https://developer.android.com/develop/ui/views/layout/webapps/access-local-server)。

```powershell
adb devices
adb reverse tcp:18787 tcp:18787
```

如有多部设备，为相应命令加入 `-s 设备序列号`。打开手机「护研智核联调」，在电脑后台为同一个演示号重新生成一个登录码，在手机输入。Windows 和 Android 每次登录各用一个新码。可在后台检查两个绑定名额并测试解绑。结束后执行 `adb reverse --remove tcp:18787` 并按需关闭手机 USB 调试。手机仅连接同一 Wi-Fi 无法访问本机后台。正式版本使用独立 HTTPS 服务。

## 复现构建

在 Windows 11 x64 仓库根目录运行以下 PowerShell 命令，使用 64 位 Python 3.12。初次安装构建依赖需要可用的软件源。后台 EXE 运行时不需要安装 Python。

```powershell
py -3.12 -m venv build/localdemo-venv
$python = 'build/localdemo-venv/Scripts/python.exe'
& $python -m pip install --only-binary=:all: -r server/requirements.txt PyInstaller==6.22.3
& $python tests/localdemo/build.py
./build.ps1 -LocalDemo
./build-android.ps1 -LocalDemo -SdkRoot $env:ANDROID_HOME
```

构建会读取 `server/` 中的 Python 模块、模板、静态样式和 `src/app.ico`，并在 `交付/本机联调/` 生成后台 EXE 和依赖许可文件。客户端由主项目单独构建。不要把本目录打包进 Ubuntu 正式部署包。

## 本机验证

仅启动后台时，在 PowerShell 中执行 `& '交付/本机联调/启动授权后台.exe' --no-open`。它会跳过自动打开浏览器和启动客户端。测试结束后先停止后台，再运行下列自动化检查，以免占用同一端口。

自动化检查依赖 Node.js、Playwright 和本机 Microsoft Edge。在已提供 Playwright 的环境中可直接执行最后一行。脚本分两次启动 EXE，通过内存管道读取随机口令，不将其写入文件或测试输出。

```powershell
npm install --prefix build/localdemo-browser playwright
$env:NODE_PATH = (Resolve-Path build/localdemo-browser/node_modules).Path
node tests/localdemo/check.cjs
```

检查覆盖管理表单、跨站请求拒绝、双端登录、第三台拒绝后登录码保留、解绑、停用及重新启动清空会话。测试中的 Windows 和 Android 请求使用模拟设备标识，无须连接真实手机。
