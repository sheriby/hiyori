package app.hiyori.study;

import android.app.Activity;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;
import org.json.JSONObject;

@CapacitorPlugin(name = "StudyProgress")
public class StudyProgress extends Plugin {
    private static final int MAX_SYNC_BYTES = 4 * 1024 * 1024;
    private static final Pattern KEY_PATTERN = Pattern.compile("^hiyori-[a-z0-9-]{1,48}$");
    private static final Pattern EXPORT_NAME = Pattern.compile("^[A-Za-z0-9._-]{1,80}\\.(json|tsv|md)$");
    // Core progress slots retained for schema guards and legacy migration.
    private static final String[] KEYS = {
        "hiyori-progress-2", "hiyori-progress-2-previous",
        "hiyori-progress-2-manual", "hiyori-progress-2-damaged",
        "hiyori-progress-3", "hiyori-progress-3-previous",
        "hiyori-progress-3-manual", "hiyori-progress-3-damaged",
        "hiyori-study-time", "hiyori-review-goal", "hiyori-review-done",
        "hiyori-daily-goal", "hiyori-welcomed",
        "hiyori-vocab-batch", "hiyori-theme", "hiyori-level",
        "hiyori-voices", "hiyori-auto", "hiyori-reading",
        "hiyori-keyboard", "hiyori-desk", "hiyori-lan-host",
        "hiyori-daily-time", "hiyori-system-keyboard",
        "hiyori-shadow-gap", "hiyori-dojo-stats",
        "hiyori-kana-lab-stats"
    };

    private final ExecutorService syncWorker = Executors.newSingleThreadExecutor();

    static boolean isValidKey(String key) {
        return key != null && KEY_PATTERN.matcher(key).matches();
    }

    private SharedPreferences storage() {
        return getContext().getSharedPreferences("study-progress", Context.MODE_PRIVATE);
    }

    @PluginMethod public void load(PluginCall call) {
        JSObject result = new JSObject();
        SharedPreferences prefs = storage();
        Map<String, ?> all = prefs.getAll();
        if (all != null) {
            for (Map.Entry<String, ?> entry : all.entrySet()) {
                String key = entry.getKey();
                Object val = entry.getValue();
                if (isValidKey(key) && val instanceof String) {
                    result.put(key, (String) val);
                }
            }
        }
        call.resolve(result);
    }

    // Capacitor invokes plugins on its worker thread. Resolve after the disk write.
    @PluginMethod public void write(PluginCall call) {
        SharedPreferences.Editor edit = storage().edit();
        JSObject data = call.getData();
        Iterator<String> keys = data.keys();
        while (keys.hasNext()) {
            String key = keys.next();
            if (!isValidKey(key)) continue;
            if (data.isNull(key)) {
                edit.remove(key);
            } else {
                String value = call.getString(key);
                if (value != null) edit.putString(key, value);
            }
        }
        if (edit.commit()) call.resolve();
        else call.reject("无法写入学习进度");
    }

    @PluginMethod public void exportFile(PluginCall call) {
        String rawInput = call.getString("filename", "hiyori-progress.json");
        String rawName = rawInput != null ? rawInput.trim() : "";
        boolean validName = !rawName.contains("..")
            && !rawName.startsWith(".")
            && EXPORT_NAME.matcher(rawName).matches();
        String filename = validName ? rawName : "hiyori-progress.json";
        String content = call.getString("content", "");
        if (content == null || content.isEmpty()) {
            call.reject("没有可导出的内容");
            return;
        }
        byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > MAX_SYNC_BYTES) {
            call.reject("导出文件超出大小限制");
            return;
        }
        Context ctx = getContext();
        Activity activity = getActivity();
        if (ctx == null || activity == null) {
            call.reject("应用未就绪，请重试");
            return;
        }
        File exportDir = new File(ctx.getCacheDir(), "exports");
        if (!exportDir.isDirectory() && !exportDir.mkdirs()) {
            call.reject("无法创建导出目录");
            return;
        }
        File[] stale = exportDir.listFiles();
        if (stale != null) {
            for (File old : stale) {
                if (old.isFile()) old.delete();
            }
        }
        File outFile = new File(exportDir, filename);
        try (FileOutputStream out = new FileOutputStream(outFile)) {
            out.write(bytes);
            out.flush();
        } catch (IOException ex) {
            call.reject("写入导出文件失败");
            return;
        }
        final Uri uri;
        try {
            uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", outFile);
        } catch (IllegalArgumentException ex) {
            call.reject("无法生成分享文件地址");
            return;
        }
        String mimeType;
        String chooserTitle;
        if (filename.endsWith(".tsv")) {
            mimeType = "text/tab-separated-values";
            chooserTitle = "导出生词卡片";
        } else if (filename.endsWith(".md")) {
            mimeType = "text/markdown";
            chooserTitle = "导出学习笔记";
        } else {
            mimeType = "application/json";
            chooserTitle = "导出学习进度";
        }
        Intent share = new Intent(Intent.ACTION_SEND);
        share.setType(mimeType);
        share.putExtra(Intent.EXTRA_STREAM, uri);
        share.putExtra(Intent.EXTRA_SUBJECT, filename);
        share.setClipData(ClipData.newRawUri(filename, uri));
        share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        Intent chooser = Intent.createChooser(share, chooserTitle);
        activity.runOnUiThread(() -> {
            try {
                activity.startActivity(chooser);
                call.resolve(new JSObject().put("saved", true).put("filename", filename));
            } catch (Exception ex) {
                call.reject("未能打开系统分享面板");
            }
        });
    }

    private static String readStream(InputStream in, int maxBytes) throws IOException {
        if (in == null) return "";
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] chunk = new byte[16384];
        int len;
        while ((len = in.read(chunk)) != -1) {
            if (buf.size() + len > maxBytes) throw new IOException("too-large");
            buf.write(chunk, 0, len);
        }
        return buf.toString(StandardCharsets.UTF_8.name());
    }

    @PluginMethod public void sync(PluginCall call) {
        String host = call.getString("host", "").trim();
        String pin = call.getString("pin", "").trim();
        String body = call.getString("body", "");
        if (!pin.matches("[0-9]{8}") || body.isEmpty()) {
            call.reject("配对码格式有误：请输入电脑端显示的 8 位数字配对码", CourseAudio.ERR_BAD_PIN);
            return;
        }
        final InetAddress addr;
        try {
            addr = CourseAudio.parseLanAddress(host);
        } catch (IOException ex) {
            call.reject("非局域网地址：请输入与电脑同一 Wi-Fi 下的局域网 IP（如 192.168.x.x 或 10.x.x.x）", CourseAudio.ERR_NON_LOCAL_HOST);
            return;
        }
        byte[] payload = body.getBytes(StandardCharsets.UTF_8);
        if (payload.length > MAX_SYNC_BYTES) {
            call.reject("同步数据超出大小限制");
            return;
        }
        if (syncWorker.isShutdown()) {
            call.reject("同步服务不可用，请重试");
            return;
        }
        syncWorker.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL("http", addr.getHostAddress(), 5287, "/" + pin + "/api/sync");
                conn = (HttpURLConnection) url.openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(15000);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                conn.setFixedLengthStreamingMode(payload.length);
                try (OutputStream out = conn.getOutputStream()) {
                    out.write(payload);
                }
                int code = conn.getResponseCode();
                if (code == 404) {
                    call.reject("配对码无效或电脑端尚未开启同步", CourseAudio.ERR_BAD_PIN);
                    return;
                }
                if (code != 200) {
                    String serverMsg = "";
                    try (InputStream errIn = conn.getErrorStream()) {
                        String raw = readStream(errIn, 65536);
                        if (!raw.isEmpty()) {
                            serverMsg = new JSONObject(raw).optString("error", "");
                        }
                    } catch (Exception ignored) {}
                    call.reject(!serverMsg.isEmpty() ? serverMsg : "同步失败（HTTP " + code + "）");
                    return;
                }
                String reply;
                try (InputStream in = conn.getInputStream()) {
                    reply = readStream(in, MAX_SYNC_BYTES);
                }
                call.resolve(new JSObject().put("body", reply));
            } catch (SocketTimeoutException ex) {
                call.reject("局域网连接超时：请确认与电脑在同一 Wi-Fi 且已开启局域网同步", CourseAudio.ERR_TIMEOUT);
            } catch (IOException ex) {
                call.reject("连接失败，请确认与电脑在同一 Wi-Fi 且已开启局域网同步", CourseAudio.ERR_TIMEOUT);
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    @Override protected void handleOnDestroy() {
        syncWorker.shutdownNow();
        super.handleOnDestroy();
    }
}
