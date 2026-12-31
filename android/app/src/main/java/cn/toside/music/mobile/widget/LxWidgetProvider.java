package cn.toside.music.mobile.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.widget.RemoteViews;

import cn.toside.music.mobile.MainActivity;
import cn.toside.music.mobile.R;

public class LxWidgetProvider extends AppWidgetProvider {

  public static final String ACTION_WIDGET_PLAY_PAUSE = "cn.toside.music.mobile.widget.ACTION_PLAY_PAUSE";
  public static final String ACTION_WIDGET_PREV = "cn.toside.music.mobile.widget.ACTION_PREV";
  public static final String ACTION_WIDGET_NEXT = "cn.toside.music.mobile.widget.ACTION_NEXT";
  public static final String ACTION_WIDGET_COLLECT = "cn.toside.music.mobile.widget.ACTION_COLLECT";

  private static int getPendingIntentFlags() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      return PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
    }
    return PendingIntent.FLAG_UPDATE_CURRENT;
  }

  @Override
  public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
    updateAllWidgets(context);
  }

  @Override
  public void onReceive(Context context, Intent intent) {
    super.onReceive(context, intent);
    String action = intent.getAction();
    if (action == null) return;

    String jsAction = null;
    switch (action) {
      case ACTION_WIDGET_PLAY_PAUSE:
        jsAction = "togglePlay";
        break;
      case ACTION_WIDGET_NEXT:
        jsAction = "next";
        break;
      case ACTION_WIDGET_PREV:
        jsAction = "prev";
        break;
      case ACTION_WIDGET_COLLECT:
        jsAction = "collect";
        break;
    }
    if (jsAction == null) return;

    if (WidgetModule.isJsActive()) {
      WidgetModule.sendEventToJs(jsAction);
    } else {
      // 当应用后台进程未激活或已退出时，记录挂起指令并启动 App 恢复播放
      WidgetModule.pendingAction = jsAction;
      if ("togglePlay".equals(jsAction)) {
        WidgetState.isPlay = true;
        updateAllWidgets(context);
      }
      try {
        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION);
        launchIntent.putExtra("widget_action", jsAction);
        launchIntent.putExtra("widget_background", true);
        context.startActivity(launchIntent);
      } catch (Exception e) {
        e.printStackTrace();
      }
    }
  }

  public static void updateAllWidgets(Context context) {
    try {
      AppWidgetManager appWidgetManager = AppWidgetManager.getInstance(context);
      ComponentName thisWidget = new ComponentName(context, LxWidgetProvider.class);
      int[] appWidgetIds = appWidgetManager.getAppWidgetIds(thisWidget);
      if (appWidgetIds == null || appWidgetIds.length == 0) return;

      RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_music_card);

      // 设置歌曲文本信息
      views.setTextViewText(R.id.widget_song_title, WidgetState.title != null ? WidgetState.title : "LX Music");
      views.setTextViewText(R.id.widget_singer_name, WidgetState.artist != null ? WidgetState.artist : "落雪音乐");
      views.setTextViewText(R.id.widget_lyric, WidgetState.lyric != null && !WidgetState.lyric.isEmpty() ? WidgetState.lyric : "落雪音乐，无拘无束");

      // 设置播放/暂停图标
      views.setImageViewResource(
          R.id.widget_btn_play_pause,
          WidgetState.isPlay ? R.drawable.widget_ic_pause : R.drawable.widget_ic_play
      );

      // 设置红心收藏图标
      views.setImageViewResource(
          R.id.widget_btn_favorite,
          WidgetState.isCollect ? R.drawable.widget_ic_heart_fill : R.drawable.widget_ic_heart
      );

      // 设置封面
      if (WidgetState.coverBitmap != null && !WidgetState.coverBitmap.isRecycled()) {
        views.setImageViewBitmap(R.id.widget_album_art, WidgetState.coverBitmap);
      } else {
        views.setImageViewResource(R.id.widget_album_art, R.mipmap.ic_launcher_round);
      }

      // 绑定点击事件：点击主体打开 App 主界面
      Intent openAppIntent = new Intent(context, MainActivity.class);
      openAppIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
      PendingIntent pendingOpenApp = PendingIntent.getActivity(context, 0, openAppIntent, getPendingIntentFlags());
      views.setOnClickPendingIntent(R.id.widget_root, pendingOpenApp);
      views.setOnClickPendingIntent(R.id.widget_album_art, pendingOpenApp);

      // 绑定播放/暂停点击广播
      Intent playPauseIntent = new Intent(context, LxWidgetProvider.class);
      playPauseIntent.setAction(ACTION_WIDGET_PLAY_PAUSE);
      views.setOnClickPendingIntent(R.id.widget_btn_play_pause, PendingIntent.getBroadcast(context, 1, playPauseIntent, getPendingIntentFlags()));

      // 绑定上一首点击广播
      Intent prevIntent = new Intent(context, LxWidgetProvider.class);
      prevIntent.setAction(ACTION_WIDGET_PREV);
      views.setOnClickPendingIntent(R.id.widget_btn_prev, PendingIntent.getBroadcast(context, 4, prevIntent, getPendingIntentFlags()));

      // 绑定下一首点击广播
      Intent nextIntent = new Intent(context, LxWidgetProvider.class);
      nextIntent.setAction(ACTION_WIDGET_NEXT);
      views.setOnClickPendingIntent(R.id.widget_btn_next, PendingIntent.getBroadcast(context, 2, nextIntent, getPendingIntentFlags()));

      // 绑定收藏点击广播
      Intent collectIntent = new Intent(context, LxWidgetProvider.class);
      collectIntent.setAction(ACTION_WIDGET_COLLECT);
      views.setOnClickPendingIntent(R.id.widget_btn_favorite, PendingIntent.getBroadcast(context, 3, collectIntent, getPendingIntentFlags()));

      appWidgetManager.updateAppWidget(appWidgetIds, views);
    } catch (Exception e) {
      e.printStackTrace();
    }
  }

  public static void updateLyricOnly(Context context, String lyric) {
    try {
      if (lyric != null && !lyric.trim().isEmpty()) {
        WidgetState.lyric = lyric.trim();
        updateAllWidgets(context);
      }
    } catch (Exception e) {
      e.printStackTrace();
    }
  }
}
