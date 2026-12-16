package app.hiyori.study;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "StudyProgress")
public class StudyProgress extends Plugin {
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
}
