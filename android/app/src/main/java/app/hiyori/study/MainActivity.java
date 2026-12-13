package app.hiyori.study;

import android.content.res.Configuration;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private final ColorDrawable statusBar = new ColorDrawable();

    private boolean darkStatusBar;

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
            // Edge-to-edge: paint only behind the status icons, preserving Capacitor's inset handling.
            decor.getOverlay().add(statusBar);
            decor.addOnLayoutChangeListener((view, l, t, r, b, oldL, oldT, oldR, oldB) -> {
                WindowInsets insets = view.getRootWindowInsets();
                if (insets != null) {
                    int height = insets.getInsets(WindowInsets.Type.statusBars()).top;
                    statusBar.setBounds(0, 0, view.getWidth(), height);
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
        setStatusBarBackground(statusBar.getColor(), darkStatusBar);
    }

    @SuppressWarnings("deprecation")
    void setStatusBarBackground(int color, boolean dark) {
        darkStatusBar = dark;
        statusBar.setColor(color);
        // Keep the backing surface in sync while WebView redraws individual tiles.
        getWindow().setBackgroundDrawable(new ColorDrawable(color));
        getBridge().getWebView().setBackgroundColor(color);
        if (Build.VERSION.SDK_INT < 35) getWindow().setStatusBarColor(color);
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
            .setAppearanceLightStatusBars(!dark);
    }
}
