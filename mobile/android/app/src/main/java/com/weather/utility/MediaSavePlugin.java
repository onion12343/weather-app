package com.weather.utility;

import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

// Saves a base64 photo/video into the device gallery (Pictures / Movies) via
// MediaStore so it shows up in the user's gallery apps. Anchor-tag downloads
// silently no-op inside a WebView, which is why this plugin exists. On
// API < 29 (no RELATIVE_PATH) it falls back to the app-specific external
// files dir, which needs no permission.
@CapacitorPlugin(name = "MediaSave")
public class MediaSavePlugin extends Plugin {

    @PluginMethod
    public void saveMedia(PluginCall call) {
        String base64 = call.getString("base64");
        String mime = call.getString("mime", "application/octet-stream");
        String name = call.getString("name", "photo.jpg");
        if (base64 == null || base64.isEmpty()) { call.reject("No data to save"); return; }
        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            Context ctx = getContext();
            if (ctx == null) { call.reject("No context"); return; }
            String uri = Build.VERSION.SDK_INT >= 29
                ? saveToMediaStore(ctx, bytes, mime, name)
                : saveToAppFolder(ctx, bytes, mime, name);
            JSObject out = new JSObject();
            out.put("ok", true);
            out.put("uri", uri == null ? "" : uri);
            call.resolve(out);
        } catch (Exception e) {
            call.reject("Save failed: " + e.getMessage());
        }
    }

    private String saveToMediaStore(Context ctx, byte[] bytes, String mime, String name) throws Exception {
        boolean isVideo = mime != null && mime.startsWith("video/");
        boolean isAudio = mime != null && mime.startsWith("audio/");
        Uri collection = isVideo ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI
            : isAudio ? MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
            : MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
        String relPath = isVideo ? Environment.DIRECTORY_MOVIES
            : isAudio ? Environment.DIRECTORY_MUSIC
            : Environment.DIRECTORY_PICTURES;
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, relPath);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri uri = ctx.getContentResolver().insert(collection, values);
        if (uri == null) throw new Exception("MediaStore insert failed");
        try (OutputStream out = ctx.getContentResolver().openOutputStream(uri)) {
            if (out == null) throw new Exception("Could not open output stream");
            out.write(bytes);
        }
        values.clear();
        values.put(MediaStore.MediaColumns.IS_PENDING, 0);
        ctx.getContentResolver().update(uri, values, null, null);
        return uri.toString();
    }

    private String saveToAppFolder(Context ctx, byte[] bytes, String mime, String name) throws Exception {
        boolean isVideo = mime != null && mime.startsWith("video/");
        boolean isAudio = mime != null && mime.startsWith("audio/");
        String type = isVideo ? Environment.DIRECTORY_MOVIES
            : isAudio ? Environment.DIRECTORY_MUSIC
            : Environment.DIRECTORY_PICTURES;
        File dir = ctx.getExternalFilesDir(type);
        if (dir == null) dir = ctx.getFilesDir();
        if (dir == null) throw new Exception("No writable directory");
        if (!dir.exists()) dir.mkdirs();
        File file = new File(dir, name);
        if (file.exists()) {
            String base = name;
            String ext = "";
            int dot = name.lastIndexOf('.');
            if (dot > 0) { base = name.substring(0, dot); ext = name.substring(dot); }
            int n = 1;
            while (file.exists()) {
                file = new File(dir, base + " (" + n + ")" + ext);
                n++;
            }
        }
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(bytes);
        }
        return file.getAbsolutePath();
    }
}
