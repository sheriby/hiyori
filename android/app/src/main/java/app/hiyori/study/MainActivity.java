package app.hiyori.study;

import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private final ColorDrawable statusBar = new ColorDrawable();

    @Override public void onCreate(Bundle state) {
        registerPlugin(CourseAudio.class);
        registerPlugin(StudyFeedback.class);
        super.onCreate(state);
        View decor = getWindow().getDecorView();
        WindowCompat.getInsetsController(getWindow(), decor).setAppearanceLightNavigationBars(true);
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
        setStatusBarBackground(false);
    }

    @SuppressWarnings("deprecation")
    void setStatusBarBackground(boolean study) {
        int color = getColor(study ? android.R.color.white : R.color.browse_status_bar);
        if (Build.VERSION.SDK_INT >= 35) statusBar.setColor(color);
        else getWindow().setStatusBarColor(color);
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
            .setAppearanceLightStatusBars(true);
    }
}
