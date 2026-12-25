package game.gunfire;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInstaller;
import android.net.ConnectivityManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/** Fetches a newer copy of the game and hands it to Android, which only takes it when it is signed with the same key. The game asks for the state every now and then. */
public class Updater {
	public static final int IDLE = 0, LOADING = 1, READY = 2, INSTALLING = 3, FAILED = 4;
	public static volatile int state = IDLE;
	public static volatile float part = 0;
	private static final String DONE = "game.gunfire.INSTALLED";
	private static volatile File file;
	private static boolean listening;

	/** Whether the network costs money by the megabyte. */
	public static boolean metered(Activity a) {
		ConnectivityManager m = (ConnectivityManager) a.getSystemService(Context.CONNECTIVITY_SERVICE);
		return m == null || m.isActiveNetworkMetered();
	}

	/** Loads the file in the background. It lies on the server in pieces of `each` bytes, called `url` with 1, 2 and so on behind it.
	 *  What is already there is kept, also after the game was closed. */
	public static void load(final Activity a, final String url, final long each, final String name, final long size, final String sum) {
		if (state == LOADING || state == READY || state == INSTALLING) return;
		state = LOADING;
		new Thread(new Runnable() {
			@Override public void run() {
				try {
					File dir = new File(a.getFilesDir(), "update"), to = new File(dir, name);
					dir.mkdirs();
					File[] old = dir.listFiles();
					if (old != null) for (File f : old) if (!f.getName().equals(name)) f.delete();
					for (int tries = 0; to.length() < size; tries++) {
						try { while (to.length() < size) fetch(url, each, to, size); } catch (Exception e) { if (tries >= 5) throw e; Thread.sleep(2000L << tries); }
					}
					if (to.length() != size || !sum(to).equalsIgnoreCase(sum)) { to.delete(); throw new Exception("The file is damaged"); }
					file = to;
					part = 1;
					state = READY;
				} catch (Exception e) {
					android.util.Log.w("Gunfire", "update: " + e);
					state = FAILED;
				}
			}
		}).start();
	}

	private static void fetch(String url, long each, File to, long size) throws Exception {
		long have = to.length(), start = have / each * each, end = Math.min(size, start + each);
		HttpURLConnection c = (HttpURLConnection) new URL(url + (start / each + 1)).openConnection();
		try {
			c.setConnectTimeout(15000);
			c.setReadTimeout(20000);
			if (have > start) c.setRequestProperty("Range", "bytes=" + (have - start) + "-");
			int said = c.getResponseCode();
			if (said != 200 && said != 206) throw new Exception("answer " + said);
			if (said == 200) have = start;
			try (InputStream in = c.getInputStream(); RandomAccessFile out = new RandomAccessFile(to, "rw")) {
				out.setLength(have);
				out.seek(have);
				byte[] b = new byte[1 << 16];
				for (int n; (n = in.read(b)) > 0; ) {
					out.write(b, 0, n);
					have += n;
					if (have > end) throw new Exception("longer than announced");
					part = (float) have / size;
				}
			}
		} finally { c.disconnect(); }
	}

	private static String sum(File f) throws Exception {
		MessageDigest d = MessageDigest.getInstance("SHA-256");
		try (InputStream in = new FileInputStream(f)) { byte[] b = new byte[1 << 16]; for (int n; (n = in.read(b)) > 0; ) d.update(b, 0, n); }
		StringBuilder s = new StringBuilder();
		for (byte q : d.digest()) s.append(String.format("%02x", q & 255));
		return s.toString();
	}

	/** Installs what was loaded. False when the player first has to allow the game to do so. Android then shows the page for that. */
	public static boolean install(final Activity a) {
		if (state != READY || file == null) return true;
		if (Build.VERSION.SDK_INT >= 26 && !a.getPackageManager().canRequestPackageInstalls()) {
			a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.getPackageName())));
			return false;
		}
		state = INSTALLING;
		listen(a);
		new Thread(new Runnable() {
			@Override public void run() {
				PackageInstaller all = a.getPackageManager().getPackageInstaller();
				int id = -1;
				try {
					PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
					p.setAppPackageName(a.getPackageName());
					p.setSize(file.length());
					// From Android 12 on a game that was allowed once can renew itself without another question
					if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
					id = all.createSession(p);
					try (PackageInstaller.Session s = all.openSession(id)) {
						try (InputStream in = new FileInputStream(file); OutputStream out = s.openWrite("gunfire", 0, file.length())) {
							byte[] b = new byte[1 << 16];
							for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
							s.fsync(out);
						}
						int how = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
						s.commit(PendingIntent.getBroadcast(a, id, new Intent(DONE).setPackage(a.getPackageName()), how).getIntentSender());
					}
				} catch (Exception e) {
					android.util.Log.w("Gunfire", "install: " + e);
					if (id >= 0) try { all.abandonSession(id); } catch (Exception gone) { }
					state = FAILED;
				}
			}
		}).start();
		return true;
	}

	private static void listen(final Activity a) {
		if (listening) return;
		listening = true;
		BroadcastReceiver r = new BroadcastReceiver() {
			@Override public void onReceive(Context c, Intent i) {
				int said = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
				if (said == PackageInstaller.STATUS_PENDING_USER_ACTION) {
					Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT);
					if (ask != null) a.startActivity(ask);
				}
				else if (said == PackageInstaller.STATUS_FAILURE_ABORTED) state = READY;
				else if (said != PackageInstaller.STATUS_SUCCESS) {
					android.util.Log.w("Gunfire", "install: " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
					state = FAILED;
				}
			}
		};
		IntentFilter f = new IntentFilter(DONE);
		if (Build.VERSION.SDK_INT >= 33) a.registerReceiver(r, f, Context.RECEIVER_NOT_EXPORTED);
		else a.registerReceiver(r, f);
	}
}
