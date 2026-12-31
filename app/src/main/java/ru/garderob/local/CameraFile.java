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

/** URI grant for just one private temporary photo. */
public final class CameraFile extends ContentProvider {
    static final Uri PHOTO = Uri.parse("content://ru.garderob.local.camera/photo.jpg");

    private File photo() {
        return new File(getContext().getCacheDir(), "photo.jpg");
    }
    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri uri) { return PHOTO.equals(uri) ? "image/jpeg" : null; }
    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!PHOTO.equals(uri)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(photo(), ParcelFileDescriptor.parseMode(mode));
    }
    @Override public Cursor query(Uri uri, String[] columns, String where, String[] args, String order) {
        if (!PHOTO.equals(uri)) return null;
        if (columns == null) columns = new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor cursor = new MatrixCursor(columns);
        MatrixCursor.RowBuilder row = cursor.newRow();
        for (String column : columns) {
            if (OpenableColumns.DISPLAY_NAME.equals(column)) row.add(photo().getName());
            else if (OpenableColumns.SIZE.equals(column)) row.add(photo().length());
            else row.add(null);
        }
        return cursor;
    }
    @Override public Uri insert(Uri uri, ContentValues v) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri uri, String s, String[] args) { return 0; }
    @Override public int update(Uri uri, ContentValues v, String s, String[] args) { return 0; }
}
