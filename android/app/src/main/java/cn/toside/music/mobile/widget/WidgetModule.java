package cn.toside.music.mobile.widget;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.util.Log;

import androidx.annotation.NonNull;

import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;

import java.io.File;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class WidgetModule extends ReactContextBaseJavaModule {
  private static final String TAG = "WidgetModule";
  private static ReactApplicationContext sReactContext = null;
  public static volatile String pendingAction = null;

  public static boolean isJsActive() {
    return sReactContext != null && sReactContext.hasActiveReactInstance();
  }
  private final ExecutorService executor = Executors.newSingleThreadExecutor();

  public WidgetModule(ReactApplicationContext reactContext) {
    super(reactContext);
    sReactContext = reactContext;
  }

  @NonNull
  @Override
  public String getName() {
    return "WidgetModule";
  }

  public static void sendEventToJs(String action) {
    if (sReactContext != null && sReactContext.hasActiveReactInstance()) {
      try {
        sReactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
            .emit("onWidgetAction", action);
      } catch (Exception e) {
        Log.e(TAG, "Error emitting onWidgetAction", e);
      }
    }
  }

  @ReactMethod
  public void addListener(String eventName) {
    // Required for RN built-in Event Emitter
  }

  @ReactMethod
  public void moveAppToBack() {
    android.app.Activity activity = getCurrentActivity();
    if (activity != null) {
      activity.overridePendingTransition(0, 0);
      activity.moveTaskToBack(true);
    }
  }

  @ReactMethod
  public void getPendingAction(Promise promise) {
    String action = pendingAction;
    pendingAction = null;
    promise.resolve(action);
  }

  @ReactMethod
  public void removeListeners(Integer count) {
    // Required for RN built-in Event Emitter
  }

  @ReactMethod
  public void updateWidget(ReadableMap data, Promise promise) {
    try {
      if (data.hasKey("name")) {
        WidgetState.title = data.getString("name");
      }
      if (data.hasKey("singer")) {
        WidgetState.artist = data.getString("singer");
      }
      if (data.hasKey("lyric")) {
        WidgetState.lyric = data.getString("lyric");
      }
      if (data.hasKey("isPlay")) {
        WidgetState.isPlay = data.getBoolean("isPlay");
      }
      if (data.hasKey("isCollect")) {
        WidgetState.isCollect = data.getBoolean("isCollect");
      }

      String pic = data.hasKey("pic") ? data.getString("pic") : null;
      if (pic != null && !pic.equals(WidgetState.picUrl)) {
        WidgetState.picUrl = pic;
        loadPicAsync(pic);
      } else {
        LxWidgetProvider.updateAllWidgets(getReactApplicationContext());
      }

      promise.resolve(null);
    } catch (Exception e) {
      Log.e(TAG, "updateWidget error", e);
      promise.reject(e);
    }
  }

  private void loadPicAsync(final String pic) {
    executor.execute(() -> {
      Bitmap bitmap = null;
      try {
        if (pic.startsWith("http://") || pic.startsWith("https://")) {
          URL url = new URL(pic);
          HttpURLConnection conn = (HttpURLConnection) url.openConnection();
          conn.setConnectTimeout(6000);
          conn.setReadTimeout(6000);
          conn.setDoInput(true);
          conn.connect();
          InputStream input = conn.getInputStream();
          bitmap = BitmapFactory.decodeStream(input);
          input.close();
        } else if (pic.startsWith("file://")) {
          bitmap = BitmapFactory.decodeFile(Uri.parse(pic).getPath());
        } else {
          File f = new File(pic);
          if (f.exists()) {
            bitmap = BitmapFactory.decodeFile(f.getAbsolutePath());
          }
        }

        if (bitmap != null) {
          // 裁剪为优质圆角图片 (36px 半径)
          WidgetState.coverBitmap = WidgetState.getRoundedCornerBitmap(bitmap, 36f);
        } else {
          WidgetState.coverBitmap = null;
        }
      } catch (Exception e) {
        Log.w(TAG, "Failed to load album cover: " + pic, e);
        WidgetState.coverBitmap = null;
      }

      LxWidgetProvider.updateAllWidgets(getReactApplicationContext());
    });
  }

  @ReactMethod
  public void updatePlayState(boolean isPlay, Promise promise) {
    try {
      WidgetState.isPlay = isPlay;
      LxWidgetProvider.updateAllWidgets(getReactApplicationContext());
      promise.resolve(null);
    } catch (Exception e) {
      promise.reject(e);
    }
  }

  @ReactMethod
  public void updateLyric(String lyric, Promise promise) {
    try {
      LxWidgetProvider.updateLyricOnly(getReactApplicationContext(), lyric);
      promise.resolve(null);
    } catch (Exception e) {
      promise.reject(e);
    }
  }

  @ReactMethod
  public void updateCollect(boolean isCollect, Promise promise) {
    try {
      WidgetState.isCollect = isCollect;
      LxWidgetProvider.updateAllWidgets(getReactApplicationContext());
      promise.resolve(null);
    } catch (Exception e) {
      promise.reject(e);
    }
  }
}
