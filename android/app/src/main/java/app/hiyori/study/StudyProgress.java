package app.hiyori.study;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "StudyProgress")
public class StudyProgress extends Plugin {
    private static final int MAX_SYNC_BYTES = 4 * 1024 * 1024;
    private static final String[] KEYS = {
        "hiyori-progress-2", "hiyori-progress-2-previous",
        "hiyori-progress-2-manual", "hiyori-progress-2-damaged",
        "hiyori-progress-3", "hiyori-progress-3-previous",
        "hiyori-progress-3-manual", "hiyori-progress-3-damaged"
    };

    private SharedPreferences storage() {
        return getContext().getSharedPreferences("study-progress", Context.MODE_PRIVATE);
    }

    @PluginMethod public void load(PluginCall call) {
        JSObject result = new JSObject();
        SharedPreferences prefs = storage();
        for (String key : KEYS) {
            String value = prefs.getString(key, null);
            if (value != null) result.put(key, value);
        }
        call.resolve(result);
    }

    // Capacitor invokes plugins on its worker thread. Resolve after the disk write.
    @PluginMethod public void write(PluginCall call) {
        SharedPreferences.Editor edit = storage().edit();
        for (String key : KEYS) {
            String value = call.getString(key);
            if (value != null) edit.putString(key, value);
        }
        if (edit.commit()) call.resolve();
        else call.reject("无法写入学习进度");
    }

    @PluginMethod public void sync(PluginCall call) {
        String host = call.getString("host", "").trim();
        String pin = call.getString("pin", "").trim();
        String body = call.getString("body", "");
        if (!host.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}") || !pin.matches("[0-9]{8}") || body.isEmpty()) {
            call.reject("请检查局域网地址和 8 位配对码");
            return;
        }
        byte[] payload = body.getBytes(StandardCharsets.UTF_8);
        if (payload.length > MAX_SYNC_BYTES) {
            call.reject("同步数据超出大小限制");
            return;
        }
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                InetAddress addr = InetAddress.getByName(host);
                if (!addr.isSiteLocalAddress()) throw new IOException("non-local");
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
                    call.reject("配对码无效或电脑端尚未开启同步");
                    return;
                }
                if (code != 200) {
                    call.reject("同步失败（HTTP " + code + "）");
                    return;
                }
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                try (InputStream in = conn.getInputStream()) {
                    byte[] chunk = new byte[16384];
                    int len;
                    while ((len = in.read(chunk)) != -1) {
                        if (buf.size() + len > MAX_SYNC_BYTES) throw new IOException("too-large");
                        buf.write(chunk, 0, len);
                    }
                }
                call.resolve(new JSObject().put("body", buf.toString(StandardCharsets.UTF_8.name())));
            } catch (IOException ex) {
                call.reject("连接失败，请确认与电脑在同一 Wi-Fi 且已开启局域网同步");
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }
}
