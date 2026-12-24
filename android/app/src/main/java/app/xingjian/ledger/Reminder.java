package app.xingjian.ledger;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.util.Calendar;

/** 每日记账提醒。只记下时间，不接触账单内容。 */
public class Reminder extends BroadcastReceiver {
    private static final String FIRE = "app.xingjian.ledger.REMIND";
    private static final String CHANNEL = "remind";

    static SharedPreferences store(Context c) {
        return c.getSharedPreferences("shell", Context.MODE_PRIVATE);
    }

    /** at 为下次提醒的时刻，0 表示关闭。 */
    static void plan(Context c, long at, String time) {
        store(c).edit().putLong("at", at).putString("time", time).apply();
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        PendingIntent fire = PendingIntent.getBroadcast(c, 0, new Intent(c, Reminder.class).setAction(FIRE),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        alarms.cancel(fire);
        // 十分钟内送达。再准就要申请「精确闹钟」权限，记账提醒用不着
        if (at > 0) alarms.setWindow(AlarmManager.RTC_WAKEUP, at, 10 * 60 * 1000, fire);
    }

    /** 从现在起，下一个 time 对应的时刻。 */
    private static long next(String time) {
        String[] part = time.split(":");
        Calendar day = Calendar.getInstance();
        day.set(Calendar.HOUR_OF_DAY, Integer.parseInt(part[0]));
        day.set(Calendar.MINUTE, Integer.parseInt(part[1]));
        day.set(Calendar.SECOND, 0);
        day.set(Calendar.MILLISECOND, 0);
        if (day.getTimeInMillis() <= System.currentTimeMillis()) day.add(Calendar.DAY_OF_MONTH, 1);
        return day.getTimeInMillis();
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        long at = store(c).getLong("at", 0);
        String time = store(c).getString("time", "21:00");
        if (at == 0) return;
        String action = intent.getAction();
        boolean moved = Intent.ACTION_TIMEZONE_CHANGED.equals(action) || Intent.ACTION_TIME_CHANGED.equals(action);
        // 关机时错过的提醒，开机后补发
        if (!moved && at <= System.currentTimeMillis() + 1000) show(c);
        plan(c, moved || at <= System.currentTimeMillis() + 1000 ? next(time) : at, time);
    }

    private static void show(Context c) {
        // 应用正开着时，页面里会弹出提醒
        if (MainActivity.visible) return;
        NotificationManager notices = c.getSystemService(NotificationManager.class);
        notices.createNotificationChannel(new NotificationChannel(CHANNEL, "记账提醒", NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open = PendingIntent.getActivity(c, 1, new Intent(c, MainActivity.class),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        notices.notify(1, new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.notice)
                .setColor(0xFF8F7CD0)
                .setContentTitle("记账时间到了")
                .setContentText("今天还有需要记下的收支吗？")
                .setContentIntent(open)
                .setAutoCancel(true)
                .build());
    }
}
