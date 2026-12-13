package app.hiyori.study;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteDatabaseCorruptException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.GZIPInputStream;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

@CapacitorPlugin(name = "OfflineDictionary")
public class OfflineDictionary extends Plugin {
    // Keep extraction and scans off both the UI and Capacitor's plugin thread.
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private SQLiteDatabase db;
    private JSONObject manifest;

    @PluginMethod public void read(PluginCall call) {
        worker.execute(() -> {
            try {
                JSONArray requests = call.getArray("requests");
                if (requests == null || requests.length() > 128) throw new JSONException("Invalid batch");
                JSObject result = new JSObject();
                try {
                    result.put("rows", query(requests));
                } catch (SQLiteDatabaseCorruptException corrupt) {
                    close();
                    install();
                    result.put("rows", query(requests));
                }
                call.resolve(result);
            } catch (Exception error) {
                call.reject("词库读取失败", error);
            }
        });
    }

    private File file() throws JSONException {
        return new File(getContext().getNoBackupFilesDir(),
            "dictionary-" + manifest.getString("version") + ".sqlite");
    }

    private SQLiteDatabase open(File file) {
        return SQLiteDatabase.openDatabase(file.getPath(), null,
            SQLiteDatabase.OPEN_READONLY | SQLiteDatabase.NO_LOCALIZED_COLLATORS);
    }

    private void install() throws IOException, JSONException {
        File target = file();
        File dir = target.getParentFile();
        File temp = new File(dir, "dictionary.tmp");
        try {
            try (InputStream in = new GZIPInputStream(
                     getContext().getAssets().open("public/dictionary.bin"), 65536);
                 OutputStream out = new FileOutputStream(temp)) {
                byte[] buffer = new byte[65536];
                int n;
                while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n);
            }
            if (temp.length() != manifest.getLong("size")) throw new IOException("Incomplete dictionary");
            try (SQLiteDatabase check = open(temp)) {
                check.compileStatement("SELECT id FROM words LIMIT 1").close();
            }
            if (!temp.renameTo(target)) throw new IOException("Cannot install dictionary");
        } finally {
            temp.delete();
        }
        File[] old = dir.listFiles((folder, name) -> name.matches("dictionary-[a-f0-9]{64}\\.sqlite"));
        if (old != null) for (File item : old) if (!item.equals(target)) item.delete();
    }

    private void connect() throws IOException, JSONException {
        if (manifest == null) {
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                    getContext().getAssets().open("public/lookup.json"), StandardCharsets.UTF_8))) {
                manifest = new JSONObject(reader.readLine());
            }
        }
        File target = file();
        if (target.length() != manifest.getLong("size")) install();
        db = open(target);
    }

    private JSONArray query(JSONArray requests) throws IOException, JSONException {
        if (db == null) connect();
        JSONObject statements = manifest.getJSONObject("statements");
        JSONArray results = new JSONArray();
        for (int i = 0; i < requests.length(); i++) {
            JSONArray request = requests.getJSONArray(i);
            String sql = statements.getString(request.getString(0));
            String[] args = new String[request.length() - 1];
            for (int j = 0; j < args.length; j++) args[j] = request.getString(j + 1);
            JSONArray rows = new JSONArray();
            try (Cursor cursor = db.rawQuery(sql, args)) {
                String[] names = cursor.getColumnNames();
                while (cursor.moveToNext()) {
                    JSONObject row = new JSONObject();
                    for (int j = 0; j < names.length; j++) {
                        switch (cursor.getType(j)) {
                            case Cursor.FIELD_TYPE_NULL: row.put(names[j], JSONObject.NULL); break;
                            case Cursor.FIELD_TYPE_INTEGER: row.put(names[j], cursor.getLong(j)); break;
                            case Cursor.FIELD_TYPE_FLOAT: row.put(names[j], cursor.getDouble(j)); break;
                            default: row.put(names[j], cursor.getString(j));
                        }
                    }
                    rows.put(row);
                }
            }
            results.put(rows);
        }
        return results;
    }

    private void close() {
        if (db != null) db.close();
        db = null;
    }

    @Override protected void handleOnStop() {
        // Serialize with pending reads. The next lookup reopens the same file.
        worker.execute(this::close);
    }

    @Override protected void handleOnDestroy() {
        worker.execute(this::close);
        worker.shutdown();
    }
}
