package com.weather.utility;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.List;

// Forces Android into call-audio mode (MODE_IN_COMMUNICATION + Bluetooth SCO)
// while a call is active so the earbuds' microphone is used by the WebView's
// WebRTC audio capture. Without this, many Bluetooth headsets play audio back
// (A2DP) but their mic is never routed into getUserMedia inside a WebView,
// so the other side hears silence on voice calls.
@CapacitorPlugin(name = "CallAudio")
public class CallAudioPlugin extends Plugin {
    private AudioFocusRequest focusRequest;
    private BroadcastReceiver scoReceiver;
    private Runnable scoTimeout;
    private PluginCall pendingScoCall;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private AudioManager audioManager() {
        Context ctx = getContext();
        if (ctx == null) return null;
        Object svc = ctx.getSystemService(Context.AUDIO_SERVICE);
        return svc instanceof AudioManager ? (AudioManager) svc : null;
    }

    @PluginMethod
    public void setCallAudioMode(PluginCall call) {
        AudioManager am = audioManager();
        if (am == null) { call.resolve(btObject(false)); return; }
        Boolean enabled = call.getBoolean("enabled");
        if (enabled != null && enabled) {
            enableCallAudio(call, am);
        } else {
            disableCallAudio(am);
            call.resolve(btObject(false));
        }
    }

    private void enableCallAudio(PluginCall call, AudioManager am) {
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build();
                focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                    .setAudioAttributes(attrs)
                    .setAcceptsDelayedFocusGain(true)
                    .build();
                am.requestAudioFocus(focusRequest);
            }
        } catch (Exception ignored) {
        }
        try { am.setMode(AudioManager.MODE_IN_COMMUNICATION); } catch (Exception ignored) {
        }
        boolean scoWanted = applyBluetoothSco(am);
        if (!scoWanted) { call.resolve(btObject(false)); return; }
        pendingScoCall = call;
        unregisterScoReceiver();
        scoReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                int state = intent.getIntExtra(AudioManager.EXTRA_SCO_AUDIO_STATE, -1);
                if (state == 2) { // AudioManager.SCO_AUDIO_STATE_ON (constant removed from newer SDKs)
                    AudioManager mgr = audioManager();
                    if (mgr != null) applyBluetoothSco(mgr);
                    finishScoWait();
                }
            }
        };
        try {
            Context ctx = getContext();
            if (ctx == null) { finishScoWait(); return; }
            ctx.registerReceiver(scoReceiver, new IntentFilter(AudioManager.ACTION_SCO_AUDIO_STATE_CHANGED));
        } catch (Exception ignored) {
            finishScoWait();
            return;
        }
        scoTimeout = this::finishScoWait;
        mainHandler.postDelayed(scoTimeout, 1800);
    }

    // Returns true when a Bluetooth SCO device is present and was requested.
    private boolean applyBluetoothSco(AudioManager am) {
        boolean wanted = false;
        try {
            if (am.isBluetoothScoAvailableOffCall()) {
                am.startBluetoothSco();
                am.setBluetoothScoOn(true);
                wanted = true;
            }
        } catch (Exception ignored) {
        }
        if (Build.VERSION.SDK_INT >= 31) {
            try {
                List<AudioDeviceInfo> devices = am.getAvailableCommunicationDevices();
                if (devices != null) {
                    for (AudioDeviceInfo d : devices) {
                        if (d.getType() == AudioDeviceInfo.TYPE_BLUETOOTH_SCO) {
                            am.setCommunicationDevice(d);
                            wanted = true;
                            break;
                        }
                    }
                }
            } catch (Exception ignored) {
            }
        }
        return wanted;
    }

    private JSObject btObject(boolean on) {
        JSObject o = new JSObject();
        o.put("bluetooth", on);
        return o;
    }

    private void finishScoWait() {
        unregisterScoReceiver();
        if (scoTimeout != null) {
            mainHandler.removeCallbacks(scoTimeout);
            scoTimeout = null;
        }
        if (pendingScoCall != null) {
            PluginCall c = pendingScoCall;
            pendingScoCall = null;
            c.resolve(btObject(true));
        }
    }

    private void unregisterScoReceiver() {
        if (scoReceiver != null) {
            try {
                Context ctx = getContext();
                if (ctx != null) ctx.unregisterReceiver(scoReceiver);
            } catch (Exception ignored) {
            }
            scoReceiver = null;
        }
    }

    private void disableCallAudio(AudioManager am) {
        if (scoTimeout != null) {
            mainHandler.removeCallbacks(scoTimeout);
            scoTimeout = null;
        }
        unregisterScoReceiver();
        if (pendingScoCall != null) {
            PluginCall c = pendingScoCall;
            pendingScoCall = null;
            c.resolve(btObject(false));
        }
        if (Build.VERSION.SDK_INT >= 31) {
            try { am.clearCommunicationDevice(); } catch (Exception ignored) {
            }
        }
        try { am.setBluetoothScoOn(false); } catch (Exception ignored) {
        }
        try { am.stopBluetoothSco(); } catch (Exception ignored) {
        }
        try { am.setMode(AudioManager.MODE_NORMAL); } catch (Exception ignored) {
        }
        try {
            if (focusRequest != null) {
                am.abandonAudioFocusRequest(focusRequest);
                focusRequest = null;
            }
        } catch (Exception ignored) {
        }
    }
}
