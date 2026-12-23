package id.go.ekahardi.surat;

import android.webkit.JavascriptInterface;
import android.webkit.WebView;

public final class EkaAndroidJavascriptBridge {
    private final MainActivity activity;
    private final WebView webView;

    EkaAndroidJavascriptBridge(MainActivity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
    }

    @JavascriptInterface
    public void printPdf(String title) {
        activity.printPdf(webView, title);
    }

    @JavascriptInterface
    public void saveBackup(String filename, String mimeType, String base64Data) {
        activity.saveBackup(filename, mimeType, base64Data);
    }
}
