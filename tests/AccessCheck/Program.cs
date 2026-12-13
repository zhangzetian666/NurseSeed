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

    async Task<bool> Call(string op, string phone = "")
    {
        var reply = JsonSerializer.SerializeToElement(await Authenticate(op, phone));
        bool ok = reply.GetProperty("authenticated").GetBoolean();
        Check(ok == Authorized, "Authorization state");
        if (ok) Check(reply.GetProperty("phone").GetString() == phone[..3] + "****" + phone[^4..], "Masked phone");
        return ok;
    }

    async Task Reject(string phone, string reason = "手机号未授权")
    {
        try { await Call("login", phone); }
        catch (Exception e) when (e.Message.Contains(reason))
        {
            Check(!Authorized && ReadSecret("session") == "", "Rejected login left a session");
            return;
        }
        throw new InvalidOperationException("Ineligible login accepted");
    }

    static void Admin(string action)
    {
        Console.WriteLine(action);
        Check(Console.ReadLine() == "OK", "Admin handshake");
    }

    static async Task Main()
    {
        HttpClient.DefaultProxy = new System.Net.WebProxy();
        Check(AuthUrl == "http://127.0.0.1:18997", "Use isolated test server");
        const string a = "13900000001", b = "13900000002";
        var store = new Dictionary<string, string>();
        var first = new Studio(store);
        Check(!await first.Call("session"), "Fresh client");
        await first.Reject(b);
        Check(await first.Call("login", a), "First login");
        string workspace = first.SpaceFile("workspace");
        var snapshot = new Dictionary<string, string>(store);
        var restarted = new Studio(store);
        Check(await restarted.Call("session", a) && restarted.SpaceFile("workspace") == workspace, "Resume login");
        Check(await restarted.Call("login", a) && restarted.SpaceFile("workspace") == workspace, "Same device");
        Check(!await new Studio(snapshot).Call("session"), "Rotate token on re-login");
        snapshot = new(store);
        Check(!await restarted.Call("logout") && store["session"] == "", "Clear local session");
        Check(!await new Studio(snapshot).Call("session") && snapshot["session"] == "", "Revoke logged-out token");

        var extra = new Studio(new());
        var replacement = new Studio(new());
        Check(await extra.Call("login", a), "Second device");
        await replacement.Reject(a, "已绑定 2 台设备");
        Admin("UNBIND");
        Check(!await extra.Call("session"), "Unbound device session");
        Check(await replacement.Call("login", a), "Replace device");

        Admin("AUTHORIZE");
        var second = new Studio(store);
        Check(await second.Call("login", b), "Phone added by administrator");
        Check(second.SpaceFile("workspace") != workspace, "Account isolation");
        Check(!await first.Call("session"), "Stale window must not switch accounts");
        Check(await second.Call("session", b), "Preserve second session");
        Admin("REVOKE");
        Check(!await second.Call("session") && store["session"] == "", "Admin revocation");
        Check(await second.Call("login", b), "Re-login after forced logout");
        Admin("DISABLE");
        Check(!await second.Call("session"), "Disabled account session");
        await second.Reject(b);
        Admin("EXPIRE");
        await second.Reject(b);
    }
}
