package id.go.ekahardi.surat;

import android.webkit.WebView;

import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "EkaAndroidBridge")
public final class NativeBridgePlugin extends Plugin {
    @Override
    public void load() {
        WebView webView = bridge.getWebView();
        MainActivity activity = (MainActivity) bridge.getActivity();
        webView.addJavascriptInterface(activity.createJavascriptBridge(webView), "EkaAndroid");
    }
}
