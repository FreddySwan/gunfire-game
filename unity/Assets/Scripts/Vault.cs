using System;
using System.Collections.Generic;
using UnityEngine;
using static Gunfire.Flat;
using static Gunfire.Ui;
using static Gunfire.Words;

namespace Gunfire
{
    using Note = Dictionary<string, object>;

    /// The pages of the main menu that belong to an account: login, inventory, shop, cases and missions. Also what a match has brought.
    public class Vault
    {
        static readonly Dictionary<string, string> Texts = new() {
            ["ko"] = "Knock out {n} players", ["goals"] = "Take {n} points", ["win"] = "Win matches: {n}", ["match"] = "Finish {n} matches", ["mins"] = "Play for {n} minutes", ["streak"] = "Knock out {n} in one match", ["class"] = "Play for {n} minutes as {c}" };
        static readonly Dictionary<string, string> Signs = new() { ["ko"] = "badge_bullet", ["goals"] = "badge_beacon", ["win"] = "badge_trophy", ["match"] = "badge_shield", ["mins"] = "badge_moon", ["streak"] = "badge_flame" };
        const float TileW = 206, TileH = 176, Gap = 10;

        readonly Home home;
        readonly Bag bag;
        readonly Ui ui;
        readonly Stage stage;
        readonly Rules rules;
        readonly Sounds sounds;
        /// A short answer to the last tap, shown on top of the page.
        string said = "", tab = "gun", login = "", password = "";
        bool fresh = true, busy;

        public Vault(Home h)
        {
            home = h;
            bag = h.app.bag;
            ui = h.ui;
            stage = h.app.stage;
            rules = h.app.rules;
            sounds = h.app.sounds;
            login = Prefs.name;
        }

        string What(Item q) => T(q.kind == "gun" ? rules.guns[q.gun].name : q.kind == "hat" ? "Headgear" : q.kind == "face" ? "Face" : "Suit");

        void Page(string title, Action back, Func<float, float, float, float> inside) => home.Sheet(T(title), back, (x, y, wide) =>
        {
            if (said != "") { ui.on.Text(Rubik, new(x, y + 20), said, 19, Amber); y += 34; }
            return inside(x, y, wide);
        }, bag.p != null ? r => Coins(ui.on, new(r.xMax, r.y + 32), bag.N("coins")) : null);

        void Go(Action to) => home.Go(to);

        /// Another page has opened, so the last answer is no longer of interest.
        public void Hush() => said = "";

        /// `at` is the right end of the number.
        static void Coins(Flat on, Vector2 at, int n, string plus = "")
        {
            var text = plus + n;
            on.Text(Russo, at, text, 24, Amber, Side.Right, false);
            on.Sign("badge_gem", new(at.x - Wide(Russo, text, 24) - 20, at.y - 8), 26, Color.white);
        }

        static void Bar(Flat on, Rect r, float k)
        {
            on.Box(r, Color.white.With(0.14f));
            on.Box(r.x, r.y, r.width * Mathf.Clamp01(k), r.height, Amber);
        }

        /// Lays out equal pieces side by side. Returns where the last row ends.
        static float Grid(int count, float x, float y, float wide, Action<int, Rect> draw)
        {
            int across = Mathf.Max(1, Mathf.FloorToInt((wide + Gap) / (TileW + Gap)));
            float each = (wide - Gap * (across - 1)) / across;
            for (int n = 0; n < count; n++) draw(n, new Rect(x + n % across * (each + Gap), y + n / across * (TileH + Gap), each, TileH));
            return y + (count + across - 1) / across * (TileH + Gap);
        }

        /// A skin with its picture and the colour of its rank. `note` stands in the corner, `below` under the name, and a tick marks what is worn or owned.
        bool Tile(int n, Rect r, bool press = true, string note = "", string below = "", bool ticked = false)
        {
            var on = ui.on;
            var q = bag.items[n];
            var ink = bag.ranks[q.rank].color;
            // Pictures lie below all shapes, so the plate leaves room for them
            float high = 112, w = Mathf.Min(r.width - 6, high * Stage.Wide / Stage.High);
            on.Picture(Texture2D.whiteTexture, new Rect(r.x, r.y, r.width, high + 3), new Rect(0, 0, 1, 1), Color.Lerp(new Color(0.12f, 0.13f, 0.1f), ink, 0.35f));
            on.Picture(stage.Skins(), new Rect(r.center.x - w / 2, r.y + 3, w, high), stage.Skin(n), Color.white);
            var fill = Pane;
            if (press) ui.Press(r, ref fill);
            on.Box(r.x, r.y + high + 7, r.width, r.height - high - 7, fill);
            on.Box(r.x, r.y + high + 3, r.width, 4, ink);
            on.Tight(Rubik, new(r.x + 10, r.y + 141), T(q.name), 17, r.width - 20, Paper);
            on.Tight(Rubik, new(r.x + 10, r.y + 163), below != "" ? below : What(q), 15, r.width - 20, below != "" ? Amber : Paper.With(0.65f));
            if (note != "") on.Text(Russo, new(r.xMax - 10, r.y + 27), note, 19, Amber, Side.Right);
            if (ticked) Tick(on, new(r.x + 20, r.y + 20));
            return press && ui.Hit(r);
        }

        /// No font here has this sign.
        static void Tick(Flat on, Vector2 at)
        {
            on.Circle(at, 13, Amber, default);
            on.Line(at + new Vector2(-6.5f, 0), at + new Vector2(-1.5f, 5), 3.5f, Dark);
            on.Line(at + new Vector2(-2, 5), at + new Vector2(6.5f, -5), 3.5f, Dark);
        }

        /// A case in the colours of its kind.
        bool Case(int c, Rect r, string below)
        {
            var fill = Pane;
            ui.Press(r, ref fill);
            ui.on.Plate(r, fill);
            Crate(new(r.center.x, r.y + 62), 1, c);
            ui.on.Tight(Rubik, new(r.x + 10, r.y + 141), T(bag.cases[c].name), 17, r.width - 20, Paper);
            ui.on.Tight(Rubik, new(r.x + 10, r.y + 163), below, 15, r.width - 20, Amber);
            return ui.Hit(r);
        }

        void Crate(Vector2 at, float k, int c)
        {
            var q = bag.cases[c];
            void Box(float x, float y, float w, float h, Color ink) => ui.on.Box(at.x + x * k, at.y + y * k, w * k, h * k, ink);
            Box(-62, -20, 124, 58, q.main);
            Box(-66, -40, 132, 22, q.main.Light(0.18f));
            Box(-46, -40, 14, 78, q.trim);
            Box(32, -40, 14, 78, q.trim);
            Box(-13, -24, 26, 20, q.trim.Light(0.15f));
            Box(-5, -18, 10, 8, new Color(0.08f, 0.09f, 0.07f));
        }

        /// Without an account there is nothing to show but the way to one.
        bool Gate(float x, ref float y, float wide)
        {
            if (bag.p != null) return false;
            y += ui.Note(x, y, wide, T(!bag.known ? Net.NoServer : bag.off ? "Accounts are not set up on this server yet." : "Your level, coins and skins are kept in an account."), 19) + 10;
            if (!bag.off) { if (ui.Button(new Rect(x, y, Mathf.Min(wide, 420), 60), T("Log in"), true)) Go(Account); y += 72; }
            return true;
        }

        /// Asks the server for something and goes on with `then` when it agreed.
        async void Do(Note m, string sound, Action then, Action fail = null)
        {
            if (busy) return;
            busy = true;
            var r = await bag.Act(m);
            busy = false;
            var wrong = Bag.Error(r);
            sounds.Own(wrong != null ? "empty" : sound);
            if (wrong == null) { got = r.TryGetValue("got", out var g) ? g as string : null; then?.Invoke(); }
            else { fail?.Invoke(); said = T(wrong); }
        }
        string got;

        // --- Account ---

        bool Tab(Rect r, string name, bool on) => ui.Button(r, T(name), false, true, 20, null, on ? Amber : default);

        public void Account()
        {
            if (bag.who != "") { Profile(); return; }
            Page("Account", home.Front, (x, y, wide) =>
            {
                wide = Mathf.Min(wide, 640);
                y += ui.Note(x, y, wide, T("Your level, coins and skins are kept in an account."), 18) + 10;
                if (Tab(new Rect(x, y, wide / 2 - 5, 48), "New account", fresh)) fresh = true;
                if (Tab(new Rect(x + wide / 2 + 5, y, wide / 2 - 5, 48), "Log in", !fresh)) fresh = false;
                y += 60;
                ui.Edit("login", new Rect(x, y, wide, 54), ref login, T("Your name"), 14);
                y += 64;
                bool go = ui.Edit("password", new Rect(x, y, wide, 54), ref password, T("Password"), 200, true);
                y += 64;
                if (fresh) y += ui.Note(x, y, wide, T("At least 8 characters. There is no way to recover it yet, so write it down.")) + 10;
                if (ui.Button(new Rect(x, y, wide, 62), T(fresh ? "Create account" : "Log in"), true, !busy) || (go && !busy)) Enter();
                return y + 70;
            });
        }

        async void Enter()
        {
            busy = true;
            var m = await bag.Ask(fresh ? "signup" : "login", new Note { ["name"] = login.Trim(), ["password"] = password, ["look"] = new int[4] });
            busy = false;
            if (bag.who == "") { said = T(Bag.Error(m) ?? Net.NoServer); return; }
            password = "";
            Prefs.name = bag.who;
            Prefs.Save();
            Go(null);
        }

        public void Profile()
        {
            if (bag.p == null) { Account(); return; }
            Page("Your profile", home.Front, (x, y, wide) =>
            {
                var on = ui.on;
                int xp = bag.N("xp"), level = Bag.LevelOf(xp), from = Bag.XpFor(level), to = Bag.XpFor(level + 1);
                on.Tight(Russo, new(x, y + 30), $"{bag.who} · {T(bag.TitleOf(level))} · {T("Level {n}", ("n", level))}", 25, wide, Amber);
                Bar(on, new Rect(x, y + 52, wide - 140, 10), (xp - from) / (float)(to - from));
                on.Text(Rubik, new(x + wide, y + 63), $"{xp - from} / {to - from}", 17, Paper, Side.Right, false);
                y += 86;
                var facts = new[] { ("Matches", "played"), ("Wins", "won"), ("Knockouts", "ko"), ("Best match", "best"), ("Wins in a row", "bestRow"), ("Coins", "coins") };
                float each = (wide - 20) / 3;
                for (int k = 0; k < facts.Length; k++)
                {
                    var r = new Rect(x + k % 3 * (each + 10), y + k / 3 * 84, each, 74);
                    on.Plate(r, Ink);
                    on.Text(Russo, new(r.x + 14, r.y + 36), bag.N(facts[k].Item2).ToString(), 28, Paper, Side.Left, false);
                    on.Tight(Rubik, new(r.x + 14, r.y + 60), T(facts[k].Item1), 16, each - 28, Paper.With(0.65f));
                }
                y += 180;
                if (ui.Button(new Rect(x, y, 300, 52), T("Log out"), false, !busy)) Out();
                return y + 60;
            });
        }

        async void Out()
        {
            busy = true;
            await bag.Ask("logout", new Note());
            busy = false;
            Go(null);
        }

        // --- Inventory and shop ---

        public void Inventory() => Page("Inventory", home.Front, (x, y, wide) =>
        {
            if (Gate(x, ref y, wide)) return y;
            float each = (wide - 20) / 3;
            var tabs = new[] { ("gun", "Weapons"), ("wear", "Clothes"), ("case", "Cases") };
            for (int k = 0; k < 3; k++) if (Tab(new Rect(x + k * (each + 10), y, each, 48), tabs[k].Item2, tab == tabs[k].Item1)) tab = tabs[k].Item1;
            y += 60;
            if (tab == "case") return Grid(bag.cases.Count, x, y, wide, (c, r) => { if (Case(c, r, T("You have {n}", ("n", bag.Cases(c))))) Go(() => Open(c, Inventory)); });
            var mine = bag.items.FindAll(q => bag.Have(q.num) > 0 && (q.kind == "gun") == (tab == "gun"));
            mine.Sort((a, b) => bag.Wearing(a.num) != bag.Wearing(b.num) ? bag.Wearing(a.num) ? -1 : 1 : a.rank != b.rank ? b.rank - a.rank : a.num - b.num);
            if (mine.Count == 0) return y + ui.Note(x, y, wide, T("Nothing here yet. Finish matches, open cases or visit the shop."), 19);
            return Grid(mine.Count, x, y, wide, (k, r) =>
            {
                int n = mine[k].num, have = bag.Have(n);
                if (Tile(n, r, true, have > 1 ? $"×{have}" : "", "", bag.Wearing(n))) Go(() => Detail(n, false));
            });
        });

        public void Shop() => Page("Shop", home.Front, (x, y, wide) =>
        {
            Gate(x, ref y, wide);
            double left = Math.Max(1, Math.Ceiling((bag.day + 1) * 24.0 - DateTimeOffset.UtcNow.ToUnixTimeSeconds() / 3600.0));
            void Head(string text) { ui.on.Text(Rubik, new(x, y + 22), text, 20, Amber); y += 34; }
            Head($"{T("Skins of the day")}. {T("New skins in {h} h", ("h", left))}");
            if (shopDay != bag.day) { shopDay = bag.day; today = bag.Shop(shopDay); }
            y = Grid(today.Count, x, y, wide, (k, r) => { int n = today[k]; if (Tile(n, r, true, "", T("{n} coins", ("n", bag.ranks[bag.items[n].rank].price)), bag.Have(n) > 0)) Go(() => Detail(n, true)); });
            Head(T("Cases"));
            y = Grid(bag.cases.Count, x, y, wide, (c, r) => { if (Case(c, r, T("{n} coins", ("n", bag.price)))) Go(() => Open(c, Shop)); });
            return y + ui.Note(x, y, wide, T("Coins only come from playing. Nothing here costs real money."));
        });
        int shopDay = -1;
        List<int> today;

        /// The large picture of a skin, which turns and can be turned.
        void Show(Item q, Rect r)
        {
            var input = home.app.controls;
            ui.on.Picture(Texture2D.whiteTexture, r, new Rect(0, 0, 1, 1), Color.Lerp(new Color(0.2f, 0.21f, 0.18f), bag.ranks[q.rank].color, 0.3f));
            if (input.holding && r.Contains(input.pointer)) stage.turn += input.drag.x * 0.012f;
            if (q.kind == "gun") { stage.Weapon(ui.on, r, q.gun, q.num + 1); return; }
            var gear = new int[3];
            gear[Array.IndexOf(Bag.Kinds, q.kind)] = q.num + 1;
            if (q.kind == "suit") stage.Fighter(ui.on, r, Prefs.kind, Prefs.arm, Prefs.side, gear);
            else stage.Fighter(ui.on, r, Prefs.kind, Prefs.arm, Prefs.side, gear, 1.25f, 2.0f);
        }

        /// One skin on the soldier or in large, and what can be done with it.
        void Detail(int n, bool buy)
        {
            var q = bag.items[n];
            var rank = bag.ranks[q.rank];
            Action back = buy ? Shop : Inventory;
            Page(q.name, () => { sure = -1; Go(back); }, (x, y, wide) =>
            {
                var on = ui.on;
                int have = bag.Have(n);
                float high = Mathf.Max(210, Size.y - y - 190);
                Show(q, new Rect(x, y, wide, high));
                y += high;
                on.Text(Russo, new(x + wide / 2, y + 22), T(rank.name), 19, rank.color.Light(0.2f), Side.Middle);
                on.Text(Rubik, new(x + wide / 2, y + 48), What(q) + (have > 0 ? " · " + T("You have {n}", ("n", have)) : ""), 19, Paper, Side.Middle);
                y += 62;
                if (buy)
                {
                    if (ui.Button(new Rect(x, y, wide, 62), T("Buy for {n}", ("n", rank.price)), true, !busy && bag.p != null && bag.N("coins") >= rank.price))
                        Do(new Note { ["a"] = "buy", ["id"] = q.id }, "crate", () => { Go(() => Detail(n, false)); said = T("{n} is yours", ("n", T(q.name))); });
                }
                else if (have > 0)
                {
                    bool on1 = bag.Wearing(n);
                    float half = q.earn ? wide : (wide - 12) / 2;
                    if (ui.Button(new Rect(x, y, half, 62), T(on1 ? "Take off" : "Equip"), true, !busy)) Do(new Note { ["a"] = on1 ? "off" : "wear", ["id"] = q.id }, "in1", () => Go(Inventory));
                    // Selling cannot be undone, so it takes a second tap
                    if (!q.earn && ui.Button(new Rect(x + half + 12, y, half, 62), sure == n ? T("Really sell?") : T("Sell for {n}", ("n", rank.price / 4)), false, !busy))
                    {
                        if (sure != n) sure = n;
                        else { sure = -1; Do(new Note { ["a"] = "sell", ["id"] = q.id }, "coin", () => Go(Inventory)); }
                    }
                }
                return y + 66;
            });
        }
        int sure = -1;

        // --- Cases ---

        void Open(int c, Action back) => Page(bag.cases[c].name, () => Go(back), (x, y, wide) =>
        {
            var on = ui.on;
            int have = bag.Cases(c);
            Crate(new(x + 85, y + 52), 1, c);
            on.Text(Rubik, new(x + 190, y + 24), T("You have {n}", ("n", have)), 20, Paper);
            if (ui.Button(new Rect(x + 190, y + 38, wide - 190, 58), T(have > 0 ? "Open case" : "Buy for {n}", ("n", bag.price)), true, !busy && bag.p != null && (have > 0 || bag.N("coins") >= bag.price)))
                Do(new Note { ["a"] = have > 0 ? "open" : "case", ["c"] = c }, have > 0 ? "crate" : "ammo", () => { if (bag.Find(got) >= 0) Spin(c, bag.Find(got), back); });
            y += 110;
            float at = x;
            foreach (var r in bag.ranks)
            {
                var text = $"{T(r.name)} {r.odds}%";
                on.Text(Rubik, new(at, y + 20), text, 16, r.color.Light(0.2f));
                at += Wide(Rubik, text, 16) + 18;
            }
            y += 34;
            var inside = bag.items.FindAll(q => q.box == c);
            inside.Sort((a, b) => a.rank != b.rank ? a.rank - b.rank : a.num - b.num);
            return Grid(inside.Count, x, y, wide, (k, r) => Tile(inside[k].num, r, false));
        });

        /// The strip races past and slows down on the skin that was already drawn.
        void Spin(int c, int won, Action back)
        {
            const int stop = 34;
            const float step = TileW + 10, takes = 4.6f;
            var pool = bag.items.FindAll(q => q.box == c);
            var strip = new List<int>();
            for (int k = 0; k < stop + 5; k++)
            {
                int n = won;
                // Rare things pass by as rarely as they are drawn
                if (k != stop) do n = pool[UnityEngine.Random.Range(0, pool.Count)].num; while (UnityEngine.Random.value * 50 > bag.ranks[bag.items[n].rank].odds);
                strip.Add(n);
            }
            float t = 0, off = UnityEngine.Random.Range(-0.36f, 0.36f) * TileW;
            int last = -1;
            var rank = bag.ranks[bag.items[won].rank];
            bool told = false;
            Go(() => Page(bag.cases[c].name, () => Go(back), (x, y, wide) =>
            {
                var on = ui.on;
                t += Mathf.Min(0.1f, Time.unscaledDeltaTime);
                if (t < takes + 0.5f)
                {
                    float k = 1 - Mathf.Pow(1 - Mathf.Clamp01(t / takes), 4), at = Mathf.Lerp(step, stop * step + TileW / 2 - wide / 2 + off, k);
                    int now = (int)((at + wide / 2) / step);
                    if (now != last) { last = now; sounds.Own("reel", 0.6f); }
                    var was = on.clip;
                    on.clip = new Rect(x, y, wide, TileH + 20);
                    for (int n = Mathf.Max(0, (int)(at / step)); n < strip.Count && n * step - at < wide; n++) Tile(strip[n], new Rect(x + n * step - at, y + 10, TileW, TileH), false);
                    on.clip = was;
                    on.Box(x + wide / 2 - 2, y, 4, TileH + 20, Amber);
                    return y + TileH + 20;
                }
                var q = bag.items[won];
                if (!told) { told = true; sounds.Own(q.rank >= 4 ? "win" : q.rank >= 3 ? "lucky" : "crate"); }
                float high = Mathf.Max(200, Size.y - y - 200);
                Show(q, new Rect(x, y, wide, high));
                y += high;
                on.Text(Russo, new(x + wide / 2, y + 32), T(q.name), 32, Paper, Side.Middle);
                on.Text(Rubik, new(x + wide / 2, y + 60), T(rank.name) + (bag.Have(won) < 2 ? " · " + T("New!") : ""), 21, rank.color.Light(0.2f), Side.Middle);
                y += 76;
                int more = bag.Cases(c), count = more > 0 ? 3 : 2, col = 0;
                bool Next(string text, bool main) { float each = (wide - 12 * (count - 1)) / count; return ui.Button(new Rect(x + col++ * (each + 12), y, each, 60), text, main, !busy); }
                if (Next(T("Equip"), true)) Do(new Note { ["a"] = "wear", ["id"] = q.id }, "in1", () => { tab = q.kind == "gun" ? "gun" : "wear"; Go(Inventory); });
                if (more > 0 && Next(T("Open another ({n})", ("n", more)), false)) Go(() => Open(c, back));
                if (Next(T("Done"), false)) Go(back);
                return y + 64;
            }));
        }

        // --- Missions ---

        public static string TextOf(Bag.Goal q, Rules rules) => T(Texts[q.goal], ("n", q.need), ("c", T(rules.classes[Mathf.Max(0, q.cls)].name)));

        static float Mission(Ui ui, Bag.Goal q, int now, Rules rules, float x, float y, float wide)
        {
            var on = ui.on;
            on.Plate(new Rect(x, y, wide, 62), Ink);
            on.Sign(q.cls >= 0 ? "class" + q.cls : Signs.GetValueOrDefault(q.goal, "badge_star"), new(x + 32, y + 31), 36, Color.white);
            on.Tight(Rubik, new(x + 62, y + 29), TextOf(q, rules), 19, wide - 350, Paper);
            Bar(on, new Rect(x + 62, y + 40, wide - 350, 9), now / (float)q.need);
            if (now >= q.need) Tick(on, new(x + wide - 212, y + 31));
            else on.Text(Russo, new(x + wide - 200, y + 39), $"{now}/{q.need}", 20, Amber, Side.Right, false);
            on.Text(Rubik, new(x + wide - 110, y + 38), $"+{q.xp} XP", 16, Paper.With(0.7f), Side.Right, false);
            Coins(on, new(x + wide - 14, y + 40), q.coins, "+");
            return y + 72;
        }

        public void Progress() => Page("Progress", home.Front, (x, y, wide) =>
        {
            Gate(x, ref y, wide);
            var on = ui.on;
            void Head(string text) { on.Text(Rubik, new(x, y + 22), text, 20, Amber); y += 34; }
            Head($"{T("Missions of the day")}. {T("New ones in {n} h", ("n", 24 - DateTime.UtcNow.Hour))}");
            var list = bag.Missions(bag.day);
            for (int n = 0; n < 3; n++) y = Mission(ui, list[n], Mathf.Min(list[n].need, bag.Done(n)), rules, x, y, wide);
            Head(T("Class mastery"));
            y += ui.Note(x, y, wide, T("Play a class to raise it. Every level brings coins, and some bring a skin for its weapon.")) + 8;
            for (int c = 0; c < 5; c++)
            {
                int xp = bag.Mastery(c), l = bag.MasteryOf(xp);
                on.Sign("class" + c, new(x + 18, y + 20), 32, Paper);
                on.Tight(Rubik, new(x + 46, y + 27), T(rules.classes[c].name), 19, 170, Paper);
                Bar(on, new Rect(x + 226, y + 15, wide - 360, 10), l >= bag.mastery ? 1 : (xp - Bag.MasteryFor(l)) / (float)(Bag.MasteryFor(l + 1) - Bag.MasteryFor(l)));
                on.Text(Rubik, new(x + wide, y + 27), T("Level {n}", ("n", l)), 18, Amber, Side.Right, false);
                y += 42;
            }
            return y;
        });

        // --- After a match ---

        /// What a match has brought, for the screen at its end. Returns where it ends.
        public static float Reward(Ui ui, Note m, Bag bag, Rules rules, float x, float y, float wide)
        {
            var on = ui.on;
            if (!m.TryGetValue("r", out var o) || o is not Note r)
            {
                var text = bag.who == "" ? "Log in to earn levels, coins and skins for your matches." : Bag.Error(m) ?? "No reward this time: you have to play to earn it.";
                on.Plate(new Rect(x, y, wide, 44), Ink);
                on.Tight(Rubik, new(x + wide / 2, y + 28), T(text), 17, wide - 24, Paper, Side.Middle);
                return y + 44;
            }
            int N(string k) => r.TryGetValue(k, out var v) && v is double d ? (int)d : 0;
            int level = N("level"), xp = bag.p != null ? bag.N("xp") : N("from") + N("xp");
            on.Plate(new Rect(x, y, wide, 52), Ink);
            on.Text(Russo, new(x + 14, y + 35), T("Level {n}", ("n", level)), 24, Paper, Side.Left, false);
            float a = x + 32 + Wide(Russo, T("Level {n}", ("n", level)), 24);
            Bar(on, new Rect(a, y + 21, x + wide - 250 - a, 10), (xp - Bag.XpFor(level)) / (float)(Bag.XpFor(level + 1) - Bag.XpFor(level)));
            on.Text(Rubik, new(x + wide - 130, y + 34), T("+{n} XP", ("n", N("xp"))), 21, Amber, Side.Right, false);
            Coins(on, new(x + wide - 14, y + 35), N("coins"), "+");
            y += 62;
            void Say(string text, Color c) { on.Text(Rubik, new(x + 4, y + 18), text, 18, c); y += 28; }
            if (level > Bag.LevelOf(N("from"))) Say(T("New level! You also get a case and 100 coins."), Amber);
            var list = bag.Missions(bag.p != null ? Pack.I(Pack.D(bag.p["daily"])["day"]) : bag.day);
            if (r.TryGetValue("missions", out var ms) && ms is List<object> all)
                for (int n = 0; n < all.Count && n < list.Count; n++)
                {
                    var q = Pack.D(all[n]);
                    if (Pack.I(q["to"]) > Pack.I(q["from"])) y = Mission(ui, list[n], Pack.I(q["to"]), rules, x, y, wide);
                }
            if (r.TryGetValue("mastery", out ms) && ms is List<object> up)
                foreach (var q in up) Say(T("{c}: mastery level {n}", ("c", T(rules.classes[Pack.I(Pack.L(q)[0])].name)), ("n", Pack.I(Pack.L(q)[1]))), Paper);
            var won = new List<object>();
            if (r.TryGetValue("earned", out ms) && ms is List<object> earned) won.AddRange(earned);
            if (r.TryGetValue("item", out var item) && item != null) won.Add(item);
            foreach (var id in won)
                if (bag.Find(id as string) is var n && n >= 0) Say(T("New skin: {n}", ("n", T(bag.items[n].name))), bag.ranks[bag.items[n].rank].color.Light(0.2f));
            if (r.TryGetValue("case", out var box) && box is double c) Say($"{T("Dropped")}: {T(bag.cases[(int)c].name)}", Paper);
            return y;
        }
    }
}
