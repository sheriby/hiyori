package app.hiyori.study;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSArray;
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
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "CloudAudioPack")
public class CloudAudioPack extends Plugin {
    private static final int CONNECT_TIMEOUT_MS = 15000;
    private static final int READ_TIMEOUT_MS = 30000;
    private static final int MAX_REDIRECTS = 8;
    private static final String LESSONS_DIR_NAME = "lessons-v1";
    private static final String PACKS_META_DIR_NAME = ".cloud-packs";
    private static final String INDEX_V2_NAME = "index-v2.json";
    private static final String HASHES_V2_NAME = "hashes-v2.json";
    private static final long MAX_RANGE_GAP_BYTES = 128L * 1024L;
    private static final long MAX_RANGE_SPAN_BYTES = 4L * 1024L * 1024L;
    private static final int MAX_CLIPS_PER_SPAN = 1024;
    private static final long MAX_CATALOG_BYTES = 2L * 1024L * 1024L;
    private static final long MAX_INDEX_BYTES = 16L * 1024L * 1024L;
    private static final long MAX_LEDGER_BYTES = 16L * 1024L * 1024L;

    private static final Pattern CONTENT_RANGE_PATTERN = Pattern.compile(
        "^bytes\\s+(\\d+)-(\\d+)/(\\d+|\\*)$",
        Pattern.CASE_INSENSITIVE
    );

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService ioExecutor = Executors.newFixedThreadPool(4);
    private final ExecutorService downloadExecutor = Executors.newSingleThreadExecutor();
    private final ExecutorService rangePool = Executors.newFixedThreadPool(2);
    private final ConcurrentHashMap<String, ActiveDownload> activeDownloads = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Map<String, String>> hashLedgerCache = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Object> packLocks = new ConcurrentHashMap<>();

    private static final class ActiveDownload {
        final AtomicBoolean cancelled = new AtomicBoolean(false);
        final Set<HttpURLConnection> openConnections = Collections.newSetFromMap(new ConcurrentHashMap<>());
        final CountDownLatch finishedLatch = new CountDownLatch(1);

        boolean isCancelled() {
            return cancelled.get();
        }

        void trackConnection(HttpURLConnection conn) {
            if (conn == null) return;
            openConnections.add(conn);
            if (cancelled.get()) {
                disconnectQuietly(conn);
            }
        }

        void untrackConnection(HttpURLConnection conn) {
            if (conn != null) openConnections.remove(conn);
        }

        void cancel() {
            cancelled.set(true);
            List<HttpURLConnection> snapshot = new ArrayList<>(openConnections);
            if (snapshot.isEmpty()) return;
            if (Looper.myLooper() == Looper.getMainLooper()) {
                Thread t = new Thread(() -> {
                    for (HttpURLConnection conn : snapshot) {
                        disconnectQuietly(conn);
                    }
                }, "HiyoriCloudAudioCancel");
                t.setDaemon(true);
                t.start();
            } else {
                for (HttpURLConnection conn : snapshot) {
                    disconnectQuietly(conn);
                }
            }
        }

        void markFinished() {
            finishedLatch.countDown();
        }

        void awaitFinished(long timeoutMs) {
            try {
                //noinspection ResultOfMethodCallIgnored
                finishedLatch.await(timeoutMs, TimeUnit.MILLISECONDS);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
        }
    }

    private static final class ClipEntry {
        final String key;
        final String packId;
        final long offset;
        final int length;
        final String hash;

        ClipEntry(String key, String packId, long offset, int length, String hash) {
            this.key = key;
            this.packId = packId;
            this.offset = offset;
            this.length = length;
            this.hash = hash;
        }
    }

    private static final class PackIndex {
        final Map<String, String> packUrls;
        final Map<String, ClipEntry> clips;

        PackIndex(Map<String, String> packUrls, Map<String, ClipEntry> clips) {
            this.packUrls = packUrls;
            this.clips = clips;
        }
    }

    private static final class FetchedIndex {
        final String rawBody;
        final PackIndex parsed;

        FetchedIndex(String rawBody, PackIndex parsed) {
            this.rawBody = rawBody;
            this.parsed = parsed;
        }
    }

    private static final class RangeBatch {
        final String packUrl;
        final long start;
        final long endInclusive;
        final List<ClipEntry> clips;

        RangeBatch(String packUrl, long start, long endInclusive, List<ClipEntry> clips) {
            this.packUrl = packUrl;
            this.start = start;
            this.endInclusive = endInclusive;
            this.clips = clips;
        }
    }

    @Override
    public void load() {
        super.load();
        Context ctx = getContext();
        if (ctx == null) return;
        File lessonsRoot = new File(ctx.getApplicationContext().getFilesDir(), LESSONS_DIR_NAME);
        ioExecutor.execute(() -> cleanupTempFilesRecursive(lessonsRoot));
    }

    @Override
    protected void handleOnDestroy() {
        for (ActiveDownload active : activeDownloads.values()) {
            active.cancel();
        }
        ioExecutor.shutdownNow();
        downloadExecutor.shutdownNow();
        rangePool.shutdownNow();
        super.handleOnDestroy();
    }

    private File getLessonsRootDir() {
        return new File(getContext().getApplicationContext().getFilesDir(), LESSONS_DIR_NAME);
    }

    private File getMetaRootDir() {
        return new File(getLessonsRootDir(), PACKS_META_DIR_NAME);
    }

    private Object lockForPack(String packId) {
        Object existing = packLocks.get(packId);
        if (existing != null) return existing;
        Object created = new Object();
        Object prev = packLocks.putIfAbsent(packId, created);
        return prev != null ? prev : created;
    }

    @PluginMethod
    public void fetchCatalog(PluginCall call) {
        String urlStr = call.getString("url");
        if (urlStr == null || !urlStr.startsWith("https://")) {
            call.reject("Catalog URL must use https://");
            return;
        }
        ioExecutor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                conn = openWithRedirects(urlStr, null, null);
                int status = conn.getResponseCode();
                if (status < 200 || status >= 300) {
                    call.reject("Catalog request failed: HTTP " + status);
                    return;
                }
                long declaredLen = conn.getContentLengthLong();
                if (declaredLen > MAX_CATALOG_BYTES) {
                    call.reject("Catalog response too large");
                    return;
                }
                String body = readStreamUtf8(conn.getInputStream(), MAX_CATALOG_BYTES, null);
                JSObject ret = new JSObject();
                ret.put("body", body);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Failed to fetch audio catalog: " + e.getMessage(), e);
            } finally {
                disconnectQuietly(conn);
            }
        });
    }

    @PluginMethod
    public void listInstalled(PluginCall call) {
        ioExecutor.execute(() -> {
            try {
                File lessonsRoot = getLessonsRootDir();
                File metaRoot = getMetaRootDir();
                JSArray packs = new JSArray();
                File[] dirs = metaRoot.exists() ? metaRoot.listFiles() : null;
                if (dirs != null) {
                    for (File packDir : dirs) {
                        if (!packDir.isDirectory() || !isValidId(packDir.getName(), 24)) continue;
                        String packId = packDir.getName().toLowerCase(Locale.US);
                        Map<String, String> ledger;
                        synchronized (lockForPack(packId)) {
                            ledger = new HashMap<>(getHashLedger(packId, packDir));
                        }
                        if (ledger.isEmpty()) continue;

                        JSArray cachedKeys = new JSArray();
                        long cachedClips = 0L;
                        long cachedBytes = 0L;
                        for (String clipKey : ledger.keySet()) {
                            if (!CourseAudio.valid(clipKey)) continue;
                            File f = new File(lessonsRoot, clipKey);
                            if (f.isFile() && f.length() >= 128L) {
                                cachedClips++;
                                cachedBytes += f.length();
                                cachedKeys.put(clipKey);
                            }
                        }
                        if (cachedClips > 0L) {
                            JSObject obj = new JSObject();
                            obj.put("packId", packId);
                            obj.put("cachedClips", cachedClips);
                            obj.put("cachedBytes", cachedBytes);
                            obj.put("cachedKeys", cachedKeys);
                            int localVer = readLocalIndexVersion(packDir);
                            if (localVer > 0) obj.put("indexVersion", localVer);
                            packs.put(obj);
                        }
                    }
                }
                JSObject ret = new JSObject();
                ret.put("basePath", lessonsRoot.getAbsolutePath());
                ret.put("packs", packs);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Failed to list installed audio packs: " + e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void downloadPack(PluginCall call) {
        final String packId = normalizeId(call.getString("packId"), 24);
        final String indexUrl = call.getString("indexUrl");
        final JSArray rawKeys = call.getArray("clipKeys");

        if (packId == null) {
            call.reject("Invalid packId");
            return;
        }
        if (indexUrl == null || !indexUrl.startsWith("https://")) {
            call.reject("indexUrl must use https://");
            return;
        }

        final ActiveDownload active = new ActiveDownload();
        if (activeDownloads.putIfAbsent(packId, active) != null) {
            call.reject("This pack is already downloading");
            return;
        }

        downloadExecutor.execute(() -> {
            File lessonsRoot = getLessonsRootDir();
            File packDir = new File(getMetaRootDir(), packId);
            try {
                emitProgress(packId, 0, 0, 0);
                FetchedIndex fetched = fetchRemoteIndex(indexUrl, active);
                PackIndex idx = fetched.parsed;
                if (active.isCancelled()) {
                    throw new IOException("DOWNLOAD_CANCELLED");
                }

                List<String> requested = new ArrayList<>();
                if (rawKeys != null && rawKeys.length() > 0) {
                    Set<String> seen = new HashSet<>();
                    for (int i = 0; i < rawKeys.length(); i++) {
                        String ck = rawKeys.optString(i, null);
                        if (ck != null && CourseAudio.valid(ck) && seen.add(ck)) {
                            requested.add(ck);
                        }
                    }
                } else {
                    requested.addAll(idx.clips.keySet());
                }

                Map<String, String> ledger;
                synchronized (lockForPack(packId)) {
                    ledger = new HashMap<>(getHashLedger(packId, packDir));
                }

                List<ClipEntry> missing = new ArrayList<>();
                long totalMissingBytes = 0L;
                final Map<String, String> alreadyValidHashes = new HashMap<>();

                for (String ck : requested) {
                    ClipEntry entry = idx.clips.get(ck);
                    if (entry == null) continue;
                    File outFile = new File(lessonsRoot, ck);
                    if (outFile.isFile() && outFile.length() == entry.length) {
                        String localHash = ledger.get(ck);
                        if (entry.hash.isEmpty() || entry.hash.equals(localHash)) {
                            if (!entry.hash.isEmpty()) {
                                alreadyValidHashes.put(ck, entry.hash);
                            }
                            continue;
                        }
                    }
                    missing.add(entry);
                    totalMissingBytes += entry.length;
                }

                if (missing.isEmpty()) {
                    synchronized (lockForPack(packId)) {
                        if (active.isCancelled()) {
                            throw new IOException("DOWNLOAD_CANCELLED");
                        }
                        if (!alreadyValidHashes.isEmpty()) {
                            Map<String, String> merged = getHashLedger(packId, packDir);
                            merged.putAll(alreadyValidHashes);
                            saveHashLedger(packDir, merged);
                        }
                        persistIndexAtomically(packDir, fetched.rawBody);
                    }
                    JSObject ret = new JSObject();
                    ret.put("installed", true);
                    ret.put("cancelled", false);
                    ret.put("downloadedClips", 0);
                    ret.put("downloadedBytes", 0);
                    call.resolve(ret);
                    return;
                }

                List<RangeBatch> batches = buildRangeBatches(missing, idx.packUrls);
                final long totalTargetBytes = Math.max(1L, totalMissingBytes);
                final AtomicLong completedBytes = new AtomicLong(0L);
                final AtomicLong downloadedClips = new AtomicLong(0L);
                final AtomicLong lastEmitMs = new AtomicLong(0L);

                emitProgress(packId, 0, totalTargetBytes, 0);

                List<Future<?>> futures = new ArrayList<>();
                final Map<String, String> newHashes = new ConcurrentHashMap<>(alreadyValidHashes);

                for (RangeBatch batch : batches) {
                    futures.add(rangePool.submit(() -> {
                        if (active.isCancelled()) return null;
                        byte[] spanBytes = fetchByteRange(
                            batch.packUrl,
                            batch.start,
                            batch.endInclusive,
                            active
                        );
                        for (ClipEntry entry : batch.clips) {
                            if (active.isCancelled()) return null;
                            int relOffset = (int) (entry.offset - batch.start);
                            if (relOffset < 0 || relOffset + entry.length > spanBytes.length) {
                                throw new IOException("Range slice out of bounds for " + entry.key);
                            }
                            if (!hasMp3Magic(spanBytes, relOffset, entry.length)) {
                                throw new IOException("Invalid MP3 header for " + entry.key);
                            }
                            File outFile = new File(lessonsRoot, entry.key);
                            synchronized (lockForPack(packId)) {
                                if (active.isCancelled()) return null;
                                writeClipAtomically(outFile, spanBytes, relOffset, entry.length);
                            }
                            newHashes.put(entry.key, entry.hash.isEmpty() ? "ok" : entry.hash);
                            long done = completedBytes.addAndGet(entry.length);
                            downloadedClips.incrementAndGet();
                            long now = System.currentTimeMillis();
                            long prevEmit = lastEmitMs.get();
                            if (now - prevEmit >= 160 && lastEmitMs.compareAndSet(prevEmit, now)) {
                                int pct = (int) Math.min(99, (done * 100L) / totalTargetBytes);
                                emitProgress(packId, done, totalTargetBytes, pct);
                            }
                        }
                        return null;
                    }));
                }

                Exception firstError = null;
                for (Future<?> f : futures) {
                    try {
                        f.get();
                    } catch (Exception ex) {
                        if (firstError == null) firstError = ex;
                        active.cancel();
                    }
                }

                if (!newHashes.isEmpty()) {
                    synchronized (lockForPack(packId)) {
                        Map<String, String> mergedLedger = getHashLedger(packId, packDir);
                        mergedLedger.putAll(newHashes);
                        saveHashLedger(packDir, mergedLedger);
                    }
                }

                if (active.isCancelled()) {
                    synchronized (lockForPack(packId)) {
                        cleanupTempFilesRecursive(lessonsRoot);
                    }
                    JSObject ret = new JSObject();
                    ret.put("installed", false);
                    ret.put("cancelled", true);
                    ret.put("downloadedClips", downloadedClips.get());
                    ret.put("downloadedBytes", completedBytes.get());
                    call.resolve(ret);
                    return;
                }
                if (firstError != null) {
                    Throwable cause = firstError.getCause() != null ? firstError.getCause() : firstError;
                    throw new IOException(
                        cause.getMessage() != null ? cause.getMessage() : "Range download failed",
                        cause
                    );
                }

                synchronized (lockForPack(packId)) {
                    if (active.isCancelled()) {
                        cleanupTempFilesRecursive(lessonsRoot);
                        JSObject ret = new JSObject();
                        ret.put("installed", false);
                        ret.put("cancelled", true);
                        ret.put("downloadedClips", downloadedClips.get());
                        ret.put("downloadedBytes", completedBytes.get());
                        call.resolve(ret);
                        return;
                    }
                    persistIndexAtomically(packDir, fetched.rawBody);
                }

                emitProgress(packId, totalTargetBytes, totalTargetBytes, 100);
                JSObject ret = new JSObject();
                ret.put("installed", true);
                ret.put("cancelled", false);
                ret.put("downloadedClips", downloadedClips.get());
                ret.put("downloadedBytes", completedBytes.get());
                call.resolve(ret);
            } catch (Exception e) {
                synchronized (lockForPack(packId)) {
                    cleanupTempFilesRecursive(lessonsRoot);
                }
                if (active.isCancelled() || "DOWNLOAD_CANCELLED".equals(e.getMessage())) {
                    JSObject ret = new JSObject();
                    ret.put("installed", false);
                    ret.put("cancelled", true);
                    call.resolve(ret);
                } else {
                    call.reject(e.getMessage() != null ? e.getMessage() : "Cloud audio download failed", e);
                }
            } finally {
                activeDownloads.remove(packId, active);
                active.markFinished();
            }
        });
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        String packId = normalizeId(call.getString("packId"), 24);
        if (packId != null) {
            ActiveDownload active = activeDownloads.get(packId);
            if (active != null) active.cancel();
        } else {
            for (ActiveDownload active : activeDownloads.values()) {
                active.cancel();
            }
        }
        JSObject ret = new JSObject();
        ret.put("cancelled", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void clearPack(PluginCall call) {
        final String packId = normalizeId(call.getString("packId"), 24);
        if (packId == null) {
            call.reject("Invalid packId");
            return;
        }
        ioExecutor.execute(() -> {
            try {
                ActiveDownload active = activeDownloads.get(packId);
                if (active != null) {
                    active.cancel();
                    active.awaitFinished(5000L);
                }
                File lessonsRoot = getLessonsRootDir();
                File metaRoot = getMetaRootDir();
                Set<String> sharedKeys = new HashSet<>();
                File[] otherDirs = metaRoot.exists() ? metaRoot.listFiles() : null;
                if (otherDirs != null) {
                    for (File d : otherDirs) {
                        if (!d.isDirectory()) continue;
                        String otherId = d.getName().toLowerCase(Locale.US);
                        if (otherId.equals(packId) || !isValidId(otherId, 24)) continue;
                        synchronized (lockForPack(otherId)) {
                            sharedKeys.addAll(getHashLedger(otherId, d).keySet());
                        }
                    }
                }
                synchronized (lockForPack(packId)) {
                    File packDir = new File(metaRoot, packId);
                    Map<String, String> ledger = getHashLedger(packId, packDir);
                    for (String ck : ledger.keySet()) {
                        if (sharedKeys.contains(ck) || !CourseAudio.valid(ck)) continue;
                        File f = new File(lessonsRoot, ck);
                        if (f.isFile()) {
                            //noinspection ResultOfMethodCallIgnored
                            f.delete();
                        }
                    }
                    hashLedgerCache.remove(packId);
                    deleteRecursive(packDir);
                }
                JSObject ret = new JSObject();
                ret.put("deleted", true);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Failed to clear audio pack: " + e.getMessage(), e);
            }
        });
    }

    private FetchedIndex fetchRemoteIndex(String indexUrl, ActiveDownload active) throws Exception {
        HttpURLConnection conn = null;
        try {
            conn = openWithRedirects(indexUrl, null, active);
            int status = conn.getResponseCode();
            if (status < 200 || status >= 300) {
                throw new IOException("Index fetch failed: HTTP " + status);
            }
            long declaredLen = conn.getContentLengthLong();
            if (declaredLen > MAX_INDEX_BYTES) {
                throw new IOException("Audio index exceeded size limit");
            }
            String body = readStreamUtf8(conn.getInputStream(), MAX_INDEX_BYTES, active);
            PackIndex parsed = parsePackIndex(body);
            return new FetchedIndex(body, parsed);
        } finally {
            if (active != null) active.untrackConnection(conn);
            disconnectQuietly(conn);
        }
    }

    private static PackIndex parsePackIndex(String rawJson) throws Exception {
        JSONObject root = new JSONObject(rawJson);
        Map<String, String> packUrls = new HashMap<>();
        JSONObject packsObj = root.optJSONObject("packs");
        if (packsObj != null) {
            Iterator<String> keys = packsObj.keys();
            while (keys.hasNext()) {
                String pk = keys.next();
                JSONObject pRec = packsObj.optJSONObject(pk);
                if (pRec != null) {
                    String url = pRec.optString("url", "").trim();
                    if (url.startsWith("https://")) {
                        packUrls.put(pk, url);
                    }
                }
            }
        }
        Map<String, ClipEntry> clips = new HashMap<>();
        JSONObject clipsObj = root.optJSONObject("clips");
        if (clipsObj != null) {
            Iterator<String> keys = clipsObj.keys();
            while (keys.hasNext()) {
                String ck = keys.next();
                if (!CourseAudio.valid(ck)) continue;
                JSONArray arr = clipsObj.optJSONArray(ck);
                if (arr == null || arr.length() < 3) continue;
                String pid = arr.optString(0, "");
                long offset = arr.optLong(1, -1L);
                int length = arr.optInt(2, -1);
                String hash = arr.length() >= 4 ? arr.optString(3, "") : "";
                if (!pid.isEmpty() && offset >= 0 && length > 0) {
                    clips.put(ck, new ClipEntry(ck, pid, offset, length, hash));
                }
            }
        }
        return new PackIndex(packUrls, clips);
    }

    private Map<String, String> getHashLedger(String packId, File packDir) {
        Map<String, String> cached = hashLedgerCache.get(packId);
        if (cached != null) return cached;
        Map<String, String> loaded = new ConcurrentHashMap<>();
        File file = new File(packDir, HASHES_V2_NAME);
        if (file.isFile()) {
            try {
                JSONObject obj = new JSONObject(readTextFile(file, MAX_LEDGER_BYTES));
                Iterator<String> keys = obj.keys();
                while (keys.hasNext()) {
                    String k = keys.next();
                    String v = obj.optString(k, "");
                    if (CourseAudio.valid(k) && !v.isEmpty()) loaded.put(k, v);
                }
            } catch (Exception ignored) {
                // Start fresh ledger if corrupted
            }
        }
        Map<String, String> prev = hashLedgerCache.putIfAbsent(packId, loaded);
        return prev != null ? prev : loaded;
    }

    private void saveHashLedger(File packDir, Map<String, String> ledger) throws IOException {
        ensureDirectoryExists(packDir);
        JSONObject obj = new JSONObject();
        for (Map.Entry<String, String> e : ledger.entrySet()) {
            try {
                obj.put(e.getKey(), e.getValue());
            } catch (Exception ignored) {
            }
        }
        writeTextAtomically(new File(packDir, HASHES_V2_NAME), obj.toString());
    }

    private static void persistIndexAtomically(File packDir, String rawBody) throws IOException {
        ensureDirectoryExists(packDir);
        writeTextAtomically(new File(packDir, INDEX_V2_NAME), rawBody);
    }

    private static int readLocalIndexVersion(File packDir) {
        File file = new File(packDir, INDEX_V2_NAME);
        if (!file.isFile()) return 0;
        try {
            JSONObject root = new JSONObject(readTextFile(file, MAX_INDEX_BYTES));
            return root.optInt("indexVersion", 0);
        } catch (Exception ignored) {
            return 0;
        }
    }

    private static List<RangeBatch> buildRangeBatches(List<ClipEntry> missing, Map<String, String> packUrls) {
        Map<String, List<ClipEntry>> byPack = new HashMap<>();
        for (ClipEntry c : missing) {
            if (!packUrls.containsKey(c.packId)) continue;
            byPack.computeIfAbsent(c.packId, k -> new ArrayList<>()).add(c);
        }

        List<RangeBatch> batches = new ArrayList<>();
        for (Map.Entry<String, List<ClipEntry>> entry : byPack.entrySet()) {
            String packUrl = packUrls.get(entry.getKey());
            List<ClipEntry> list = entry.getValue();
            Collections.sort(list, Comparator.comparingLong(a -> a.offset));

            long spanStart = -1L;
            long spanEnd = -1L;
            List<ClipEntry> current = new ArrayList<>();

            for (ClipEntry clip : list) {
                long clipEnd = clip.offset + clip.length - 1L;
                if (current.isEmpty()) {
                    spanStart = clip.offset;
                    spanEnd = clipEnd;
                    current.add(clip);
                } else {
                    long gap = clip.offset - (spanEnd + 1L);
                    long candidateSpan = Math.max(spanEnd, clipEnd) - spanStart + 1L;
                    if (gap <= MAX_RANGE_GAP_BYTES
                        && candidateSpan <= MAX_RANGE_SPAN_BYTES
                        && current.size() < MAX_CLIPS_PER_SPAN) {
                        spanEnd = Math.max(spanEnd, clipEnd);
                        current.add(clip);
                    } else {
                        batches.add(new RangeBatch(packUrl, spanStart, spanEnd, current));
                        current = new ArrayList<>();
                        spanStart = clip.offset;
                        spanEnd = clipEnd;
                        current.add(clip);
                    }
                }
            }
            if (!current.isEmpty()) {
                batches.add(new RangeBatch(packUrl, spanStart, spanEnd, current));
            }
        }
        return batches;
    }

    private byte[] fetchByteRange(
        String urlStr,
        long start,
        long endInclusive,
        ActiveDownload active
    ) throws IOException {
        if (start < 0 || endInclusive < start) {
            throw new IOException("Invalid byte range: " + start + "-" + endInclusive);
        }
        long expectedLenLong = endInclusive - start + 1L;
        if (expectedLenLong <= 0 || expectedLenLong > MAX_RANGE_SPAN_BYTES + MAX_RANGE_GAP_BYTES) {
            throw new IOException("Byte range span exceeds safety cap: " + expectedLenLong);
        }
        int expectedLen = (int) expectedLenLong;

        HttpURLConnection conn = null;
        try {
            if (active != null && active.isCancelled()) {
                throw new IOException("DOWNLOAD_CANCELLED");
            }
            conn = openWithRedirects(urlStr, "bytes=" + start + "-" + endInclusive, active);
            int status = conn.getResponseCode();
            long declaredLen = conn.getContentLengthLong();

            if (status == HttpURLConnection.HTTP_PARTIAL) {
                String contentRange = conn.getHeaderField("Content-Range");
                if (!isValidContentRange(contentRange, start, endInclusive)) {
                    throw new IOException("Invalid Content-Range header: " + contentRange);
                }
                if (declaredLen >= 0 && declaredLen != expectedLenLong) {
                    throw new IOException(
                        "Range Content-Length mismatch: expected " + expectedLenLong + ", got " + declaredLen
                    );
                }
            } else if (status == HttpURLConnection.HTTP_OK) {
                if (start != 0L || declaredLen != expectedLenLong || declaredLen > MAX_RANGE_SPAN_BYTES) {
                    throw new IOException(
                        "Server ignored Range request (HTTP 200 OK, contentLength=" + declaredLen + ")"
                    );
                }
            } else {
                throw new IOException("Range request failed: HTTP " + status);
            }

            try (InputStream in = new BufferedInputStream(conn.getInputStream());
                 ByteArrayOutputStream out = new ByteArrayOutputStream(Math.min(expectedLen, 262144))) {
                byte[] buf = new byte[32768];
                long received = 0L;
                int n;
                while (true) {
                    if (active != null && active.isCancelled()) {
                        throw new IOException("DOWNLOAD_CANCELLED");
                    }
                    n = in.read(buf);
                    if (n == -1) break;
                    if (active != null && active.isCancelled()) {
                        throw new IOException("DOWNLOAD_CANCELLED");
                    }
                    received += n;
                    if (received > expectedLenLong) {
                        throw new IOException("Range response exceeded expected byte length");
                    }
                    out.write(buf, 0, n);
                }
                if (received != expectedLenLong) {
                    throw new IOException(
                        "Truncated range response: expected " + expectedLenLong + " bytes, got " + received
                    );
                }
                return out.toByteArray();
            }
        } catch (IOException e) {
            if (active != null && active.isCancelled()) {
                throw new IOException("DOWNLOAD_CANCELLED", e);
            }
            throw e;
        } finally {
            if (active != null) active.untrackConnection(conn);
            disconnectQuietly(conn);
        }
    }

    private HttpURLConnection openWithRedirects(
        String initialUrl,
        String rangeHeader,
        ActiveDownload active
    ) throws IOException {
        String current = initialUrl;
        for (int i = 0; i < MAX_REDIRECTS; i++) {
            if (active != null && active.isCancelled()) {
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
                conn.setRequestProperty("User-Agent", "Hiyori-Android-CloudAudio");
                if (rangeHeader != null && !rangeHeader.isEmpty()) {
                    conn.setRequestProperty("Range", rangeHeader);
                }
                if (active != null) {
                    active.trackConnection(conn);
                    if (active.isCancelled()) {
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
                    if (active != null) active.untrackConnection(conn);
                    disconnectQuietly(conn);
                }
            }
        }
        throw new IOException("Too many redirects");
    }

    private void emitProgress(String packId, long receivedBytes, long totalBytes, int percent) {
        JSObject payload = new JSObject();
        payload.put("packId", packId);
        payload.put("receivedBytes", receivedBytes);
        payload.put("totalBytes", totalBytes);
        payload.put("percent", percent);
        mainHandler.post(() -> {
            if (getBridge() != null) {
                notifyListeners("cloudAudioProgress", payload);
            }
        });
    }

    static boolean hasMp3Magic(byte[] buf, int offset, int length) {
        if (buf == null || length < 128 || offset < 0 || offset + length > buf.length) {
            return false;
        }
        int b0 = buf[offset] & 0xFF;
        int b1 = buf[offset + 1] & 0xFF;
        int b2 = buf[offset + 2] & 0xFF;
        boolean mpegSync = b0 == 0xFF && (b1 & 0xE0) == 0xE0;
        boolean id3v2 = b0 == 'I' && b1 == 'D' && b2 == '3';
        return mpegSync || id3v2;
    }

    private static boolean isValidContentRange(String header, long start, long endInclusive) {
        if (header == null) return false;
        Matcher m = CONTENT_RANGE_PATTERN.matcher(header.trim());
        if (!m.matches()) return false;
        try {
            long respStart = Long.parseLong(m.group(1));
            long respEnd = Long.parseLong(m.group(2));
            return respStart == start && respEnd == endInclusive;
        } catch (NumberFormatException ignored) {
            return false;
        }
    }

    private static boolean isValidId(String id, int maxLen) {
        if (id == null || id.isEmpty() || id.length() > maxLen) return false;
        return id.matches("^[a-zA-Z0-9_-]+$");
    }

    private static String normalizeId(String raw, int maxLen) {
        if (raw == null) return null;
        String trimmed = raw.trim().toLowerCase(Locale.US);
        return isValidId(trimmed, maxLen) ? trimmed : null;
    }

    private static void ensureDirectoryExists(File dir) throws IOException {
        if (!dir.isDirectory() && !dir.mkdirs() && !dir.isDirectory()) {
            throw new IOException("Cannot create directory: " + dir.getAbsolutePath());
        }
    }

    private static void writeClipAtomically(File target, byte[] buf, int offset, int length) throws IOException {
        File parent = target.getParentFile();
        if (parent != null) ensureDirectoryExists(parent);
        File tmp = new File(parent, target.getName() + ".part");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            out.write(buf, offset, length);
            out.flush();
        }
        if (target.exists()) {
            //noinspection ResultOfMethodCallIgnored
            target.delete();
        }
        if (!tmp.renameTo(target)) {
            //noinspection ResultOfMethodCallIgnored
            tmp.delete();
            throw new IOException("Failed to rename temp clip: " + target.getName());
        }
    }

    private static void writeTextAtomically(File target, String content) throws IOException {
        File parent = target.getParentFile();
        if (parent != null) ensureDirectoryExists(parent);
        File tmp = new File(parent, target.getName() + ".part");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            out.write(content.getBytes(StandardCharsets.UTF_8));
            out.flush();
        }
        if (target.exists()) {
            //noinspection ResultOfMethodCallIgnored
            target.delete();
        }
        if (!tmp.renameTo(target)) {
            //noinspection ResultOfMethodCallIgnored
            tmp.delete();
            throw new IOException("Failed to persist metadata: " + target.getName());
        }
    }

    private static String readTextFile(File file, long maxBytes) throws IOException {
        if (file.length() > maxBytes) {
            throw new IOException("File too large: " + file.getName());
        }
        try (InputStream in = new BufferedInputStream(new FileInputStream(file))) {
            return readStreamUtf8(in, maxBytes, null);
        }
    }

    private static String readStreamUtf8(InputStream in, long maxBytes, ActiveDownload active) throws IOException {
        try (InputStream stream = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            long total = 0L;
            int n;
            while ((n = stream.read(buf)) != -1) {
                if (active != null && active.isCancelled()) {
                    throw new IOException("DOWNLOAD_CANCELLED");
                }
                total += n;
                if (total > maxBytes) {
                    throw new IOException("Response exceeded size limit");
                }
                out.write(buf, 0, n);
            }
            return out.toString(StandardCharsets.UTF_8.name());
        }
    }

    private static void cleanupTempFilesRecursive(File dir) {
        if (dir == null || !dir.isDirectory()) return;
        File[] children = dir.listFiles();
        if (children == null) return;
        for (File f : children) {
            if (f.isDirectory()) {
                cleanupTempFilesRecursive(f);
            } else if (f.getName().endsWith(".part")) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }
    }

    private static void deleteRecursive(File file) {
        if (file == null || !file.exists()) return;
        if (file.isDirectory()) {
            File[] children = file.listFiles();
            if (children != null) {
                for (File c : children) deleteRecursive(c);
            }
        }
        //noinspection ResultOfMethodCallIgnored
        file.delete();
    }

    private static void disconnectQuietly(HttpURLConnection conn) {
        if (conn == null) return;
        try {
            conn.disconnect();
        } catch (Exception ignored) {
        }
    }
}
