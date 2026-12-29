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
    private void vibrateGentle(long ms, int amp, int fallbackPredefined) {
        try {
            Vibrator v = getVibrator();
            if (v == null || !v.hasVibrator()) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                VibrationEffect effect = v.hasAmplitudeControl()
                    ? VibrationEffect.createOneShot(ms, amp)
                    : VibrationEffect.createPredefined(fallbackPredefined);
                VibrationAttributes attrs = new VibrationAttributes.Builder()
                    .setUsage(VibrationAttributes.USAGE_TOUCH)
                    .build();
                v.vibrate(effect, attrs);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                v.vibrate(VibrationEffect.createPredefined(fallbackPredefined));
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
        } catch (Exception ignored) {}
    }

    @SuppressWarnings("deprecation")
    @PluginMethod public void pulse(PluginCall call) {
        String kind = call.getString("kind", "light");
        if (!isSystemHapticsEnabled()) {
            call.resolve();
            return;
        }
        // Built-in romaji keyboard tactile profiles (kept crisp & short <= 22ms).
        if ("key-light".equals(kind) || "key-medium".equals(kind) || "key-strong".equals(kind)) {
            long ms = "key-light".equals(kind) ? 9L : "key-strong".equals(kind) ? 20L : 14L;
            int amp = "key-light".equals(kind) ? 90 : "key-strong".equals(kind) ? 225 : 165;
            int predefined = "key-light".equals(kind)
                ? VibrationEffect.EFFECT_TICK
                : "key-strong".equals(kind)
                    ? VibrationEffect.EFFECT_HEAVY_CLICK
                    : VibrationEffect.EFFECT_CLICK;
            try {
                Vibrator v = getVibrator();
                if (v != null && v.hasVibrator()) {
                    vibrateGentle(ms, amp, predefined);
                    call.resolve();
                    return;
                }
            } catch (Exception ignored) {
                // Fall back to view haptic feedback below.
            }
            performViewHaptic(HapticFeedbackConstants.KEYBOARD_TAP, 0, call);
            return;
        }

        // Layered study haptics:
        // - light / tick: subtle tap for flips, tab switches, toggles
        // - success / correct: crisp confirmation for Remember / Master / streaks
        // - warn / wrong: gentle double-pulse or native REJECT for Again / incorrect
        boolean isSuccess = "success".equals(kind) || "correct".equals(kind);
        boolean isWarn = "warn".equals(kind) || "wrong".equals(kind);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            int effect = isSuccess
                ? HapticFeedbackConstants.CONFIRM
                : isWarn
                    ? HapticFeedbackConstants.REJECT
                    : HapticFeedbackConstants.CLOCK_TICK;
            performViewHaptic(effect, 0, call);
            return;
        }

        if (isWarn) {
            try {
                Vibrator v = getVibrator();
                if (v != null && v.hasVibrator()) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        v.vibrate(VibrationEffect.createPredefined(VibrationEffect.EFFECT_DOUBLE_CLICK));
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        long[] timings = new long[]{0L, 10L, 28L, 10L};
                        int[] amps = v.hasAmplitudeControl()
                            ? new int[]{0, 110, 0, 110}
                            : new int[]{0, VibrationEffect.DEFAULT_AMPLITUDE, 0, VibrationEffect.DEFAULT_AMPLITUDE};
                        v.vibrate(VibrationEffect.createWaveform(timings, amps, -1));
                    } else {
                        v.vibrate(new long[]{0L, 10L, 28L, 10L}, -1);
                    }
                    call.resolve();
                    return;
                }
            } catch (Exception ignored) {}
            performViewHaptic(HapticFeedbackConstants.CLOCK_TICK, 0, call);
            return;
        }

        if (isSuccess) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                vibrateGentle(12L, 150, VibrationEffect.EFFECT_CLICK);
                call.resolve();
                return;
            }
            performViewHaptic(HapticFeedbackConstants.CONTEXT_CLICK, 0, call);
            return;
        }

        performViewHaptic(HapticFeedbackConstants.CLOCK_TICK, 0, call);
    }
}
