package app.hiyori.study;

import android.content.Context;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.VibrationAttributes;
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
            long ms = "key-light".equals(kind) ? 9L : "key-strong".equals(kind) ? 22L : 14L;
            int amp = "key-light".equals(kind) ? 95 : "key-strong".equals(kind) ? 245 : 175;
            try {
                Vibrator v = getVibrator();
                if (v != null && v.hasVibrator()) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        VibrationEffect effect = v.hasAmplitudeControl()
                            ? VibrationEffect.createOneShot(ms, amp)
                            : VibrationEffect.createPredefined(
                                "key-light".equals(kind) ? VibrationEffect.EFFECT_TICK
                                    : "key-strong".equals(kind) ? VibrationEffect.EFFECT_HEAVY_CLICK
                                    : VibrationEffect.EFFECT_CLICK);
                        VibrationAttributes attrs = new VibrationAttributes.Builder()
                            .setUsage(VibrationAttributes.USAGE_TOUCH)
                            .build();
                        v.vibrate(effect, attrs);
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        int useAmp = v.hasAmplitudeControl() ? amp : VibrationEffect.DEFAULT_AMPLITUDE;
                        AudioAttributes attrs = new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build();
                        v.vibrate(VibrationEffect.createOneShot(ms, useAmp), attrs);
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
                getBridge().getWebView().performHapticFeedback(
                    HapticFeedbackConstants.KEYBOARD_TAP,
                    HapticFeedbackConstants.FLAG_IGNORE_VIEW_SETTING
                );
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
