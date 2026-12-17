package app.hiyori.study;

import android.content.Context;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.HapticFeedbackConstants;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "StudyFeedback")
public class StudyFeedback extends Plugin {
    private Vibrator getVibrator() {
        Context ctx = getContext();
        if (ctx == null) return null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return vm != null ? vm.getDefaultVibrator() : null;
        }
        return (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
    }

    @PluginMethod public void setStatusBarBackground(PluginCall call) {
        MainActivity activity = (MainActivity) getActivity();
        activity.runOnUiThread(() -> {
            activity.setStatusBarBackground(
                0xff000000 | call.getInt("rgb", 0), call.getBoolean("dark", false));
            call.resolve();
        });
    }

    @PluginMethod public void pulse(PluginCall call) {
        String kind = call.getString("kind", "tick");
        if ("key-light".equals(kind) || "key-medium".equals(kind) || "key-strong".equals(kind)) {
            long ms = "key-light".equals(kind) ? 8L : "key-strong".equals(kind) ? 18L : 12L;
            int amp = "key-light".equals(kind) ? 48 : "key-strong".equals(kind) ? 200 : 115;
            try {
                Vibrator v = getVibrator();
                if (v != null && v.hasVibrator()) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        int useAmp = v.hasAmplitudeControl() ? amp : VibrationEffect.DEFAULT_AMPLITUDE;
                        v.vibrate(VibrationEffect.createOneShot(ms, useAmp));
                    } else {
                        v.vibrate(ms);
                    }
                    call.resolve();
                    return;
                }
            } catch (Exception ignored) {
                // Fall back to view haptic feedback below.
            }
            getActivity().runOnUiThread(() -> {
                getBridge().getWebView().performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
                call.resolve();
            });
            return;
        }
        getActivity().runOnUiThread(() -> {
            int effect = HapticFeedbackConstants.CLOCK_TICK;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                if ("correct".equals(kind)) effect = HapticFeedbackConstants.CONFIRM;
                if ("wrong".equals(kind)) effect = HapticFeedbackConstants.REJECT;
            }
            // View feedback honours Android's system touch-feedback setting.
            getBridge().getWebView().performHapticFeedback(effect);
            call.resolve();
        });
    }
}
