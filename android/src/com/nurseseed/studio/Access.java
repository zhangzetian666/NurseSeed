package com.nurseseed.studio;

import android.content.Context;
import android.os.SystemClock;
import org.json.JSONObject;
import java.io.*;
import java.net.URL;
import java.net.HttpURLConnection;
import java.net.Proxy;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.UUID;

final class Access {
    private final Vault vault;
    private final Context context;
    private String space = "";
    private String miniCodeSha;
    private long checked;

    Access(Context context, Vault vault) { this.context=context; this.vault=vault; }

    synchronized String account() throws Exception {
        if (space.isEmpty() || SystemClock.elapsedRealtime() - checked >= 90000)
            throw new Exception("请先登录或重新连接授权服务。");
        return space;
    }
    private static String read(InputStream stream) throws IOException {
        if(stream==null) throw new IOException();
        try(InputStream in=stream; ByteArrayOutputStream out=new ByteArrayOutputStream()) {
            byte[] block=new byte[2048];
            for(int n;(n=in.read(block))!=-1;) {
                if(out.size()+n>16384)throw new IOException();
                out.write(block,0,n);
            }
            return out.toString("UTF-8").trim();
        }
    }
    private HttpURLConnection open(String endpoint) throws Exception {
        String origin = read(context.getAssets().open("auth.txt"));
        if (BuildMode.LOCAL_DEMO ? !origin.equals("http://127.0.0.1:18787")
                : !origin.matches("https://[a-z0-9.-]+(:[0-9]{1,5})?")) throw new Exception("尚未配置授权服务。");
        URL url = new URL(origin + "/api/" + endpoint);
        return (HttpURLConnection)(BuildMode.LOCAL_DEMO ? url.openConnection(Proxy.NO_PROXY) : url.openConnection());
    }
    private static int post(HttpURLConnection conn, JSONObject data, String token, boolean image) throws IOException {
        conn.setConnectTimeout(image ? 5000 : 10000);
        conn.setReadTimeout(image ? 7000 : 13000);
        conn.setInstanceFollowRedirects(false);
        conn.setUseCaches(false);
        conn.setRequestMethod("POST");
        conn.setDoOutput(true);
        conn.setRequestProperty("Content-Type","application/json");
        if(!token.isEmpty()) conn.setRequestProperty("Authorization","Bearer "+token);
        try(OutputStream out = conn.getOutputStream()) { out.write(data.toString().getBytes(StandardCharsets.UTF_8)); }
        return conn.getResponseCode();
    }

    synchronized JSONObject run(String op, JSONObject args) throws Exception {
        boolean login = op.equals("login");
        JSONObject deny = new JSONObject().put("authenticated",false);
        String token = login ? "" : vault.get("session");
        if(op.equals("logout")) { space=""; vault.put("session",""); }
        if (!login && token.isEmpty()) return deny;
        String id = vault.get("device");
        if(id.isEmpty()) {
            id = UUID.randomUUID().toString().replace("-","");
            vault.put("device", id);
        }
        JSONObject data = new JSONObject().put("deviceId",id);
        if (login) {
            String phone = args.optString("phone");
            if (!phone.matches("1[3-9][0-9]{9}")) throw new Exception("请核对 11 位手机号。");
            data.put("phone",phone).put("platform","android")
                .put("deviceName","Android · " + id.substring(0,6));
        }

        HttpURLConnection conn = open(op);
        int status;
        JSONObject result;
        try {
            status = post(conn, data, token, false);
            if(op.equals("logout")) return deny;
            if(!login && (status==401 || status==403)) {
                space=""; vault.put("session",""); return deny;
            }
            result = new JSONObject(read(status==200 ? conn.getInputStream() : conn.getErrorStream()));
        } catch(javax.net.ssl.SSLException e) {
            throw new Exception("无法验证授权服务证书，请检查系统时间或联系管理员。");
        } catch(IOException | org.json.JSONException e) {
            throw new Exception(BuildMode.LOCAL_DEMO ? "请启动电脑上的联调后台并检查 USB 端口转发，或安装公网版。" : "无法连接授权服务器，请检查网络或联系管理员。");
        } finally { conn.disconnect(); }
        if(status!=200)throw new Exception(result.optString("error","请稍后重试。"));
        String number = result.optString("phone");
        if(!number.matches("1[3-9][0-9]{9}"))throw new Exception("授权服务返回无效账号。");
        if(login) {
            String secret = result.optString("token");
            if(secret.length()<32 || !number.equals(args.getString("phone")))throw new Exception("授权服务返回无效会话。");
            vault.put("session",secret);
        }
        byte[] digest = MessageDigest.getInstance("SHA-256").digest((id+number).getBytes(StandardCharsets.UTF_8));
        StringBuilder suffix = new StringBuilder();
        for(int i=0;i<16;i++)suffix.append(String.format(java.util.Locale.ROOT,"%02x",digest[i]));
        if (!login && !space.isEmpty() && !space.equals(suffix.toString())) {
            space = "";
            return deny;
        }
        space = suffix.toString();
        checked = SystemClock.elapsedRealtime();
        JSONObject reply = new JSONObject().put("authenticated",true).put("phone",number.substring(0,3)+"****"+number.substring(7));
        // Missing on older servers. Only an explicit empty string signals removal.
        Object version = result.opt("miniCodeSha");
        miniCodeSha = version instanceof String && ((String)version).matches("(?:[a-f0-9]{64})?") ? (String)version : null;
        if (miniCodeSha != null) reply.put("miniCodeSha", miniCodeSha);
        return reply;
    }

    // Run on the network pool. Only snapshot and recheck session state under the
    // lock, so a slow or failed image cannot delay saves or periodic authorization.
    String miniCode(String owner, String sha) throws Exception {
        String id, token;
        synchronized (this) {
            if (!owner.equals(account()) || sha.isEmpty() || !sha.equals(miniCodeSha))
                throw new Exception("小程序码版本已变更。");
            id = vault.get("device");
            token = vault.get("session");
            if (id.isEmpty() || token.isEmpty()) throw new Exception("请重新登录。");
        }
        String image = MiniCode.cached(context, sha);
        if (image == null) {
            try {
                JSONObject data = new JSONObject().put("deviceId", id).put("sha256", sha);
                HttpURLConnection conn = open("mini-code");
                try {
                    if (post(conn, data, token, true) != 200) throw new IOException();
                    image = MiniCode.read(context, conn, sha);
                } finally { conn.disconnect(); }
            } catch (Exception e) {
                throw new Exception("小程序码暂不可用，请稍后重试。");
            }
        }
        synchronized (this) {
            if (!owner.equals(account()) || !sha.equals(miniCodeSha) || !token.equals(vault.get("session")))
                throw new Exception("登录状态或小程序码已变更。");
        }
        return image;
    }
}
