package com.fotossalve.app;

import android.os.Bundle;
import android.webkit.WebSettings;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    @Override
    public void onStart() {
        super.onStart();
        applyMixedContent();
    }

    @Override
    public void onResume() {
        super.onResume();
        applyMixedContent();
    }

    private void applyMixedContent() {
        try {
            WebSettings settings = getBridge().getWebView().getSettings();
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
            settings.setDomStorageEnabled(true);
        } catch (Exception ignored) {
            // keep default behavior if bridge/webview is unavailable
        }
    }
}
