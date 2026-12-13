package com.nurseseed.studio;

import android.app.Activity;
import android.content.Intent;
import android.content.res.AssetManager;
import android.net.Uri;
import android.os.*;
import android.print.*;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import org.json.JSONObject;
import java.io.*;
import java.util.Arrays;
import java.util.concurrent.*;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://app.nurseseed.invalid/";
    private final ExecutorService queue = Executors.newSingleThreadExecutor();
    private final ExecutorService requests = Executors.newFixedThreadPool(4);
    private WebView view;
    private Vault vault;
    private Access access;
    private JSONObject selection;
    private String selectedSpace;
    private volatile int sequence = 0;
    private static final int PICK = 101;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        vault = new Vault(this);
        access = new Access(this,vault);
        view = new WebView(this);
        android.widget.FrameLayout content = new android.widget.FrameLayout(this);
        content.addView(view);
        setContentView(content);
        if (state != null && state.getBoolean("filePending")) {
            android.widget.Toast.makeText(this,"上次文件操作被系统中断，请重新选择文件。",android.widget.Toast.LENGTH_LONG).show();
        }
        if (Build.VERSION.SDK_INT >= 35) {
            content.setOnApplyWindowInsetsListener((v, insets) -> {
                int mask = WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime();
                android.graphics.Insets edges = insets.getInsets(mask);
                v.setPadding(edges.left,edges.top,edges.right,edges.bottom);
                return new WindowInsets.Builder(insets).setInsets(mask,android.graphics.Insets.NONE).build();
            });
            content.requestApplyInsets();
        }
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setGeolocationEnabled(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setSupportMultipleWindows(false);
        view.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView web, WebResourceRequest request) {
                return !ORIGIN.equals(request.getUrl().toString());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView web, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if(url.startsWith(ORIGIN) && request.getMethod().equals("GET")) {
                    String name = url.substring(ORIGIN.length());
                    if(name.isEmpty())name="index.html";
                    if(name.matches("[A-Za-z0-9_-]+\\.(js|css|html|svg|png|jpg)")) {
                        String mime = name.endsWith(".js") ? "text/javascript" :
                            name.endsWith(".css") ? "text/css" : name.endsWith(".svg") ? "image/svg+xml" :
                            name.endsWith(".jpg") ? "image/jpeg" : name.endsWith(".png") ? "image/png" : "text/html";
                        try {
                            return new WebResourceResponse(mime, "UTF-8",
                                getAssets().open("ui/"+name, AssetManager.ACCESS_STREAMING));
                        } catch(IOException ignored) { }
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Missing",null,null);
            }
            @Override public void onPageStarted(WebView w, String url, android.graphics.Bitmap icon) {
                sequence++;
                selection=null;
            }
            @Override public boolean onRenderProcessGone(WebView w, RenderProcessGoneDetail detail) {
                if (w != view) return true;
                sequence++;
                content.removeView(w);
                w.destroy();
                view = null;
                if (!isFinishing()) {
                    android.widget.Toast.makeText(MainActivity.this,"页面已中断，正在重新载入保存的项目。",android.widget.Toast.LENGTH_LONG).show();
                    recreate();
                }
                return true;
            }
        });
        view.addJavascriptInterface(new Bridge(),"NurseSeedAndroid");
        view.loadUrl(ORIGIN);
    }

    private void deliver(int generation, int id, Object value, Exception error) {
        try {
            JSONObject reply = new JSONObject().put("id",id);
            if(error==null) reply.put("value",value==null ? JSONObject.NULL : value);
            else reply.put("error",error.getMessage()==null ? "操作未完成，请重试。" : error.getMessage());
            String script="window.nurseReceive("+reply.toString().replace("\u2028","\\u2028").replace("\u2029","\\u2029")+");";
            runOnUiThread(() -> {
                if (view != null && !isDestroyed() && generation == sequence) view.evaluateJavascript(script,null);
            });
        } catch(org.json.JSONException ignored) { }
    }

    private final class Bridge {
        @JavascriptInterface public void postMessage(String raw) {
            final int generation = sequence;
            queue.execute(() -> {
                int id = 0;
                try {
                    JSONObject msg = new JSONObject(raw);
                    id = msg.getInt("id");
                    dispatch(generation,id,msg);
                } catch(Exception e) { deliver(generation,id,null,e); }
            });
        }
    }

    private void dispatch(int generation,int id,JSONObject msg) throws Exception {
        if(generation!=sequence)return;
        String op=msg.getString("op");
        if(op.equals("login") || op.equals("logout") || op.equals("session")) {
            deliver(generation,id,access.run(op,msg),null);
            return;
        }
        String account=access.account();
        Object result = true;
        switch(op) {
            case "init":
                result=new JSONObject().put("state",vault.get("workspace-"+account))
                    .put("hasKey",!vault.get("model-"+account).isEmpty()).put("test",false);
                break;
            case "save": vault.put("workspace-"+account,msg.getString("state")); break;
            case "credentials": vault.put("model-"+account,msg.getString("key")); break;
            case "ask": case "verify": case "search": case "miniCode":
                requests.execute(() -> {
                    try {
                        Object answer;
                        if(op.equals("miniCode"))answer=access.miniCode(account,msg.optString("sha256"));
                        else if(op.equals("ask"))answer=Sources.ask(msg.getString("url"),msg.getString("model"),vault.get("model-"+account),msg.getString("text"));
                        else if(op.equals("verify")) answer=Sources.verify(msg.optString("doi"),msg.optString("pmid"));
                        else answer=Sources.search(msg.getString("source"),msg.getString("query"),msg.optString("field","any"));
                        deliver(generation,id,answer,null);
                    } catch(Exception e){deliver(generation,id,null,e);}
                });
                return;
            case "open": case "pdf": case "export": case "coverPhoto": case "mini": case "bibliography": case "sheet":
                runOnUiThread(() -> {
                    if(isDestroyed() || generation!=sequence)return;
                    try { interact(op,generation,id,account,msg); }
                    catch(Exception e) { deliver(generation,id,null,e); }
                });
                return;
            default: throw new Exception("未知操作。");
        }
        deliver(generation,id,result,null);
    }

    private static String mime(String name) throws Exception {
        switch (name.substring(name.lastIndexOf('.')+1).toLowerCase(java.util.Locale.ROOT)) {
            case "pptx":return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
            case "docx":return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            case "png":return "image/png";
            case "svg":return "image/svg+xml";
            case "txt": case "r":return "text/plain";
            case "csv":return "text/csv";
            case "json":return "application/json";
            case "zip":return "application/zip";
            case "pdf":return "application/pdf";
            default:throw new Exception("不支持该格式。");
        }
    }
    private void interact(String op,int generation,int id,String account,JSONObject msg) throws Exception {
        String name=msg.optString("name","护研智核").replaceAll("[/\\\\:*?\"<>|\\p{Cntrl}]","_");
        if (op.equals("open")) {
            String url=msg.getString("url");
            java.net.URI uri=new java.net.URI(url);
            if(!"https".equals(uri.getScheme()) || uri.getRawUserInfo()!=null || uri.getPort()!=-1 ||
                !(url.equals("https://yixiaoyan.com/?distId=655") || Arrays.asList("openalex.org","europepmc.org",
                "pubmed.ncbi.nlm.nih.gov","doi.org","pmc.ncbi.nlm.nih.gov","www.ncbi.nlm.nih.gov",
                "meshb.nlm.nih.gov","www.cnki.net","kns.cnki.net","www.cqvip.com","qikan.cqvip.com",
                "www.yiigle.com","rs.yiigle.com","www.wanfangdata.com.cn","s.wanfangdata.com.cn",
                "d.wanfangdata.com.cn").contains(uri.getHost())))throw new Exception("不支持此链接。");
            startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(uri.toASCIIString())).addCategory(Intent.CATEGORY_BROWSABLE));
            deliver(generation,id,true,null);
            return;
        }
        if(op.equals("pdf")) {
            PrintManager manager=(PrintManager)getSystemService(PRINT_SERVICE);
            PrintDocumentAdapter adapter=view.createPrintDocumentAdapter(name);
            PrintJob job = manager.print(name,new PrintDocumentAdapter(){
                public void onStart(){ adapter.onStart(); }
                public void onLayout(PrintAttributes oldAttr,PrintAttributes newAttr,CancellationSignal cancel,LayoutResultCallback cb,Bundle extras) {
                    adapter.onLayout(oldAttr,newAttr,cancel,cb,extras);
                }
                public void onWrite(PageRange[] pages,ParcelFileDescriptor dest,CancellationSignal cancel,WriteResultCallback cb) {
                    adapter.onWrite(pages,dest,cancel,cb);
                }
                public void onFinish(){ adapter.onFinish();deliver(generation,id,null,null); }
            },new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
            if (job == null) throw new IOException("无法启动系统打印服务。");
            return;
        }
        if(selection!=null)throw new Exception("请先完成当前文件操作。");
        boolean save=op.equals("export");
        Intent intent=new Intent(save ? Intent.ACTION_CREATE_DOCUMENT : Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(save ? mime(name) : op.equals("mini")||op.equals("coverPhoto") ? "image/*" : "*/*");
        if(save)intent.putExtra(Intent.EXTRA_TITLE,name);
        startActivityForResult(intent,PICK);
        selection=msg;
        selectedSpace=account;
    }

    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if(request!=PICK || selection==null)return;
        JSONObject msg=selection;
        String account=selectedSpace;
        selection=null;
        int id=msg.optInt("id"), generation=sequence;
        String op=msg.optString("op");
        if(result!=RESULT_OK || data==null || data.getData()==null) {
            deliver(generation,id,null,null);
            return;
        }
        Uri uri=data.getData();
        queue.execute(() -> {
            try {
                if(!"content".equals(uri.getScheme()))throw new IOException("请选择系统文件管理器中的文件。");
                try { access.account(); }
                catch (Exception stale) { access.run("session",new JSONObject()); }
                if(!account.equals(access.account()))throw new Exception("登录状态已变更，请重试。");
                Object value = true;
                if(op.equals("export")) {
                    byte[] bytes=Base64.decode(msg.getString("data"),Base64.DEFAULT);
                    try(OutputStream stream=getContentResolver().openOutputStream(uri,"wt")) {
                        if(stream==null)throw new IOException("无法保存文件。");
                        stream.write(bytes);
                    }
                } else value=Imports.read(this,uri,op);
                deliver(generation,id,value,null);
            } catch(Exception e) {deliver(generation,id,null,e);}
        });
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putBoolean("filePending",selection!=null);
    }
    @Override protected void onResume() {
        super.onResume();
        if (view != null && ORIGIN.equals(view.getUrl()))
            view.evaluateJavascript("window.nurseResume?.()", null);
    }
    @Override public void onBackPressed() {
        if (view == null) { moveTaskToBack(true); return; }
        view.evaluateJavascript("!document.body.classList.contains('locked') && !!window.nurseMobileBack?.()", handled -> {
            if(!"true".equals(handled))moveTaskToBack(true);
        });
    }
    @Override protected void onDestroy() {
        sequence++;
        if(view!=null){
            view.removeJavascriptInterface("NurseSeedAndroid");
            if(view.getParent() instanceof ViewGroup)((ViewGroup)view.getParent()).removeView(view);
            view.destroy();
        }
        queue.shutdown();
        requests.shutdownNow();
        super.onDestroy();
    }
}
