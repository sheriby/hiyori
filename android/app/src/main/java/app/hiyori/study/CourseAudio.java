package app.hiyori.study;

import androidx.core.content.ContextCompat;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.net.*;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "CourseAudio")
public class CourseAudio extends Plugin {
    private final Set<HttpURLConnection> activeDownloads = ConcurrentHashMap.newKeySet();
    private final AtomicBoolean cancelled = new AtomicBoolean(false);

    static boolean valid(String path) {
        return path != null && path.matches(
            "assets/voices/[0-9]{1,3}/(demo|sample|[wdg][0-9]+|[lkpsg][0-9]+-[0-9]+)\\.mp3");
    }

    static InetAddress parseLanAddress(String host) throws IOException {
        if (host == null) throw new IOException("invalid-host");
        String[] parts = host.trim().split("\\.", -1);
        if (parts.length != 4) throw new IOException("invalid-host");
        byte[] raw = new byte[4];
        for (int i = 0; i < 4; i++) {
            if (!parts[i].matches("[0-9]{1,3}")) throw new IOException("invalid-host");
            int val = Integer.parseInt(parts[i]);
            if (val < 0 || val > 255) throw new IOException("invalid-host");
            raw[i] = (byte) val;
        }
        InetAddress addr = InetAddress.getByAddress(raw);
        int b0 = raw[0] & 0xFF;
        int b1 = raw[1] & 0xFF;
        boolean cgnat = b0 == 100 && b1 >= 64 && b1 <= 127;
        boolean linkLocal = b0 == 169 && b1 == 254;
        if (!addr.isSiteLocalAddress() && !cgnat && !linkLocal) {
            throw new IOException("non-local");
        }
        return addr;
    }

    private File root() {
        return new File(getContext().getFilesDir(), "lessons-v1");
    }

    private void disconnectAll() {
        for (HttpURLConnection conn : activeDownloads) {
            try { conn.disconnect(); } catch (Exception ignored) {}
        }
        activeDownloads.clear();
    }

    @PluginMethod public void cancel(PluginCall call) {
        cancelled.set(true);
        disconnectAll();
        call.resolve();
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
        String host = call.getString("host", "").trim();
        String pin = call.getString("pin", "").trim();
        String path = call.getString("path", "");
        if (!pin.matches("[0-9]{8}") || !valid(path)) {
            call.reject("请检查地址、配对码和音频路径");
            return;
        }
        final InetAddress addr;
        try {
            addr = parseLanAddress(host);
        } catch (IOException ex) {
            call.reject("请输入有效的局域网 IPv4 地址");
            return;
        }
        cancelled.set(false);
        new Thread(() -> {
            HttpURLConnection conn = null;
            File temp = null;
            try {
                URL url = new URL("http", addr.getHostAddress(), 5287, "/" + pin + "/" + path);
                conn = (HttpURLConnection) url.openConnection();
                activeDownloads.add(conn);
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(30000);
                int code = conn.getResponseCode();
                if (code == 404) {
                    call.reject("配对码无效或电脑端缺少该声线音频");
                    return;
                }
                if (code != 200) {
                    call.reject("下载失败（HTTP " + code + "）");
                    return;
                }
                int size = conn.getContentLength();
                String contentType = conn.getContentType();
                if (size <= 0 || size > 4194304 ||
                    contentType == null || !contentType.startsWith("audio/mpeg")) {
                    call.reject("音频响应格式或体积异常");
                    return;
                }
                File file = new File(root(), path);
                File dir = file.getParentFile();
                if (!dir.isDirectory() && !dir.mkdirs()) {
                    call.reject("无法创建音频缓存目录");
                    return;
                }
                temp = File.createTempFile("clip", ".part", dir);
                try (InputStream in = conn.getInputStream(); OutputStream out = new FileOutputStream(temp)) {
                    byte[] buffer = new byte[16384];
                    int len;
                    while ((len = in.read(buffer)) != -1) {
                        if (cancelled.get()) throw new IOException("cancelled");
                        out.write(buffer, 0, len);
                    }
                }
                if (temp.length() != size) {
                    call.reject("音频下载不完整，请重试");
                    return;
                }
                LegacyAudio.trim(temp); // Also accept older desktop servers.
                if (file.exists() && !file.delete()) throw new IOException("replace-failed");
                if (!temp.renameTo(file)) throw new IOException("rename-failed");
                call.resolve(new JSObject().put("file", file.getAbsolutePath()));
            } catch (SocketTimeoutException ex) {
                call.reject(cancelled.get() ? "已取消下载" : "连接超时，请确认 Mac 共享开启且在同一 Wi-Fi");
            } catch (ConnectException ex) {
                call.reject("无法连接 Mac，请确认已开启共享且防火墙已放行");
            } catch (IOException ex) {
                if (cancelled.get() || "cancelled".equals(ex.getMessage())) {
                    call.reject("已取消下载");
                } else {
                    call.reject("未能下载，请检查 Mac 共享、配对码及声线");
                }
            } finally {
                if (conn != null) {
                    activeDownloads.remove(conn);
                    conn.disconnect();
                }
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
            if (items == null || items.length() == 0) throw new IllegalArgumentException("empty");
            String[] clips = new String[items.length()];
            int index = call.getInt("index", 0);
            if (index < 0 || index >= clips.length) throw new IllegalArgumentException("index");
            for (int i = 0; i < clips.length; i++) {
                clips[i] = items.getString(i);
                if (!valid(clips[i])) throw new IllegalArgumentException("clip");
            }
            float rawSpeed = call.getFloat("speed", 1f);
            float speed = (Float.isFinite(rawSpeed) && rawSpeed >= 0.25f && rawSpeed <= 4f) ? rawSpeed : 1f;
            float rawVolume = call.getFloat("volume", 1f);
            float volume = Float.isFinite(rawVolume) ? Math.max(0f, Math.min(1f, rawVolume)) : 1f;
            android.content.Intent intent = new android.content.Intent(getContext(), ListeningService.class)
                .putExtra("clips", clips)
                .putExtra("index", index)
                .putExtra("title", call.getString("title", "hiyori"))
                .putExtra("volume", volume)
                .putExtra("speed", speed);
            ContextCompat.startForegroundService(getContext(), intent);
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

    @Override protected void handleOnDestroy() {
        cancelled.set(true);
        disconnectAll();
        super.handleOnDestroy();
    }
}
