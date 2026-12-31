package ru.garderob.local;

import android.app.*;
import android.app.job.*;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.widget.Toast;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.concurrent.*;
import java.util.regex.*;
import org.json.*;

final class Updates {
    private static final String REPO = "dancheck1/garderobww";
    private static final String CHANNEL = "updates";
    private static final int ID = 342;
    private static final ExecutorService WORK = Executors.newSingleThreadExecutor();
    private final MainActivity activity;
    private boolean checking, manual;
    private volatile boolean downloading;
    private volatile int attempt;
    private AlertDialog prompt;
    private Release pending;
    private ProgressDialog active;
    void destroy() {
        downloading=false;
        if (active!=null) active.dismiss();
        if (prompt!=null) prompt.dismiss();
    }

    Updates(MainActivity activity) { this.activity = activity; }

    static final class Release {
        final String tag, url, sha;
        final int code;
        final long size;
        Release(String tag, String url, String sha, int code, long size) {
            this.tag = tag; this.url = url; this.sha = sha; this.code = code; this.size = size;
        }
    }

    private static HttpURLConnection connect(String address) throws IOException {
        HttpURLConnection c = (HttpURLConnection)new URL(address).openConnection();
        c.setConnectTimeout(12000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        c.setRequestProperty("User-Agent","Garderob-Android");
        return c;
    }

    static Release latest(Context context) throws Exception {
        HttpURLConnection c = connect("https://api.github.com/repos/" + REPO + "/releases/latest");
        StringBuilder json = new StringBuilder();
        try (BufferedReader in = new BufferedReader(new InputStreamReader(c.getInputStream(),"UTF-8"))) {
            for (String line; (line=in.readLine())!=null;) json.append(line).append('\n');
        } finally { c.disconnect(); }
        JSONObject release = new JSONObject(json.toString());
        String tag = release.getString("tag_name");
        Matcher meta = Pattern.compile("<!-- android:(\\d+):([a-f0-9]{64}) -->").matcher(release.getString("body"));
        if (!tag.matches("v[0-9]+(\\.[0-9]+)+(-build\\.[0-9]+)?") || !meta.find()) throw new IOException();
        int code = Integer.parseInt(meta.group(1));
        PackageInfo installed = context.getPackageManager().getPackageInfo(context.getPackageName(),0);
        if (code <= installed.versionCode) return null;
        String url = "https://github.com/" + REPO + "/releases/download/" + tag + "/Garderob.apk";
        JSONArray assets = release.getJSONArray("assets");
        for (int i=0; i<assets.length(); i++) {
            JSONObject asset = assets.getJSONObject(i);
            long size = asset.getLong("size");
            if (url.equals(asset.getString("browser_download_url")) && size>0 && size<512L*1024*1024)
                return new Release(tag,url,meta.group(2),code,size);
        }
        throw new IOException();
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(CHANNEL,Context.MODE_PRIVATE);
    }

    void start() {
        NotificationManager nm = activity.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL,"Обновления приложения",NotificationManager.IMPORTANCE_DEFAULT));
        nm.cancel(ID);
        JobScheduler scheduler = activity.getSystemService(JobScheduler.class);
        if (scheduler.getPendingJob(ID)==null) {
            scheduler.schedule(new JobInfo.Builder(ID,new ComponentName(activity,UpdateJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true)
                .setPeriodic(TimeUnit.HOURS.toMillis(12)).build());
        }
        if (Build.VERSION.SDK_INT>=33 && !nm.areNotificationsEnabled() && !prefs(activity).getBoolean("asked",false)) {
            prefs(activity).edit().putBoolean("asked",true).apply();
            activity.requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},ID);
        }
        check(false);
    }

    static void notifyIfNew(Context c) throws Exception {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (!nm.areNotificationsEnabled()) return;
        Release r = latest(c);
        if (r==null || prefs(c).getInt("notified",0)>=r.code || Thread.currentThread().isInterrupted()) return;
        Intent launch = new Intent(c,MainActivity.class).setAction("ru.garderob.local.UPDATE")
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent open = PendingIntent.getActivity(c,ID,launch,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        nm.notify(ID,new Notification.Builder(c,CHANNEL)
            .setSmallIcon(c.getApplicationInfo().icon).setContentTitle("Доступен Шкаф " + r.tag.substring(1))
            .setContentText("Нажмите, чтобы скачать обновление").setContentIntent(open).setAutoCancel(true).build());
        prefs(c).edit().putInt("notified",r.code).apply();
    }

    private boolean alive() { return !activity.isFinishing() && !activity.isDestroyed(); }
    private void message(String s) { Toast.makeText(activity,s,Toast.LENGTH_LONG).show(); }

    void check(boolean user) {
        if (downloading) { if (user) message("Обновление уже скачивается"); return; }
        if (prompt!=null && prompt.isShowing()) return;
        manual |= user;
        if (user) message("Проверяем обновления…");
        if (checking) return;
        checking=true;
        WORK.execute(() -> {
            try {
                Release release=latest(activity);
                activity.runOnUiThread(() -> result(release,false));
            } catch (Exception e) { activity.runOnUiThread(() -> result(null,true)); }
        });
    }

    private void result(Release r, boolean failed) {
        checking=false;
        boolean user=manual;
        manual=false;
        if (!alive()) return;
        if (r==null) {
            if (user) message(failed ? "Не удалось проверить обновления. Попробуйте позже." : "Установлена последняя версия");
            return;
        }
        prompt=new AlertDialog.Builder(activity).setTitle("Доступен Шкаф " + r.tag.substring(1))
            .setMessage("Скачать обновление с GitHub (" + ((r.size+1048575)/1048576) + " МБ)? Вещи и фото останутся на устройстве.")
            .setPositiveButton("Обновить",(d,w)->download(r))
            .setNegativeButton("Позже",null)
            .setNeutralButton("О выпуске",(d,w)->{
                try { activity.startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://github.com/"+REPO+"/releases/tag/"+r.tag))); }
                catch (ActivityNotFoundException e) { message("Браузер недоступен"); }
            }).show();
    }

    private void download(Release r) {
        downloading=true;
        final int task=++attempt;
        ProgressDialog progress=new ProgressDialog(activity);
        progress.setMessage("Скачиваем обновление…");
        progress.setProgressStyle(ProgressDialog.STYLE_HORIZONTAL);
        progress.setCancelable(false);
        progress.setButton(DialogInterface.BUTTON_NEGATIVE,"Отмена",(d,w)->downloading=false);
        active=progress;
        progress.show();
        WORK.execute(() -> {
            File apk=CameraFile.apk(activity);
            try {
                if (!verified(r,apk)) {
                    HttpURLConnection c=connect(r.url);
                    try (InputStream in=c.getInputStream(); OutputStream out=new FileOutputStream(apk)) {
                        byte[] bytes=new byte[65536];
                        long total=0;
                        int last=-1;
                        for (int n; (n=in.read(bytes))!=-1;) {
                            if (!downloading || task!=attempt || !alive() || (total+=n)>r.size) throw new IOException();
                            out.write(bytes,0,n);
                            int percent=(int)(100*total/r.size);
                            if (percent!=last) activity.runOnUiThread(()->progress.setProgress(percent));
                            last=percent;
                        }
                    } finally { c.disconnect(); }
                    if (!verified(r,apk)) throw new IOException();
                }
                activity.runOnUiThread(()->{
                    if (!alive() || task!=attempt || !downloading) return;
                    downloading=false;
                    progress.dismiss();
                    install(r);
                });
            } catch (Exception ex) {
                apk.delete();
                activity.runOnUiThread(()->{
                    if (!alive() || task!=attempt || !downloading) return;
                    downloading=false;
                    progress.dismiss();
                    message("Не удалось скачать или проверить APK. Проверьте сеть и свободное место.");
                });
            }
        });
    }

    private boolean verified(Release r,File file) throws Exception {
        if (file.length()!=r.size) return false;
        MessageDigest digest=MessageDigest.getInstance("SHA-256");
        try (InputStream in=new FileInputStream(file)) {
            byte[] buf=new byte[65536];
            for (int n;(n=in.read(buf))!=-1;) digest.update(buf,0,n);
        }
        StringBuilder hex=new StringBuilder();
        for (byte b:digest.digest()) hex.append(String.format("%02x",b & 255));
        if (!r.sha.equals(hex.toString())) return false;
        PackageManager pm=activity.getPackageManager();
        PackageInfo next=pm.getPackageArchiveInfo(file.getPath(),PackageManager.GET_SIGNATURES);
        PackageInfo current=pm.getPackageInfo(activity.getPackageName(),PackageManager.GET_SIGNATURES);
        return next!=null && next.packageName.equals(current.packageName) && next.versionCode==r.code
            && next.versionCode>current.versionCode && next.signatures!=null && next.signatures.length>0
            && Arrays.equals(next.signatures,current.signatures);
    }

    private void install(Release r) {
        try {
            if (!activity.getPackageManager().canRequestPackageInstalls()) {
                pending=r;
                activity.startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:"+activity.getPackageName())),ID);
                return;
            }
            activity.startActivity(new Intent(Intent.ACTION_VIEW)
                .setDataAndType(CameraFile.APK,"application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        } catch (RuntimeException e) { message("Не удалось открыть установщик Android"); }
    }

    boolean onResult(int request) {
        if (request!=ID) return false;
        Release r=pending;
        pending=null;
        if (r!=null && activity.getPackageManager().canRequestPackageInstalls()) install(r);
        else message("Для обновления нужно разрешить установку из этого приложения");
        return true;
    }
}
