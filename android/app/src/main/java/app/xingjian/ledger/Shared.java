package app.xingjian.ledger;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** 把要分享的那张图递给用户选中的应用。只读，只有缓存里的这一张，不碰账单。 */
public class Shared extends ContentProvider {
    private static File folder(Context c) {
        return new File(c.getCacheDir(), "share");
    }

    /** 只留最新一张，上一张顺手删掉。 */
    static File fresh(Context c, String name) {
        File dir = folder(c);
        dir.mkdirs();
        File[] old = dir.listFiles();
        if (old != null) for (File f : old) f.delete();
        return new File(dir, new File(name).getName());
    }

    static Uri link(Context c, String name) {
        return new Uri.Builder().scheme("content").authority(c.getPackageName() + ".share").appendPath(new File(name).getName()).build();
    }

    private File file(Uri uri) {
        // 只取文件名，路径里夹带「..」也出不了这个文件夹
        return new File(folder(getContext()), new File(String.valueOf(uri.getLastPathSegment())).getName());
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new FileNotFoundException("只读");
        return ParcelFileDescriptor.open(file(uri), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri uri, String[] want, String where, String[] args, String order) {
        String[] columns = want == null ? new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE} : want;
        File file = file(uri);
        Object[] row = new Object[columns.length];
        for (int i = 0; i < columns.length; i++)
            row[i] = OpenableColumns.DISPLAY_NAME.equals(columns[i]) ? file.getName()
                    : OpenableColumns.SIZE.equals(columns[i]) ? (Object) file.length() : null;
        MatrixCursor result = new MatrixCursor(columns, 1);
        result.addRow(row);
        return result;
    }

    @Override
    public String getType(Uri uri) {
        return String.valueOf(uri.getLastPathSegment()).endsWith(".webp") ? "image/webp" : "image/jpeg";
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        return null;
    }

    @Override
    public int delete(Uri uri, String where, String[] args) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues values, String where, String[] args) {
        return 0;
    }
}
