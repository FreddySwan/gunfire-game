using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using UnityEngine;
using UnityEngine.Networking;
using static Gunfire.Words;

namespace Gunfire
{
    /// What fills the window: the main menu or a match.
    public interface IScreen
    {
        void Frame(float dt, bool resized);
        /// The player has put the game away.
        void Away();
        void Close();
    }

    /// The whole game: loads what everything shares once, then goes back and forth between the main menu and matches.
    public class Main : MonoBehaviour
    {
        public class Place { public string id, name; public int w, h, points; /** Only against bots, because the server does not know it. */ public bool alone; }

        public Canvas canvas;
        public Camera cam;
        /// Behind the menus, for menus, and above everything while something loads.
        public Flat back, screen;
        Flat cover;
        public Ui ui;
        public Controls controls;
        public Soldier.Kit kit;
        /// What is played by here, and what the server plays by. It does not know the newest classes yet.
        public Rules rules, server;
        public Stage stage;
        public Meter meter;
        public Sounds sounds;
        public Music music;
        public Net net;
        public Bag bag;
        public List<Place> maps;
        readonly Dictionary<string, Texture2D> cards = new();
        IScreen now;
        bool loads, resized;

        /// Words after the question mark of the address, or after the name of the program: demo, touch, map=valley, at=20, class=3, skill=1, side=1, rich.
        public static string Word(string name)
        {
            var words = Application.platform == RuntimePlatform.WebGLPlayer ? Application.absoluteURL.Split('?', '&') : Environment.GetCommandLineArgs();
            foreach (var w in words) if (w == name || w.StartsWith(name + "=")) return w.Substring(name.Length).TrimStart('=');
            return null;
        }

        IEnumerator Start()
        {
            Screen.sleepTimeout = SleepTimeout.NeverSleep;
            QualitySettings.vSyncCount = 0;
            // Browsers keep their own pace. Elsewhere the screen says how many frames it can show.
            Application.targetFrameRate = Application.platform == RuntimePlatform.WebGLPlayer ? -1 : Mathf.Max(60, Mathf.CeilToInt((float)Screen.currentResolution.refreshRateRatio.value));
            Prefs.Read();
            Words.Start();
            canvas = new GameObject("Canvas").AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            Flat.Prepare();
            Flat.Fit();
            back = new Flat(canvas, "Back");
            screen = new Flat(canvas, "Screen");
            cover = new Flat(canvas, "Loading");
            yield return Wait(T("Loading") + "…");
            float began = Time.realtimeSinceStartup;
            cam = new GameObject("Camera").AddComponent<Camera>();
            cam.nearClipPlane = 0.05f;
            cam.farClipPlane = 1500;
            cam.fieldOfView = 66;
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = new Color(0.078f, 0.094f, 0.066f);
            cam.cullingMask = 0;
            maps = Pack.L(Pack.Read("Baked/maps")).ConvertAll(o => { var d = Pack.D(o); return new Place { id = (string)d["id"], name = (string)d["name"], w = Pack.I(d["w"]), h = Pack.I(d["h"]), points = Pack.I(d["points"]) }; });
            var p = Pack.Load("Baked/men");
            kit = new Soldier.Kit(p);
            rules = new Rules(p.head);
            server = new Rules(p.head, true);
            p.Close();
            yield return null;
            stage = new Stage(kit, rules);
            stage.Guns();
            stage.Thumbs();
            yield return null;
            sounds = new Sounds();
            music = new Music();
            controls = new Controls(Word("touch") != null || Application.isMobilePlatform);
            ui = new Ui(screen, controls) { click = () => sounds.Own("click") };
            meter = new Meter(Application.isMobilePlatform);
            meter.Choose(Prefs.sharp);
            if (int.TryParse(Word("class"), out int kind)) Prefs.kind = Mathf.Clamp(kind, 0, rules.classes.Count - 1);
            else Prefs.kind = rules.Fit(Prefs.kind);
            if (int.TryParse(Word("skill"), out int pick)) Prefs.pick = pick != 0;
            testing = Word("test") != null;
            if (Word("hunt") != null) Prefs.mode = 1;
            if (int.TryParse(Word("mode"), out int play)) Prefs.mode = play;
            if (int.TryParse(Word("side"), out int side)) Prefs.side = side;
            net = new Net { lobby = Lobby, started = Announced, failed = why => Show(new Home(this, why)) };
            bag = new Bag(kit.items);
            net.Look();
            _ = bag.Ask("me");
            Debug.Log($"ready after {(Time.realtimeSinceStartup - began) * 1000:0} ms");
            if (!string.IsNullOrEmpty(Word("map"))) Fight(Word("map"));
            else { Show(new Home(this, null)); yield return null; yield return null; cover.Visible = false; }
            if (Word("join") is { Length: 5 } room) net.Enter(room);
        }

        /// Shows a line of text and waits until it is on the screen.
        IEnumerator Wait(string text)
        {
            for (int k = 0; k < 3; k++) { Say(text); yield return null; }
        }

        void Say(string text)
        {
            cover.Visible = true;
            cover.Up();
            Flat.Fit();
            // Pictures lie below shapes, so the ground is one as well
            cover.Picture(Texture2D.whiteTexture, new Rect(0, 0, Flat.Size.x, Flat.Size.y), new Rect(0, 0, 1, 1), new Color(0.078f, 0.094f, 0.066f));
            float wide = Mathf.Min(520, Flat.Size.x * 0.7f), high = wide / Flat.LogoForm;
            cover.Logo(new Rect((Flat.Size.x - wide) / 2, Flat.Size.y / 2 - high - 50, wide, high));
            var rows = text.Split('\n');
            for (int k = 0; k < rows.Length; k++) cover.Text(Flat.Rubik, new Vector2(Flat.Size.x / 2, Flat.Size.y / 2 - 8 + k * 42), rows[k], 28, Ui.Paper, Flat.Side.Middle);
            cover.Show();
            resized = true;
        }

        void Show(IScreen next)
        {
            now?.Close();
            now = next;
            back.Visible = next is Home;
            screen.Up();
        }

        /// Something changed in the room. A new round starts there.
        void Lobby() { if (net.room != null && !(bool)net.room["playing"] && (now is Game || loads)) Show(new Home(this, null)); }

        /// A match has started on the server, or somebody took a seat or left it.
        void Announced()
        {
            var id = maps[Pack.I(net.go["map"])].id;
            if (!loads && !(now is Game g && g.net != null && g.map == id)) Fight(id, net);
        }

        /// The next match is one of the test mode.
        public bool testing;

        public void Leave() { testing = false; net.Leave(); Show(new Home(this, null)); }

        public void Fight(string id, Net online = null) { if (!loads) StartCoroutine(Load(id, online)); }

        IEnumerator Load(string id, Net online)
        {
            loads = true;
            var place = maps.Find(m => m.id == id) ?? maps[0];
            var name = T(place.name);
            yield return Wait($"{name}\n{T("Loading")}…");
            byte[] raw = null;
            using (var ask = UnityWebRequest.Get(Lies($"maps/{place.id}.bin")))
            {
                var going = ask.SendWebRequest();
                while (!going.isDone) { Say($"{name}\n{T("Loading")}… {ask.downloadProgress * 100:0}%"); yield return null; }
                if (ask.result == UnityWebRequest.Result.Success) raw = ask.downloadHandler.data;
                else Debug.Log($"map {id}: {ask.error}");
            }
            Texture2D sky = null;
            Pack pack = null;
            if (raw != null)
            {
                pack = new Pack(raw);
                raw = null;
                using var ask = UnityWebRequest.Get(Lies($"maps/sky_{pack.head["photo"]}.jpg"));
                yield return ask.SendWebRequest();
                sky = new Texture2D(2, 2, TextureFormat.RGB24, false) { wrapModeU = TextureWrapMode.Repeat, wrapModeV = TextureWrapMode.Clamp };
                if (ask.result == UnityWebRequest.Result.Success) sky.LoadImage(ask.downloadHandler.data, true);
                else pack = null;
            }
            loads = false;
            // Somebody may have ended it in the meantime
            if (online != null && online.go == null) { cover.Visible = false; if (now is not Home) Show(new Home(this, null)); yield break; }
            if (pack == null)
            {
                Say(T("The map could not be loaded. Check the connection"));
                yield return new WaitForSecondsRealtime(2.5f);
                cover.Visible = false;
                Leave();
                yield break;
            }
            float began = Time.realtimeSinceStartup;
            Show(null);
            yield return null;
            if (online != null) testing = false;
            var g = new Game(this, place.id, pack, sky, online, Word("demo") != null);
            pack = null;
            Show(g);
            cover.Up();
            var at = Word("at");
            if (at != null) g.Skip(float.Parse(at, CultureInfo.InvariantCulture));
            if (Word("card") != null) g.Pose();
            Debug.Log($"{place.id} ready after {(Time.realtimeSinceStartup - began) * 1000:0} ms");
            GC.Collect();
            // The first pictures are drawn behind the cover, because the graphics chip builds its programs during them
            for (int k = 0; k < 3; k++) yield return null;
            Resources.UnloadUnusedAssets();
            cover.Visible = false;
        }

        static string Lies(string name) => (Application.streamingAssetsPath.Contains("://") ? "" : "file://") + Application.streamingAssetsPath + "/" + name;

        /// The photo of a map for the menus, or nothing until it has arrived.
        public Texture2D Card(string id)
        {
            if (cards.TryGetValue(id, out var t)) return t;
            cards[id] = null;
            StartCoroutine(Fetch(id));
            return null;
        }

        IEnumerator Fetch(string id)
        {
            using var ask = UnityWebRequest.Get(Lies($"maps/card_{id}.jpg"));
            yield return ask.SendWebRequest();
            if (ask.result != UnityWebRequest.Result.Success) yield break;
            var t = new Texture2D(2, 2, TextureFormat.RGB24, true) { wrapMode = TextureWrapMode.Clamp };
            t.LoadImage(ask.downloadHandler.data, true);
            cards[id] = t;
        }

        void Update()
        {
            if (ui == null) return;
            float dt = Time.unscaledDeltaTime;
            if (Flat.Fit()) resized = true;
            if (resized) controls.Place();
            controls.Update();
            net.Update(dt);
            if (now != null)
            {
                now.Frame(dt, resized);
                resized = false;
                if (now is Home) back.Show();
                screen.Show();
            }
            music.Update(dt);
        }

        void OnApplicationPause(bool gone) { if (gone) now?.Away(); }
    }
}
