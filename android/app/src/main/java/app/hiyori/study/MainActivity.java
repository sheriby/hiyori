package app.hiyori.study;

import android.content.res.Configuration;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private final ColorDrawable statusBar = new ColorDrawable();
    private final ColorDrawable navBar = new ColorDrawable();

    private Boolean darkSystemBars;

    @Override public void onCreate(Bundle state) {
        registerPlugin(CourseAudio.class);
        registerPlugin(StudyFeedback.class);
        registerPlugin(StudyProgress.class);
        registerPlugin(OfflineDictionary.class);
        super.onCreate(state);
        View webView = getBridge().getWebView();
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        View decor = getWindow().getDecorView();
        if (Build.VERSION.SDK_INT >= 35) {
            // Edge-to-edge: paint only behind system bars via DecorView overlay without
            // replacing window background (which would reset DecorView padding for a frame).
            decor.getOverlay().add(statusBar);
            decor.getOverlay().add(navBar);
            decor.addOnLayoutChangeListener((view, l, t, r, b, oldL, oldT, oldR, oldB) -> {
                WindowInsets insets = view.getRootWindowInsets();
                if (insets != null) {
                    int top = insets.getInsets(WindowInsets.Type.statusBars()).top;
                    int bottom = insets.getInsets(WindowInsets.Type.navigationBars()).bottom;
                    statusBar.setBounds(0, 0, view.getWidth(), top);
                    navBar.setBounds(0, view.getHeight() - bottom, view.getWidth(), view.getHeight());
                }
            });
        }
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
            == Configuration.UI_MODE_NIGHT_YES;
        setStatusBarBackground(getColor(R.color.browse_status_bar), night);
    }

    @Override public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        // Capacitor reapplies system icon styles even when the user pinned a theme.
        boolean dark = Boolean.TRUE.equals(darkSystemBars);
        darkSystemBars = null;
        setStatusBarBackground(statusBar.getColor(), dark);
    }

    @SuppressWarnings("deprecation")
    void setStatusBarBackground(int color, boolean dark) {
        statusBar.setColor(color);
        navBar.setColor(color);
        getBridge().getWebView().setBackgroundColor(color);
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
