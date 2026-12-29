package app.hiyori.study;

import android.system.ErrnoException;
import android.system.OsConstants;
import androidx.core.content.ContextCompat;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.net.*;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "CourseAudio")
public class CourseAudio extends Plugin {
    static final String ERR_NON_LOCAL_HOST = "NON_LOCAL_HOST";
    static final String ERR_BAD_PIN = "BAD_PIN";
    static final String ERR_TIMEOUT = "TIMEOUT";
    static final String ERR_NO_SPACE = "NO_SPACE";
    static final String ERR_CANCELLED = "CANCELLED";

    private static final long MIN_FREE_SPACE_BYTES = 4L * 1024 * 1024;
    private static final long SPACE_BUFFER_BYTES = 2L * 1024 * 1024;

    private final Set<HttpURLConnection> activeDownloads = ConcurrentHashMap.newKeySet();
    private final Set<InputStream> activeStreams = ConcurrentHashMap.newKeySet();
    private final Set<Thread> activeThreads = ConcurrentHashMap.newKeySet();
    private final AtomicBoolean cancelled = new AtomicBoolean(false);

    static boolean valid(String path) {
        return path != null && path.matches(
            "assets/voices/[0-9]{1,3}/(demo|sample|[wdg][0-9]+|[lkpsg][0-9]+-[0-9]+)\\.mp3");
    }

    // Strict LAN IPv4 allowlist aligned with desktop (RFC1918 + loopback 127/8 only;
    // rejects public IPs, carrier CGNAT 100.64/10, and link-local 169.254/16).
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
        int b0 = raw[0] & 0xFF;
        int b1 = raw[1] & 0xFF;
        boolean rfc1918 = b0 == 10
            || (b0 == 172 && b1 >= 16 && b1 <= 31)
            || (b0 == 192 && b1 == 168);
        boolean loopback = b0 == 127;
        if (!rfc1918 && !loopback) {
            throw new IOException("non-local");
        }
        return InetAddress.getByAddress(raw);
    }

    private static boolean isNoSpaceError(Throwable ex, File dir) {
        for (Throwable cur = ex; cur != null; cur = cur.getCause()) {
            if (cur instanceof ErrnoException && ((ErrnoException) cur).errno == OsConstants.ENOSPC) {
                return true;
            }
            String msg = cur.getMessage();
            if (msg != null) {
                String lower = msg.toLowerCase();
                if (lower.contains("enospc") || lower.contains("no space left") || lower.contains("not enough space")) {
                    return true;
                }
            }
        }
        return dir != null && dir.exists() && dir.getUsableSpace() < MIN_FREE_SPACE_BYTES;
    }

    private File root() {
        return new File(getContext().getFilesDir(), "lessons-v1");
    }

    private void abortActiveDownloads() {
        List<InputStream> streams = new ArrayList<>(activeStreams);
        List<HttpURLConnection> conns = new ArrayList<>(activeDownloads);
        List<Thread> threads = new ArrayList<>(activeThreads);
        activeStreams.clear();
        activeDownloads.clear();
        activeThreads.clear();
        for (Thread t : threads) {
            try { t.interrupt(); } catch (Exception ignored) {}
        }
        // Close sockets & streams off the main/bridge thread so blocked reads wake immediately (<500ms).
        Thread closer = new Thread(() -> {
            for (InputStream in : streams) {
                try { in.close(); } catch (Exception ignored) {}
            }
            for (HttpURLConnection conn : conns) {
                try { conn.disconnect(); } catch (Exception ignored) {}
            }
        }, "hiyori-audio-cancel");
        closer.setDaemon(true);
        closer.start();
    }

    @PluginMethod public void cancel(PluginCall call) {
        cancelled.set(true);
        abortActiveDownloads();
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
        if (!valid(path)) {
            call.reject("音频路径无效，请刷新课程列表后重试", "INVALID_PATH");
            return;
        }
        if (!pin.matches("[0-9]{8}")) {
            call.reject("配对码格式有误：请输入电脑端显示的 8 位数字配对码", ERR_BAD_PIN);
            return;
        }
        final InetAddress addr;
        try {
            addr = parseLanAddress(host);
        } catch (IOException ex) {
            call.reject("非局域网地址：请输入与电脑同一 Wi-Fi 下的局域网 IP（如 192.168.x.x 或 10.x.x.x）", ERR_NON_LOCAL_HOST);
            return;
        }
        cancelled.set(false);
        Thread worker = new Thread(() -> {
            Thread self = Thread.currentThread();
            activeThreads.add(self);
            HttpURLConnection conn = null;
            InputStream stream = null;
            File dir = null;
            File temp = null;
            try {
                if (cancelled.get() || self.isInterrupted()) {
                    call.reject("已取消下载", ERR_CANCELLED);
                    return;
                }
                URL url = new URL("http", addr.getHostAddress(), 5287, "/" + pin + "/" + path);
                conn = (HttpURLConnection) url.openConnection();
                activeDownloads.add(conn);
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(20000);
                if (cancelled.get() || self.isInterrupted()) {
                    call.reject("已取消下载", ERR_CANCELLED);
                    return;
                }
                int code = conn.getResponseCode();
                if (cancelled.get() || self.isInterrupted()) {
                    call.reject("已取消下载", ERR_CANCELLED);
                    return;
                }
                if (code == 404) {
                    call.reject("配对码错误或电脑端缺少该声线音频：请核对 8 位配对码并确认声线已合成", ERR_BAD_PIN);
                    return;
                }
                if (code == 429) {
                    call.reject("配对码重试次数过多：请在电脑端重新开启音频共享", ERR_BAD_PIN);
                    return;
                }
                if (code != 200) {
                    call.reject("下载失败（HTTP " + code + "），请稍后重试");
                    return;
                }
                int size = conn.getContentLength();
                String contentType = conn.getContentType();
                if (size <= 0 || size > 4194304 ||
                    contentType == null || !contentType.startsWith("audio/mpeg")) {
                    call.reject("音频响应格式或体积异常，请检查电脑端共享服务");
                    return;
                }
                File file = new File(root(), path);
                dir = file.getParentFile();
                if (dir == null || (!dir.isDirectory() && !dir.mkdirs())) {
                    call.reject("存储空间不足或无法创建音频目录，请清理空间后重试", ERR_NO_SPACE);
                    return;
                }
                long needed = Math.max((long) size + SPACE_BUFFER_BYTES, MIN_FREE_SPACE_BYTES);
                if (dir.getUsableSpace() < needed) {
                    call.reject("存储空间不足：请清理手机可用空间后再继续下载", ERR_NO_SPACE);
                    return;
                }
                temp = File.createTempFile("clip", ".part", dir);
                stream = conn.getInputStream();
                activeStreams.add(stream);
                try (InputStream in = stream; OutputStream out = new FileOutputStream(temp)) {
                    byte[] buffer = new byte[16384];
                    int len;
                    while ((len = in.read(buffer)) != -1) {
                        if (cancelled.get() || self.isInterrupted()) {
                            throw new IOException("cancelled");
                        }
                        out.write(buffer, 0, len);
                    }
                }
                if (cancelled.get() || self.isInterrupted()) {
                    call.reject("已取消下载", ERR_CANCELLED);
                    return;
                }
                if (temp.length() != size) {
                    call.reject("音频下载不完整，请保持 Wi-Fi 稳定后重试", ERR_TIMEOUT);
                    return;
                }
                LegacyAudio.trim(temp); // Also accept older desktop servers.
                if (file.exists() && !file.delete()) throw new IOException("replace-failed");
                if (!temp.renameTo(file)) throw new IOException("rename-failed");
                call.resolve(new JSObject().put("file", file.getAbsolutePath()));
            } catch (SocketTimeoutException ex) {
                if (cancelled.get() || self.isInterrupted()) {
                    call.reject("已取消下载", ERR_CANCELLED);
                } else {
                    call.reject("局域网连接超时：请确认与电脑在同一 Wi-Fi、Mac 未息屏且终端共享保持开启", ERR_TIMEOUT);
                }
            } catch (ConnectException | NoRouteToHostException ex) {
                if (cancelled.get() || self.isInterrupted()) {
                    call.reject("已取消下载", ERR_CANCELLED);
                } else {
                    call.reject("局域网连接超时：请确认电脑已开启音频共享且防火墙已放行 5287 端口", ERR_TIMEOUT);
                }
            } catch (IOException ex) {
                if (cancelled.get() || self.isInterrupted() || "cancelled".equals(ex.getMessage())) {
                    call.reject("已取消下载", ERR_CANCELLED);
                } else if (isNoSpaceError(ex, dir)) {
                    call.reject("存储空间不足：请清理手机可用空间后再继续下载", ERR_NO_SPACE);
                } else {
                    call.reject("局域网下载中断，请检查 Mac 共享、配对码及声线");
                }
            } finally {
                activeThreads.remove(self);
                if (stream != null) {
                    activeStreams.remove(stream);
                    try { stream.close(); } catch (Exception ignored) {}
                }
                if (conn != null) {
                    activeDownloads.remove(conn);
                    conn.disconnect();
                }
                if (temp != null) temp.delete();
            }
        }, "hiyori-audio-dl");
        worker.start();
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

    @PluginMethod public void setSpeed(PluginCall call) {
        float rawSpeed = call.getFloat("speed", 1f);
        if (!Float.isFinite(rawSpeed) || rawSpeed < 0.25f || rawSpeed > 4f) {
            call.reject("无效的播放倍速");
            return;
        }
        boolean updated = ListeningService.updateSpeed(rawSpeed);
        call.resolve(new JSObject().put("updated", updated).put("speed", rawSpeed));
    }

    @PluginMethod public void yieldFocus(PluginCall call) {
        boolean yielded = ListeningService.yieldFocus();
        call.resolve(new JSObject().put("yielded", yielded));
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
        abortActiveDownloads();
        super.handleOnDestroy();
    }
}
