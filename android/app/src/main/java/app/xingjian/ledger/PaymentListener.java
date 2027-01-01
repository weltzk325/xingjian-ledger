package app.xingjian.ledger;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Bundle;
import android.os.Process;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** 只接收系统主动投递的新通知。不枚举历史、不操作通知、不启动界面。 */
public final class PaymentListener extends NotificationListenerService {
    private static final ExecutorService writer = Executors.newSingleThreadExecutor();
    static volatile Runnable onChange;
    private static volatile boolean connected;

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("paymentSettings", MODE_PRIVATE);
    }

    static boolean configure(Context context, boolean enabled, String json) {
        try {
            JSONArray values = new JSONArray(json);
            Set<String> sources = new HashSet<>();
            for (int i = 0; i < values.length(); i++) sources.add(values.getString(i));
            if (enabled && sources.isEmpty()) return false;
            return prefs(context).edit().putStringSet("sources", sources)
                    .putLong("since", enabled ? System.currentTimeMillis() : 0).commit();
        } catch (JSONException | RuntimeException e) {
            return false;
        }
    }

    private static boolean granted(Context context) {
        ComponentName name = new ComponentName(context, PaymentListener.class);
        if (Build.VERSION.SDK_INT >= 27)
            return context.getSystemService(NotificationManager.class).isNotificationListenerAccessGranted(name);
        String list = Settings.Secure.getString(context.getContentResolver(), "enabled_notification_listeners");
        if (list != null) for (String item : list.split(":"))
            if (name.equals(ComponentName.unflattenFromString(item))) return true;
        return false;
    }

    static String status(Context context) {
        SharedPreferences options = prefs(context);
        try {
            return new JSONObject().put("enabled", options.getLong("since", 0) > 0)
                    .put("sources", new JSONArray(options.getStringSet("sources", Collections.emptySet())))
                    .put("connected", connected).put("granted", granted(context))
                    .put("pending", PaymentJournal.get(context).count())
                    .put("last", options.getString("last", ""))
                    .put("problem", options.getBoolean("problem", false)).toString();
        } catch (JSONException | RuntimeException e) {
            return "{\"sources\":[],\"problem\":true}";
        }
    }

    static void changed() {
        Runnable update = onChange;
        if (update != null) update.run();
    }

    @Override public void onListenerConnected() {
        connected = true;
        changed();
    }

    @Override public void onListenerDisconnected() {
        connected = false;
        changed();
    }

    @Override public void onDestroy() {
        connected = false;
        changed();
        super.onDestroy();
    }

    @Override public void onNotificationPosted(StatusBarNotification sbn) {
        if (!Process.myUserHandle().equals(sbn.getUser())) return;
        String pkg = sbn.getPackageName();
        String source = Payment.source(pkg);
        if (source == null) return;
        SharedPreferences options = prefs(this);
        long since = options.getLong("since", 0);
        long posted = sbn.getPostTime();
        if (since == 0 || posted < since ||
                !options.getStringSet("sources", Collections.emptySet()).contains(source)) return;
        Notification n = sbn.getNotification();
        if ((n.flags & (Notification.FLAG_GROUP_SUMMARY | Notification.FLAG_ONGOING_EVENT)) != 0
                || (n.when > 0 && n.when < since)) return;
        // 排除带快捷回复的会话。不读聊天记录、图片或按钮中的输入内容。
        Payment p;
        try {
            if (n.actions != null) for (Notification.Action action : n.actions)
                if (action != null && action.getRemoteInputs() != null) return;
            Bundle extras = n.extras;
            if (extras == null || extras.containsKey(Notification.EXTRA_MESSAGES)) return;
            CharSequence title = extras.getCharSequence(Notification.EXTRA_TITLE);
            CharSequence text = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
            if (text == null || text.length() == 0) text = extras.getCharSequence(Notification.EXTRA_TEXT);
            if (title == null || text == null || title.length() > 48 || text.length() > 512) return;
            p = Payment.parse(pkg, title.toString(), text.toString());
        } catch (RuntimeException ignored) {
            return;
        }
        if (p == null) return;
        String key = sbn.getKey();
        long when = n.when > 0 ? n.when : posted;
        writer.execute(() -> {
            try {
                if (!PaymentJournal.get(this).record(p, source, key, when, posted)) return;
                options.edit().putString("last", PaymentJournal.localTime(posted)).putBoolean("problem", false).apply();
            } catch (RuntimeException e) {
                options.edit().putBoolean("problem", true).apply();
            }
            changed();
        });
    }
}
