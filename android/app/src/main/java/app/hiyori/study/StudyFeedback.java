package app.hiyori.study;

import android.os.Build;
import android.view.HapticFeedbackConstants;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "StudyFeedback")
public class StudyFeedback extends Plugin {
    @PluginMethod public void setStatusBarBackground(PluginCall call) {
        MainActivity activity = (MainActivity) getActivity();
        activity.runOnUiThread(() -> {
            activity.setStatusBarBackground(
                0xff000000 | call.getInt("rgb", 0), call.getBoolean("dark", false));
            call.resolve();
        });
    }

    @PluginMethod public void pulse(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            int effect = HapticFeedbackConstants.CLOCK_TICK;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                if ("correct".equals(call.getString("kind"))) effect = HapticFeedbackConstants.CONFIRM;
                if ("wrong".equals(call.getString("kind"))) effect = HapticFeedbackConstants.REJECT;
            }
            // View feedback honours Android's system touch-feedback setting.
            getBridge().getWebView().performHapticFeedback(effect);
            call.resolve();
        });
    }
}
