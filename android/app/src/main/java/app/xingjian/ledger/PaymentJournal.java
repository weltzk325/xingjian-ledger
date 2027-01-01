package app.xingjian.ledger;

import android.content.Context;
import android.database.Cursor;
import android.database.DatabaseUtils;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** 关闭界面时也能独立记下完整支出。只有页面提交成功后，才删除这批原生流水。 */
final class PaymentJournal extends SQLiteOpenHelper {
    private static PaymentJournal instance;

    static synchronized PaymentJournal get(Context context) {
        if (instance == null) instance = new PaymentJournal(context.getApplicationContext());
        return instance;
    }

    private PaymentJournal(Context context) {
        super(context, "payments.db", null, 1);
    }

    @Override public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE entries(seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE, " +
                "amount INTEGER, date TEXT, source TEXT, note TEXT, category TEXT)");
        // 即使已经同步并撤销，后续的通知更新也不应重新记入。
        db.execSQL("CREATE TABLE seen(event TEXT PRIMARY KEY, slot TEXT, moment INTEGER, wallet INTEGER, " +
                "amount INTEGER, shop TEXT, paired INTEGER)");
    }

    @Override public void onUpgrade(SQLiteDatabase db, int from, int to) {
        throw new IllegalStateException("未知的流水版本");
    }

    private static String hash(String s) {
        try {
            byte[] bytes = MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
            return android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    static String localTime(long millis) {
        return DateTimeFormatter.ofPattern("uuuu-MM-dd'T'HH:mm", Locale.ROOT)
                .format(Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault()));
    }

    /** 同一通知的重发和刷新只记一次。钱包和银行对同一笔的提醒按金额和时间一对一匹配，两边写的商户名常常不同。 */
    boolean record(Payment p, String source, String key, long when, long posted) {
        String slot = hash(key);
        String event = hash(key + "|" + when + "|" + p.amount);
        String shop = p.merchant.isEmpty() ? "" : hash(p.merchant);
        int wallet = Payment.isWallet(source) ? 1 : 0;
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            expire(db, posted);
            long repeat = DatabaseUtils.longForQuery(db, "SELECT count(*) FROM seen WHERE event=? OR " +
                            "(slot=? AND amount=? AND abs(moment-?)<=10000 AND (shop=? OR shop='' OR ?=''))",
                    new String[]{event, slot, Long.toString(p.amount), Long.toString(posted), shop, shop});
            if (repeat != 0) {
                db.setTransactionSuccessful();
                return false;
            }
            String pair = null;
            try (Cursor c = db.rawQuery("SELECT event FROM seen WHERE paired=0 AND wallet<>? AND amount=? " +
                    "AND abs(moment-?)<=60000 ORDER BY moment DESC LIMIT 1",
                    new String[]{Integer.toString(wallet), Long.toString(p.amount), Long.toString(posted)})) {
                if (c.moveToFirst()) pair = c.getString(0);
            }
            db.execSQL("INSERT INTO seen VALUES(?,?,?,?,?,?,?)",
                    new Object[]{event, slot, posted, wallet, p.amount, shop, pair == null ? 0 : 1});
            if (pair != null) {
                db.execSQL("UPDATE seen SET paired=1 WHERE event=?", new Object[]{pair});
            } else {
                db.execSQL("INSERT INTO entries(id,amount,date,source,note,category) VALUES(?,?,?,?,?,?)",
                        new Object[]{"pay-" + UUID.randomUUID(), p.amount, localTime(posted), source, p.merchant, p.category});
            }
            db.setTransactionSuccessful();
            return pair == null;
        } finally {
            db.endTransaction();
        }
    }

    private static void expire(SQLiteDatabase db, long now) {
        db.delete("seen", "moment < ?", new String[]{Long.toString(now - 600000)});
    }

    long count() {
        return DatabaseUtils.queryNumEntries(getReadableDatabase(), "entries");
    }

    String batch() throws JSONException {
        expire(getWritableDatabase(), System.currentTimeMillis());
        JSONArray batch = new JSONArray();
        try (Cursor c = getReadableDatabase().rawQuery("SELECT * FROM entries ORDER BY seq LIMIT 100", null)) {
            while (c.moveToNext()) {
                JSONObject row = new JSONObject();
                for (int i = 0; i < c.getColumnCount(); i++) {
                    row.put(c.getColumnName(i), c.getType(i) == Cursor.FIELD_TYPE_INTEGER ? c.getLong(i) : c.getString(i));
                }
                batch.put(row);
            }
        }
        return batch.toString();
    }

    void acknowledge(long seq) {
        getWritableDatabase().delete("entries", "seq<=?", new String[]{Long.toString(seq)});
    }
}
