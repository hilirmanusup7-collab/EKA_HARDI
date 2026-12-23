package id.go.ekahardi.surat;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Message;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.util.Base64;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;

import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;

import java.io.OutputStream;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class MainActivity extends BridgeActivity {
    private ActivityResultLauncher<String> createDocumentLauncher;
    private byte[] pendingBackup;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeBridgePlugin.class);
        super.onCreate(savedInstanceState);
        createDocumentLauncher = registerForActivityResult(
            new ActivityResultContracts.CreateDocument("application/json"),
            this::writeBackup
        );
    }

    @Override
    protected void load() {
        super.load();
        Bridge currentBridge = getBridge();
        if (currentBridge == null) return;

        WebView webView = currentBridge.getWebView();
        webView.getSettings().setJavaScriptCanOpenWindowsAutomatically(true);
        webView.getSettings().setSupportMultipleWindows(true);
        webView.setWebChromeClient(new EkaWebChromeClient(currentBridge));
    }

    public EkaAndroidJavascriptBridge createJavascriptBridge(WebView webView) {
        return new EkaAndroidJavascriptBridge(this, webView);
    }

    void printPdf(WebView webView, String requestedTitle) {
        runOnUiThread(() -> {
            if (webView == null || isFinishing()) return;
            String title = safePrintTitle(requestedTitle);
            try {
                PrintAttributes.MediaSize mediaSize = printMediaSize(title);
                PrintAttributes attributes = new PrintAttributes.Builder()
                    .setMediaSize(mediaSize)
                    .setResolution(new PrintAttributes.Resolution("eka-hardi", "EKA HARDI", 300, 300))
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                    .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                    .build();
                PrintManager printManager = (PrintManager) getSystemService(PRINT_SERVICE);
                printManager.print(title, webView.createPrintDocumentAdapter(title), attributes);
            } catch (RuntimeException error) {
                Toast.makeText(this, "PDF tidak dapat dibuka untuk dicetak.", Toast.LENGTH_LONG).show();
            }
        });
    }

    void saveBackup(String filename, String mimeType, String base64Data) {
        if (!"application/json".equalsIgnoreCase(mimeType)) {
            runOnUiThread(() -> Toast.makeText(this, "Format backup tidak didukung.", Toast.LENGTH_LONG).show());
            return;
        }
        final byte[] data;
        try {
            data = Base64.decode(base64Data, Base64.DEFAULT);
        } catch (IllegalArgumentException error) {
            runOnUiThread(() -> Toast.makeText(this, "Data backup tidak valid.", Toast.LENGTH_LONG).show());
            return;
        }
        runOnUiThread(() -> {
            if (pendingBackup != null) {
                Toast.makeText(this, "Selesaikan penyimpanan backup sebelumnya terlebih dahulu.", Toast.LENGTH_LONG).show();
                return;
            }
            pendingBackup = data;
            String safeName = filename == null ? "eka-hardi-backup.json" : filename.replaceAll("[^A-Za-z0-9._-]", "_");
            if (!safeName.toLowerCase(Locale.ROOT).endsWith(".json")) safeName += ".json";
            createDocumentLauncher.launch(safeName);
        });
    }

    private void writeBackup(Uri uri) {
        byte[] data = pendingBackup;
        pendingBackup = null;
        if (uri == null || data == null) return;
        try (OutputStream output = getContentResolver().openOutputStream(uri)) {
            if (output == null) throw new IllegalStateException("Output backup tidak tersedia.");
            output.write(data);
            Toast.makeText(this, "Backup berhasil disimpan.", Toast.LENGTH_LONG).show();
        } catch (Exception error) {
            Toast.makeText(this, "Backup gagal disimpan.", Toast.LENGTH_LONG).show();
        }
    }

    private PrintAttributes.MediaSize printMediaSize(String title) {
        Matcher dimensions = Pattern.compile("_(\\d+)x(\\d+)mm$").matcher(title);
        if (!dimensions.find()) return PrintAttributes.MediaSize.ISO_A4;
        int widthMm = Integer.parseInt(dimensions.group(1));
        int heightMm = Integer.parseInt(dimensions.group(2));
        int widthMils = Math.round(widthMm * 1000f / 25.4f);
        int heightMils = Math.round(heightMm * 1000f / 25.4f);
        return new PrintAttributes.MediaSize(
            "eka-hardi-" + widthMm + "x" + heightMm,
            widthMm + " × " + heightMm + " mm",
            widthMils,
            heightMils
        );
    }

    private String safePrintTitle(String title) {
        if (title == null || title.trim().isEmpty()) return "EKA_HARDI";
        return title.replaceAll("[^A-Za-z0-9._-]", "_");
    }

    private final class EkaWebChromeClient extends BridgeWebChromeClient {
        EkaWebChromeClient(Bridge bridge) {
            super(bridge);
        }

        @Override
        public void onProgressChanged(WebView view, int newProgress) {
            super.onProgressChanged(view, newProgress);
            if (view == getBridge().getWebView() && newProgress == 100) {
                view.evaluateJavascript(
                    "(function(){if(window.__ekaAndroidBridgeLoaded)return;" +
                    "window.__ekaAndroidBridgeLoaded=true;" +
                    "var script=document.createElement('script');" +
                    "script.src=new URL('android-bridge.js',location.href).href;" +
                    "script.onerror=function(){window.__ekaAndroidBridgeLoaded=false;" +
                    "console.error('Android bridge gagal dimuat');};" +
                    "document.head.appendChild(script);})();",
                    null
                );
            }
        }

        @Override
        public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
            if (!isUserGesture) return false;

            WebView popup = new WebView(MainActivity.this);
            popup.setBackgroundColor(android.graphics.Color.WHITE);
            popup.getSettings().setJavaScriptEnabled(true);
            popup.getSettings().setDomStorageEnabled(true);
            popup.getSettings().setJavaScriptCanOpenWindowsAutomatically(true);
            popup.getSettings().setSupportMultipleWindows(true);
            popup.addJavascriptInterface(createJavascriptBridge(popup), "EkaAndroid");
            popup.setWebViewClient(new WebViewClient() {
                @Override
                public boolean shouldOverrideUrlLoading(WebView target, WebResourceRequest request) {
                    Uri uri = request.getUrl();
                    String scheme = uri.getScheme();
                    if ("about".equals(scheme) || "data".equals(scheme) || "blob".equals(scheme)) return false;
                    if ("https".equals(scheme) && "localhost".equals(uri.getHost())) return false;
                    if ("http".equals(scheme) || "https".equals(scheme)) {
                        try {
                            startActivity(new Intent(Intent.ACTION_VIEW, uri));
                        } catch (Exception error) {
                            Toast.makeText(MainActivity.this, "Tautan tidak dapat dibuka.", Toast.LENGTH_LONG).show();
                        }
                        return true;
                    }
                    return true;
                }
            });
            popup.setWebChromeClient(new EkaWebChromeClient(getBridge()));

            ViewGroup content = findViewById(android.R.id.content);
            content.addView(popup, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            ));

            WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
            transport.setWebView(popup);
            resultMsg.sendToTarget();
            return true;
        }

        @Override
        public void onCloseWindow(WebView window) {
            if (window != null && window != getBridge().getWebView()) {
                ViewGroup parent = (ViewGroup) window.getParent();
                if (parent != null) parent.removeView(window);
                window.destroy();
            }
        }
    }
}
