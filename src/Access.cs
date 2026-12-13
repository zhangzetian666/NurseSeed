using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace NurseSeed;

internal sealed partial class Studio
{
    static readonly HttpClient AuthClient = new(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false })
    { Timeout = TimeSpan.FromSeconds(13), MaxResponseContentBufferSize = 16384 };
    static readonly string AuthUrl = typeof(Studio).Assembly.GetCustomAttributes<AssemblyMetadataAttribute>()
        .FirstOrDefault(a => a.Key == "NurseSeedAuth")?.Value ?? "";
    readonly SemaphoreSlim authLock = new(1, 1);
    long lastCheck;
    string space = "";
    string SpaceFile(string name) => test ? name : space.Length != 0 ? name + "-" + space : throw new Exception("请登录后使用。");
    bool Authorized => test || (space.Length > 0 && Environment.TickCount64 - lastCheck < 90000);
    async Task<object> Authenticate(string op, string phone)
    {
        if (test) return new { authenticated = true };
        await authLock.WaitAsync();
        try
        {
            var token = op == "login" ? "" : ReadSecret("session");
            if (op == "logout") { space = ""; WriteSecret("session", ""); }
            if (op != "login" && token.Length == 0) return new { authenticated = false };
#if ACCESS_CHECK && LOCAL_DEMO
            if (AuthUrl != "http://127.0.0.1:18997") throw new Exception("无效的测试地址。");
#elif LOCAL_DEMO
            if (AuthUrl != "http://127.0.0.1:18787")
                throw new Exception("联调版仅支持本机授权后台。");
#else
            if (!Uri.TryCreate(AuthUrl, UriKind.Absolute, out var uri) || uri.Scheme != "https" || uri.UserInfo != "" || uri.GetLeftPart(UriPartial.Authority) != AuthUrl)
                throw new Exception("此版本尚未配置授权服务。");
#endif
            var deviceId = ReadSecret("device");
            if (deviceId.Length == 0) { deviceId = Guid.NewGuid().ToString("N"); WriteSecret("device", deviceId); }
            using var req = new HttpRequestMessage(HttpMethod.Post, AuthUrl + "/api/" + op);
            if (op == "login")
            {
                if (!Regex.IsMatch(phone, @"^1[3-9][0-9]{9}$")) throw new Exception("请核对 11 位手机号。");
                req.Content = JsonContent.Create(new { phone, deviceId, platform = "windows", deviceName = "Windows 电脑 · " + deviceId[..6] });
            }
            else
            {
                req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
                req.Content = JsonContent.Create(new { deviceId });
            }
            HttpResponseMessage res;
            try { res = await AuthClient.SendAsync(req); }
            catch (Exception e) when (e is HttpRequestException or TaskCanceledException)
            {
                throw new Exception("无法连接授权服务器，请检查网络或联系管理员。");
            }
            using (res)
            {
                if (op == "logout") return new { authenticated = false };
                if (op == "session" && (int)res.StatusCode is 401 or 403)
                { space = ""; WriteSecret("session", ""); return new { authenticated = false }; }
                if (res.Content.Headers.ContentType?.MediaType != "application/json") throw new Exception("授权服务暂时不可用。");
                using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
                var result = doc.RootElement;
                if (!res.IsSuccessStatusCode) throw new Exception(result.TryGetProperty("error", out var reason) ? reason.GetString() : "请稍后重试。");
                string number = result.GetProperty("phone").GetString() ?? "";
                if (!Regex.IsMatch(number, @"^1[3-9][0-9]{9}$")) throw new Exception("授权服务返回无效账号。");
                if (op == "login")
                {
                    string secret = result.GetProperty("token").GetString() ?? "";
                    if (secret.Length < 32 || phone != number) throw new Exception("授权服务返回无效会话。");
                    WriteSecret("session", secret);
                }
                string selected = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(deviceId + number)))[..32];
                if (op == "session" && space.Length != 0 && space != selected)
                { space = ""; return new { authenticated = false }; }
                space = selected;
                lastCheck = Environment.TickCount64;
                return new { authenticated = true, phone = number[..3] + "****" + number[^4..] };
            }
        }
        finally { authLock.Release(); }
    }
}
