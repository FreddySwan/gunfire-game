package game.gunfire.app;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/**
 * Decides where each file of the game comes from. The page itself is taken from
 * the server when it answers quickly, so the app always speaks the same protocol
 * as the server, and from the APK otherwise. Scripts and fonts have a hash in
 * their name, so a copy in the APK under the same name is the same file.
 */
final class GameFiles {
  interface Bundle { InputStream open(String path) throws IOException; }

  static final class Answer {
    final String type; final InputStream body;
    Answer(String type, InputStream body) { this.type = type; this.body = body; }
  }

  /** The WebView has no navigator.share, which the invite button uses. */
  private static final String SHARE = "<script>if(!navigator.share&&window.GunfireApp)navigator.share=function(d){GunfireApp.share((d.text?d.text+' ':'')+(d.url||''));return Promise.resolve()}</script>";
  private static final int WAIT = 4000;

  private final String origin; private final Bundle bundle;
  private final ExecutorService net = Executors.newCachedThreadPool();
  /** Set after the server's version failed to load, to use only the copy in the APK. */
  volatile boolean bundledOnly;

  GameFiles(String origin, Bundle bundle) { this.origin = origin; this.bundle = bundle; }

  /** Null means that the WebView should ask the network as usual. */
  Answer answer(String path) {
    if (path.startsWith("/api/") || path.equals("/ws") || path.equals("/health")) return null;
    try {
      if (path.equals("/") || path.equals("/index.html")) return page();
      return new Answer(typeOf(path), bundle.open(path.substring(1)));
    } catch (IOException missing) { return null; }
  }

  private Answer page() throws IOException {
    String html = bundledOnly ? null : live();
    if (html == null) html = read(bundle.open("index.html"));
    return new Answer("text/html", new ByteArrayInputStream(html.replaceFirst("<head>", "<head>" + SHARE).getBytes("UTF-8")));
  }

  private String live() {
    // The timeouts of a connection do not cover looking up the address, so the whole call has a limit.
    Future<String> f = net.submit(new Callable<String>() { @Override public String call() throws IOException { return fetch(); } });
    try { return f.get(WAIT, TimeUnit.MILLISECONDS); } catch (Exception e) { f.cancel(true); return null; }
  }

  private String fetch() throws IOException {
    HttpURLConnection c = (HttpURLConnection) new URL(origin + "/").openConnection();
    try {
      c.setConnectTimeout(WAIT); c.setReadTimeout(WAIT); c.setInstanceFollowRedirects(false); c.setUseCaches(false);
      if (c.getResponseCode() != 200) return null;
      String html = read(c.getInputStream());
      // Hotel and airport Wi-Fi answer every address with a login page.
      return html.contains("<canvas id=\"view\"") ? html : null;
    } finally { c.disconnect(); }
  }

  private static String read(InputStream in) throws IOException {
    try {
      ByteArrayOutputStream out = new ByteArrayOutputStream(); byte[] b = new byte[16384];
      for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
      return out.toString("UTF-8");
    } finally { in.close(); }
  }

  static String typeOf(String path) {
    String x = path.substring(path.lastIndexOf('.') + 1);
    switch (x) {
      case "js": return "text/javascript";
      case "css": return "text/css";
      case "html": return "text/html";
      case "svg": return "image/svg+xml";
      case "png": return "image/png";
      case "jpg": return "image/jpeg";
      case "webp": return "image/webp";
      case "json": return "application/json";
      case "woff2": return "font/woff2";
      case "woff": return "font/woff";
      default: return "application/octet-stream";
    }
  }
}
