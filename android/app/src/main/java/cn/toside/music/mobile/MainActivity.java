package cn.toside.music.mobile;

import android.content.Intent;
import android.os.Bundle;
import com.reactnativenavigation.NavigationActivity;

public class MainActivity extends NavigationActivity {

    private boolean isBackgroundLaunch = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (getIntent() != null && getIntent().getBooleanExtra("widget_background", false)) {
            isBackgroundLaunch = true;
            overridePendingTransition(0, 0);
        }
    }

    @Override
    public void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && intent.getBooleanExtra("widget_background", false)) {
            isBackgroundLaunch = true;
            overridePendingTransition(0, 0);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && isBackgroundLaunch) {
            isBackgroundLaunch = false;
            overridePendingTransition(0, 0);
            moveTaskToBack(true);
        }
    }
}
