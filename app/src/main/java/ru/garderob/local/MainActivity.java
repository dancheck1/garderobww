package ru.garderob.local;

import android.app.Activity;
import android.Manifest;
import android.content.pm.PackageManager;
import android.app.AlertDialog;
import android.util.Log;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.view.View;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Arrays;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://app.garderob.local/";
    private static final int PICK = 1, CAPTURE = 2, EXPORT = 3;
    private WebView web;
    private final Updates updates=new Updates(this);
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if ("ru.garderob.local.UPDATE".equals(intent.getAction())) updates.check(true);
    }
    @Override protected void onDestroy() {
        updates.destroy();
        super.onDestroy();
    }
    private ValueCallback<Uri[]> chooser;
    private String pending;
    private static final int LOCATION = 4;
    private GeolocationPermissions.Callback permission;
    private String requestingOrigin;

    private static boolean isWeather(Uri uri) {
        if (!"https".equals(uri.getScheme()) || uri.getPort() != -1) return false;
        return ("api.open-meteo.com".equals(uri.getHost()) && "/v1/forecast".equals(uri.getPath()))
            || ("geocoding-api.open-meteo.com".equals(uri.getHost()) && "/v1/search".equals(uri.getPath()));
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code,names,results);
        if (code == LOCATION && permission != null) {
            permission.invoke(requestingOrigin, results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED,false);
            permission = null;
        }
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(250,249,245));
        root.setFitsSystemWindows(true);
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        getWindow().setStatusBarColor(Color.rgb(250,249,245));
        getWindow().setNavigationBarColor(Color.WHITE);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1,-1));
        setContentView(root);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setGeolocationEnabled(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                root.removeView(view);
                view.destroy();
                web = null;
                if (!isFinishing() && !isDestroyed()) {
                    new AlertDialog.Builder(MainActivity.this)
                            .setTitle("Окно приложения закрылось")
                            .setMessage("Попробуйте открыть шкаф заново. Если ошибка повторится, обновите Android System WebView. Не очищайте данные приложения.")
                            .setPositiveButton("Открыть заново", (dialog, button) -> recreate())
                            .setNegativeButton("Выйти", (dialog, button) -> finish())
                            .setCancelable(false)
                            .show();
                }
                return true;
            }
            @Override public void onPageFinished(WebView view, String url) {
                if ((ORIGIN+"index.html").equals(url)) {
                    view.evaluateJavascript("document.querySelector('main h1') !== null",
                            ready -> Log.i("Garderob","Home rendered: " + ready));
                }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest r) {
                if (!r.isForMainFrame() && "GET".equals(r.getMethod()) && isWeather(r.getUrl())) return null;
                String url = r.getUrl().toString();
                if (url.startsWith(ORIGIN)) {
                    String path = url.substring(ORIGIN.length());
                    if (path.matches("[A-Za-z0-9_-]+\\.(html|js|css|woff2|txt|wasm|onnx|bin|jpg)")) {
                        String type = path.endsWith(".wasm") ? "application/wasm" :
                                path.endsWith(".onnx") || path.endsWith(".bin") ? "application/octet-stream" :
                                path.endsWith(".js") ? "application/javascript" :
                                path.endsWith(".css") ? "text/css" :
                                path.endsWith(".woff2") ? "font/woff2" :
                                path.endsWith(".jpg") ? "image/jpeg" :
                                path.endsWith(".html") ? "text/html" : "text/plain";
                        try {
                            return new WebResourceResponse(type, type.startsWith("font") || type.startsWith("image/") || path.endsWith(".bin") || path.endsWith(".onnx") || path.endsWith(".wasm") ? null : "UTF-8",
                                    getAssets().open(path));
                        } catch (IOException ignored) { }
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",null);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
                if (!ORIGIN.equals(origin) && !ORIGIN.equals(origin+"/")) {
                    cb.invoke(origin,false,false);
                } else if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED) {
                    cb.invoke(origin,true,false);
                } else if (permission == null) {
                    permission = cb;
                    requestingOrigin = origin;
                    requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION}, LOCATION);
                } else cb.invoke(origin,false,false);
            }
            @Override public void onGeolocationPermissionsHidePrompt() { permission = null; }
            @Override public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = cb;
                try {
                    if (params.isCaptureEnabled()) {
                        Intent photo = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                        photo.putExtra(MediaStore.EXTRA_OUTPUT, CameraFile.PHOTO);
                        photo.setClipData(ClipData.newRawUri("photo", CameraFile.PHOTO));
                        photo.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                        startActivityForResult(photo, CAPTURE);
                    } else {
                        boolean restore = Arrays.toString(params.getAcceptTypes()).contains("json");
                        Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        pick.addCategory(Intent.CATEGORY_OPENABLE);
                        pick.setType(restore ? "*/*" : "image/*");
                        startActivityForResult(pick, PICK);
                    }
                } catch (RuntimeException e) {
                    chooser.onReceiveValue(null);
                    chooser = null;
                    message("Не удалось открыть камеру или файлы");
                }
                return true;
            }
        });
        web.addJavascriptInterface(new Backup(), "Android");
        web.loadUrl(ORIGIN+"index.html");
        updates.start();
    }

    private void message(String text) {
        runOnUiThread(() -> Toast.makeText(this,text,Toast.LENGTH_LONG).show());
    }
    public final class Backup {
        @JavascriptInterface public void checkUpdates() {
            runOnUiThread(() -> updates.check(true));
        }
        @JavascriptInterface public void exportJson(String json) {
            runOnUiThread(() -> {
                if (pending != null) return;
                pending = json;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.setType("application/json");
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.putExtra(Intent.EXTRA_TITLE,"garderob-"+LocalDate.now()+".json");
                try { startActivityForResult(i,EXPORT); }
                catch (RuntimeException e) { pending = null; message("Не удалось открыть файлы"); }
            });
        }
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request,result,data);
        if (updates.onResult(request)) return;
        Uri uri = request == CAPTURE ? CameraFile.PHOTO : data == null ? null : data.getData();
        if (request == EXPORT) {
            String json = pending;
            pending = null;
            if (result != RESULT_OK || uri == null || json == null) return;
            new Thread(() -> {
                try (Writer out = new OutputStreamWriter(
                        getContentResolver().openOutputStream(uri,"wt"),StandardCharsets.UTF_8)) {
                    out.write(json);
                } catch (Exception e) { message("Ошибка записи копии"); return; }
                message("Копия сохранена");
            }).start();
        } else if (chooser != null) {
            boolean ok = result == RESULT_OK && uri != null && "content".equals(uri.getScheme());
            chooser.onReceiveValue(ok ? new Uri[]{uri} : null);
            chooser = null;
        }
    }
    @Override public void onBackPressed() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("window.goBack && window.goBack()", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }
}
