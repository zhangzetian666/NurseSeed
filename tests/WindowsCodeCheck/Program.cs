// Run separately from AccessCheck. The test server owns its loopback port only for this process.
using System.Drawing.Imaging;
using System.Net;
using System.Security.Cryptography;
using System.Text.Json;
using System.Xml.Linq;

namespace NurseSeed;

internal sealed partial class Studio(string rootDirectory)
{
    readonly bool test = false;
    readonly string root = rootDirectory;
    readonly Dictionary<string, string> secrets = new();
    string ReadSecret(string key) => secrets.GetValueOrDefault(key, "");
    void WriteSecret(string key, string value) => secrets[key] = value;

    static void Check(bool valid)
    {
        if (!valid) throw new InvalidOperationException("Unexpected response or request.");
    }

    static async Task Main()
    {
        var xml = XDocument.Parse("""
            <PubmedArticleSet><PubmedArticle>
            <MedlineCitation><PMID>123</PMID><Article><ArticleTitle>Primary</ArticleTitle></Article></MedlineCitation>
            <PubmedData><ReferenceList><Reference><ArticleIdList>
            <ArticleId IdType="doi">10.1234/cited</ArticleId><ArticleId IdType="pmc">PMC111</ArticleId>
            </ArticleIdList></Reference></ReferenceList></PubmedData></PubmedArticle></PubmedArticleSet>
            """);
        var record = Sources.PubMedRecords(xml, ["123"]).Single();
        Check(record.doi == "" && record.full == "" && record.link == "https://pubmed.ncbi.nlm.nih.gov/123/");
        Check(Sources.PubMedRecords(xml, ["999"]).Count == 0);

        Check(AuthUrl == "http://127.0.0.1:18997");
        using var server = new HttpListener();
        server.Prefixes.Add(AuthUrl + "/");
        server.Start();
        var tmp = Directory.CreateTempSubdirectory("NurseSeedCode-");
        var studio = new Studio(tmp.FullName);
        var hash = "";
        const string phone = "13900000001";
        string token = new('a', 43);
        async Task Respond(string op, string type, byte[] data, int status = 200)
        {
            var ctx = await server.GetContextAsync().WaitAsync(TimeSpan.FromSeconds(4));
            var req = ctx.Request;
            Check(req.HttpMethod == "POST" && req.RawUrl == "/api/" + op);
            if (op != "login") Check(req.Headers["Authorization"] == "Bearer " + token);
            using var json = await JsonDocument.ParseAsync(req.InputStream);
            Check(json.RootElement.GetProperty("deviceId").GetString() == studio.ReadSecret("device"));
            if (op == "mini-code") Check(json.RootElement.GetProperty("sha256").GetString() == hash);
            using var res = ctx.Response;
            res.StatusCode = status;
            res.ContentType = type;
            res.ContentLength64 = data.Length;
            await res.OutputStream.WriteAsync(data);
        }
        async Task Session(string? sha)
        {
            string op = sha == null ? "login" : "session";
            var task = studio.Authenticate(op, phone);
            var body = new Dictionary<string,string> { ["phone"] = phone, ["token"] = token };
            if (sha != null) body["miniCodeSha"] = hash = sha;
            await Respond(op, "application/json", JsonSerializer.SerializeToUtf8Bytes(body));
            var result = JsonSerializer.SerializeToElement(await task);
            Check(result.GetProperty("authenticated").GetBoolean());
            Check(result.TryGetProperty("miniCodeSha", out var v) ? v.GetString() == sha : sha == null);
        }
        async Task Reject(string type, byte[] data, int status = 200)
        {
            var incoming = studio.MiniCode(hash);
            await Respond("mini-code", type, data, status);
            try { await incoming; }
            catch (Exception e) when (e.Message.Contains("暂不可用")) { Check(studio.Authorized); return; }
            throw new InvalidOperationException("Bad response accepted.");
        }

        try
        {
            await Session(null);
            await Session("");
            foreach (var format in new[] { ImageFormat.Png, ImageFormat.Jpeg })
            {
                using var bmp = new Bitmap(48, 48);
                using var buffer = new MemoryStream();
                bmp.Save(buffer, format);
                var bytes = buffer.ToArray();
                string type = format.Equals(ImageFormat.Png) ? "image/png" : "image/jpeg";
                await Session(Convert.ToHexStringLower(SHA256.HashData(bytes)));
                await Reject("image/gif", bytes);
                await Reject(type, [1, 2, 3]);
                await Reject(type, [], 404);
                var task = studio.MiniCode(hash);
                await Respond("mini-code", type, bytes);
                var expected = "data:" + type + ";base64," + Convert.ToBase64String(bytes);
                Check(await task == expected);
                Check(await studio.MiniCode(hash).WaitAsync(TimeSpan.FromSeconds(2)) == expected);
                File.WriteAllBytes(Path.Combine(studio.root, "Cache", "mini-code-v1"), [0]);
                await Reject(type, [], 404);
            }
            await Session("");
            Console.WriteLine("PASS Windows code download, verified cache, session compatibility and PubMed reference isolation.");
        }
        finally
        {
            var cache = Path.Combine(tmp.FullName, "Cache");
            File.Delete(Path.Combine(cache, "mini-code-v1"));
            if (Directory.Exists(cache)) Directory.Delete(cache);
            tmp.Delete();
        }
    }
}
