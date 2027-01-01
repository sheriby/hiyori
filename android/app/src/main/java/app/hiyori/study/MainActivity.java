package app.hiyori.study;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import androidx.core.graphics.Insets;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int LIGHT_CANVAS = 0xFFF7FAFE;
    private static final int DARK_CANVAS = 0xFF0B0B0D;

    private final ColorDrawable statusBar = new ColorDrawable();
    private final ColorDrawable navBar = new ColorDrawable();
    private final ColorDrawable leftBar = new ColorDrawable();
    private final ColorDrawable rightBar = new ColorDrawable();

    private Boolean darkSystemBars;

    private String pinnedTheme() {
        try {
            String pref = getSharedPreferences("study-progress", Context.MODE_PRIVATE)
                .getString("hiyori-theme", null);
            return ("light".equals(pref) || "dark".equals(pref)) ? pref : null;
        } catch (Exception ignored) {
            return null;
        }
    }

    private void updateOverlayBounds(View view) {
        if (Build.VERSION.SDK_INT < 35) return;
        WindowInsets insets = view.getRootWindowInsets();
        if (insets == null) return;
        Insets bars = WindowInsetsCompat.toWindowInsetsCompat(insets, view)
            .getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
        int w = view.getWidth();
        int h = view.getHeight();
        statusBar.setBounds(0, 0, w, bars.top);
        navBar.setBounds(0, Math.max(0, h - bars.bottom), w, h);
        leftBar.setBounds(0, bars.top, bars.left, Math.max(bars.top, h - bars.bottom));
        rightBar.setBounds(Math.max(0, w - bars.right), bars.top, w, Math.max(bars.top, h - bars.bottom));
    }

    @Override public void onCreate(Bundle state) {
        registerPlugin(CourseAudio.class);
        registerPlugin(CloudAudioPack.class);
        registerPlugin(AppUpdater.class);
        registerPlugin(StudyFeedback.class);
        registerPlugin(StudyProgress.class);
        registerPlugin(OfflineDictionary.class);
        super.onCreate(state);
        Bridge bridge = getBridge();
        View webView = bridge != null ? bridge.getWebView() : null;
        if (webView != null) {
            webView.setVerticalScrollBarEnabled(false);
            webView.setHorizontalScrollBarEnabled(false);
        }
        View decor = getWindow().getDecorView();
        if (Build.VERSION.SDK_INT >= 35) {
            // Edge-to-edge: paint behind system bars & cutouts via DecorView overlay without
            // replacing window background (which would reset DecorView padding for a frame).
            decor.getOverlay().add(statusBar);
            decor.getOverlay().add(navBar);
            decor.getOverlay().add(leftBar);
            decor.getOverlay().add(rightBar);
            decor.addOnLayoutChangeListener((view, l, t, r, b, oldL, oldT, oldR, oldB) ->
                updateOverlayBounds(view));
        }
        String pinned = pinnedTheme();
        boolean systemNight = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
            == Configuration.UI_MODE_NIGHT_YES;
        boolean night = pinned != null ? "dark".equals(pinned) : systemNight;
        int initialColor = night ? DARK_CANVAS : LIGHT_CANVAS;
        setStatusBarBackground(initialColor, night);
        // Re-apply after Capacitor's SystemBars plugin posts its initial DEFAULT style pass.
        decor.post(() -> {
            Boolean currentDark = darkSystemBars;
            if (currentDark != null) {
                darkSystemBars = null;
                setStatusBarBackground(statusBar.getColor(), currentDark);
            }
        });
    }

    @Override public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        String pinned = pinnedTheme();
        boolean dark;
        int color;
        if (pinned != null) {
            dark = "dark".equals(pinned);
            color = statusBar.getColor();
        } else {
            dark = (configuration.uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
            color = dark ? DARK_CANVAS : LIGHT_CANVAS;
        }
        darkSystemBars = null;
        setStatusBarBackground(color, dark);
    }

    @SuppressWarnings("deprecation")
    void setStatusBarBackground(int color, boolean dark) {
        statusBar.setColor(color);
        navBar.setColor(color);
        leftBar.setColor(color);
        rightBar.setColor(color);
        Bridge bridge = getBridge();
        View webView = bridge != null ? bridge.getWebView() : null;
        if (webView != null) webView.setBackgroundColor(color);
        if (Build.VERSION.SDK_INT < 35) {
            getWindow().setStatusBarColor(color);
            getWindow().setNavigationBarColor(color);
        }
        if (darkSystemBars == null || darkSystemBars != dark) {
            darkSystemBars = dark;
            WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
            controller.setAppearanceLightStatusBars(!dark);
            controller.setAppearanceLightNavigationBars(!dark);
        }
    }
}
