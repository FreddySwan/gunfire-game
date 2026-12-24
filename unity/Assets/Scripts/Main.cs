using System.Collections;
using System.Globalization;
using UnityEngine;

namespace Gunfire
{
    /// Shows that something is happening while the map is read, then starts the game.
    public class Main : MonoBehaviour
    {
        Game game;
        Canvas canvas;

        /// Words after the question mark of the address, or after the name of the program: demo, touch, at=20.
        static string Word(string name)
        {
            var words = Application.platform == RuntimePlatform.WebGLPlayer ? Application.absoluteURL.Split('?', '&') : System.Environment.GetCommandLineArgs();
            foreach (var w in words) if (w == name || w.StartsWith(name + "=")) return w.Substring(name.Length).TrimStart('=');
            return null;
        }

        IEnumerator Start()
        {
            Screen.sleepTimeout = SleepTimeout.NeverSleep;
            QualitySettings.vSyncCount = 0;
            // Browsers keep their own pace. Elsewhere the screen says how many frames it can show.
            Application.targetFrameRate = Application.platform == RuntimePlatform.WebGLPlayer ? -1 : Mathf.Max(60, Mathf.CeilToInt((float)Screen.currentResolution.refreshRateRatio.value));
            canvas = new GameObject("Canvas").AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            Flat.Prepare();
            Flat.Fit();
            var wait = new Flat(canvas, "Loading");
            for (int k = 0; k < 3; k++)
            {
                Flat.Fit();
                wait.Box(0, 0, Flat.Size.x, Flat.Size.y, new Color(0.078f, 0.094f, 0.066f));
                wait.Text(Flat.Rubik, new Vector2(Flat.Size.x / 2, Flat.Size.y / 2 - 8), "Залізна долина", 30, Hud.Paper, Flat.Side.Middle);
                wait.Text(Flat.Rubik, new Vector2(Flat.Size.x / 2, Flat.Size.y / 2 + 34), "Завантаження…", 30, Hud.Paper, Flat.Side.Middle);
                wait.Show();
                yield return null;
            }
            float began = Time.realtimeSinceStartup;
            var cam = new GameObject("Camera").AddComponent<Camera>();
            cam.nearClipPlane = 0.08f;
            cam.farClipPlane = 1500;
            cam.fieldOfView = 66;
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = new Color(0.62f, 0.61f, 0.49f);
            game = new Game(canvas, cam, Word("demo") != null, Word("touch") != null || Application.isMobilePlatform);
            var at = Word("at");
            if (at != null) game.Skip(float.Parse(at, CultureInfo.InvariantCulture));
            Debug.Log($"ready after {(Time.realtimeSinceStartup - began) * 1000:0} ms");
            System.GC.Collect();
            yield return null;
            yield return null;
            wait.Visible = false;
        }

        void Update() => game?.Frame(Time.unscaledDeltaTime, Flat.Fit());

        void OnApplicationPause(bool gone) { if (gone && game != null && !game.Paused) game.Pause(true); }

        void OnDestroy() => game?.Close();
    }
}
