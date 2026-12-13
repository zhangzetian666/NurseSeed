# nursebuddy 2.0

护理科研微信小程序。首页可查 52 份项目自制 Word 资料，含 12 个科室的 120 个选题与设计示例、12 套文书、12 套八页汇报讲稿、4 组互动自测、4 份科研工具及 222 条术语。示例仅作科研学习与教学演练，请辨别模拟情境、核对原文，不把范文当成真实经历或研究结果。

## 本机使用

在微信开发者工具选择「小程序 → 导入项目」，指向含 project.config.json 的目录，使用自己的小程序 AppID。无须配置云开发或提供 AppSecret。客户端不会向用户索取手机号，收藏、浏览和文档打开记录、测验成绩及主动保存的 PICO 草稿留在当前设备。请勿填写身份信息或个人病历。

打开资料可查看全文、复制、收藏和下载。Word 内容在包内，通过微信文档预览菜单另存或转发，重复打开复用同一文件路径，不设下载次数限制。分享只包含资料编号或工具入口。

## 联网查文献

输入关键词、题名、作者、DOI 或 PMID。点击检索会把检索词发送至相应的公共学术索引。返回的题录可直接浏览，摘要与开放全文取决于来源是否提供。未对接需单独授权的收费数据库。微信中可复制文章链接在浏览器核查。

正式使用前，在小程序的开发管理、开发设置、服务器域名中将以下两个地址加入 request 合法域名，并刷新开发者工具的项目配置。

- https://api.crossref.org
- https://www.ebi.ac.uk

若域名尚未生效或索引超时，本机资料库和下载仍能使用。不要关闭域名或证书安全校验。真机确认下载、分享、联网和隐私说明，再由账号负责人提交审核。临时预览码仅用于预览，发布后使用公众平台下载的正式小程序码。

## 从仓库构建

仓库保留 touristappid。依次运行 `node scripts/resources.cjs`、`node scripts/buddy-preview.cjs`、`node scripts/package-buddy.cjs --appid 你的小程序AppID`。AppID 只写入本次交付 ZIP。不要提交个人配置、AppSecret 或登录资料。使用 `node tests/check.cjs`、`node tests/buddy-package.cjs`、`node tests/buddy-preview.cjs`、`node tests/buddy-literature.cjs` 验证。电脑装有微信开发者工具时，可运行 `./scripts/check-buddy-wechat.ps1` 独立检查 WXML、WXSS。

资源由 scripts/resources.cjs 与同目录 buddy-topics.cjs、buddy-examples.cjs 生成；更新时保留原编号。resources/ 仅用于独立下载，正式打包不重复打入。图片用 Node 和 sharp 运行 scripts/buddy-art.cjs 生成。
