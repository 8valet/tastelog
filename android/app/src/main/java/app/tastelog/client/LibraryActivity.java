package app.tastelog.client;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

/** A single trusted server per installation. Incoming intents cannot set the server. */
public final class LibraryActivity extends Activity {
    private static final int BACKGROUND = Color.rgb(7,8,9);
    private static final int WHITE = Color.rgb(242,242,242);
    private static final int MUTED = Color.rgb(175,179,183);
    private static final int SELECT_FILE = 12, SAVE_FILE = 13;
    private static final String LAN = "android.permission.ACCESS_LOCAL_NETWORK";
    private String site;
    private String sharedLink;
    private String pendingExport;
    private WebView web;
    private ValueCallback<Uri[]> fileSelection;
    private boolean atSetup;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::navigateBack);
        }
        site = Links.origin(getPreferences(MODE_PRIVATE).getString("site", null));
        receive(getIntent());
        if (!scriptsAllowed()) setup(false);
        else {
            openLibrary();
            review();
        }
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        receive(intent);
        if (!atSetup) review();
    }

    private void receive(Intent intent) {
        setIntent(new Intent());
        if (!Intent.ACTION_SEND.equals(intent.getAction()) || !"text/plain".equals(intent.getType())) return;
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        if (Links.catalog(text)) sharedLink = text;
        else message("Share one direct TMDB, MyAnimeList, Open Library or MusicBrainz link.");
    }

    private void review() {
        if (sharedLink == null || web == null) return;
        String link = sharedLink;
        sharedLink = null;
        new AlertDialog.Builder(this)
            .setTitle("Review in Quick Add?")
            .setMessage(link + "\n\nOpen this link in " + site + "? Finish any unsaved edits first.")
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Review", (dialog, which) ->
                web.loadUrl(site + "/admin/library?quickAdd=" + Uri.encode(link)))
            .show();
    }

    private void message(String text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }

    private TextView label(LinearLayout box, String text, int size, int color) {
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextColor(color);
        t.setTextSize(size);
        t.setLineSpacing(0, 1.12f);
        t.setPadding(0,0,0,dp(12));
        box.addView(t);
        return t;
    }

    private GradientDrawable surface(int color, int stroke) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(11));
        if (stroke != 0) g.setStroke(dp(1),stroke);
        return g;
    }

    private Button action(LinearLayout box, String text, boolean primary) {
        Button button = new Button(this);
        button.setText(text);
        button.setTextColor(primary ? BACKGROUND : WHITE);
        button.setAllCaps(false);
        button.setTextSize(16);
        button.setMinHeight(dp(52));
        button.setBackground(surface(primary ? WHITE : BACKGROUND,0));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1,-2);
        params.topMargin = dp(14);
        box.addView(button,params);
        return button;
    }

    private void showScreen(View screen) {
        if (Build.VERSION.SDK_INT >= 30) {
            screen.setOnApplyWindowInsetsListener((view,insets) -> {
                android.graphics.Insets bars = insets.getInsets(android.view.WindowInsets.Type.systemBars()
                        | android.view.WindowInsets.Type.displayCutout() | android.view.WindowInsets.Type.ime());
                view.setPadding(bars.left,bars.top,bars.right,bars.bottom);
                return android.view.WindowInsets.CONSUMED;
            });
        }
        setContentView(screen);
    }

    private void setup(boolean disconnected) {
        atSetup = true;
        ScrollView frame = new ScrollView(this);
        frame.setBackgroundColor(BACKGROUND);
        frame.setFillViewport(true);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_VERTICAL);
        box.setPadding(dp(28),dp(32),dp(28),dp(32));
        frame.addView(box,new FrameLayout.LayoutParams(-1,-2));
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.logo);
        logo.setBackground(surface(BACKGROUND,Color.DKGRAY));
        logo.setClipToOutline(true);
        box.addView(logo,dp(54),dp(54));
        TextView title = label(box, "TasteLog", 35, WHITE);
        title.setPadding(0,dp(28),0,dp(8));
        title.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        title.setLetterSpacing(-0.04f);
        label(box, disconnected ? "Can’t reach your library. Check your connection and server address."
                : "Connect to your own TasteLog server. Use an HTTPS address you trust.", 16, MUTED);
        TextView caption = label(box, "Library address", 14, WHITE);
        caption.setPadding(0,dp(18),0,dp(8));
        EditText address = new EditText(this);
        address.setId(View.generateViewId());
        caption.setLabelFor(address.getId());
        address.setSingleLine();
        address.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        address.setImeOptions(EditorInfo.IME_ACTION_GO);
        address.setTextSize(16);
        address.setTextColor(WHITE);
        address.setHintTextColor(MUTED);
        address.setHint("https://shelf.example");
        address.setBackground(surface(Color.rgb(20,21,23), Color.GRAY));
        address.setPadding(dp(15),dp(16),dp(15),dp(16));
        if (site != null) address.setText(site);
        box.addView(address,-1,-2);
        if (sharedLink != null) label(box,"One shared link is waiting for your review.",14,MUTED);
        Button open = action(box, disconnected ? "Try again" : "Open library", true);
        open.setOnClickListener(v -> {
            String target = Links.origin(address.getText().toString().trim());
            if (target == null) {
                address.setError("Enter only an HTTPS server address, without a path or login.");
                return;
            }
            if (site != null && !site.equals(target)) {
                confirmForget(target);
                return;
            }
            connect(target);
        });
        address.setOnEditorActionListener((v, id, event) -> id == EditorInfo.IME_ACTION_GO && open.performClick());
        if (site != null) action(box, "Forget this server", false).setOnClickListener(v -> confirmForget(null));
        if (disconnected && Build.VERSION.SDK_INT >= 37 &&
                checkSelfPermission(LAN) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            label(box, "Using a server on your home network? Allow local access, then try again.", 14, MUTED);
            action(box, "Allow local network", false).setOnClickListener(v -> requestPermissions(new String[]{LAN}, 14));
        }
        showScreen(frame);
    }

    private void connect(String target) {
        if (!Links.scriptsAllowed(target, getPreferences(MODE_PRIVATE).getString("scriptOrigin", null))) {
            new AlertDialog.Builder(this)
                .setTitle("Trust this TasteLog server?")
                .setMessage(target + "\n\nThis client needs JavaScript to sign in and show your library. Allow scripts only for a server you trust. Forgetting the server removes permission.")
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Trust and open", (dialog, which) -> {
                    getPreferences(MODE_PRIVATE).edit().putString("scriptOrigin", target).apply();
                    openTrustedServer(target);
                }).show();
            return;
        }
        openTrustedServer(target);
    }

    private boolean scriptsAllowed() {
        return Links.scriptsAllowed(site, getPreferences(MODE_PRIVATE).getString("scriptOrigin", null));
    }

    private void openTrustedServer(String target) {
        site = target;
        getPreferences(MODE_PRIVATE).edit().putString("site",site).apply();
        openLibrary();
        review();
    }

    private void confirmForget(String target) {
        new AlertDialog.Builder(this)
            .setTitle(target == null ? "Forget this server?" : "Change server?")
            .setMessage("This clears the session and local web data on this device. Your library stays on the server.")
            .setNegativeButton("Cancel",null)
            .setPositiveButton("Continue",(dialog,which) -> {
                getPreferences(MODE_PRIVATE).edit().clear().apply();
                site = null;
                WebView cleaner = new WebView(this);
                cleaner.getSettings().setAllowContentAccess(false);
                cleaner.getSettings().setAllowFileAccess(false);
                cleaner.clearCache(true);
                cleaner.destroy();
                WebStorage.getInstance().deleteAllData();
                CookieManager.getInstance().removeAllCookies(unused -> {
                    if (isFinishing() || isDestroyed()) return;
                    setup(false);
                    if (target != null) connect(target);
                });
            }).show();
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void openLibrary() {
        atSetup = false;
        web = new WebView(this);
        web.setBackgroundColor(BACKGROUND);
        WebSettings settings = web.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptEnabled(scriptsAllowed());
        settings.setGeolocationEnabled(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (Links.within(site,url)) return false;
                if (request.isForMainFrame() && request.hasGesture() && Links.harbor(url)) {
                    new AlertDialog.Builder(LibraryActivity.this)
                        .setTitle("Open an external app?")
                        .setMessage("Only continue if you recognize this Harbor request.\n\n" + url)
                        .setNegativeButton("Cancel",null)
                        .setPositiveButton("Continue",(dialog,which) -> {
                            try {
                                startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url))
                                    .addCategory(Intent.CATEGORY_BROWSABLE));
                            } catch (ActivityNotFoundException | SecurityException missing) {
                                message("No compatible handler found. Use Harbor on your computer.");
                            }
                        }).show();
                } else if (request.isForMainFrame()) message("Open external links in your browser.");
                return true;
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError error) {
                if (req.isForMainFrame() && error.getErrorCode()!=ERROR_UNSUPPORTED_SCHEME) failed(view);
            }

            @Override public void onReceivedHttpError(WebView view, WebResourceRequest req, WebResourceResponse res) {
                if (req.isForMainFrame() && res.getStatusCode() >= 400) failed(view);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> result, FileChooserParams params) {
                if (fileSelection != null) return false;
                fileSelection = result;
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("*/*");
                try { startActivityForResult(pick, SELECT_FILE); }
                catch (ActivityNotFoundException missing) { cancelFileSelection(); }
                return true;
            }
        });
        web.setDownloadListener((url,agent,contentDisposition,type,size) -> {
            if (!Export.accepts(site,url)) {
                message("Use the desktop library for this download.");
                return;
            }
            pendingExport = url;
            boolean csv = url.endsWith("format=csv");
            Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(csv ? "text/csv" : "application/json")
                .putExtra(Intent.EXTRA_TITLE, csv ? "TasteLog.csv" : "TasteLog.json");
            try { startActivityForResult(save,SAVE_FILE); }
            catch (ActivityNotFoundException missing) { pendingExport = null; message("No document picker available."); }
        });
        showScreen(web);
        web.loadUrl(site + "/admin/library");
    }

    private void failed(WebView view) {
        view.post(() -> {
            if (view == web && !isDestroyed()) {
                closeWeb();
                setup(true);
            }
        });
    }

    private void cancelFileSelection() {
        if (fileSelection != null) fileSelection.onReceiveValue(null);
        fileSelection = null;
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request,result,data);
        Uri file = result == RESULT_OK && data != null ? data.getData() : null;
        if (file != null && !"content".equals(file.getScheme())) file = null;
        if (request == SELECT_FILE && fileSelection != null) {
            fileSelection.onReceiveValue(file == null ? null : new Uri[]{file});
            fileSelection = null;
        }
        if (request == SAVE_FILE) {
            if (file != null && Export.accepts(site,pendingExport)) {
                Export.save(this,pendingExport,file);
            }
            pendingExport = null;
        }
    }

    private void closeWeb() {
        cancelFileSelection();
        pendingExport = null;
        if (web == null) return;
        WebView previous = web;
        web = null;
        previous.stopLoading();
        ((android.view.ViewGroup)previous.getParent()).removeView(previous);
        previous.destroy();
    }

    private void navigateBack() {
        if (web != null && web.canGoBack()) web.goBack();
        else if (web != null) {
            closeWeb();
            setup(false);
        } else finish();
    }

    // API 33+ uses the framework callback registered in onCreate.
    @SuppressLint("GestureBackNavigation")
    @Override public void onBackPressed() { navigateBack(); }
    @Override protected void onPause() {
        if (web != null) web.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }
    @Override protected void onDestroy() { closeWeb(); super.onDestroy(); }
}
