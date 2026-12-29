package app.hiyori.study;

import android.app.Activity;
import android.content.Context;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.Settings;
import android.view.HapticFeedbackConstants;
import android.view.View;
import com.getcapacitor.Bridge;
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

    @SuppressWarnings("deprecation")
    private boolean isSystemHapticsEnabled() {
        Context ctx = getContext();
        if (ctx == null) return false;
        try {
            return Settings.System.getInt(
                ctx.getContentResolver(), Settings.System.HAPTIC_FEEDBACK_ENABLED, 1) != 0;
        } catch (Exception ignored) {
            return true;
        }
    }

    private void performViewHaptic(int effect, int flags, PluginCall call) {
        Activity activity = getActivity();
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
            call.resolve();
            return;
        }
        activity.runOnUiThread(() -> {
            Bridge bridge = getBridge();
            View webView = bridge != null ? bridge.getWebView() : null;
            if (webView != null) {
                if (flags != 0) webView.performHapticFeedback(effect, flags);
                else webView.performHapticFeedback(effect);
            }
            call.resolve();
        });
    }

    @PluginMethod public void setStatusBarBackground(PluginCall call) {
        Activity raw = getActivity();
        if (!(raw instanceof MainActivity) || raw.isFinishing() || raw.isDestroyed()) {
            call.resolve();
            return;
        }
        MainActivity activity = (MainActivity) raw;
        int color = 0xff000000 | call.getInt("rgb", 0);
        boolean dark = call.getBoolean("dark", false);
        activity.runOnUiThread(() -> {
            if (!activity.isFinishing() && !activity.isDestroyed()) {
                activity.setStatusBarBackground(color, dark);
            }
            call.resolve();
        });
    }

    @SuppressWarnings("deprecation")
    @PluginMethod public void pulse(PluginCall call) {
        String kind = call.getString("kind", "tick");
        if (!isSystemHapticsEnabled()) {
            call.resolve();
            return;
        }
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
            performViewHaptic(HapticFeedbackConstants.KEYBOARD_TAP, 0, call);
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R && "wrong".equals(kind)) {
            try {
                Vibrator v = getVibrator();
                if (v != null && v.hasVibrator()) {
                    long[] pattern = new long[]{0L, 16L, 34L, 16L};
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        v.vibrate(VibrationEffect.createWaveform(pattern, -1));
                    } else {
                        v.vibrate(pattern, -1);
                    }
                    call.resolve();
                    return;
                }
            } catch (Exception ignored) {}
        }
        int effect = HapticFeedbackConstants.CLOCK_TICK;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            if ("correct".equals(kind)) effect = HapticFeedbackConstants.CONFIRM;
            if ("wrong".equals(kind)) effect = HapticFeedbackConstants.REJECT;
        }
        performViewHaptic(effect, 0, call);
    }
}
