package app.hiyori.study;

import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.net.*;

@CapacitorPlugin(name = "CourseAudio")
public class CourseAudio extends Plugin {
    static boolean valid(String path) {
        return path.matches("assets/voices/[0-9]{1,3}/(demo|[wdg][0-9]+|[lkps][0-9]+-[0-9]+)\\.mp3");
    }

    private File root() {
        return new File(getContext().getFilesDir(), "lessons-v1");
    }

    @PluginMethod public void list(PluginCall call) {
        JSObject result = new JSObject();
        android.content.SharedPreferences prefs = getContext().getSharedPreferences("course-audio", 0);
        boolean migrate = !prefs.getBoolean("trimmed-v1", false);
        boolean complete = true;
        File[] actors = new File(root(), "assets/voices").listFiles();
        if (actors != null) for (File actor : actors) {
            File[] files = actor.listFiles();
            if (files == null) continue;
            for (File file : files) {
                String path = "assets/voices/" + actor.getName() + "/" + file.getName();
                if (!valid(path)) continue;
                if (migrate) {
                    try { LegacyAudio.trim(file); }
                    catch (IOException e) { complete = false; } // Still playable. Retry on next scan.
                }
                result.put(path, file.getAbsolutePath());
            }
        }
        if (migrate && complete) prefs.edit().putBoolean("trimmed-v1", true).apply();
        call.resolve(result);
    }

    @PluginMethod public void download(PluginCall call) {
        String host = call.getString("host", "");
        String pin = call.getString("pin", "");
        String path = call.getString("path", "");
        if (!host.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}") || !pin.matches("[0-9]{8}") || !valid(path)) {
            call.reject("请检查地址和配对码");
            return;
        }
        new Thread(() -> {
            HttpURLConnection conn = null;
            File temp = null;
            try {
                InetAddress addr = InetAddress.getByName(host);
                if (!addr.isSiteLocalAddress()) throw new IOException();
                URL url = new URL("http", addr.getHostAddress(), 5287, "/" + pin + "/" + path);
                conn = (HttpURLConnection) url.openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(90000);
                int size = conn.getContentLength();
                if (conn.getResponseCode() != 200 || size <= 0 || size > 4194304 ||
                    !"audio/mpeg".equals(conn.getContentType())) throw new IOException();
                File file = new File(root(), path);
                File dir = file.getParentFile();
                if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException();
                temp = File.createTempFile("clip", ".part", dir);
                try (InputStream in = conn.getInputStream(); OutputStream out = new FileOutputStream(temp)) {
                    byte[] buffer = new byte[16384];
                    int len;
                    while ((len = in.read(buffer)) != -1) out.write(buffer, 0, len);
                }
                if (temp.length() != size) throw new IOException();
                LegacyAudio.trim(temp); // Also accept older desktop servers.
                if (!temp.renameTo(file)) throw new IOException();
                call.resolve(new JSObject().put("file", file.getAbsolutePath()));
            } catch (IOException ex) {
                call.reject("未能下载，请检查 Mac 共享、配对码及声线");
            } finally {
                if (conn != null) conn.disconnect();
                if (temp != null) temp.delete();
            }
        }).start();
    }

    @PluginMethod public void remove(PluginCall call) {
        String path = call.getString("path", "");
        if (!valid(path)) { call.reject("路径无效"); return; }
        File file = new File(root(), path);
        if (file.exists() && !file.delete()) { call.reject("删除失败"); return; }
        call.resolve();
    }

    @PluginMethod public void listen(PluginCall call) {
        try {
            JSArray items = call.getArray("clips");
            String[] clips = new String[items.length()];
            int index = call.getInt("index", 0);
            if (index < 0 || index >= clips.length) throw new IllegalArgumentException();
            for (int i = 0; i < clips.length; i++) {
                clips[i] = items.getString(i);
                if (!valid(clips[i])) throw new IllegalArgumentException();
            }
            getContext().startService(new android.content.Intent(getContext(), ListeningService.class)
                .putExtra("clips", clips).putExtra("index", index)
                .putExtra("title", call.getString("title", "hiyori"))
                .putExtra("volume", call.getFloat("volume", 1f))
                .putExtra("speed", call.getFloat("speed", 1f)));
            call.resolve();
        } catch (Exception ex) { call.reject("无法开启锁屏连播"); }
    }

    @PluginMethod public void stop(PluginCall call) {
        getContext().stopService(new android.content.Intent(getContext(), ListeningService.class));
        call.resolve();
    }

    @PluginMethod public void status(PluginCall call) {
        call.resolve(new JSObject().put("active", ListeningService.active));
    }
}
