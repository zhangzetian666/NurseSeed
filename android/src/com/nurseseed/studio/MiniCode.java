package com.nurseseed.studio;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.SystemClock;
import android.util.AtomicFile;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.security.MessageDigest;
import java.util.Locale;

final class MiniCode {
    private static final int LIMIT = 1024 * 1024;

    // One private, disposable copy independent of projects and account storage.
    private static AtomicFile cache(Context context) throws IOException {
        File dir = context.getCacheDir();
        if (dir == null) throw new IOException();
        return new AtomicFile(new File(dir, "mini-code-v1"));
    }

    static String cached(Context context, String sha) {
        try {
            byte[] data;
            synchronized (MiniCode.class) {
                data = bytes(cache(context).openRead());
            }
            return verified(data, null, sha);
        } catch (Exception unavailable) {
            return null;
        }
    }

    private static synchronized void remember(Context context, byte[] data) {
        try {
            AtomicFile file = cache(context);
            FileOutputStream out = file.startWrite();
            try {
                out.write(data);
                file.finishWrite(out);
            } catch (Exception failure) {
                file.failWrite(out);
            }
        } catch (Exception ignored) {
            // Lack of cache space must not hide a valid downloaded code.
        }
    }

    static String read(Context context, HttpURLConnection conn, String sha) throws Exception {
        String type = conn.getHeaderField("Content-Type");
        if (type == null) throw new IOException();
        type = type.split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
        if (!type.equals("image/png") && !type.equals("image/jpeg")) throw new IOException();
        long length = conn.getContentLengthLong();
        if (length == 0 || length > LIMIT) throw new IOException();

        byte[] data = bytes(conn.getInputStream());
        if (length >= 0 && length != data.length) throw new IOException();
        String result = verified(data, type, sha);
        remember(context, data);
        return result;
    }

    private static byte[] bytes(InputStream stream) throws IOException {
        long deadline = SystemClock.elapsedRealtime() + 12000;
        try (InputStream in = stream; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] block = new byte[16384];
            for (int n; (n = in.read(block)) != -1;) {
                if (Thread.currentThread().isInterrupted() || SystemClock.elapsedRealtime() > deadline
                        || out.size() + n > LIMIT) throw new IOException();
                out.write(block, 0, n);
            }
            return out.toByteArray();
        }
    }

    private static String verified(byte[] data, String expectedType, String sha) throws Exception {
        if (data.length == 0) throw new IOException();
        StringBuilder actual = new StringBuilder();
        for (byte b : MessageDigest.getInstance("SHA-256").digest(data))
            actual.append(String.format(Locale.ROOT, "%02x", b));
        if (!sha.equals(actual.toString())) throw new IOException();

        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(data, 0, data.length, options);
        String type = options.outMimeType;
        if (!("image/png".equals(type) || "image/jpeg".equals(type))
                || (expectedType != null && !expectedType.equals(type))
                || options.outWidth < 1 || options.outWidth > 4096
                || options.outHeight < 1 || options.outHeight > 4096) throw new IOException();
        // Check that the image decodes without allocating a full 4096 x 4096 bitmap.
        options.inJustDecodeBounds = false;
        options.inSampleSize = 8;
        Bitmap sample = BitmapFactory.decodeByteArray(data, 0, data.length, options);
        if (sample == null) throw new IOException();
        sample.recycle();
        return "data:" + type + ";base64," + Base64.encodeToString(data, Base64.NO_WRAP);
    }
}
