using System.Diagnostics;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
namespace NurseSeed;

internal static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        ApplicationConfiguration.Initialize();
        var testing = args.Contains("--self-test");
#if LOCAL_DEMO
        const string workspace = "NurseSeed-Demo";
#else
        const string workspace = "NurseSeed";
#endif
        using var mutex = new Mutex(true, testing ? Guid.NewGuid().ToString() : @"Local\" + workspace + ".Studio.v1", out var acquired);
        if (!acquired) { MessageBox.Show("护研智核已经打开，请切换至现有窗口。", "护研智核"); return 1; }
        var root = testing ? Path.Combine(Path.GetTempPath(), "NurseSeed-QA-" + Guid.NewGuid().ToString("N")) : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), workspace);
        Directory.CreateDirectory(root);
        using var window = new Studio(root, testing);
        Application.Run(window);
        return window.Result;
    }
}
internal sealed partial class Studio : Form
{
    const string Origin = "https://app.nurseseed.invalid/";
    readonly WebView2 browser = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(246, 249, 250) };
    readonly string root;
    readonly bool test;
    public int Result = 0;
    CoreWebView2 Web => browser.CoreWebView2;
    readonly System.Windows.Forms.Timer deadline = new() { Interval = 230000 };
    public Studio(string path, bool testing)
    {
        root = path; test = testing;
        Text = "护研智核 1.8  ·  NurseSeed";
#if LOCAL_DEMO
        Text += "  ·  仅供本机联调  ·  演示号码 13900000000";
#endif
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(1376, 858);
        MinimumSize = new Size(920, 650);
        if (test) { Result = 2; ShowInTaskbar = false; Opacity = 0; deadline.Tick += (_, _) => Close(); deadline.Start(); }
        Controls.Add(browser);
        Shown += async (_, _) =>
        {
            try { await StartAsync(); }
            catch (Exception e)
            {
                if (test) Log(e.ToString());
                else MessageBox.Show("请检查 Microsoft Edge WebView2 运行时是否已安装，且当前用户有本地写入权限。\n" + e.Message, Text);
                Result = 1; Close();
            }
        };
        FormClosing += (_, _) => deadline.Stop();
    }
    void Log(string s) => File.AppendAllText(Path.Combine(root, "qa.log"), s + "\n");
    async Task StartAsync()
    {
        var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(root, "WebView"));
        await browser.EnsureCoreWebView2Async(env);
        Web.Settings.AreDevToolsEnabled = false;
        Web.Settings.AreDefaultContextMenusEnabled = false;
        Web.Settings.AreBrowserAcceleratorKeysEnabled = false;
        Web.Settings.IsPasswordAutosaveEnabled = false;
        Web.Settings.IsGeneralAutofillEnabled = false;
        Web.Settings.IsStatusBarEnabled = false;
        Web.NewWindowRequested += (_, e) => e.Handled = true;
        Web.NavigationStarting += (_, e) => e.Cancel = !e.Uri.StartsWith(Origin, StringComparison.Ordinal);
        Web.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
        Web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
        Web.WebResourceRequested += (_, e) =>
        {
            var u = new Uri(e.Request.Uri);
            var name = u.AbsolutePath.TrimStart('/');
            if (name == "") name = "index.html";
            Stream? data = e.Request.Uri.StartsWith(Origin, StringComparison.Ordinal) && Regex.IsMatch(name, @"^[a-zA-Z0-9_.-]+$") ? Assembly.GetExecutingAssembly().GetManifestResourceStream(name) : null;
            var mime = Path.GetExtension(name) switch { ".jpg" => "image/jpeg", ".png" => "image/png", ".css" => "text/css", ".js" => "text/javascript", ".svg" => "image/svg+xml", ".html" => "text/html", _ => "text/plain" };
            e.Response = env.CreateWebResourceResponse(data, data == null ? 404 : 200, data == null ? "Missing" : "OK", $"Content-Type: {mime}; charset=utf-8\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");
        };
        Web.WebMessageReceived += OnMessage;
        Activated += async (_, _) =>
        {
            if (test || IsDisposed || space.Length == 0 || Web.Source?.StartsWith(Origin, StringComparison.Ordinal) != true) return;
            try { await Web.ExecuteScriptAsync("window.nurseResume?.()"); }
            catch (Exception e) when (e is InvalidOperationException or System.Runtime.InteropServices.COMException) { }
        };
        Web.Navigate(Origin + (test ? (Environment.GetCommandLineArgs().Contains("--network-test") ? "?qa=1&net" : "?qa=1") : ""));
    }
    string ReadSecret(string name)
    {
        var file = Path.Combine(root, name + ".dpapi");
        if (!File.Exists(file)) return "";
        return Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(file), null, DataProtectionScope.CurrentUser));
    }
    void WriteSecret(string name, string text)
    {
        var file = Path.Combine(root, name + ".dpapi");
        var data = ProtectedData.Protect(Encoding.UTF8.GetBytes(text), null, DataProtectionScope.CurrentUser);
        File.WriteAllBytes(file + ".tmp", data);
        if (File.Exists(file)) File.Replace(file + ".tmp", file, null); else File.Move(file + ".tmp", file);
    }
    async void OnMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs args)
    {
        if (!args.Source.StartsWith(Origin, StringComparison.Ordinal)) return;
        int id = 0;
        try
        {
            using var doc = JsonDocument.Parse(args.WebMessageAsJson);
            var msg = doc.RootElement;
            id = msg.GetProperty("id").GetInt32();
            string Arg(string key) => msg.TryGetProperty(key, out var item) ? item.GetString() ?? "" : "";
            object? value = true;
            var op = Arg("op");
            if (op is "login" or "session" or "logout") value = await Authenticate(op, Arg("phone"));
            else if (!Authorized) throw new Exception("登录已过期，请重新登录。");
            else switch (op)
                {
                    case "init": value = new { state = ReadSecret(SpaceFile("workspace")), hasKey = ReadSecret(SpaceFile("model-key")).Length > 0, test }; break;
                    case "save": WriteSecret(SpaceFile("workspace"), Arg("state")); break;
                    case "credentials": WriteSecret(SpaceFile("model-key"), Arg("key")); break;
                    case "ask": value = await Sources.Ask(Arg("url"), Arg("model"), ReadSecret(SpaceFile("model-key")), Arg("text")); break;
                    case "search":
                        {
                            var source = Arg("source");
                            var query = Arg("query");
                            var field = Arg("field");
                            // Existing calls (including the EXE smoke test) still expect an array.
                            if (!msg.TryGetProperty("page", out var page))
                                value = await Sources.Search(source, query, field);
                            else if (page.ValueKind == JsonValueKind.Number && page.TryGetInt32(out var number))
                                value = await Sources.SearchPage(source, query, field, number, Arg("cursor"));
                            else throw new ArgumentException("请使用有效的检索页码。");
                            break;
                        }
                    case "verify": value = await Sources.Verify(Arg("doi"), Arg("pmid")); break;
                    case "miniCode": value = await MiniCode(Arg("sha256")); break;
                    case "mini": value = ChooseMini(); break;
                    case "coverPhoto": value = ChooseCover(); break;
                    case "bibliography": value = OpenBibliography(); break;
                    case "sheet": value = OpenSheet(); break;
                    case "export": value = Export(Arg("name"), Arg("data")); break;
                    case "pdf":
                        {
                            string? dest = ChooseFile(Arg("name"));
                            if (dest == null) { value = false; break; }
                            var settings = Web.Environment.CreatePrintSettings(); settings.ShouldPrintBackgrounds = true;
                            value = await Web.PrintToPdfAsync(dest, settings); break;
                        }
                    case "open":
                        {
                            var link = new Uri(Arg("url"));
                            string[] hosts = ["openalex.org", "europepmc.org", "pubmed.ncbi.nlm.nih.gov", "doi.org", "pmc.ncbi.nlm.nih.gov", "www.ncbi.nlm.nih.gov", "meshb.nlm.nih.gov", "www.cnki.net", "kns.cnki.net", "www.cqvip.com", "qikan.cqvip.com", "www.yiigle.com", "rs.yiigle.com", "www.wanfangdata.com.cn", "s.wanfangdata.com.cn", "d.wanfangdata.com.cn"];
                            bool resource = link.AbsoluteUri is "https://yixiaoyan.com/?distId=655";
                            if (link.Scheme != "https" || !link.IsDefaultPort || link.UserInfo != "" || (!hosts.Contains(link.Host) && !resource)) throw new Exception("仅可打开受支持的文献来源或资源主页。");
                            if (!test) Process.Start(new ProcessStartInfo(link.AbsoluteUri) { UseShellExecute = true }); break;
                        }
                    case "qa" when test: Log(Arg("text")); break;
                    case "snap" when test:
                        {
                            using var output = File.Create(Path.Combine(root, Path.GetFileName(Arg("name")) + ".png"));
                            await Web.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, output); break;
                        }
                    case "finish" when test: Log(Arg("text")); Result = Arg("text") == "PASS" ? 0 : 1; Close(); return;
                    default: throw new Exception("未知操作");
                }
            if (!IsDisposed) Web.PostWebMessageAsJson(JsonSerializer.Serialize(new { id, value }));
        }
        catch (Exception e)
        {
            if (test) Log(e.ToString());
            string error = e is TaskCanceledException ? "请求超时，请检查网络连接后重试。" : e.Message;
            if (!IsDisposed) Web.PostWebMessageAsJson(JsonSerializer.Serialize(new { id, error }));
        }
    }
}
