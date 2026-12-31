package cn.toside.music.mobile.widget;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.Rect;
import android.graphics.RectF;

public class WidgetState {
  public static String title = "LX Music";
  public static String artist = "落雪音乐";
  public static String lyric = "落雪音乐，无拘无束";
  public static String picUrl = "";
  public static boolean isPlay = false;
  public static boolean isCollect = false;
  public static Bitmap coverBitmap = null;

  public static Bitmap getRoundedCornerBitmap(Bitmap bitmap, float cornerRadius) {
    if (bitmap == null) return null;
    try {
      int size = Math.min(bitmap.getWidth(), bitmap.getHeight());
      int x = (bitmap.getWidth() - size) / 2;
      int y = (bitmap.getHeight() - size) / 2;
      Bitmap squared = Bitmap.createBitmap(bitmap, x, y, size, size);

      Bitmap output = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
      Canvas canvas = new Canvas(output);

      final Paint paint = new Paint();
      final Rect rect = new Rect(0, 0, size, size);
      final RectF rectF = new RectF(rect);

      paint.setAntiAlias(true);
      paint.setFilterBitmap(true);
      canvas.drawARGB(0, 0, 0, 0);
      canvas.drawRoundRect(rectF, cornerRadius, cornerRadius, paint);

      paint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_IN));
      canvas.drawBitmap(squared, rect, rect, paint);

      if (squared != bitmap && !squared.isRecycled()) {
        squared.recycle();
      }
      return output;
    } catch (Exception e) {
      e.printStackTrace();
      return bitmap;
    }
  }
}
