package app.hiyori.study;

import android.app.Activity;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.util.Log;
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
import java.security.KeyStore;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import okhttp3.Connection;
import okhttp3.HttpUrl;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import okhttp3.ResponseBody;
import org.json.JSONObject;

@CapacitorPlugin(name = "StudyProgress")
public class StudyProgress extends Plugin {
    private static final String TAG = "HiyoriStudyProgress";
    private static final int MAX_SYNC_BYTES = 4 * 1024 * 1024;
    private static final String KEYSTORE_PROVIDER = "AndroidKeyStore";
    private static final String WEBDAV_KEY_ALIAS = "hiyori_webdav_aes_gcm_v1";
    private static final String WEBDAV_SECURE_PREFS = "hiyori_webdav_secure_prefs";
    private static final String PREF_KEY_VERSION = "v";
    private static final String PREF_KEY_IV = "iv";
    private static final String PREF_KEY_CIPHERTEXT = "ct";
    private static final int GCM_TAG_BITS = 128;
    private static final Object CREDENTIAL_LOCK = new Object();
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
        "hiyori-kana-lab-stats", "hiyori-saved-tags",
        "hiyori-webdav-config", "hiyori-companion-meta"
    };
    private static final Set<String> WEBDAV_METHODS = new HashSet<>(
        Arrays.asList("PROPFIND", "OPTIONS", "MKCOL", "GET", "PUT")
    );
    private static final RequestBody EMPTY_BODY = RequestBody.create(new byte[0], null);
    private static final MediaType DEFAULT_JSON_MEDIA = MediaType.parse("application/json; charset=utf-8");

    private final ExecutorService syncWorker = Executors.newSingleThreadExecutor();
    private final OkHttpClient webdavClient = new OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(20, TimeUnit.SECONDS)
        .followRedirects(false)
        .followSslRedirects(false)
        .addNetworkInterceptor(chain -> {
            Request req = chain.request();
            if (!req.isHttps()) {
                Connection conn = chain.connection();
                InetAddress peer = conn != null && conn.socket() != null
                    ? conn.socket().getInetAddress()
                    : null;
                if (peer == null || !isPrivateOrLoopbackIp(peer)) {
                    throw new IOException("公网 WebDAV 必须使用 HTTPS 加密连接");
                }
            }
            return chain.proceed(req);
        })
        .build();

    private static boolean isPrivateOrLoopbackHost(String host) {
        if (host == null || host.isEmpty()) return false;
        String lower = host.toLowerCase(Locale.ROOT);
        if ("localhost".equals(lower) || lower.endsWith(".local")) return true;
        try {
            CourseAudio.parseLanAddress(lower);
            return true;
        } catch (IOException ignored) {
            return false;
        }
    }

    private static boolean isPrivateOrLoopbackIp(InetAddress addr) {
        if (addr == null) return false;
        if (addr.isLoopbackAddress()) return true;
        byte[] b = addr.getAddress();
        if (b != null && b.length == 4) {
            int o0 = b[0] & 0xFF;
            int o1 = b[1] & 0xFF;
            return o0 == 10 || o0 == 127 || (o0 == 172 && o1 >= 16 && o1 <= 31) || (o0 == 192 && o1 == 168);
        }
        return false;
    }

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

    private static final class StoredWebDavCredentials {
        final boolean present;
        final String username;
        final String password;

        StoredWebDavCredentials(boolean present, String username, String password) {
            this.present = present;
            this.username = username != null ? username : "";
            this.password = password != null ? password : "";
        }
    }

    private static SecretKey getExistingWebDavKey() throws Exception {
        KeyStore ks = KeyStore.getInstance(KEYSTORE_PROVIDER);
        ks.load(null);
        if (!ks.containsAlias(WEBDAV_KEY_ALIAS)) return null;
        KeyStore.Entry entry = ks.getEntry(WEBDAV_KEY_ALIAS, null);
        if (entry instanceof KeyStore.SecretKeyEntry) {
            return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
        }
        return null;
    }

    private static SecretKey getOrCreateWebDavKey(boolean recreate) throws Exception {
        KeyStore ks = KeyStore.getInstance(KEYSTORE_PROVIDER);
        ks.load(null);
        if (!recreate && ks.containsAlias(WEBDAV_KEY_ALIAS)) {
            KeyStore.Entry entry = ks.getEntry(WEBDAV_KEY_ALIAS, null);
            if (entry instanceof KeyStore.SecretKeyEntry) {
                SecretKey existing = ((KeyStore.SecretKeyEntry) entry).getSecretKey();
                if (existing != null) return existing;
            }
        }
        if (ks.containsAlias(WEBDAV_KEY_ALIAS)) {
            ks.deleteEntry(WEBDAV_KEY_ALIAS);
        }
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER);
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
            WEBDAV_KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .build();
        generator.init(spec);
        return generator.generateKey();
    }

    private static void saveStoredWebDavCredentials(Context appCtx, String username, String password)
        throws Exception {
        synchronized (CREDENTIAL_LOCK) {
            JSONObject payload = new JSONObject();
            payload.put("username", username != null ? username : "");
            payload.put("password", password != null ? password : "");
            byte[] plaintext = payload.toString().getBytes(StandardCharsets.UTF_8);

            byte[] iv;
            byte[] ciphertext;
            try {
                SecretKey key = getOrCreateWebDavKey(false);
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.ENCRYPT_MODE, key);
                iv = cipher.getIV();
                ciphertext = cipher.doFinal(plaintext);
            } catch (Exception firstErr) {
                SecretKey key = getOrCreateWebDavKey(true);
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.ENCRYPT_MODE, key);
                iv = cipher.getIV();
                ciphertext = cipher.doFinal(plaintext);
            }

            SharedPreferences prefs = appCtx.getSharedPreferences(WEBDAV_SECURE_PREFS, Context.MODE_PRIVATE);
            boolean committed = prefs.edit()
                .putInt(PREF_KEY_VERSION, 1)
                .putString(PREF_KEY_IV, Base64.encodeToString(iv, Base64.NO_WRAP))
                .putString(PREF_KEY_CIPHERTEXT, Base64.encodeToString(ciphertext, Base64.NO_WRAP))
                .commit();
            if (!committed) {
                throw new IOException("无法写入加密凭据存储");
            }
        }
    }

    private static StoredWebDavCredentials loadStoredWebDavCredentials(Context appCtx) {
        synchronized (CREDENTIAL_LOCK) {
            SharedPreferences prefs = appCtx.getSharedPreferences(WEBDAV_SECURE_PREFS, Context.MODE_PRIVATE);
            String ivB64 = prefs.getString(PREF_KEY_IV, null);
            String ctB64 = prefs.getString(PREF_KEY_CIPHERTEXT, null);
            if (ivB64 == null || ivB64.isEmpty() || ctB64 == null || ctB64.isEmpty()) {
                return new StoredWebDavCredentials(false, "", "");
            }
            try {
                SecretKey key = getExistingWebDavKey();
                if (key == null) {
                    prefs.edit().clear().apply();
                    return new StoredWebDavCredentials(false, "", "");
                }
                byte[] iv = Base64.decode(ivB64, Base64.NO_WRAP);
                byte[] ct = Base64.decode(ctB64, Base64.NO_WRAP);
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, iv));
                byte[] plaintext = cipher.doFinal(ct);
                JSONObject obj = new JSONObject(new String(plaintext, StandardCharsets.UTF_8));
                return new StoredWebDavCredentials(
                    true,
                    obj.optString("username", ""),
                    obj.optString("password", "")
                );
            } catch (Exception e) {
                Log.w(TAG, "Stored WebDAV credentials could not be decrypted; clearing", e);
                prefs.edit().clear().apply();
                return new StoredWebDavCredentials(false, "", "");
            }
        }
    }

    private static void clearStoredWebDavCredentials(Context appCtx) {
        synchronized (CREDENTIAL_LOCK) {
            SharedPreferences prefs = appCtx.getSharedPreferences(WEBDAV_SECURE_PREFS, Context.MODE_PRIVATE);
            prefs.edit().clear().commit();
        }
    }

    private static String buildBasicAuth(String username, String password) {
        String raw = (username != null ? username : "") + ":" + (password != null ? password : "");
        return "Basic " + Base64.encodeToString(raw.getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP);
    }

    @PluginMethod public void saveWebDavCredentials(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("应用上下文不可用");
            return;
        }
        String username = call.getString("username", "");
        String password = call.getString("password", "");
        Context appCtx = ctx.getApplicationContext();
        syncWorker.execute(() -> {
            try {
                saveStoredWebDavCredentials(appCtx, username, password);
                call.resolve(new JSObject().put("saved", true));
            } catch (Exception ex) {
                Log.w(TAG, "Failed to save encrypted WebDAV credentials", ex);
                call.reject("安全保存 WebDAV 凭据失败");
            }
        });
    }

    @PluginMethod public void loadWebDavCredentials(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("应用上下文不可用");
            return;
        }
        Context appCtx = ctx.getApplicationContext();
        syncWorker.execute(() -> {
            StoredWebDavCredentials creds = loadStoredWebDavCredentials(appCtx);
            JSObject ret = new JSObject();
            ret.put("hasCredentials", creds.present && !creds.password.isEmpty());
            ret.put("username", creds.username);
            call.resolve(ret);
        });
    }

    @PluginMethod public void clearWebDavCredentials(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("应用上下文不可用");
            return;
        }
        Context appCtx = ctx.getApplicationContext();
        syncWorker.execute(() -> {
            clearStoredWebDavCredentials(appCtx);
            call.resolve(new JSObject().put("cleared", true));
        });
    }

    @PluginMethod public void webdavRequest(PluginCall call) {
        String rawMethod = call.getString("method", "");
        String method = rawMethod != null ? rawMethod.trim().toUpperCase(Locale.ROOT) : "";
        if (!WEBDAV_METHODS.contains(method)) {
            call.reject("不支持的 WebDAV 方法");
            return;
        }
        String rawUrl = call.getString("url", "");
        HttpUrl parsedUrl = rawUrl != null ? HttpUrl.parse(rawUrl.trim()) : null;
        if (parsedUrl == null) {
            call.reject("无效的 WebDAV 目标地址");
            return;
        }
        if (!parsedUrl.username().isEmpty() || !parsedUrl.password().isEmpty()) {
            call.reject("请不要在服务器地址中嵌入账号或密码");
            return;
        }
        String scheme = parsedUrl.scheme();
        String host = parsedUrl.host();
        if ("0.0.0.0".equals(host)) {
            call.reject("WebDAV 主机名无效");
            return;
        }
        if (!"https".equalsIgnoreCase(scheme) && !("http".equalsIgnoreCase(scheme) && isPrivateOrLoopbackHost(host))) {
            call.reject("公网 WebDAV 必须使用 HTTPS 加密连接（仅局域网或本机允许 HTTP）");
            return;
        }
        final boolean useStoredCredentials = Boolean.TRUE.equals(call.getBoolean("useStoredCredentials", false));
        final String explicitUsername = call.getString("username", "");
        final String explicitAuthHeader = call.getString("authHeader", "");
        if (!useStoredCredentials && (explicitAuthHeader == null || explicitAuthHeader.trim().isEmpty() || explicitAuthHeader.contains("\r") || explicitAuthHeader.contains("\n"))) {
            call.reject("WebDAV 认证头无效");
            return;
        }
        final Context ctx = getContext();
        final Context appCtx = ctx != null ? ctx.getApplicationContext() : null;
        String depth = call.getString("depth");
        if (depth != null && !"0".equals(depth.trim()) && !"1".equals(depth.trim())) {
            call.reject("WebDAV Depth 参数无效");
            return;
        }
        String contentType = call.getString("contentType");
        String body = call.getString("body");
        byte[] payload = body != null ? body.getBytes(StandardCharsets.UTF_8) : null;
        if (payload != null && payload.length > MAX_SYNC_BYTES) {
            call.reject("同步数据超出 4 MB 大小限制");
            return;
        }
        if (syncWorker.isShutdown()) {
            call.reject("同步服务不可用，请重试");
            return;
        }
        syncWorker.execute(() -> {
            try {
                String resolvedAuth = explicitAuthHeader != null ? explicitAuthHeader.trim() : "";
                if (useStoredCredentials) {
                    if (appCtx == null) {
                        call.reject("应用上下文不可用");
                        return;
                    }
                    StoredWebDavCredentials stored = loadStoredWebDavCredentials(appCtx);
                    if (!stored.present || stored.password.isEmpty()) {
                        call.reject("未找到加密保存的 WebDAV 密码，请重新输入应用密码");
                        return;
                    }
                    String user = explicitUsername != null && !explicitUsername.trim().isEmpty()
                        ? explicitUsername.trim()
                        : stored.username;
                    resolvedAuth = buildBasicAuth(user, stored.password);
                }
                Request.Builder builder = new Request.Builder()
                    .url(parsedUrl)
                    .header("Authorization", resolvedAuth)
                    .header("User-Agent", "Hiyori-Android-WebDAV")
                    .header("Cache-Control", "no-cache");
                if (depth != null) {
                    builder.header("Depth", depth.trim());
                }
                if ("GET".equals(method)) {
                    builder.get();
                } else if ("OPTIONS".equals(method)) {
                    builder.method("OPTIONS", null);
                } else if ("PUT".equals(method)) {
                    MediaType mt = contentType != null ? MediaType.parse(contentType) : DEFAULT_JSON_MEDIA;
                    builder.put(RequestBody.create(payload != null ? payload : new byte[0], mt != null ? mt : DEFAULT_JSON_MEDIA));
                } else {
                    builder.method(method, EMPTY_BODY);
                }
                try (Response response = webdavClient.newCall(builder.build()).execute()) {
                    int code = response.code();
                    ResponseBody rb = response.body();
                    String text = rb != null ? readStream(rb.byteStream(), MAX_SYNC_BYTES) : "";
                    JSObject ret = new JSObject();
                    ret.put("status", code);
                    ret.put("text", text);
                    call.resolve(ret);
                }
            } catch (SocketTimeoutException ex) {
                call.reject("WebDAV 连接超时，请检查网络后重试");
            } catch (IOException ex) {
                String msg = ex.getMessage();
                if ("too-large".equals(msg)) {
                    call.reject("云端同步文件超出 4 MB 限制");
                } else {
                    call.reject(msg != null && !msg.isEmpty() ? msg : "无法连接 WebDAV 服务器");
                }
            }
        });
    }

    @Override protected void handleOnDestroy() {
        syncWorker.shutdownNow();
        try {
            webdavClient.dispatcher().cancelAll();
            webdavClient.dispatcher().executorService().shutdown();
            webdavClient.connectionPool().evictAll();
        } catch (Exception ignored) {}
        super.handleOnDestroy();
    }
}
