package app.hiyori.study;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.FileProvider;
import androidx.lifecycle.Lifecycle;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdater extends Plugin {
    private static final int CONNECT_TIMEOUT_MS = 15000;
    private static final int READ_TIMEOUT_MS = 30000;
    private static final int MAX_REDIRECTS = 8;
    private static final long MAX_MANIFEST_BYTES = 512L * 1024L;
    private static final long MAX_APK_BYTES = 512L * 1024L * 1024L;

    // Pinned release signing certificate SHA-256 (must match scripts/sign-apk.sh)
    private static final String PINNED_RELEASE_CERT_SHA256 =
        "8db510af4541088aaa13b04c1ca3557daa81f1634657baa33636600555450c9d";

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService manifestExecutor = Executors.newSingleThreadExecutor();
    private final ExecutorService downloadExecutor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean cancelled = new AtomicBoolean(false);
    private final AtomicBoolean downloading = new AtomicBoolean(false);
    private final AtomicReference<HttpURLConnection> activeDownloadConnection = new AtomicReference<>(null);

    @Override
    protected void handleOnDestroy() {
        cancelled.set(true);
        disconnectActiveDownloadAsync();
        manifestExecutor.shutdownNow();
        downloadExecutor.shutdownNow();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        try {
            Context ctx = getContext();
            if (ctx == null) {
                call.reject("Context unavailable");
                return;
            }
            PackageManager pm = ctx.getPackageManager();
            PackageInfo info = getInstalledPackageInfo(pm, ctx.getPackageName(), 0);
            long code = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;
            String name = info.versionName != null ? info.versionName : "0.0.0";
            JSObject ret = new JSObject();
            ret.put("versionCode", code);
            ret.put("versionName", name);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Unable to read app version", e);
        }
    }

    @PluginMethod
    public void fetchManifest(PluginCall call) {
        String urlStr = call.getString("url");
        if (urlStr == null || !urlStr.startsWith("https://")) {
            call.reject("Manifest URL must use https://");
            return;
        }
        manifestExecutor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                conn = openWithRedirects(urlStr, false);
                int status = conn.getResponseCode();
                if (status < 200 || status >= 300) {
                    call.reject("Manifest request failed: HTTP " + status);
                    return;
                }
                long declaredLen = conn.getContentLengthLong();
                if (declaredLen > MAX_MANIFEST_BYTES) {
                    call.reject("Manifest exceeds 512 KB size limit");
                    return;
                }
                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                    byte[] buf = new byte[8192];
                    long total = 0L;
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        total += n;
                        if (total > MAX_MANIFEST_BYTES) {
                            call.reject("Manifest exceeds 512 KB size limit");
                            return;
                        }
                        out.write(buf, 0, n);
                    }
                    JSObject ret = new JSObject();
                    ret.put("body", out.toString(StandardCharsets.UTF_8.name()));
                    call.resolve(ret);
                }
            } catch (Exception e) {
                call.reject("Failed to fetch manifest: " + e.getMessage(), e);
            } finally {
                disconnectQuietly(conn);
            }
        });
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        cancelled.set(true);
        disconnectActiveDownloadAsync();
        JSObject ret = new JSObject();
        ret.put("cancelled", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String urlStr = call.getString("url");
        String expectedSha = call.getString("sha256", "");
        String rawFilename = call.getString("filename", "hiyori-update.apk");

        if (urlStr == null || !urlStr.startsWith("https://")) {
            call.reject("APK URL must use https://");
            return;
        }
        if (expectedSha == null || !expectedSha.matches("^[a-fA-F0-9]{64}$")) {
            call.reject("Invalid SHA-256 checksum");
            return;
        }
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable");
            return;
        }
        if (!downloading.compareAndSet(false, true)) {
            call.reject("A download is already in progress");
            return;
        }

        final Context appCtx = ctx.getApplicationContext();
        final String safeName = sanitizeFilename(rawFilename);
        final String targetSha = expectedSha.toLowerCase(Locale.US);
        cancelled.set(false);

        downloadExecutor.execute(() -> {
            HttpURLConnection conn = null;
            File updatesDir = new File(appCtx.getCacheDir(), "updates");
            File partFile = new File(updatesDir, safeName + ".part");
            File apkFile = new File(updatesDir, safeName);
            try {
                if (!updatesDir.isDirectory() && !updatesDir.mkdirs() && !updatesDir.isDirectory()) {
                    throw new IOException("Could not create updates cache directory");
                }
                pruneOldApks(updatesDir, safeName, partFile.getName());

                // Reuse already downloaded APK only if BOTH SHA-256 AND package/signature verify
                if (apkFile.isFile()) {
                    boolean validCached = false;
                    try {
                        if (targetSha.equals(computeFileSha256(apkFile))) {
                            verifyApkPackageAndSignature(appCtx, apkFile);
                            validCached = true;
                        }
                    } catch (Exception ignored) {
                        validCached = false;
                    }
                    if (validCached) {
                        emitProgress(apkFile.length(), apkFile.length(), 100, "installing");
                        finishWithInstall(call, apkFile);
                        return;
                    }
                    //noinspection ResultOfMethodCallIgnored
                    apkFile.delete();
                }

                if (partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }

                conn = openWithRedirects(urlStr, true);
                activeDownloadConnection.set(conn);
                if (cancelled.get()) {
                    throw new IOException("DOWNLOAD_CANCELLED");
                }
                int status = conn.getResponseCode();
                if (status < 200 || status >= 300) {
                    throw new IOException("APK download failed: HTTP " + status);
                }

                long totalBytes = conn.getContentLengthLong();
                if (totalBytes > MAX_APK_BYTES) {
                    throw new IOException("APK exceeds maximum allowed size");
                }
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                long received = 0;
                long lastEmitMs = 0;

                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream out = new FileOutputStream(partFile)) {
                    byte[] buf = new byte[32768];
                    int n;
                    while (true) {
                        if (cancelled.get()) {
                            throw new IOException("DOWNLOAD_CANCELLED");
                        }
                        n = in.read(buf);
                        if (n == -1) break;
                        if (cancelled.get()) {
                            throw new IOException("DOWNLOAD_CANCELLED");
                        }
                        received += n;
                        if (received > MAX_APK_BYTES) {
                            throw new IOException("APK exceeds maximum allowed size");
                        }
                        out.write(buf, 0, n);
                        digest.update(buf, 0, n);
                        long now = System.currentTimeMillis();
                        if (now - lastEmitMs >= 160) {
                            lastEmitMs = now;
                            int pct = totalBytes > 0
                                ? (int) Math.min(99, (received * 100L) / totalBytes)
                                : 0;
                            emitProgress(received, Math.max(totalBytes, 0L), pct, "downloading");
                        }
                    }
                    out.flush();
                }

                emitProgress(received, Math.max(totalBytes, received), 100, "verifying");
                String actualSha = bytesToHex(digest.digest());
                if (!targetSha.equals(actualSha)) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                    throw new IOException("SHA-256 mismatch: expected " + targetSha + ", got " + actualSha);
                }

                verifyApkPackageAndSignature(appCtx, partFile);

                if (apkFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    apkFile.delete();
                }
                if (!partFile.renameTo(apkFile)) {
                    throw new IOException("Failed to finalize downloaded APK");
                }
                pruneOldApks(updatesDir, safeName, null);

                emitProgress(received, Math.max(totalBytes, received), 100, "installing");
                finishWithInstall(call, apkFile);
            } catch (Exception e) {
                if (partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }
                if (cancelled.get() || "DOWNLOAD_CANCELLED".equals(e.getMessage())) {
                    JSObject ret = new JSObject();
                    ret.put("started", false);
                    ret.put("cancelled", true);
                    call.resolve(ret);
                } else {
                    call.reject(e.getMessage() != null ? e.getMessage() : "Update download failed", e);
                }
            } finally {
                activeDownloadConnection.compareAndSet(conn, null);
                disconnectQuietly(conn);
                downloading.set(false);
            }
        });
    }

    @PluginMethod
    public void installCachedApk(PluginCall call) {
        String expectedSha = call.getString("sha256", "");
        String rawFilename = call.getString("filename", "hiyori-update.apk");
        if (expectedSha == null || !expectedSha.matches("^[a-fA-F0-9]{64}$")) {
            call.reject("Invalid SHA-256 checksum");
            return;
        }
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable");
            return;
        }
        final Context appCtx = ctx.getApplicationContext();
        final String safeName = sanitizeFilename(rawFilename);
        final String targetSha = expectedSha.toLowerCase(Locale.US);
        downloadExecutor.execute(() -> {
            try {
                File apkFile = new File(new File(appCtx.getCacheDir(), "updates"), safeName);
                if (!apkFile.isFile()) {
                    call.reject("Cached APK not found");
                    return;
                }
                String actualSha = computeFileSha256(apkFile);
                if (!targetSha.equals(actualSha)) {
                    //noinspection ResultOfMethodCallIgnored
                    apkFile.delete();
                    call.reject("Cached APK checksum mismatch");
                    return;
                }
                try {
                    verifyApkPackageAndSignature(appCtx, apkFile);
                } catch (Exception sigErr) {
                    //noinspection ResultOfMethodCallIgnored
                    apkFile.delete();
                    call.reject(sigErr.getMessage() != null ? sigErr.getMessage() : "APK signature verification failed", sigErr);
                    return;
                }
                finishWithInstall(call, apkFile);
            } catch (Exception e) {
                call.reject("Failed to install cached APK: " + e.getMessage(), e);
            }
        });
    }

    private void finishWithInstall(PluginCall call, File apkFile) {
        mainHandler.post(() -> {
            try {
                Context ctx = getContext();
                if (ctx == null) {
                    call.reject("Context unavailable");
                    return;
                }
                AppCompatActivity activity = getActivity();
                boolean isForeground = activity != null
                    && !activity.isFinishing()
                    && !activity.isDestroyed()
                    && activity.getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.RESUMED);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    && !ctx.getPackageManager().canRequestPackageInstalls()) {
                    if (isForeground) {
                        Intent permIntent = new Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + ctx.getPackageName())
                        );
                        activity.startActivity(permIntent);
                    }
                    JSObject ret = new JSObject();
                    ret.put("started", false);
                    ret.put("needsInstallPermission", true);
                    ret.put("cached", true);
                    if (!isForeground) {
                        ret.put("deferredInBackground", true);
                    }
                    call.resolve(ret);
                    return;
                }

                // Android 10-16 blocks background Activity launches; defer cleanly.
                if (!isForeground) {
                    JSObject ret = new JSObject();
                    ret.put("started", false);
                    ret.put("needsInstallPermission", false);
                    ret.put("cached", true);
                    ret.put("deferredInBackground", true);
                    call.resolve(ret);
                    return;
                }

                Uri contentUri = FileProvider.getUriForFile(
                    ctx,
                    ctx.getPackageName() + ".fileprovider",
                    apkFile
                );
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                activity.startActivity(installIntent);

                JSObject ret = new JSObject();
                ret.put("started", true);
                ret.put("needsInstallPermission", false);
                ret.put("cached", true);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Failed to launch APK installer: " + e.getMessage(), e);
            }
        });
    }

    private static void verifyApkPackageAndSignature(Context ctx, File apkFile) throws Exception {
        PackageManager pm = ctx.getPackageManager();
        PackageInfo archiveInfo = getPackageArchiveInfoWithSignatures(pm, apkFile.getAbsolutePath());
        if (archiveInfo == null) {
            throw new IOException("Downloaded APK is invalid or corrupted");
        }
        String expectedPkg = ctx.getPackageName();
        if (!expectedPkg.equals(archiveInfo.packageName)) {
            throw new IOException("APK package mismatch: expected " + expectedPkg + ", got " + archiveInfo.packageName);
        }

        String apkCertSha256 = extractSingleSignerSha256(archiveInfo);
        if (apkCertSha256 == null) {
            throw new IOException("APK signing certificate is missing or has unexpected multiple signers");
        }

        Set<String> allowedCerts = new HashSet<>();
        allowedCerts.add(PINNED_RELEASE_CERT_SHA256);

        boolean isDebuggable = (ctx.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (isDebuggable) {
            PackageInfo installedInfo = getInstalledPackageInfoWithSignatures(pm, expectedPkg);
            String installedCertSha256 = installedInfo != null ? extractSingleSignerSha256(installedInfo) : null;
            if (installedCertSha256 != null) {
                allowedCerts.add(installedCertSha256);
            }
        }

        if (!allowedCerts.contains(apkCertSha256)) {
            throw new IOException("APK signing certificate mismatch");
        }
    }

    @SuppressWarnings("deprecation")
    private static PackageInfo getInstalledPackageInfo(PackageManager pm, String packageName, int flags)
        throws PackageManager.NameNotFoundException {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return pm.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(flags));
        }
        return pm.getPackageInfo(packageName, flags);
    }

    @SuppressWarnings("deprecation")
    private static PackageInfo getInstalledPackageInfoWithSignatures(PackageManager pm, String packageName) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                return pm.getPackageInfo(
                    packageName,
                    PackageManager.PackageInfoFlags.of(PackageManager.GET_SIGNING_CERTIFICATES)
                );
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                return pm.getPackageInfo(packageName, PackageManager.GET_SIGNING_CERTIFICATES);
            }
            return pm.getPackageInfo(packageName, PackageManager.GET_SIGNATURES);
        } catch (Exception e) {
            return null;
        }
    }

    @SuppressWarnings("deprecation")
    private static PackageInfo getPackageArchiveInfoWithSignatures(PackageManager pm, String archivePath) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return pm.getPackageArchiveInfo(
                archivePath,
                PackageManager.PackageInfoFlags.of(PackageManager.GET_SIGNING_CERTIFICATES)
            );
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return pm.getPackageArchiveInfo(archivePath, PackageManager.GET_SIGNING_CERTIFICATES);
        }
        return pm.getPackageArchiveInfo(archivePath, PackageManager.GET_SIGNATURES);
    }

    @SuppressWarnings("deprecation")
    private static String extractSingleSignerSha256(PackageInfo info) throws Exception {
        Signature[] signers;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            SigningInfo signingInfo = info.signingInfo;
            if (signingInfo == null || signingInfo.hasMultipleSigners()) {
                return null;
            }
            signers = signingInfo.getApkContentsSigners();
        } else {
            signers = info.signatures;
        }
        if (signers == null || signers.length != 1 || signers[0] == null) {
            return null;
        }
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        return bytesToHex(digest.digest(signers[0].toByteArray()));
    }

    private static void pruneOldApks(File updatesDir, String keepFilename, String keepPartFilename) {
        if (updatesDir == null || !updatesDir.isDirectory()) return;
        File[] files = updatesDir.listFiles();
        if (files == null) return;
        for (File f : files) {
            if (!f.isFile()) continue;
            String name = f.getName();
            if (name.equals(keepFilename) || (keepPartFilename != null && name.equals(keepPartFilename))) {
                continue;
            }
            if ((name.startsWith("hiyori-v") && name.endsWith(".apk")) || name.endsWith(".part")) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }
    }

    private void emitProgress(long receivedBytes, long totalBytes, int percent, String phase) {
        JSObject payload = new JSObject();
        payload.put("receivedBytes", receivedBytes);
        payload.put("totalBytes", totalBytes);
        payload.put("percent", percent);
        payload.put("phase", phase);
        mainHandler.post(() -> {
            if (getBridge() != null) {
                notifyListeners("updateProgress", payload);
            }
        });
    }

    private HttpURLConnection openWithRedirects(String initialUrl, boolean trackForCancel) throws IOException {
        String current = initialUrl;
        for (int i = 0; i < MAX_REDIRECTS; i++) {
            if (trackForCancel && cancelled.get()) {
                throw new IOException("DOWNLOAD_CANCELLED");
            }
            URL url = new URL(current);
            if (!"https".equalsIgnoreCase(url.getProtocol())) {
                throw new IOException("Refusing non-HTTPS URL: " + url.getProtocol());
            }
            HttpURLConnection conn = null;
            boolean handedOff = false;
            try {
                conn = (HttpURLConnection) url.openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
                conn.setReadTimeout(READ_TIMEOUT_MS);
                conn.setRequestProperty("Cache-Control", "no-cache");
                conn.setRequestProperty("User-Agent", "Hiyori-Android-Updater");
                if (trackForCancel) {
                    activeDownloadConnection.set(conn);
                    if (cancelled.get()) {
                        throw new IOException("DOWNLOAD_CANCELLED");
                    }
                }
                int code = conn.getResponseCode();
                if (code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307
                    || code == 308) {
                    String location = conn.getHeaderField("Location");
                    if (location == null || location.isEmpty()) {
                        throw new IOException("Redirect without Location header");
                    }
                    URL nextUrl = new URL(url, location);
                    if (!"https".equalsIgnoreCase(nextUrl.getProtocol())) {
                        throw new IOException("Refusing non-HTTPS redirect: " + nextUrl.getProtocol());
                    }
                    current = nextUrl.toString();
                    continue;
                }
                handedOff = true;
                return conn;
            } finally {
                if (!handedOff && conn != null) {
                    if (trackForCancel) {
                        activeDownloadConnection.compareAndSet(conn, null);
                    }
                    disconnectQuietly(conn);
                }
            }
        }
        throw new IOException("Too many redirects");
    }

    private void disconnectActiveDownloadAsync() {
        HttpURLConnection conn = activeDownloadConnection.getAndSet(null);
        if (conn == null) return;
        if (Looper.myLooper() == Looper.getMainLooper()) {
            Thread t = new Thread(() -> disconnectQuietly(conn), "HiyoriUpdaterCancel");
            t.setDaemon(true);
            t.start();
        } else {
            disconnectQuietly(conn);
        }
    }

    private static void disconnectQuietly(HttpURLConnection conn) {
        if (conn == null) return;
        try {
            conn.disconnect();
        } catch (Exception ignored) {
        }
    }

    static String sanitizeFilename(String raw) {
        if (raw == null || raw.trim().isEmpty()) return "hiyori-update.apk";
        String safe = raw.trim().replaceAll("[^a-zA-Z0-9._-]", "_");
        while (safe.contains("..")) {
            safe = safe.replace("..", "_");
        }
        while (safe.startsWith(".")) {
            safe = safe.substring(1);
        }
        if (safe.isEmpty()) safe = "hiyori-update";
        if (!safe.endsWith(".apk")) safe = safe + ".apk";
        return safe;
    }

    private static String computeFileSha256(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new BufferedInputStream(new FileInputStream(file))) {
            byte[] buf = new byte[32768];
            int n;
            while ((n = in.read(buf)) != -1) {
                digest.update(buf, 0, n);
            }
        }
        return bytesToHex(digest.digest());
    }

    private static String bytesToHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.US, "%02x", b));
        }
        return sb.toString();
    }
}
