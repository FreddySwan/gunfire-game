using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using UnityEngine;
using UnityEngine.Networking;
using static Gunfire.Pack;

namespace Gunfire
{
    using Note = Dictionary<string, object>;

    /// The player's account: level, coins, skins, missions. The server decides everything about it, this only asks and keeps the last answer.
    /// Without an account everybody can play, but nothing is earned.
    public class Bag
    {
        public static readonly string[] Kinds = { "hat", "face", "suit" };

        public class Rank { public string name; public Color color; public int odds, price; }
        public class Case { public string name; public Color main, trim; }
        public class Goal { public string goal; public int need, xp, coins, cls = -1; }

        /// Prices, ranks, titles and missions, the same as in src/sim/.
        public readonly List<Rank> ranks;
        public readonly List<Case> cases;
        public readonly int price, mastery;
        readonly List<(string name, int level)> titles;
        readonly List<List<Goal>> pool;

        public Action changed = () => { };
        /// All skins. What somebody wears is the place in this list, counted from 1.
        public readonly List<Item> items;
        readonly Dictionary<string, int> place = new();
        /// Name of the account, or empty.
        public string who = "";
        /// `off` when the server has no accounts, `known` once it has answered at all.
        public bool off, known;
        /// Level, coins and everything else, or null without an account.
        public Note p;
        public int day = Today;
        bool begun;

        static int Today => (int)(DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 86400);

        public Bag(List<Item> all)
        {
            items = all;
            foreach (var q in all) place[q.id] = q.num;
            var d = D(Read("Baked/wealth"));
            ranks = L(d["ranks"]).ConvertAll(o => { var q = D(o); return new Rank { name = (string)q["name"], color = Item.Hex(q["color"]), odds = I(q["odds"]), price = I(q["price"]) }; });
            cases = L(d["cases"]).ConvertAll(o => { var q = D(o); var c = L(q["colors"]); return new Case { name = (string)q["name"], main = Item.Hex(c[0]), trim = Item.Hex(c[1]) }; });
            titles = L(d["titles"]).ConvertAll(o => ((string)D(o)["name"], I(D(o)["level"])));
            pool = L(d["pool"]).ConvertAll(l => L(l).ConvertAll(o => { var q = D(o); return new Goal { goal = (string)q["goal"], need = I(q["need"]), xp = I(q["xp"]), coins = I(q["coins"]), cls = q.TryGetValue("cls", out var c) && c != null ? I(c) : -1 }; }));
            price = I(d["price"]);
            mastery = I(d["mastery"]);
        }

        /// One question to the server. The answer has an `error` when something is wrong.
        public async Task<Note> Ask(string path, Note body = null)
        {
            var url = $"{Net.Address}/api/{path}";
            using var line = body == null ? UnityWebRequest.Get(url) : UnityWebRequest.Post(url, Json.Write(body), "application/json");
            line.timeout = 12;
            // Browsers keep the login themselves and do not let anybody see it
            if (!Net.Web)
            {
                UnityWebRequest.ClearCookieCache();
                if (Prefs.key != "") line.SetRequestHeader("Cookie", "gunfire=" + Prefs.key);
            }
            await line.SendWebRequest();
            var none = new Note { ["error"] = Net.NoServer };
            if (line.result is UnityWebRequest.Result.ConnectionError or UnityWebRequest.Result.DataProcessingError) return none;
            var set = Net.Web ? null : line.GetResponseHeader("Set-Cookie");
            int at = set?.IndexOf("gunfire=") ?? -1;
            if (at >= 0) { Prefs.key = set[(at + 8)..].Split(';', ',')[0]; Prefs.Save(); }
            // Another server answers with a page of its own
            var text = line.downloadHandler.text;
            if (!text.StartsWith("{") || !text.EndsWith("}")) return none;
            var m = D(new Json(text).Read());
            known = true;
            off = m.TryGetValue("off", out var o) && o is true;
            if (m.TryGetValue("profile", out var profile))
            {
                who = m["name"] as string ?? "";
                p = profile as Note;
                day = I(m["day"]);
                changed();
            }
            else if (off) changed();
            return m;
        }

        /// One tap in the inventory or shop.
        public Task<Note> Act(Note m) => who != "" ? Ask("do", m) : Task.FromResult(new Note { ["error"] = "Log in first." });

        public static string Error(Note m) => m.TryGetValue("error", out var e) ? e as string : null;

        public int N(string key) => p != null && p.TryGetValue(key, out var v) && v is double d ? (int)d : 0;

        public int[] Gear() => p == null ? new int[0] : L(p["gear"]).ConvertAll(id => id is string s && place.TryGetValue(s, out int n) ? n + 1 : 0).ToArray();
        public int Find(string id) => id != null && place.TryGetValue(id, out int n) ? n : -1;
        public int Have(int n) => p != null && D(p["items"]).TryGetValue(items[n].id, out var v) ? I(v) : 0;
        public int Cases(int c) => p != null ? I(L(p["cases"])[c]) : 0;
        public int Mastery(int c) => p != null ? I(L(p["mastery"])[c]) : 0;

        public bool Wearing(int n)
        {
            if (p == null) return false;
            var q = items[n];
            int at = Array.IndexOf(Kinds, q.kind);
            var gear = L(p["gear"]);
            if (at < 0) at = 3 + q.gun;
            return at < gear.Count && gear[at] as string == q.id;
        }

        // --- Levels ---

        public static int XpFor(int level) => (level - 1) * 300 + (level - 1) * (level - 2) / 2 * 120;
        public static int LevelOf(int xp) { int l = 1; while (l < 999 && xp >= XpFor(l + 1)) l++; return l; }
        public string TitleOf(int level) { var name = ""; foreach (var t in titles) if (level >= t.level) name = t.name; return name; }
        public static int MasteryFor(int level) => (level - 1) * 150 + (level - 1) * (level - 2) / 2 * 90;
        public int MasteryOf(int xp) { int l = 1; while (l < mastery && xp >= MasteryFor(l + 1)) l++; return l; }

        // --- Choices of the day, the same for everybody ---

        /// Skins in the shop, as places in `items`.
        public List<int> Shop(int d)
        {
            uint s = unchecked((uint)d * 2654435761u);
            double Roll()
            {
                unchecked
                {
                    s += 0x6d2b79f5;
                    uint t = (s ^ (s >> 15)) * (1 | s);
                    t = (t + (t ^ (t >> 7)) * (61 | t)) ^ t;
                    return (t ^ (t >> 14)) / 4294967296.0;
                }
            }
            var list = new List<int>();
            foreach (int rank in new[] { 0, 0, 1, 2, 3, Roll() < 0.25 ? 4 : 2 })
            {
                var free = items.FindAll(q => q.rank == rank && !q.earn && !list.Contains(q.num));
                list.Add(free[Math.Min(free.Count - 1, (int)(Roll() * free.Count))].num);
            }
            return list;
        }

        public List<Goal> Missions(int d)
        {
            var list = new List<Goal>();
            for (int n = 0; n < 3; n++)
                unchecked
                {
                    uint h = ((uint)(d * 3 + n) ^ 0x5bd1e995) * 0x9e3779b1;
                    h ^= h >> 15;
                    h *= 0x85ebca6b;
                    h ^= h >> 13;
                    list.Add(pool[n][(int)(h % (uint)pool[n].Count)]);
                }
            return list;
        }

        public int Done(int n)
        {
            if (p == null) return 0;
            var daily = D(p["daily"]);
            return I(daily["day"]) == day ? I(L(daily["have"])[n]) : 0;
        }

        public int MissionsLeft { get { var all = Missions(day); return p == null ? 0 : Enumerable.Range(0, 3).Count(n => Done(n) < all[n].need); } }

        /// Shop and missions are worked out here and on the server. True when both agree on the days that were written down.
        public string Trial()
        {
            foreach (var o in L(D(Read("Baked/wealth"))["days"]))
            {
                var q = D(o);
                int d = I(q["day"]);
                var shop = Shop(d).ConvertAll(n => items[n].id);
                if (!shop.SequenceEqual(L(q["shop"]).ConvertAll(v => (string)v))) return $"shop of day {d}: {string.Join(" ", shop)}";
                var goals = Missions(d);
                for (int n = 0; n < 3; n++) if (pool[n].IndexOf(goals[n]) != I(L(q["missions"])[n])) return $"missions of day {d}";
            }
            return null;
        }

        // --- Matches against bots ---

        /// The server notes the start, and pays once at the end.
        public async void Begin()
        {
            begun = who != "";
            if (begun) begun = Error(await Ask("bots", new Note())) == null;
        }

        public async Task<Note> Finish(Note tally)
        {
            if (who == "" || !begun) return new Note();
            begun = false;
            for (int n = 0; n < 3; n++)
            {
                var m = await Ask("bots", new Note { ["end"] = tally });
                if (Error(m) != Net.NoServer) return m;
                await Awaitable.WaitForSecondsAsync(1.5f * (n + 1));
            }
            return new Note { ["error"] = Net.NoServer };
        }
    }
}
