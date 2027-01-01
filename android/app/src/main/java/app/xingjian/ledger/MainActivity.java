package app.xingjian.ledger;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;

/** 把打包在安装包里的网页显示出来，并补上浏览器没有的几样：保存文件、分享图片、系统通知、返回键。 */
public class MainActivity extends Activity {
    // 账单数据库按这个地址存放，改动会让旧账单失联
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/";
    private static final int SAVE = 1, OPEN = 2;
    private static final Map<String, String> TYPES = Map.of("html", "text/html", "js", "text/javascript", "css",
            "text/css", "svg", "image/svg+xml", "webp", "image/webp", "avif", "image/avif", "png", "image/png",
            "webmanifest", "application/manifest+json");
    static boolean visible;

    private FrameLayout frame;
    private WebView web;
    private String pending;
    private ValueCallback<Uri[]> chooser;
    private volatile int top, bottom;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        frame = new FrameLayout(this);
        setContentView(frame);
        color(Reminder.store(this).getInt("bar", getColor(R.color.night)), Reminder.store(this).getBoolean("light", false));
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            getWindow().setStatusBarColor(Color.TRANSPARENT);
            getWindow().setNavigationBarColor(Color.TRANSPARENT);
            getWindow().setNavigationBarContrastEnforced(false);
            frame.setOnApplyWindowInsetsListener((v, all) -> {
                Insets bars = all.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                int keys = all.getInsets(WindowInsets.Type.ime()).bottom;
                v.setPadding(bars.left, 0, bars.right, keys);
                float scale = getResources().getDisplayMetrics().density;
                top = Math.round(bars.top / scale);
                bottom = keys > 0 ? 0 : Math.round(bars.bottom / scale);
                run("window.xjInsets&&xjInsets(" + top + "," + bottom + ")");
                return WindowInsets.CONSUMED;
            });
        }
        if (Build.VERSION.SDK_INT >= 33)
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        open();
        PackageInfo engine = WebView.getCurrentWebViewPackage();
        if (engine != null && engine.versionName.matches("\\d+\\..*") && Integer.parseInt(engine.versionName.split("\\.")[0]) < 111)
            Toast.makeText(this, "手机的 WebView 版本较旧，画面可能不完整。请在应用商店更新「Android System WebView」。", Toast.LENGTH_LONG).show();
    }

    private void open() {
        // 只有调试版能用电脑查看页面
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings set = web.getSettings();
        set.setJavaScriptEnabled(true);
        set.setDomStorageEnabled(true);
        set.setAllowFileAccess(false);
        set.setAllowContentAccess(false);
        // 跟随系统字号，但不超过版面能承受的大小
        set.setTextZoom(Math.round(Math.min(getResources().getConfiguration().fontScale, 1.15f) * 100));
        web.addJavascriptInterface(new Shell(), "XingjianApp");
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Dialogs());
        frame.addView(web);
        web.loadUrl(HOME);
    }

    private final Runnable paymentsChanged = () -> runOnUiThread(() -> {
        if (!isDestroyed()) run("window.dispatchEvent(new Event('xj-payments'))");
    });

    private void run(String script) {
        if (web != null) web.evaluateJavascript(script, null);
    }

    private void color(int bar, boolean light) {
        frame.setBackgroundColor(bar);
        if (Build.VERSION.SDK_INT < 30) {
            Window w = getWindow();
            // 浅色主题要配深色的状态栏文字；导航条文字从 Android 8 起可以变深
            w.setStatusBarColor(bar);
            w.setNavigationBarColor(bar);
            w.getDecorView().setSystemUiVisibility(
                    light ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0);
            return;
        }
        int dark = android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
        getWindow().getInsetsController().setSystemBarsAppearance(light ? dark : 0, dark);
    }

    private void back() {
        web.evaluateJavascript("!!(window.xjBack&&xjBack())", handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }

    @Override
    public void onBackPressed() {
        back();
    }

    @Override
    public void onConfigurationChanged(Configuration now) {
        super.onConfigurationChanged(now);
        web.getSettings().setTextZoom(Math.round(Math.min(now.fontScale, 1.15f) * 100));
    }

    @Override
    protected void onStart() {
        super.onStart();
        visible = true;
        PaymentListener.onChange = paymentsChanged;
        paymentsChanged.run();
        getSystemService(NotificationManager.class).cancel(1);
    }

    @Override
    protected void onStop() {
        super.onStop();
        visible = false;
        if (PaymentListener.onChange == paymentsChanged) PaymentListener.onChange = null;
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        Uri file = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == OPEN && chooser != null) {
            chooser.onReceiveValue(file == null ? null : new Uri[] {file});
            chooser = null;
        }
        if (request == SAVE) {
            boolean ok = false;
            if (file != null && pending != null)
                // wt：覆盖已有文件时先清空，避免旧内容残留在末尾
                try (OutputStream out = getContentResolver().openOutputStream(file, "wt")) {
                    out.write(bytes(pending));
                    ok = true;
                } catch (IOException | RuntimeException e) {
                    Toast.makeText(this, "没有保存成功，请换个位置再试", Toast.LENGTH_LONG).show();
                }
            pending = null;
            if (ok) Toast.makeText(this, "已保存", Toast.LENGTH_SHORT).show();
            run("window.xjSaved&&xjSaved(" + ok + ")");
        }
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] names, int[] results) {
        if (!getSystemService(NotificationManager.class).areNotificationsEnabled())
            Toast.makeText(this, "没有通知权限，只能在打开应用时提醒。可在系统设置里开启。", Toast.LENGTH_LONG).show();
    }

    /** 图片以 data: 网址传过来，其余是文本。 */
    private static byte[] bytes(String content) {
        return content.startsWith("data:image/")
                ? Base64.decode(content.substring(content.indexOf(',') + 1), Base64.DEFAULT)
                : content.getBytes(StandardCharsets.UTF_8);
    }

    /** 供网页调用，方法都在后台线程执行。 */
    private class Shell {
        @JavascriptInterface
        public String paymentStatus() {
            return PaymentListener.status(MainActivity.this);
        }

        @JavascriptInterface
        public boolean configurePayments(boolean enabled, String sources) {
            return PaymentListener.configure(MainActivity.this, enabled, sources);
        }

        @JavascriptInterface
        public void paymentAccess() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 30) {
                    try {
                        ComponentName name = new ComponentName(MainActivity.this, PaymentListener.class);
                        startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
                                .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, name.flattenToString()));
                        return;
                    } catch (ActivityNotFoundException | SecurityException ignored) {}
                }
                try {
                    startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
                } catch (ActivityNotFoundException | SecurityException ignored) {
                    Toast.makeText(MainActivity.this, "请在系统设置里搜索「通知使用权」", Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public String payments() {
            try {
                return PaymentJournal.get(MainActivity.this).batch();
            } catch (org.json.JSONException | RuntimeException e) {
                return null;
            }
        }

        @JavascriptInterface
        public boolean acknowledgePayments(long seq) {
            try {
                PaymentJournal.get(MainActivity.this).acknowledge(seq);
                return true;
            } catch (RuntimeException e) {
                return false;
            }
        }

        @JavascriptInterface
        public void save(String name, String type, String content) {
            runOnUiThread(() -> {
                pending = content;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                            .setType(type).putExtra(Intent.EXTRA_TITLE, name), SAVE);
                } catch (ActivityNotFoundException e) {
                    pending = null;
                    Toast.makeText(MainActivity.this, "手机上没有可用的文件管理器", Toast.LENGTH_LONG).show();
                    run("window.xjSaved&&xjSaved(false)");
                }
            });
        }

        /** 图片写进应用自己的缓存，只把这一张的读取权交给用户选中的应用。 */
        @JavascriptInterface
        public void share(String name, String type, String content) {
            try (OutputStream out = new FileOutputStream(Shared.fresh(MainActivity.this, name))) {
                out.write(bytes(content));
            } catch (IOException | RuntimeException e) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "没有分享成功，可以先保存再发", Toast.LENGTH_LONG).show());
                return;
            }
            Uri file = Shared.link(MainActivity.this, name);
            Intent send = new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, file)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(null, file));
            runOnUiThread(() -> startActivity(Intent.createChooser(send, null)));
        }

        @JavascriptInterface
        public void remind(double at, String time) {
            if (time.matches("([01]\\d|2[0-3]):[0-5]\\d")) Reminder.plan(MainActivity.this, (long) at, time);
        }

        @JavascriptInterface
        public void askNotify() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 0);
                else onRequestPermissionsResult(0, null, null);
            });
        }

        @JavascriptInterface
        public void paint(String color, boolean light) {
            int bar = Color.parseColor(color);
            Reminder.store(MainActivity.this).edit().putInt("bar", bar).putBoolean("light", light).apply();
            runOnUiThread(() -> color(bar, light));
        }

        @JavascriptInterface
        public String insets() {
            return top + "," + bottom;
        }
    }

    private class Pages extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath();
            if (HOST.equals(url.getHost()) && path != null)
                try {
                    if (path.equals("/")) path = "/index.html";
                    String type = TYPES.get(path.substring(path.lastIndexOf('.') + 1));
                    if (type != null) return new WebResourceResponse(type, "utf-8", getAssets().open("www" + path));
                } catch (IOException e) {
                    // 走到下面返回 404
                }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
            return !HOST.equals(request.getUrl().getHost());
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
            // 系统内存不足时可能回收页面进程。账单已在数据库里，重新打开即可
            frame.removeView(web);
            web.destroy();
            open();
            return true;
        }
    }

    private class Dialogs extends WebChromeClient {
        @Override
        public boolean onJsAlert(WebView v, String url, String message, JsResult result) {
            new AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("知道了", null)
                    .setOnDismissListener(d -> result.confirm()).show();
            return true;
        }

        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams params) {
            if (chooser != null) chooser.onReceiveValue(null);
            chooser = done;
            // 不少文件管理器认不出 json，这里放开类型，内容由网页校验
            startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), OPEN);
            return true;
        }
    }
}
