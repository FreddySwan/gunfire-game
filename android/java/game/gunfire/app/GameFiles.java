package game.gunfire.app;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayDeque;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Decides where each file of the game comes from. The page itself is taken from
 * the server when it answers quickly, so the app always speaks the same protocol
 * as the server. That version is then saved on the phone and used without a
 * connection, so the game updates itself without a new APK. The copy in the APK
 * is for before the first update. Scripts and fonts have a hash in their name,
 * so a local copy under the same name is the same file.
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
  /** Built files as they are named in the page, scripts and styles. Browsers never ask for the older .woff fonts. */
  private static final Pattern BUILT = Pattern.compile("[\\w-]+-[\\w-]{8}\\.(?:js|css|woff2|png|jpg|webp|svg|json|mp3|ogg|wasm)\\b");

  private final String origin; private final Bundle bundle; private final File saved;
  private final ExecutorService net = Executors.newCachedThreadPool();
  /** Set after the server's version failed to load, to use only what is on the phone. */
  volatile boolean localOnly;

  /** The version of the page on screen. */
  private volatile String shown;

  /** `apk` is the app's own version: installing a newer APK drops what an older one saved. */
  GameFiles(String origin, Bundle bundle, File dir, String apk) {
    this.origin = origin; this.bundle = bundle; saved = new File(dir, "game-" + apk);
    File[] all = dir.listFiles();
    if (all != null) for (File f : all) if (f.getName().startsWith("game-") && !f.equals(saved)) wipe(f);
  }

  /** Null means that the WebView should ask the network as usual. */
  Answer answer(String path) {
    if (path.startsWith("/api/") || path.equals("/ws") || path.equals("/health")) return null;
    try {
      if (path.equals("/") || path.equals("/index.html")) return page();
      return new Answer(typeOf(path), local(path.substring(1)));
    } catch (IOException missing) { return null; }
  }

  private Answer page() throws IOException {
    final String fresh = localOnly ? null : live(); String html = fresh;
    if (fresh != null) net.execute(new Runnable() { @Override public void run() { save(fresh); } });
    else html = new String(read(local("index.html")), "UTF-8");
    shown = html;
    return new Answer("text/html", new ByteArrayInputStream(html.replaceFirst("<head>", "<head>" + SHARE).getBytes("UTF-8")));
  }

  /** Whether the server has another version than the one on screen. Waits for the network. */
  boolean outdated() { String html = live(); return html != null && !html.equals(shown); }

  /** A saved page is always newer than the one in the APK. */
  private InputStream local(String name) throws IOException {
    File f = new File(saved, name);
    if (!name.contains("..") && f.isFile()) return new FileInputStream(f);
    return bundle.open(name);
  }

  /** Keeps this version for playing without a connection. The page is written last, so a broken download changes nothing. */
  private synchronized void save(String html) {
    try {
      File page = new File(saved, "index.html");
      if (html.equals(new String(read(local("index.html")), "UTF-8"))) return;
      Set<String> names = new HashSet<String>(); ArrayDeque<String> left = new ArrayDeque<String>();
      find(html, names, left); Set<String> needed = new HashSet<String>(names);
      while (!left.isEmpty()) {
        String n = left.poll(), path = "assets/" + n; byte[] data;
        try { data = read(local(path)); } catch (IOException missing) {
          data = get("/" + path);
          // A name inside a script may be something else. What the page itself asks for has to be there.
          if (data == null) { if (needed.contains(n)) return; continue; }
          write(new File(saved, path), data);
        }
        if (n.endsWith(".js") || n.endsWith(".css")) find(new String(data, "UTF-8"), names, left);
      }
      write(page, html.getBytes("UTF-8"));
      File[] old = new File(saved, "assets").listFiles();
      if (old != null) for (File f : old) if (!names.contains(f.getName())) f.delete();
    } catch (IOException e) { /* the next start tries again */ }
  }

  private static void find(String text, Set<String> names, ArrayDeque<String> left) {
    for (Matcher m = BUILT.matcher(text); m.find(); ) if (names.add(m.group())) left.add(m.group());
  }

  private static void write(File to, byte[] data) throws IOException {
    to.getParentFile().mkdirs(); File part = new File(to.getPath() + ".part");
    FileOutputStream out = new FileOutputStream(part);
    try { out.write(data); out.getFD().sync(); } finally { out.close(); }
    if (!part.renameTo(to)) throw new IOException("Cannot save " + to);
  }

  private static void wipe(File f) { File[] in = f.listFiles(); if (in != null) for (File x : in) wipe(x); f.delete(); }

  private String live() {
    // The timeouts of a connection do not cover looking up the address, so the whole call has a limit.
    Future<String> f = net.submit(new Callable<String>() { @Override public String call() throws IOException { return fetch(); } });
    try { return f.get(WAIT, TimeUnit.MILLISECONDS); } catch (Exception e) { f.cancel(true); return null; }
  }

  private String fetch() throws IOException {
    byte[] b = get("/"); String html = b == null ? "" : new String(b, "UTF-8");
    // Hotel and airport Wi-Fi answer every address with a login page.
    return html.contains("<canvas id=\"view\"") ? html : null;
  }

  /** Null when the server has no such file. It answers unknown addresses with the page. */
  private byte[] get(String path) throws IOException {
    HttpURLConnection c = (HttpURLConnection) new URL(origin + path).openConnection();
    try {
      c.setConnectTimeout(WAIT); c.setReadTimeout(WAIT); c.setInstanceFollowRedirects(false); c.setUseCaches(false);
      if (c.getResponseCode() != 200 || !path.equals("/") && String.valueOf(c.getContentType()).startsWith("text/html")) return null;
      byte[] data = read(c.getInputStream()); int size = c.getContentLength();
      // Java can end a dropped download without an error. Packed answers have no size here, but they carry a checksum.
      if (size >= 0 && size != data.length) throw new IOException("Incomplete " + path);
      return data;
    } finally { c.disconnect(); }
  }

  private static byte[] read(InputStream in) throws IOException {
    try {
      ByteArrayOutputStream out = new ByteArrayOutputStream(); byte[] b = new byte[16384];
      for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
      return out.toByteArray();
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
