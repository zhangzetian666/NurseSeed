# 护研智核 · NurseSeed 客户端 1.2 / 授权后台 1.3

面向护理科研与教学的 Windows x64 和 Android 工作台，配套手机号授权管理后台。另附独立的微信小程序 [nursebuddy](nursebuddy/) 和 [52 份 Word 资料](nursebuddy/resources/README.md)。微信小程序需自行绑定 AppID 并发布。

## 手机号登录

管理员使用固定账号密码登录后台。修改密码后会撤销已有的管理员会话。管理员在网页中添加手机号、生成 8 位一次性登录码，核实使用者身份后通过私密渠道交付。登录码 5 分钟内有效。新码会替换旧码。当前没有接入短信服务或微信 OAuth。

每个号码在 Windows 和 Android 合计最多绑定两台设备。第三台设备被拒后，原码在有效期内仍可重试。退出登录和强制下线保留绑定，换机时请用「解绑并下线」。客户端在启动和恢复前台时检查授权，在前台每 45 秒重新验证一次。用户会话最长 30 天，且不超过手机号授权期限。停用在服务端立即生效，客户端下次验证时退出。失去连接时可以重新连接。

![演示数据下的授权后台](docs/admin.png)

- [本机体验步骤](tests/localdemo/README.md)、[后台登录](docs/admin-login.png)、[设备列表](docs/admin-devices.png)和[手机管理页面](docs/admin-mobile.png)。本机联调版首次启动设置管理员账号和密码，此后可直接登录。授权记录保存在本机，可批量授权、备注科室、设置或延长有效期、筛选账号、管理设备并查看操作日志。
- [Ubuntu 服务部署和管理](server/README.md)。生产版本构建时指定同一 HTTPS 地址，登录前不加载工作区。管理员口令、服务端密钥、用户数据库和安卓签名文件不进入 Git。
- 设备以系统用户或应用安装生成的随机 ID 计数，清除应用数据或重装可能要先解绑。不能凭此标识验证物理硬件。后台控制的是新版客户端的授权会话，旧版单机程序和已经导出的本地文件不会被远程禁用。

## 选题、检索与写作

![医护资源首页](docs/home.png)

1. 在「新建科研任务」选择角色、任务、科室、主题、材料和时间。任务卡给出下一步建议。选题页可整理 PICO 或 PECO 问题，并进行两独立组均值比较的样本量初估。
2. 在「文献检索」输入关键词、作者、部分题名或 DOI。可切换检索字段，也可粘贴 doi.org 链接或输入「作者：李小妹」。结果在应用内逐批显示。打开摘要，勾选后点「加入项目」。先预览不会自动纳入证据表。摘要缺失时需查原文。
3. 在「数据统计」导入脱敏的 CSV、TSV 或 XLSX 首张表。旧 XLS 请在 Windows 打开或先转存。支持描述统计、Welch t、配对 t、列联表、Pearson 相关和一元线性回归。可导出异常清单、R 脚本与图表。品管圈提供十步向导、甘特图和柏拉图。
4. 在「论文写作」编辑初稿和综述，在「成果工具箱」整理申报、伦理、投稿和带教材料。文稿可导出 Word 或 PDF。安卓端使用系统文件选择器和系统打印中的另存为 PDF。切换页面前请保存草稿。

### 文献覆盖范围

中文自动检索使用 OpenAlex 和 Crossref，英文使用 PubMed、Europe PMC 和 Crossref，DOI 自动查询四个索引。每库最多取 15 条，按 DOI、PMID 或规范化题名和年份合并。不同索引可能超时或限流，可换来源重试。适合快速发现题录，正式综述要另行核对检索策略、召回数量和原文。

万方、知网、维普网和中华医学会按钮会筛选本项目已导入的相应来源题录。未接入这四家数据库的实时授权接口。可在「导入题录」选择文件或粘贴合法获得的内容，选择实际来源后预览。支持常见 RIS、EndNote、RefWorks、NoteExpress、知网研学、GB/T 7714 期刊引用及带表头的 CSV / TSV。文件最大 3 MB，每批最多 500 条。检索不会自动打开外部网站。

[中英文文献检索预览](docs/literature.png) · [nursebuddy 资料库](docs/buddy.png)

## 汇报模板

共 12 类、120 个主题，模板默认 14 页。各场景共用 6 种封面结构、10 组配色及[公开授权照片](docs/photo-sources.md)。允许更换自有封面照片。首页卡片、逐页预览和 PPTX 导出共享排版逻辑。目录与导航可跳转，内页按场景组合时间轴、护理评估表、双栏对照、鱼骨图、甘特图、可编辑数据图表和讲者备注。示例数据仅供排版演示。统一标价 ¥19.90 / 套，试用期可直接编辑和导出，未接订单或支付。

![医护 PPT 模板库](docs/gallery.png)

[封面](docs/preview.png) · [护理查房](docs/inside.png) · [鱼骨图](docs/fishbone.png) · [甘特图](docs/gantt.png) · [数据图表](docs/chart.png) · [Android 登录](docs/android-login.png) · [手机首页](docs/android-home.png) · [手机预览](docs/android-preview.png)

## 模型与数据

- 默认使用本机规则、模板及关键词检索。使用者可在「知识与授权」登记许可与到期日，已授权且匹配的摘录可进入模型发送预览。模型问答和 AI 扩写可在设置中配置兼容 Chat Completions 的模型名称、密钥和根地址。程序会追加 `/chat/completions`。支持 HTTPS 或本机回环 HTTP。未内置模型权重或密钥。医小演 AI 是独立外部网页入口。
- 登录服务收取账号、一次性码及设备标识，不接收科研项目或模型密钥。检索时向相应索引发送检索词。模型调用需核对预览内容和服务商，可能产生费用。请勿输入患者身份信息，敏感字段检测只能辅助检查。
- Windows 工作区用当前用户 DPAPI 加密，位于 `%LOCALAPPDATA%\NurseSeed`。联调工作区单独使用 `NurseSeed-Demo`。Android 使用应用私有目录和 Android Keystore。各手机号分开保存，不在两端同步，不自动继承旧单机版未绑定账号的数据。升级前请在原版本导出所需成果。
- 原始统计表仅在会话内处理，保存的摘要和文稿会保留。导出文件未加密。切换账户、卸载或清除数据前先导出成果。正式使用时请复核统计假设、伦理审批、临床依据和版权许可。

## 构建与验证

Windows 端需要 .NET 10 SDK 与 Edge WebView2。Android 构建需要 Windows PowerShell 7、JDK 17、Android SDK Platform 35 和 Build Tools 35.0.0。将 `JAVA_HOME` 指向 JDK，`ANDROID_HOME` 指向 SDK。客户端最低支持 Android 8.0，并需较新的 Android System WebView。安装包使用本机长期签名，更新时需保留 `%LOCALAPPDATA%\NurseSeedSigning` 中的密钥和对应 Windows 用户 DPAPI 环境。Windows EXE 未签名。

```powershell
# 正式版，请替换为实际授权服务地址，两端相同
./build.ps1 -AuthUrl https://auth.example.com
./build-android.ps1 -AuthUrl https://auth.example.com -SdkRoot $env:ANDROID_HOME

# 本机联调。后台启动器的构建步骤见 tests/localdemo/README.md
./build.ps1 -LocalDemo
./build-android.ps1 -LocalDemo -SdkRoot $env:ANDROID_HOME

# 检查 1,680 页模板、统计、题录和小程序，再用临时目录检查发布版
node tests/check.cjs
# 如已配置 Playwright 与 Edge，可直接读取签名 APK 测试手机页面和模拟原生桥
node tests/android.cjs
node tests/android.cjs '交付/本机联调/护研智核 本机联调.apk'
./tests/smoke.ps1 -Published
./tests/smoke.ps1 -Published -Online

# 在已安装 server/requirements.txt 的环境中执行
python -m unittest discover -s server -p test_auth.py
python tests/AccessCheck/check.py
python scripts/package-server.py
```

`-Online` 依赖公共索引可用性。离线测试会在独立临时目录生成测试项目和导出文件，并用 Open XML SDK 校验 Office 文件。集成测试需要本机端口 18787 空闲。`package-server.py` 生成 Ubuntu 22.04 x86_64 授权服务压缩包，附 Python 3.10 依赖及校验清单。构建产物保存在 `交付/`，原始需求页和用户数据不进仓库。
