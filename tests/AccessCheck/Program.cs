using System.Text.Json;

namespace NurseSeed;

// Share a mock secret store across client instances, including simulated restarts.
internal sealed partial class Studio(Dictionary<string, string> secrets)
{
    readonly bool test = false;
    string ReadSecret(string name) => secrets.GetValueOrDefault(name, "");
    void WriteSecret(string name, string value) => secrets[name] = value;

    static void Check(bool condition, string step)
    {
        if (!condition) throw new InvalidOperationException(step);
    }

    async Task<bool> Call(string op, string phone = "", string code = "")
    {
        var reply = JsonSerializer.SerializeToElement(await Authenticate(op, phone, code));
        bool ok = reply.GetProperty("authenticated").GetBoolean();
        Check(ok == Authorized, "Authorization state");
        if (ok) Check(reply.GetProperty("phone").GetString() == phone[..3] + "****" + phone[^4..], "Masked phone");
        return ok;
    }

    async Task Reject(string phone, string code)
    {
        try { await Call("login", phone, code); }
        catch (Exception e) when (e.Message == "手机号未授权，或登录码错误、已失效。") { return; }
        throw new InvalidOperationException("Invalid or reused code accepted");
    }

    static async Task Main()
    {
        HttpClient.DefaultProxy = new System.Net.WebProxy();
        const string a = "13900000001", b = "13900000002";
        string codeA = Console.ReadLine()!, codeB = Console.ReadLine()!;
        var store = new Dictionary<string, string>();
        var first = new Studio(store);
        Check(!await first.Call("session"), "Fresh client");
        await first.Reject(a, (codeA[0] == '0' ? "1" : "0") + codeA[1..]);
        Check(await first.Call("login", a, codeA), "First login");
        string workspace = first.SpaceFile("workspace");
        var snapshot = new Dictionary<string, string>(store);
        await new Studio(new(snapshot)).Reject(a, codeA);
        var restarted = new Studio(store);
        Check(await restarted.Call("session", a) && restarted.SpaceFile("workspace") == workspace, "Resume login");
        Check(!await restarted.Call("logout") && store["session"] == "", "Clear local session");
        Check(!await new Studio(snapshot).Call("session") && snapshot["session"] == "", "Revoke logged-out token");

        var second = new Studio(store);
        Check(await second.Call("login", b, codeB), "Second login");
        Check(second.SpaceFile("workspace") != workspace, "Account isolation");
        Check(!await first.Call("session"), "Stale window must not switch accounts");
        Check(await second.Call("session", b), "Preserve second session");
        Console.WriteLine("REVOKE");
        Check(Console.ReadLine() == "OK", "Admin handshake");
        Check(!await second.Call("session") && store["session"] == "", "Admin revocation");
    }
}
