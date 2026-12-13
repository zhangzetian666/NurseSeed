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
    static readonly string AuthUrl = typeof(Studio).Assembly.GetCustomAttributes<AssemblyMetadataAttribute>()
        .FirstOrDefault(a => a.Key == "NurseSeedAuth")?.Value ?? "";
    static HttpClient AuthClient(bool proxy) => new(new SocketsHttpHandler
    {
        AllowAutoRedirect = false, UseCookies = false, UseProxy = proxy,
        ConnectTimeout = TimeSpan.FromSeconds(6)
    }) { Timeout = TimeSpan.FromSeconds(13), MaxResponseContentBufferSize = 16384 };
    static readonly HttpClient DirectAuth = AuthClient(false);
    static readonly HttpClient SystemAuth = AuthClient(true);
    readonly SemaphoreSlim authLock = new(1, 1);
    long lastCheck;
    string space = "";
    string? miniCodeSha;
    string SpaceFile(string name) => test ? name : space.Length != 0 ? name + "-" + space : throw new Exception("请登录后使用。");
    bool Authorized => test || (space.Length > 0 && Environment.TickCount64 - lastCheck < 90000);
    // Keep this policy private to the configured authorization service. Do not
    // modify the system proxy or send the session token to a client-supplied URL.
    static async Task<HttpResponseMessage> SendAuth(string op, object body, string token, CancellationToken cancel = default)
    {
#if ACCESS_CHECK && LOCAL_DEMO
        if (AuthUrl != "http://127.0.0.1:18997") throw new Exception("无效的测试地址。");
#elif LOCAL_DEMO
        if (AuthUrl != "http://127.0.0.1:18787") throw new Exception("联调版仅支持本机授权后台。");
#else
        if (!Uri.TryCreate(AuthUrl, UriKind.Absolute, out var uri) || uri.Scheme != "https" || uri.UserInfo != "" || uri.GetLeftPart(UriPartial.Authority) != AuthUrl)
            throw new Exception("此版本尚未配置授权服务。");
#endif
        async Task<HttpResponseMessage> Post(HttpClient client)
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, AuthUrl + "/api/" + op);
            if (token.Length > 0) req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            req.Content = JsonContent.Create(body);
            var mode = op == "mini-code" ? HttpCompletionOption.ResponseHeadersRead : HttpCompletionOption.ResponseContentRead;
            return await client.SendAsync(req, mode, cancel);
        }
#if LOCAL_DEMO
        return await Post(DirectAuth);
#else
        // An IP-based deployment may sit behind a slow local proxy. Try direct
        // first and allow the configured proxy to handle a connection failure.
        if (uri.HostNameType == UriHostNameType.IPv4)
        {
            try { return await Post(DirectAuth); }
            catch (HttpRequestException e) when (e.HttpRequestError == HttpRequestError.ConnectionError) { }
            catch (TaskCanceledException e) when (!cancel.IsCancellationRequested && e.InnerException is TimeoutException) { }
        }
        return await Post(SystemAuth);
#endif
    }

    async Task<object> Authenticate(string op, string phone)
    {
        if (test) return new { authenticated = true };
        await authLock.WaitAsync();
        try
        {
            var token = op == "login" ? "" : ReadSecret("session");
            if (op == "logout") { space = ""; WriteSecret("session", ""); }
            if (op != "login" && token.Length == 0) return new { authenticated = false };
            var deviceId = ReadSecret("device");
            if (deviceId.Length == 0) { deviceId = Guid.NewGuid().ToString("N"); WriteSecret("device", deviceId); }
            object body = new { deviceId };
            if (op == "login")
            {
                if (!Regex.IsMatch(phone, @"^1[3-9][0-9]{9}$")) throw new Exception("请核对 11 位手机号。");
                body = new { phone, deviceId, platform = "windows", deviceName = "Windows 电脑 · " + deviceId[..6] };
            }
            HttpResponseMessage res;
            try { res = await SendAuth(op, body, token); }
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
                var masked = number[..3] + "****" + number[^4..];
                // Older servers omit this field. An explicit empty string means removal.
                miniCodeSha = result.TryGetProperty("miniCodeSha", out var code) && code.ValueKind == JsonValueKind.String
                    && Regex.IsMatch(code.GetString()!, @"\A(?:[0-9a-f]{64})?\z") ? code.GetString() : null;
                if (miniCodeSha is null) return new { authenticated = true, phone = masked };
                return new { authenticated = true, phone = masked, miniCodeSha };
            }
        }
        finally { authLock.Release(); }
    }
}
