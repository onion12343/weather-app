package com.weather.utility;

import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/**
 * Receives files/links shared from other apps (e.g. Instagram) via an
 * ACTION_SEND intent and hands them to the WebView on request.
 */
@CapacitorPlugin(name = "ShareBridge")
public class ShareBridgePlugin extends Plugin {

    private static final int MAX_BYTES = 15 * 1024 * 1024;
    private JSObject pending = null;
    private boolean coldChecked = false;

    @Override
    protected void handleOnNewIntent(Intent intent) {
        JSObject payload = extract(intent);
        if (payload != null) {
            pending = payload;
        }
    }

    @PluginMethod
    public void getPendingShare(PluginCall call) {
        if (pending == null && !coldChecked) {
            coldChecked = true;
            if (getActivity() != null) {
                pending = extract(getActivity().getIntent());
            }
        }
        JSObject result = pending;
        pending = null;
        call.resolve(result != null ? result : new JSObject());
    }

    private JSObject extract(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) {
            return null;
        }
        try {
            @SuppressWarnings("deprecation")
            Uri stream = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (stream != null) {
                String mime = getContext().getContentResolver().getType(stream);
                if (mime == null) {
                    mime = intent.getType();
                }
                if (mime == null) {
                    mime = "application/octet-stream";
                }
                byte[] bytes = readCapped(stream);
                if (bytes == null) {
                    JSObject tooBig = new JSObject();
                    tooBig.put("kind", "toolarge");
                    return tooBig;
                }
                JSObject obj = new JSObject();
                obj.put("kind", mime.startsWith("video/") ? "video" : "image");
                obj.put("mime", mime);
                obj.put("base64", Base64.encodeToString(bytes, Base64.NO_WRAP));
                return obj;
            }
            String text = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (text != null && !text.trim().isEmpty()) {
                JSObject obj = new JSObject();
                obj.put("kind", "text");
                obj.put("text", text.trim());
                return obj;
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private byte[] readCapped(Uri uri) throws Exception {
        InputStream in = getContext().getContentResolver().openInputStream(uri);
        if (in == null) {
            return null;
        }
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[64 * 1024];
            int total = 0;
            int n;
            while ((n = in.read(buf)) != -1) {
                total += n;
                if (total > MAX_BYTES) {
                    return null;
                }
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        } finally {
            in.close();
        }
    }
}
