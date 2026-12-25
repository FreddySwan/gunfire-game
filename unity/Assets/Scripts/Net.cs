using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Threading.Tasks;
using UnityEngine;
using UnityEngine.Networking;

namespace Gunfire
{
    using Note = Dictionary<string, object>;

    /// One connection that carries text both ways. A browser page has its own.
    public class Wire
    {
        public enum State { Opening, Open, Closed }
#if UNITY_WEBGL && !UNITY_EDITOR
        [System.Runtime.InteropServices.DllImport("__Internal")] static extern int GunfireDial(string url);
        [System.Runtime.InteropServices.DllImport("__Internal")] static extern int GunfireWire(int id);
        [System.Runtime.InteropServices.DllImport("__Internal")] static extern string GunfireHear(int id);
        [System.Runtime.InteropServices.DllImport("__Internal")] static extern int GunfireWaiting(int id);
        [System.Runtime.InteropServices.DllImport("__Internal")] static extern void GunfireSay(int id, string text);
        [System.Runtime.InteropServices.DllImport("__Internal")] static extern void GunfireHang(int id);
        readonly int id;

        public Wire(string url, string cookie) => id = GunfireDial(url);
        public State Now => (State)GunfireWire(id);
        public bool Hear(out string text) { text = GunfireWaiting(id) > 0 ? GunfireHear(id) : null; return text != null; }
        public void Say(string text) => GunfireSay(id, text);
        public void Close() => GunfireHang(id);
#else
        readonly System.Net.WebSockets.ClientWebSocket line = new();
        readonly ConcurrentQueue<string> heard = new();
        readonly BlockingCollection<string> told = new();
        volatile State now = State.Opening;

        public Wire(string url, string cookie)
        {
            if (cookie != "") line.Options.SetRequestHeader("Cookie", "gunfire=" + cookie);
            Task.Run(async () =>
            {
                try
                {
                    await line.ConnectAsync(new Uri(url), default);
                    now = State.Open;
                    _ = Task.Run(Talk);
                    var part = new byte[1 << 16];
                    var all = new System.IO.MemoryStream();
                    while (line.State == System.Net.WebSockets.WebSocketState.Open)
                    {
                        var got = await line.ReceiveAsync(new ArraySegment<byte>(part), default);
                        if (got.MessageType == System.Net.WebSockets.WebSocketMessageType.Close) break;
                        all.Write(part, 0, got.Count);
                        if (!got.EndOfMessage) continue;
                        heard.Enqueue(System.Text.Encoding.UTF8.GetString(all.GetBuffer(), 0, (int)all.Length));
                        all.SetLength(0);
                    }
                }
                catch (Exception e) { Debug.Log("connection: " + e.Message); }
                now = State.Closed;
                if (!told.IsAddingCompleted) told.CompleteAdding();
            });
        }

        /// Messages go out one after the other.
        async Task Talk()
        {
            try
            {
                foreach (var text in told.GetConsumingEnumerable())
                    await line.SendAsync(new ArraySegment<byte>(System.Text.Encoding.UTF8.GetBytes(text)), System.Net.WebSockets.WebSocketMessageType.Text, true, default);
                await line.CloseOutputAsync(System.Net.WebSockets.WebSocketCloseStatus.NormalClosure, "", default);
            }
            catch (Exception e) { Debug.Log("connection: " + e.Message); }
        }

        public State Now => now;
        public bool Hear(out string text) => heard.TryDequeue(out text);
        public void Say(string text) { if (!told.IsAddingCompleted) told.Add(text); }
        public void Close() { if (!told.IsAddingCompleted) told.CompleteAdding(); }
#endif
    }

    /// The connection to the game server. It comes back on its own after a break and finds the same room and seat again.
    public class Net
    {
        const string Host = "https://gunfire-game-production.up.railway.app";
        public const string NoServer = "Could not reach the server.";

        /// The room changed, a match was announced, something failed, a match was paid for.
        public Action lobby = () => { }, started = () => { };
        public Action<string> failed = _ => { };
        public Action<Note> paid = _ => { };

        /// The last thing the server said about the room, and how the match was announced: seats, names, map. Both may be missing.
        public Note room, go;
        /// Updates that the match has not read yet, each with the time it came at.
        public readonly List<(double at, Note s)> fresh = new();
        public int ping;
        /// Whether there is a server at all, and whether the connection is gone right now.
        public bool there = true, broken;
        /// Who this is for the server, so that a break in the connection does not cost the seat.
        string token = "", code = "";
        Wire wire;
        bool on, open;
        int tries;
        float wait, beat;
        public static readonly bool Web = Application.platform == RuntimePlatform.WebGLPlayer;
        static string address;

        /// Address of the server: the page's own in a browser, otherwise the public one. `server=` replaces it in tests.
        public static string Address
        {
            get
            {
                if (address != null) return address;
                var given = Main.Word("server");
                if (!string.IsNullOrEmpty(given)) address = given;
                else if (Web && Application.absoluteURL.StartsWith("http")) address = new Uri(Application.absoluteURL).GetLeftPart(UriPartial.Authority);
                else address = Host;
                return address;
            }
        }

        /// A page may lie somewhere without a server, and then there is nothing to connect to.
        public async void Look()
        {
            if (!Web) return;
            there = false;
            using var ask = UnityWebRequest.Get(Address + "/health");
            await ask.SendWebRequest();
            var said = ask.result == UnityWebRequest.Result.Success ? ask.downloadHandler.text : "";
            if (said.Length > 200 || !said.StartsWith("{") || !said.Contains("\"ok\":true")) return;
            there = true;
            lobby();
        }

        public static double Now => Time.realtimeSinceStartupAsDouble;

        public bool Busy => on;
        /// Whether the room has everything that matches against bots have, or only what the browser game knows.
        public bool Full => (go ?? room) is Note m && m.ContainsKey("arena");
        public bool Hosting => room != null && Equals(room["host"], room["you"]);

        /// Opens a new room, or joins one by its code.
        public void Enter(string to = "")
        {
            Leave();
            if (token == "")
            {
                // Two windows of one browser are two players
                if (Prefs.token.Length < 8 || Web) { Prefs.token = Guid.NewGuid().ToString("N"); Prefs.Save(); }
                token = Prefs.token[..24];
            }
            code = to.ToUpperInvariant();
            on = true;
            tries = 0;
            Dial();
        }

        public void Leave()
        {
            if (wire != null) { Say("leave"); wire.Close(); }
            wire = null;
            on = open = broken = false;
            room = go = null;
            fresh.Clear();
        }

        public void Say(string what, params (string name, object value)[] with)
        {
            if (wire == null || wire.Now != Wire.State.Open) return;
            var m = new Note { ["t"] = what };
            foreach (var (name, value) in with) m[name] = value;
            wire.Say(Json.Write(m));
        }

        void Dial()
        {
            open = false;
            wire = new Wire(Address.Replace("http", "ws") + "/ws", Web ? "" : Prefs.key);
        }

        public void Update(float dt)
        {
            if (!on) return;
            if (wire == null)
            {
                wait -= dt;
                if (wait <= 0) Dial();
                return;
            }
            var now = wire.Now;
            if (now == Wire.State.Open && !open)
            {
                open = true;
                tries = 0;
                broken = false;
                var me = new List<(string, object)> { ("name", Prefs.name != "" ? Prefs.name : Words.T("Player")), ("token", token), ("look", new int[4]), ("badge", new int[2]), ("v", Front.Version) };
                if (code != "") me.Add(("code", code));
                Say(code != "" ? "join" : "create", me.ToArray());
            }
            if (open)
            {
                beat -= dt;
                if (beat <= 0) { beat = 2; Say("ping", ("n", (int)(Now * 1000))); }
                while (on && wire != null && wire.Hear(out var text)) if (text.StartsWith("{")) Hear((Note)new Json(text).Read());
            }
            if (now != Wire.State.Closed || wire == null) return;
            wire = null;
            open = false;
            tries++;
            broken = true;
            if (tries > 8 || (code == "" && tries > 2)) { Leave(); failed(NoServer); return; }
            wait = Mathf.Min(4, 0.4f * tries);
        }

        void Hear(Note m)
        {
            switch (m["t"] as string)
            {
                case "lobby":
                    room = m;
                    code = (string)m["code"];
                    if (!(bool)m["playing"]) { go = null; fresh.Clear(); }
                    lobby();
                    break;
                case "go": go = m; started(); break;
                case "snap":
                    fresh.Add((Now, Pack.D(m["s"])));
                    // While a map loads only the latest updates matter
                    if (fresh.Count > 30) fresh.RemoveAt(0);
                    break;
                case "pong": ping = (int)(Now * 1000) - Pack.I(m["n"]); break;
                case "reward": paid(m); break;
                case "error": Leave(); failed((string)m["m"]); break;
            }
        }
    }
}
