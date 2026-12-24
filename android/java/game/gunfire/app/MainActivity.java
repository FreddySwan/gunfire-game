package game.gunfire.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.IOException;
import java.io.InputStream;

/** Shows the game full screen. The page runs under the server's address, so rooms, accounts and invite links work as on the site. */
public final class MainActivity extends Activity {
  /** Does what the visible screen's own back button does. Answers 0 in the main menu. The page can take over with window.gunfireBack, which needs no new APK. */
  private static final String BACK = "(function(){if(window.gunfireBack)return gunfireBack()?1:0;var g=function(i){return document.getElementById(i)},s=function(i){var e=g(i);return !!e&&!e.hidden},"
      + "p=[['levelup','lvgo'],['cls','clsx'],['pause','resume'],['detail','detail'],['wardrobe','dressx'],['account','accx'],['inventory','invx'],['shop','shopx'],['profile','profx'],['arsenal','armsx'],['help','helpx'],['board','quit'],['lobby','leave'],['hud','b-menu']];"
      + "for(var i=0;i<p.length;i++)if(s(p[i][0])&&g(p[i][1])){g(p[i][1]).click();return 1}"
      + "if(s('casev')){var b=g('casebtns').lastElementChild;if(b)b.click();return 1}return 0})()";

  /** After this long in the background the app looks for a new version of the game. */
  private static final long AWAY = 10 * 60 * 1000;

  private long left, gone;
  private WebView web; private GameFiles files; private String origin, host;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    host = getString(R.string.server_host); origin = "https://" + host;
    files = new GameFiles(origin, new GameFiles.Bundle() { @Override public InputStream open(String path) throws IOException { return getAssets().open(path); } }, getFilesDir(), version());
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    setVolumeControlStream(AudioManager.STREAM_MUSIC);
    useCutout();
    if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
    open();
  }

  /** Puts a fresh page on the screen. */
  private void open() {
    web = new WebView(this); web.setBackgroundColor(Color.rgb(32, 37, 26)); web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    web.setVerticalScrollBarEnabled(false); web.setHorizontalScrollBarEnabled(false); web.setHapticFeedbackEnabled(false);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false);
    s.setUseWideViewPort(true); s.setLoadWithOverviewMode(true); s.setSupportZoom(false); s.setTextZoom(100);
    s.setAllowFileAccess(false); s.setAllowContentAccess(false);
    web.addJavascriptInterface(new Bridge(), "GunfireApp");
    web.setWebViewClient(new Client());
    setContentView(web, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    immerse(); web.loadUrl(origin + "/");
  }

  /** Android 9 and later: draw beside the camera hole too. The page keeps its buttons clear of it. */
  private void useCutout() {
    if (Build.VERSION.SDK_INT < 28) return;
    try {
      WindowManager.LayoutParams p = getWindow().getAttributes();
      WindowManager.LayoutParams.class.getField("layoutInDisplayCutoutMode").setInt(p, 1); // SHORT_EDGES
      getWindow().setAttributes(p);
    } catch (ReflectiveOperationException e) { /* the game is a little narrower then */ }
  }

  private void immerse() {
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
  }

  @Override public void onWindowFocusChanged(boolean focused) { super.onWindowFocusChanged(focused); if (focused) immerse(); }
  @Override protected void onPause() { left = SystemClock.elapsedRealtime(); web.onPause(); super.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); if (left > 0 && SystemClock.elapsedRealtime() - left > AWAY) refresh(); }

  private String version() {
    try { return String.valueOf(getPackageManager().getPackageInfo(getPackageName(), 0).versionCode); } catch (PackageManager.NameNotFoundException e) { return "0"; }
  }

  /** Android keeps the app open for days. Loads a newer version of the game, but only while the player is in the main menu. */
  private void refresh() {
    new Thread(new Runnable() { @Override public void run() {
      if (!files.outdated()) return;
      runOnUiThread(new Runnable() { @Override public void run() {
        if (isDestroyed()) return;
        web.evaluateJavascript("document.getElementById('menu').hidden?0:1", new ValueCallback<String>() { @Override public void onReceiveValue(String menu) {
          if ("1".equals(menu)) { files.localOnly = false; web.loadUrl(origin + "/"); }
        } });
      } });
    } }).start();
  }
  @Override protected void onDestroy() { ((ViewGroup) web.getParent()).removeView(web); web.destroy(); super.onDestroy(); }

  @Override public void onBackPressed() {
    web.evaluateJavascript(BACK, new ValueCallback<String>() { @Override public void onReceiveValue(String done) { if (!"1".equals(done)) moveTaskToBack(true); } });
  }

  private final class Bridge {
    @JavascriptInterface public void share(final String text) {
      runOnUiThread(new Runnable() { @Override public void run() {
        startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null));
      } });
    }
  }

  private final class Client extends WebViewClient {
    /**
     * Android ended the part of the WebView that draws, usually because memory ran out. Without this the whole app would close.
     * The page starts again and notices by itself that a match broke off. Twice within half a minute is a sign that it will not work.
     * Android 8 added this method. The build knows older classes only, so there is no Override, and android/stubs holds the missing type.
     */
    public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
      if (v != web || isDestroyed()) return true;
      ((ViewGroup) v.getParent()).removeView(v); v.destroy();
      long now = SystemClock.elapsedRealtime(); boolean again = gone > 0 && now - gone < 30000; gone = now;
      open(); if (again) finish(); return true;
    }

    private boolean ours(WebResourceRequest r) { return "https".equals(r.getUrl().getScheme()) && host.equals(r.getUrl().getHost()); }

    @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
      String path = r.getUrl().getPath();
      if (!ours(r) || path == null || !"GET".equals(r.getMethod())) return null;
      GameFiles.Answer a = files.answer(path.isEmpty() ? "/" : path);
      return a == null ? null : new WebResourceResponse(a.type, a.type.startsWith("text/") ? "utf-8" : null, a.body);
    }

    @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
      // The connection broke while the server's version was loading: start again with what is on the phone.
      String path = r.getUrl().getPath();
      if (ours(r) && path != null && (r.isForMainFrame() || path.endsWith(".js") || path.endsWith(".css")) && !files.localOnly) { files.localOnly = true; v.loadUrl(origin + "/"); }
    }

    @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
      if (url.startsWith(origin + "/")) return false;
      try { startActivity(new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url))); } catch (ActivityNotFoundException e) { /* nothing can open it */ }
      return true;
    }
  }
}
