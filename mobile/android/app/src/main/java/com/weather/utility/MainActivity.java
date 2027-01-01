package com.weather.utility;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import androidx.core.content.pm.ShortcutInfoCompat;
import androidx.core.content.pm.ShortcutManagerCompat;
import androidx.core.graphics.drawable.IconCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ShareBridgePlugin.class);
        registerPlugin(MediaGalleryPlugin.class);
        registerPlugin(CallAudioPlugin.class);
        registerPlugin(MediaSavePlugin.class);
        super.onCreate(savedInstanceState);
        publishShareTargets();
    }

    // Makes "Weather" show up directly in other apps' share sheets
    // (e.g. Instagram) as a one-tap Direct Share target.
    private void publishShareTargets() {
        try {
            if (Build.VERSION.SDK_INT < 25) return;
            List<ShortcutInfoCompat> existing = ShortcutManagerCompat.getDynamicShortcuts(this);
            for (ShortcutInfoCompat s : existing) {
                if (s.getId().startsWith("weather_")) return;
            }
            List<ShortcutInfoCompat> targets = new ArrayList<>();
            targets.add(shareTarget("weather_video", "com.weather.utility.category.VIDEO_SHARE_TARGET"));
            targets.add(shareTarget("weather_image", "com.weather.utility.category.IMAGE_SHARE_TARGET"));
            targets.add(shareTarget("weather_text", "com.weather.utility.category.TEXT_SHARE_TARGET"));
            ShortcutManagerCompat.addDynamicShortcuts(this, targets);
        } catch (Exception ignored) {
        }
    }

    private ShortcutInfoCompat shareTarget(String id, String category) {
        Intent intent = new Intent(Intent.ACTION_MAIN);
        intent.setClass(this, MainActivity.class);
        return new ShortcutInfoCompat.Builder(this, id)
            .setShortLabel("Weather")
            .setLongLabel("Weather")
            .setIcon(IconCompat.createWithResource(this, R.mipmap.ic_launcher))
            .setIntent(intent)
            .setLongLived(true)
            .setCategories(new HashSet<>(Arrays.asList(category)))
            .build();
    }
}
