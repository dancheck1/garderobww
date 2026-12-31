package ru.garderob.local;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** URI grant for the camera photo and a read-only update package. */
public final class CameraFile extends ContentProvider {
    static final Uri APK = Uri.parse("content://ru.garderob.local.camera/Garderob.apk");
    static File apk(android.content.Context c) { return new File(c.getCacheDir(),"Garderob.apk"); }
    static final Uri PHOTO = Uri.parse("content://ru.garderob.local.camera/photo.jpg");

    private File photo() {
        return new File(getContext().getCacheDir(), "photo.jpg");
    }
    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri uri) { return APK.equals(uri) ? "application/vnd.android.package-archive" : PHOTO.equals(uri) ? "image/jpeg" : null; }
    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (APK.equals(uri) && "r".equals(mode))
            return ParcelFileDescriptor.open(apk(getContext()),ParcelFileDescriptor.MODE_READ_ONLY);
        if (!PHOTO.equals(uri)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(photo(), ParcelFileDescriptor.parseMode(mode));
    }
    @Override public Cursor query(Uri uri, String[] columns, String where, String[] args, String order) {
        if (!PHOTO.equals(uri) && !APK.equals(uri)) return null;
        File file=APK.equals(uri) ? apk(getContext()) : photo();
        if (columns == null) columns = new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor cursor = new MatrixCursor(columns);
        MatrixCursor.RowBuilder row = cursor.newRow();
        for (String column : columns) {
            if (OpenableColumns.DISPLAY_NAME.equals(column)) row.add(file.getName());
            else if (OpenableColumns.SIZE.equals(column)) row.add(file.length());
            else row.add(null);
        }
        return cursor;
    }
    @Override public Uri insert(Uri uri, ContentValues v) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri uri, String s, String[] args) { return 0; }
    @Override public int update(Uri uri, ContentValues v, String s, String[] args) { return 0; }
}
