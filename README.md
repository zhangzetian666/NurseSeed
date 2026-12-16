# 护研智核 · NurseSeed 多端工作台及授权服务 1.8

面向护理科研与教学的浏览器、Windows x64 和 Android 工作台，配套手机号授权管理后台。另附独立的微信小程序 [nursebuddy 2.2](nursebuddy/) 和 [52 份 Word 资料](nursebuddy/resources/README.md)。微信小程序需自行绑定 AppID 并发布。

## 网页版

在电脑或手机上用新版浏览器访问 `https://你的服务地址/app/`。从网站根路径也可以进入。管理入口保留在 `/admin`。Windows 和 Android 旧版仍可登录。请更新到 1.8 使用新版资料卡和文献翻页。

登录表单随首页返回，浏览器同时预取科研工具，验证通过才启动工作台。统计、文档和 PPT 导出组件按需加载。遇到超时可在原浏览器重试。若通过代理访问明显偏慢，可仅将本站设为直连。不要清除站点数据，以免丢失本地项目或占用新设备名额。

![网页端登录](docs/web-login.png)

网页版复用现有的项目、文献、统计、写作、模板和资料库。支持 CSV、TSV、XLSX、题录和图片导入、Word 和 PPTX 下载，PDF 可在浏览器打印时另存。原始表格只在页面内存处理。网页项目按账号在浏览器本地加密保存，请在清除站点数据前导出成果。浏览器、电脑客户端和安卓应用之间不自动同步项目。

- 用户登录及文献索引请求使用同源 HTTPS 服务。检索词会转交所选公共索引。模型调用在确认后由浏览器直连用户配置的 HTTPS 服务，需允许跨域访问。密钥仅保留在本次页面会话，刷新后重新输入。
- [网页版首页](docs/web-home.png) · [手机浏览器](docs/web-mobile.png) · [安装与升级](server/README.md)。完整的 Ubuntu 包含网页客户端。`NurseSeed-web-1.8.zip` 只包含静态资源，需配合同源 1.8 授权 API 使用。
- 运行 `python scripts/web_assets.py` 构建网页。安装服务端 Python 依赖、Node.js、Playwright 和 Edge 后依次执行 `node tests/web-files.cjs`、`node tests/web-start.cjs` 和 `node tests/web.cjs`。可设置环境变量 `PYTHON` 指向 Python 解释器。后两项共用 127.0.0.1 的 18996 端口、临时测试库和模拟文献响应。

## 手机号登录

管理员在后台添加手机号并设置有效期。用户打开网页版、Windows 或 Android 1.8 客户端，输入已授权的 11 位大陆手机号即可登录。无需密码、验证码或短信。未授权、停用和过期的手机号均无法登录。

**手机号直接登录无法证明号码归属。** 知道有效手机号的人在有空余设备名额时也可以登录。请控制名单的知悉范围，避免使用真实患者信息。在需要核验使用者身份的环境中，应另行接入身份验证。

网页、Windows 和 Android 共用两个绑定名额。不同浏览器分别计数，同一设备重复登录不多占名额。换机时先在后台「设备管理」中解绑旧设备，再在新设备上输入手机号。退出登录、强制下线、会话过期都会保留绑定。要阻止再次登录，请停用该手机号。

用户会话最长 30 天，且不超过授权期限。客户端在启动和恢复前台时检查授权，在前台每 45 秒重新验证一次。停用后，服务端立即撤销该号码的全部会话，客户端下次验证时退出。失去连接时可以重新连接。

## 授权管理

![演示数据下的授权后台](docs/admin.png)

- **多人管理**　主管理员登录后，打开「管理员设置」→「添加管理员」，填写同事的独立账号、初始密码和自己的当前密码。仅主管理员可增删普通管理员。每位管理员都可管理授权和设备、查看日志、修改自己的账号和密码。删除管理员或修改其登录信息会撤销该账号的全部管理会话。
- **授权名单**　支持单条添加或一次粘贴最多 100 个号码，可备注科室、按尾号或备注搜索、筛选状态及延长有效期。有效期留空代表长期，填写日期则有效至该日结束（北京时间）。
- **小程序码**　主管理员从 `/admin?view=mini-code` 上传或撤下正式小程序码。客户端登录、恢复前台及前台每 45 秒核对版本，变化时才重新取图。暂无统一图片时使用本机设置或标明为资料目录的网页码。不要上传开发者工具的临时登录码或预览码。
- **操作日志**　保留最近 10,000 条记录，显示操作时间、操作人、掩码手机号、操作、平台和结果。用户端登录与退出单独标记。
- [Windows 本机体验与 Android USB 联调](tests/localdemo/README.md)使用独立的本机授权库。正式版两端构建时需指定同一个 HTTPS 服务地址，见 [Ubuntu 部署和管理](server/README.md)。网页和两端共用 1.8 后台。
- 设备以系统用户或应用安装生成的随机 ID 计数，清除应用数据或重装可能要先解绑。不能凭此标识验证物理硬件。后台控制的是新版客户端的授权会话，旧版单机程序和已经导出的本地文件不会被远程禁用。

[后台登录](docs/admin-login.png) · [设备列表](docs/admin-devices.png) · [管理员设置](docs/admin-settings.png) · [操作日志](docs/admin-logs.png) · [手机管理页面](docs/admin-mobile.png)

## 选题、检索与写作

![医护资源首页](docs/home.png)

1. 在「新建科研任务」选择角色、任务、科室、主题、材料和时间。任务卡给出下一步建议。选题页可整理 PICO 或 PECO 问题，并进行两独立组均值比较的样本量初估。
2. 点击首页「联网查文献」，输入关键词、作者、部分题名、DOI 或 PMID，也可粘贴 doi.org 和 PubMed 文章链接。结果在应用内逐批显示。打开摘要，勾选后点「加入项目」。先预览不会自动纳入证据表。摘要缺失时需查原文。
3. 在「数据统计」导入脱敏的 CSV、TSV 或 XLSX 首张表。旧 XLS 请在 Windows 打开或先转存。支持描述统计、Welch t、配对 t、列联表、Pearson 相关和一元线性回归。可导出异常清单、R 脚本与图表。品管圈提供十步向导、甘特图和柏拉图。
4. 在「论文写作」编辑初稿和综述，在「成果工具箱」整理申报、伦理、投稿和带教材料。文稿可导出 Word 或 PDF。安卓端使用系统文件选择器和系统打印中的另存为 PDF。切换页面前请保存草稿。

### 资料和草稿

「nursebuddy」可检索 124 份本机资料。72 张专业资料卡提供出处和应用说明，另有 52 份自制 Word 资料，包括 120 个选题的研究设计、文书范文、汇报讲稿、科研工具和 222 条术语。输入关键词时先查本机，点「联网查文献」再查询外部索引。科研助手的本机回答会列出相关的资料段落。资料和模板中的教学示例应与真实证据分开。

论文和综述会引用项目中手动纳入的记录，提供可用的来源链接。12 类成果工具可以根据项目资料生成文稿、查看独立教学范文和撤回更新。已有手写内容会保留。缺少数据时需要作者补充实测结果、核对原文和伦理信息。

搜索会核对标题、别名、正文和出处。可以试试「奥瑞姆 自我护理」「作者：Bandura」「跌倒 AND Morse」「心理弹性 OR 自我效能感」，也能输入全角的「ＰＨＱ－９」。打开资料卡可查看命中内容、原文出处及相关条目。使用 `node scripts/buddy-reading-pack.cjs` 可生成 72 份 Word 文档和可离线搜索的目录。

### 微信小程序 nursebuddy 2.2

独立小程序保留 52 份 Word 资料和文献检索，另有 32 个研究概念、16 个护理理论、8 份量表导读、10 份临床记录单和 6 本期刊的投稿指引。可在手机上设计问卷、估算样本量、计算描述统计，按工具提供的格式导出 Word 文档或 Excel 表格。量表导读附有来源和版本说明，正式使用前请核对原表及授权。

在仓库根目录运行 `node scripts/package-buddy.cjs`，即可在 `交付/` 生成 `nursebuddy-微信小程序-2.2.zip` 和 `SHA256SUMS-nursebuddy-2.2.txt`。解压后用微信开发者工具导入含 `project.config.json` 的目录。绑定 AppID、配置文献检索域名及验证方法见[小程序说明](nursebuddy/README.md)。

### 文献覆盖范围

中文自动检索使用 OpenAlex 和 Crossref，英文和 DOI 自动检索使用 PubMed、Europe PMC、Crossref 和 OpenAlex，PMID 自动查询 PubMed 和 Europe PMC。多数查询每页从每个索引取 15 条候选，按 DOI、PMID 或规范化题名和年份合并。每个来源最多查 10 页，翻页时保留已选条目。遇到限流或超时，可单独重试失败来源。适合快速发现题录，正式综述要另行核对检索策略、召回数量和原文。

万方、知网、维普网和中华医学会按钮会筛选本项目已导入的相应来源题录。未接入这四家数据库的实时授权接口。可在「导入题录」选择文件或粘贴合法获得的内容，选择实际来源后预览。支持常见 RIS、EndNote、RefWorks、NoteExpress、知网研学、GB/T 7714 期刊引用及带表头的 CSV / TSV。文件最大 3 MB，每批最多 500 条。检索不会自动打开外部网站。

[中英文文献检索预览](docs/literature.png) · [nursebuddy 资料库](docs/buddy.png) · [护理理论](docs/nursing-theory.png) · [小程序首页](docs/mini-22.png) · [小程序原文出处](docs/mini-reading.png)

## 汇报模板

在「医护资源 → 分类」或「汇报 PPT → 模板库」打开 12 类共 120 套，每套 14 页。统一标价 ¥19.90 / 套，试用期间可直接编辑、下载，未接订单或支付。

- 选择「完整示例」可找到每类首套共 12 个教学案例，含页内正文、图表和逐页讲者备注。模拟病例和示例数字仅供教学，文献精读的原文出处见讲者备注。其余 108 套提供按题目编写的可编辑结构，需填入实际材料。自拟标题或套用当前项目时不自动带入完整案例。
- 预览支持按正文、版式、场景搜索，逐页或长页浏览。原生 PPTX 中的章节导航可以在放映时点击，表格、柱形图、条形图和图中文字可编辑。可选择 6 种新风格或在编辑器中选择 6 种旧风格，封面支持本地照片，内页主图可从 [22 张授权照片](docs/photo-sources.md)中选取。
- 在「AI 生成 PPT」中粘贴分行大纲、Markdown 标题、段落和表格，点「填入示例」查看排版格式。本机排版无需调用模型。配置模型后，可先核对将要发送的材料，再生成含讲者备注的多页初稿。使用前请复核数据、出处和图片使用授权。

![医护 PPT 模板库](docs/gallery.png)

[封面](docs/preview.png) · [护理查房](docs/inside.png) · [鱼骨图](docs/fishbone.png) · [甘特图](docs/gantt.png) · [数据图表](docs/chart.png) · [Android 登录](docs/android-login.png) · [手机首页](docs/android-home.png) · [手机预览](docs/android-preview.png)

## 模型与数据

- 默认使用本机规则、模板及关键词检索。使用者可在「知识与授权」登记许可与到期日，已授权且匹配的摘录可进入模型发送预览。模型问答和 AI 扩写可在设置中配置兼容 Chat Completions 的模型名称、密钥和根地址。程序会追加 `/chat/completions`。支持 HTTPS 或本机回环 HTTP。未内置模型权重或密钥。医小演 AI 是独立外部网页入口。
- 用户登录时客户端向授权服务提交手机号、随机设备标识、设备名称和平台。科研项目和模型密钥不会发送给授权服务。检索时向相应索引发送检索词。模型调用需核对预览内容和服务商，可能产生费用。请勿输入患者身份信息，敏感字段检测只能辅助检查。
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
# 以下界面和模板检查用到 Playwright 及 Edge
node tests/deck-compose.cjs --browser
node tests/deck-studio.cjs
# 导出真实 PPTX，在同一目录生成不依赖服务的预览目录
node tests/deck-export.cjs --all
node scripts/deck-catalog.cjs build/deck-17 build/deck-17/index.html
# 分发时将 index.html 和同级 export 目录一起复制
node tests/chat.cjs
node tests/drafts.cjs
node tests/android-mini.cjs
node tests/calculations.cjs
node tests/buddy-office.cjs
node tests/buddy-literature.cjs
node tests/buddy-clinical.cjs
node tests/buddy-workbench.cjs
dotnet run --project tests/MetadataCheck
# 可选，实测四个公开检索来源
dotnet run --project tests/MetadataCheck -- --online
node tests/buddy-package.cjs
node tests/buddy-preview.cjs
# 如已配置 Playwright 与 Edge，可直接读取签名 APK 测试手机页面和模拟原生桥
node tests/android.cjs
node tests/android.cjs '交付/本机联调 1.8/护研智核 本机联调.apk'
# 需先按 tests/localdemo/README.md 构建管理后台
node tests/localdemo/check.cjs
./tests/smoke.ps1 -Published
./tests/smoke.ps1 -Published -Online

# 在已安装 server/requirements.txt 的环境中执行
python -m unittest discover -s server -p "test_*.py"
python tests/AccessCheck/check.py
dotnet run --project tests/WindowsCodeCheck
python scripts/package-server.py
```

`-Online` 依赖公共索引可用性。离线测试会在独立临时目录生成测试项目和导出文件，并用 Open XML SDK 校验 Office 文件。后台 EXE 的浏览器测试使用独立端口 18987 和 18988，.NET 登录集成测试使用 18997。Android 页面测试模拟原生桥，真机登录需另行验证。`package-server.py` 下载 Python 3.10 依赖并生成 Ubuntu 22.04 x86_64 压缩包及校验清单。构建产物保存在 `交付/`，本机联调文件位于 `交付/本机联调 1.8/`。管理员密码、密钥、用户数据和安卓签名文件不进入 Git。
