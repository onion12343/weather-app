package com.weather.utility;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ShareBridgePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
