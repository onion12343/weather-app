package com.weather.utility;

import android.Manifest;
import android.content.ContentResolver;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Size;
import android.graphics.Matrix;
import android.media.ExifInterface;
import android.media.MediaMetadataRetriever;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Lists recent photos/videos from the device gallery (MediaStore) for the
 * in-app media picker, and loads a chosen item as base64 for sending.
 */
@CapacitorPlugin(name = "MediaGallery")
public class MediaGalleryPlugin extends Plugin {

    private static final int PERM_REQUEST_CODE = 8741;
    private static final int MAX_ITEM_BYTES = 40 * 1024 * 1024;

    private String[] requiredPermissions() {
        if (Build.VERSION.SDK_INT >= 33) {
            return new String[]{Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VIDEO};
        }
        return new String[]{Manifest.permission.READ_EXTERNAL_STORAGE};
    }

    private boolean hasPermissions() {
        if (getActivity() == null) return false;
        for (String p : requiredPermissions()) {
            if (getActivity().checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) return true;
        }
        return false;
    }

    @PluginMethod
    public void getMedia(PluginCall call) {
        Integer limitArg = call.getInt("limit");
        int limit = limitArg == null ? 48 : limitArg.intValue();
        if (limit < 1) limit = 48;
        if (limit > 300) limit = 300;
        Integer offsetArg = call.getInt("offset");
        int offset = (offsetArg == null || offsetArg.intValue() < 0) ? 0 : offsetArg.intValue();
        if (getActivity() == null) {
            call.reject("no activity");
            return;
        }
        if (!hasPermissions()) {
            final PluginCall pending = call;
            final int pendingLimitValue = limit;
            final int pendingOffsetValue = offset;
            try {
                getActivity().runOnUiThread(() -> getActivity().requestPermissions(requiredPermissions(), PERM_REQUEST_CODE));
            } catch (Exception e) {
                call.reject("permission request failed");
                return;
            }
            new Thread(() -> {
                for (int i = 0; i < 120; i++) {
                    try {
                        Thread.sleep(500);
                    } catch (InterruptedException ignored) {
                        break;
                    }
                    if (hasPermissions()) {
                        resolveMedia(pending, pendingLimitValue, pendingOffsetValue);
                        return;
                    }
                }
                pending.reject("denied");
            }).start();
            return;
        }
        resolveMedia(call, limit, offset);
    }

    @PluginMethod
    public void getMediaItem(PluginCall call) {
        final String id = call.getString("id");
        final String kind = call.getString("kind");
        if (id == null || kind == null) {
            call.reject("missing id/kind");
            return;
        }
        new Thread(() -> {
            try {
                Uri base = "video".equals(kind)
                    ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                    : MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
                Uri uri = Uri.withAppendedPath(base, id);
                String mime = getContext().getContentResolver().getType(uri);
                byte[] bytes = readCapped(uri, MAX_ITEM_BYTES);
                JSObject obj = new JSObject();
                if (bytes == null) {
                    obj.put("toolarge", true);
                    call.resolve(obj);
                    return;
                }
                obj.put("base64", Base64.encodeToString(bytes, Base64.NO_WRAP));
                if (mime != null) obj.put("mime", mime);
                obj.put("size", bytes.length);
                call.resolve(obj);
            } catch (Exception e) {
                call.reject("load failed");
            }
        }).start();
    }

    @PluginMethod
    public void getMediaThumb(PluginCall call) {
        final String id = call.getString("id");
        final String kind = call.getString("kind");
        if (id == null || kind == null) {
            call.reject("missing id/kind");
            return;
        }
        new Thread(() -> {
            JSObject obj = new JSObject();
            try {
                Uri base = "video".equals(kind)
                    ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                    : MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
                String thumb = loadThumb(Uri.withAppendedPath(base, id), kind);
                if (thumb != null) obj.put("thumb", thumb);
            } catch (Exception ignored) {
            }
            call.resolve(obj);
        }).start();
    }

    private void resolveMedia(final PluginCall call, final int limit, final int offset) {
        new Thread(() -> {
            try {
                int want = offset + limit;
                List<JSObject> images = new ArrayList<>();
                List<JSObject> videos = new ArrayList<>();
                try {
                    images = collect(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, "image", want);
                } catch (Exception ignored) {
                    // One media type failing must not kill the whole gallery.
                }
                try {
                    videos = collect(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, "video", want);
                } catch (Exception ignored) {
                }
                int total = countMedia(MediaStore.Images.Media.EXTERNAL_CONTENT_URI)
                          + countMedia(MediaStore.Video.Media.EXTERNAL_CONTENT_URI);
                List<JSObject> merged = new ArrayList<>();
                int i = 0;
                int j = 0;
                while (merged.size() < want && (i < images.size() || j < videos.size())) {
                    long di = i < images.size() ? images.get(i).optLong("dateTaken") : Long.MIN_VALUE;
                    long dv = j < videos.size() ? videos.get(j).optLong("dateTaken") : Long.MIN_VALUE;
                    if (di >= dv) {
                        merged.add(images.get(i));
                        i++;
                    } else {
                        merged.add(videos.get(j));
                        j++;
                    }
                }
                // Thumbnails load lazily per-item via getMediaThumb (fast open).
                JSArray items = new JSArray();
                for (int k = offset; k < merged.size() && k < offset + limit; k++) {
                    items.put(merged.get(k));
                }
                JSObject out = new JSObject();
                out.put("items", items);
                out.put("total", total);
                out.put("offset", offset);
                call.resolve(out);
            } catch (Exception e) {
                call.reject("media error");
            }
        }).start();
    }

    private int countMedia(Uri uri) {
        Cursor c = null;
        try {
            c = getContext().getContentResolver().query(uri, new String[]{MediaStore.MediaColumns._ID}, null, null, null);
            return c == null ? 0 : c.getCount();
        } catch (Exception e) {
            return 0;
        } finally {
            if (c != null) c.close();
        }
    }

    private List<JSObject> collect(Uri uri, String kind, int limit) throws Exception {
        List<JSObject> out = new ArrayList<>();
        ContentResolver resolver = getContext().getContentResolver();
        boolean isVideo = "video".equals(kind);
        String[] proj = isVideo
            ? new String[]{MediaStore.Video.Media._ID, MediaStore.Video.Media.MIME_TYPE, MediaStore.Video.Media.DISPLAY_NAME, MediaStore.Video.Media.DATE_ADDED, MediaStore.Video.Media.DURATION, MediaStore.Video.Media.SIZE, MediaStore.Video.Media.WIDTH, MediaStore.Video.Media.HEIGHT}
            : new String[]{MediaStore.Images.Media._ID, MediaStore.Images.Media.MIME_TYPE, MediaStore.Images.Media.DISPLAY_NAME, MediaStore.Images.Media.DATE_ADDED, MediaStore.Images.Media.SIZE, MediaStore.Images.Media.WIDTH, MediaStore.Images.Media.HEIGHT};
        String sort = MediaStore.MediaColumns.DATE_ADDED + " DESC";
        Cursor c = resolver.query(uri, proj, null, null, sort);
        if (c == null) return out;
        try {
            while (c.moveToNext() && out.size() < limit) {
                JSObject o = new JSObject();
                long id = c.getLong(0);
                o.put("id", String.valueOf(id));
                o.put("kind", kind);
                String mime = c.getString(1);
                if (mime != null) o.put("mime", mime);
                String name = c.getString(2);
                if (name != null) o.put("name", name);
                long taken = c.getLong(3) * 1000L;
                o.put("dateTaken", taken);
                int idx = 4;
                if (isVideo) {
                    long dur = c.getLong(idx++);
                    if (dur > 0) o.put("durationMs", dur);
                }
                long size = c.getLong(idx++);
                if (size > 0) o.put("size", size);
                long w = c.getLong(idx++);
                if (w > 0) o.put("width", w);
                long h = c.getLong(idx);
                if (h > 0) o.put("height", h);
                out.add(o);
            }
        } finally {
            c.close();
        }
        return out;
    }

    private String loadThumb(Uri uri, String kind) {
        Bitmap bmp = null;
        try {
            if ("video".equals(kind)) {
                MediaMetadataRetriever retriever = new MediaMetadataRetriever();
                try {
                    retriever.setDataSource(getContext(), uri);
                    int rotation = 0;
                    try {
                        String rotMeta = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION);
                        if (rotMeta != null) rotation = Integer.parseInt(rotMeta);
                    } catch (Exception ignored) { }
                    bmp = retriever.getFrameAtTime(0, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
                    if (bmp != null && rotation != 0) {
                        Matrix m = new Matrix();
                        m.postRotate(rotation);
                        Bitmap rot = Bitmap.createBitmap(bmp, 0, 0, bmp.getWidth(), bmp.getHeight(), m, true);
                        if (rot != bmp) { bmp.recycle(); bmp = rot; }
                    }
                } finally {
                    try { retriever.release(); } catch (Exception ignored) { }
                }
            } else {
                bmp = decodeSampled(uri, 384);
            }
        } catch (Throwable ignored) {
            bmp = null;
        }
        if (bmp == null) return null;
        Bitmap cropped = bmp;
        Bitmap scaled = bmp;
        try {
            int tw = bmp.getWidth();
            int th = bmp.getHeight();
            int s = Math.min(tw, th);
            if (tw != s || th != s) {
                cropped = Bitmap.createBitmap(bmp, (tw - s) / 2, (th - s) / 2, s, s);
            }
            scaled = (s == 256) ? cropped : Bitmap.createScaledBitmap(cropped, 256, 256, true);
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            boolean ok = scaled.compress(Bitmap.CompressFormat.JPEG, 72, bos);
            if (!ok) return null;
            return "data:image/jpeg;base64," + Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
        } catch (Throwable e) {
            return null;
        } finally {
            try { if (scaled != cropped) scaled.recycle(); } catch (Throwable ignored) { }
            try { if (cropped != bmp) cropped.recycle(); } catch (Throwable ignored) { }
            try { bmp.recycle(); } catch (Throwable ignored) { }
        }
    }

    private Bitmap decodeSampled(Uri uri, int maxDim) throws Exception {
        ContentResolver resolver = getContext().getContentResolver();
        BitmapFactory.Options opts = new BitmapFactory.Options();
        InputStream in = resolver.openInputStream(uri);
        if (in == null) return null;
        try {
            BitmapFactory.decodeStream(in, null, opts);
        } finally { in.close(); }
        int longest = Math.max(opts.outWidth, opts.outHeight);
        int sample = 1;
        while (longest / sample > maxDim) sample *= 2;
        opts.inSampleSize = sample;
        opts.inJustDecodeBounds = false;
        Bitmap bmp = null;
        InputStream in2 = resolver.openInputStream(uri);
        if (in2 != null) {
            try { bmp = BitmapFactory.decodeStream(in2, null, opts); } finally { in2.close(); }
        }
        if (bmp == null) return null;
        // Respect EXIF orientation (camera photos are often stored rotated).
        if (Build.VERSION.SDK_INT >= 24) {
            try {
                InputStream in3 = resolver.openInputStream(uri);
                if (in3 != null) {
                    int deg = 0;
                    try {
                        ExifInterface exif = new ExifInterface(in3);
                        int o = exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
                        if (o == ExifInterface.ORIENTATION_ROTATE_90) deg = 90;
                        else if (o == ExifInterface.ORIENTATION_ROTATE_180) deg = 180;
                        else if (o == ExifInterface.ORIENTATION_ROTATE_270) deg = 270;
                    } catch (Exception ignored) { } finally { try { in3.close(); } catch (Exception ignored) { } }
                    if (deg != 0) {
                        Matrix m = new Matrix();
                        m.postRotate(deg);
                        Bitmap rot = Bitmap.createBitmap(bmp, 0, 0, bmp.getWidth(), bmp.getHeight(), m, true);
                        if (rot != bmp) { bmp.recycle(); bmp = rot; }
                    }
                }
            } catch (Exception ignored) { }
        }
        return bmp;
    }

    private byte[] readCapped(Uri uri, int max) throws Exception {
        InputStream in = getContext().getContentResolver().openInputStream(uri);
        if (in == null) return null;
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[64 * 1024];
            int total = 0;
            int n;
            while ((n = in.read(buf)) != -1) {
                total += n;
                if (total > max) return null;
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        } finally {
            in.close();
        }
    }
}
