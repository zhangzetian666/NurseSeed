using System.Drawing.Imaging;
using System.Net;
using System.Security.Cryptography;

namespace NurseSeed;

internal sealed partial class Studio
{
    const int CodeLimit = 1024 * 1024;
    readonly SemaphoreSlim codeLock = new(1, 1);

    // The packaged WebView never gets the access token, address or raw cache path.
    // Keep this independent of authLock so a slow download cannot delay the session.
    async Task<string> MiniCode(string sha256)
    {
        string owner = space;
        if (sha256.Length != 64 || sha256 != miniCodeSha || owner.Length == 0 || !Authorized)
            throw new Exception("小程序码版本已变更。");
        string token = ReadSecret("session"), deviceId = ReadSecret("device");
        if (token.Length == 0 || deviceId.Length == 0) throw new Exception("请先登录。");
        bool Current() => Authorized && space == owner && sha256 == miniCodeSha && token == ReadSecret("session");

        await codeLock.WaitAsync();
        try
        {
            if (!Current()) throw new InvalidOperationException();
            string cache = Path.Combine(root, "Cache", "mini-code-v1");
            var code = await Task.Run(() => ReadCachedCode(cache, sha256));
            if (code == null)
            {
                using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(15));
                using var response = await SendAuth("mini-code", new { deviceId, sha256 }, token, timeout.Token);
                var content = response.Content;
                var mime = content.Headers.ContentType?.MediaType?.ToLowerInvariant();
                if (response.StatusCode != HttpStatusCode.OK || mime is not ("image/png" or "image/jpeg")
                    || content.Headers.ContentLength is 0 or > CodeLimit) throw new InvalidDataException();
                await content.LoadIntoBufferAsync(CodeLimit, timeout.Token);
                byte[] bytes = await content.ReadAsByteArrayAsync(timeout.Token);
                code = await Task.Run(() =>
                {
                    string verified = VerifiedCode(bytes, sha256, mime);
                    SaveCachedCode(cache, bytes);
                    return verified;
                });
            }
            if (!Current()) throw new InvalidOperationException();
            return code;
        }
        catch (Exception) { throw new Exception("小程序码暂不可用，请稍后重试。"); }
        finally { codeLock.Release(); }
    }

    static string VerifiedCode(byte[] bytes, string sha256, string? mime)
    {
        if (bytes.Length is 0 or > CodeLimit || Convert.ToHexStringLower(SHA256.HashData(bytes)) != sha256)
            throw new InvalidDataException();
        using var stream = new MemoryStream(bytes, false);
        // Inspect dimensions and format before asking GDI+ to decode all the pixels.
        string actual;
        using (var header = Image.FromStream(stream, false, false))
        {
            if (header.Width is < 1 or > 4096 || header.Height is < 1 or > 4096) throw new InvalidDataException();
            actual = header.RawFormat.Guid == ImageFormat.Png.Guid ? "image/png"
                : header.RawFormat.Guid == ImageFormat.Jpeg.Guid ? "image/jpeg" : throw new InvalidDataException();
            if (mime != null && mime != actual) throw new InvalidDataException();
        }
        stream.Position = 0;
        using var decoded = Image.FromStream(stream, false, true);
        return "data:" + actual + ";base64," + Convert.ToBase64String(bytes);
    }

    static string? ReadCachedCode(string path, string sha256)
    {
        try
        {
            using var file = File.OpenRead(path);
            if (file.Length is 0 or > CodeLimit) return null;
            var data = new byte[file.Length];
            file.ReadExactly(data);
            return VerifiedCode(data, sha256, null);
        }
        catch (Exception) { return null; } // Missing, damaged, or superseded. Fetch the advertised version.
    }

    static void SaveCachedCode(string path, byte[] bytes)
    {
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            File.WriteAllBytes(path + ".tmp", bytes);
            File.Move(path + ".tmp", path, true);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }
}
