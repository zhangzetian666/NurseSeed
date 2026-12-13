// JDK 17 test for the actual Access + MiniCode code. Intercept all URLs in memory.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const sdk = path.join(root, 'build/android-sdk');
const bundled = fs.existsSync(sdk) && fs.readdirSync(sdk).find((entry) => entry.startsWith('jdk-17'));
const home = (bundled && path.join(sdk, bundled)) || process.env.JAVA_HOME;
const jdk = (name) => home ? path.join(home, 'bin', name) : name;
const pkg = 'com.nurseseed.studio';
const java = {
  'android.content.Context': `
    public class Context {
      public Context getAssets() { return this; }
      public java.io.File getCacheDir(){return new java.io.File(".");}
      public java.io.InputStream open(String name) {
        if (!"auth.txt".equals(name)) throw new AssertionError();
        return new java.io.ByteArrayInputStream("https://mock.invalid".getBytes());
      }
    }`,
  'android.os.SystemClock': 'public class SystemClock { public static long elapsedRealtime(){return System.nanoTime()/1000000;} }',
  'android.util.Base64': `public class Base64 {
    public static final int NO_WRAP=2;
    public static String encodeToString(byte[] b, int flags) {return java.util.Base64.getEncoder().encodeToString(b);}
  }`,
  'android.util.AtomicFile': `
    import java.io.*;
    public class AtomicFile {
      final File file;
      public AtomicFile(File f){ file=f; }
      public FileInputStream openRead() throws Exception { return new FileInputStream(file); }
      public FileOutputStream startWrite() throws Exception { return new FileOutputStream(file); }
      public void finishWrite(FileOutputStream out) throws Exception { out.close(); }
      public void failWrite(FileOutputStream out) throws Exception { out.close(); }
    }`,
  'android.graphics.Bitmap': 'public class Bitmap { public void recycle(){} }',
  'android.graphics.BitmapFactory': `public class BitmapFactory {
    public static class Options { public boolean inJustDecodeBounds; public int inSampleSize,outWidth,outHeight; public String outMimeType; }
    public static Bitmap decodeByteArray(byte[] b, int offset, int n, Options opt) {
      try {
        java.awt.image.BufferedImage img = javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(b));
        if (img == null) return null;
        opt.outWidth = img.getWidth(); opt.outHeight = img.getHeight();
        opt.outMimeType = b[0] == (byte)0x89 ? "image/png" : "image/jpeg";
        return opt.inJustDecodeBounds ? null : new Bitmap();
      } catch (Exception badImage) { return null; }
    }
  }`,
  'org.json.JSONException': 'public class JSONException extends Exception {}',
  'org.json.JSONObject': `public class JSONObject {
    public static JSONObject response;
    final java.util.Map<String,Object> data = new java.util.HashMap<>();
    public JSONObject() {}
    public JSONObject(String body) throws JSONException { data.putAll(response.data); }
    public JSONObject put(String k, Object v) { data.put(k,v); return this; }
    public Object opt(String k) { return data.get(k); }
    public String optString(String k,String fallback) { return (String)data.getOrDefault(k,fallback); }
    public String optString(String k) { return optString(k,""); }
    public String getString(String k) { return optString(k); }
    public String toString() { return data.toString(); }
  }`,
  [pkg + '.Vault']: `class Vault extends java.util.HashMap<String,String> {
    String get(String k) { return getOrDefault(k,""); }
  }`,
  [pkg + '.BuildMode']: 'class BuildMode { static final boolean LOCAL_DEMO=false; }',
  [pkg + '.Check']: `
    import java.io.*;
    import java.net.*;
    import java.nio.file.*;
    import java.util.*;
    import java.security.*;
    import org.json.JSONObject;
    public class Check {
      static byte[] body;
      static String token = "a".repeat(43), number="13900000001", type="image/png", sha, owner;
      static int status=200, calls;
      static long length=-1;
      static Vault vault = new Vault();
      static Access auth = new Access(new android.content.Context(),vault);
      static class Mock extends HttpURLConnection {
        final ByteArrayOutputStream request = new ByteArrayOutputStream();
        Mock(URL u) { super(u); calls++; }
        public void connect() {}
        public boolean usingProxy(){return false;}
        public void disconnect(){}
        public OutputStream getOutputStream(){return request;}
        public String getHeaderField(String key){return key.equalsIgnoreCase("Content-Type") ? type : null;}
        public long getContentLengthLong(){return length;}
        public int getResponseCode(){
          assert "POST".equals(getRequestMethod()) && !getInstanceFollowRedirects() && !getUseCaches();
          assert "application/json".equals(getRequestProperty("Content-Type"));
          assert getConnectTimeout()>0 && getReadTimeout()>0;
          assert url.toString().matches("https://mock[.]invalid/api/(login|session|mini-code)");
          if (!url.getPath().endsWith("login")) assert ("Bearer "+token).equals(getRequestProperty("Authorization"));
          if (!url.getPath().equals("/api/mini-code")) return 200;
          assert request.toString().contains("deviceId="+vault.get("device")) && request.toString().contains("sha256="+sha);
          assert !request.toString().contains(token);
          return status;
        }
        public InputStream getInputStream(){return new ByteArrayInputStream(url.getPath().equals("/api/mini-code") ? body : new byte[]{1});}
      }
      static void fixture(String format, int width, int height) throws Exception {
        ByteArrayOutputStream encoded = new ByteArrayOutputStream();
        javax.imageio.ImageIO.write(new java.awt.image.BufferedImage(width,height,1),format,encoded);
        body=encoded.toByteArray();
        type="image/"+format;
        sha=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(body));
        JSONObject.response.put("miniCodeSha",sha);
        assert sha.equals(auth.run("session",new JSONObject()).opt("miniCodeSha"));
      }
      static void reject(String version) throws Exception {
        try { auth.miniCode(owner,version); throw new AssertionError("Invalid image accepted"); }
        catch (Exception expected) { assert !expected.getMessage().contains(token); }
        assert owner.equals(auth.account());
      }
      public static void main(String[] args) throws Exception {
        URL.setURLStreamHandlerFactory(protocol -> new URLStreamHandler() {
          protected URLConnection openConnection(URL url) {return new Mock(url);}
        });
        JSONObject.response = new JSONObject().put("phone",number).put("token",token);
        assert auth.run("login",new JSONObject().put("phone",number)).opt("miniCodeSha")==null;
        owner=auth.account();
        JSONObject.response.put("miniCodeSha","");
        assert "".equals(auth.run("session",new JSONObject()).opt("miniCodeSha"));
        int before=calls;
        reject(""); reject("0".repeat(64));
        assert before==calls;
        for (String format : new String[]{"png","jpeg"}) {
          fixture(format,4096,16);
          String result="data:"+type+";base64,"+Base64.getEncoder().encodeToString(body);
          before=calls;
          assert auth.miniCode(owner,sha).equals(result);
          assert auth.miniCode(owner,sha).equals(result);
          assert calls==before+1;
          Files.write(Path.of("mini-code-v1"),new byte[]{1,2,3});
          type="image/gif"; reject(sha);
          type=format.equals("png")?"image/jpeg":"image/png"; reject(sha);
          fixture(format,16,4097); reject(sha);
        }
        fixture("png",32,32);
        for (int bad : new int[]{302,401,404,503}) {status=bad; reject(sha);}
        status=200; length=1048577; reject(sha);
        length=-1; body[10]^=1; reject(sha);
        body=new byte[1048577]; reject(sha);
        System.out.println("PASS Android session compatibility, authorized PNG/JPEG codes, verified cache and error handling.");
      }
    }`,
};

const parent = fs.realpathSync(os.tmpdir());
const tmp = fs.mkdtempSync(path.join(parent, 'android-mini-'));
try {
  const files = Object.entries(java).map(([name, code]) => {
    const file = path.join(tmp, name.split('.').pop() + '.java');
    fs.writeFileSync(file, 'package ' + name.slice(0, name.lastIndexOf('.')) + ';\n' + code);
    return file;
  });
  for (const file of ['Access.java', 'MiniCode.java']) files.push(path.join(root, 'android/src/com/nurseseed/studio', file));
  const opts = { cwd: tmp, stdio: 'inherit', windowsHide: true };
  execFileSync(jdk('javac'), ['-encoding', 'UTF-8', '-d', tmp, ...files], opts);
  execFileSync(jdk('java'), ['-ea', '-Djava.awt.headless=true', '-cp', tmp, pkg + '.Check'], opts);
} finally {
  const dir = fs.realpathSync(tmp);
  if (path.dirname(dir) === parent && /^android-mini-[a-z0-9]{6}$/i.test(path.basename(dir))) {
    fs.rmSync(dir, {recursive:true});
  }
}
