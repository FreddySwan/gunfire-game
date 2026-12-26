using System;
using System.Collections.Generic;
using UnityEngine;
using static Gunfire.Flat;
using static Gunfire.Ui;
using static Gunfire.Words;

namespace Gunfire
{
    /// The main menu: a fighter of the chosen class in front of a map, the way into a match, and everything around it.
    public partial class Home : IScreen
    {
        public static readonly string[] Levels = { "Easy", "Normal", "Hard" };

        public readonly Main app;
        public readonly Ui ui;
        readonly Net net;
        readonly Bag bag;
        readonly Vault vault;
        /// What is drawn now, and what the way back leads to. The first page is null.
        Action page;
        /// What went wrong with the connection.
        string why, code = "";

        public Home(Main main, string wrong)
        {
            app = main;
            ui = app.ui;
            net = app.net;
            bag = app.bag;
            vault = new Vault(this);
            why = wrong ?? "";
            app.cam.cullingMask = 0;
            app.controls.Give(false);
            app.controls.menu = Back;
            net.lobby += Lobby;
            if (why != "" || net.Busy) page = Online;
            Updater.Look();
        }

        public void Close()
        {
            net.lobby -= Lobby;
            app.controls.menu = () => { };
            app.stage.Close();
        }

        public void Away() { }

        void Lobby() { if (net.Busy) page = Online; }

        /// The back button of a phone, or Escape.
        void Back()
        {
            if (page == null) { if (Application.platform == RuntimePlatform.Android) Application.Quit(); }
            else if (page == Online) Leave();
            else Go(null);
        }

        public void Go(Action to) { page = to; vault.Hush(); ui.ToTop("page"); }

        public void Frame(float dt, bool resized)
        {
            app.music.Turn(Mood.Menu);
            if (Layout.Open) { Layout.Draw(ui, app.controls); return; }
            var map = Map();
            var all = new Rect(0, 0, Size.x, Size.y);
            var photo = app.Card(net.room != null && page != null ? Picked() ?? map.id : map.id);
            if (photo) app.back.Picture(photo, all, Cover(photo, all), Color.white);
            else app.back.Box(all, new Color(0.078f, 0.094f, 0.066f));
            if (page == null) Front(map);
            else
            {
                // The shade lies on the lower sheet, so that it does not cover the pictures of the page
                app.back.Box(all, Night);
                page();
            }
        }

        string Picked() { int n = Pack.I(net.room["map"]); return n < 0 ? null : app.maps[n].id; }

        Main.Place Map() => Prefs.mode == 1 && page == null && app.maps.Find(m => m.id == Feast) is Main.Place yule ? yule : app.maps.Find(m => m.id == Prefs.map) ?? app.maps[0];

        static readonly string[] Modes = { "Battle for points", "Hide and seek", "Bomb", "Boss raid" };
        static readonly string[] Tells = { "", "", "Rounds without a way back: one side plants a bomb at one of two points, the other one stops it. The sides change their tasks after three rounds.", "Everybody together: four waves of enemies, then a boss. The team shares its lives." };

        /// The map with things to turn into.
        const string Feast = "yule";

        // --- The first page ---

        void Front(Main.Place map)
        {
            var on = ui.on;
            var shade = new Color(0.05f, 0.06f, 0.04f, 0.92f);
            app.back.Quad(new(0, 0), new(Size.x * 0.72f, 0), new(Size.x * 0.72f, Size.y), new(0, Size.y), shade, shade.With(0));
            float edge = 26 + Inset, wide = Mathf.Min(430, Size.x * 0.4f);
            var room = new Rect(edge + wide, 0, Size.x - edge * 2 - wide - 190, Size.y);
            if (app.controls.holding && room.Contains(app.controls.pointer)) app.stage.turn += app.controls.drag.x * 0.012f;
            app.stage.Fighter(on, room, Prefs.kind, Prefs.arm, Prefs.side, bag.Gear());

            float y = ui.Scroll("front", new Rect(edge, 0, wide, Size.y)) + 18;
            Logo(new(edge, y), wide);
            y += Mathf.Min(wide, 390) / Flat.LogoForm + 34;
            if (Updater.Label(out bool ready) is string news)
            {
                if (ui.Button(new Rect(edge, y, wide, 52), news, ready, ready, 18)) Updater.Press();
                y += 62;
            }
            if (ui.Edit("name", new Rect(edge, y, wide, 48), ref Prefs.name, T("Your name"), 14)) Prefs.Save();
            if (Prefs.name.Length > 14) Prefs.name = Prefs.name[..14];
            y += 58;
            if (ui.Button(new Rect(edge, y, wide, 68), T("Play against bots"), true, true, 26)) { Prefs.Save(); app.Fight(map.id); return; }
            y += 78;
            if (net.there) { if (ui.Button(new Rect(edge, y, wide, 54), T("With friends"))) { why = ""; Go(Online); } y += 64; }
            bool Half(int k, string title, string value) => ui.Field(new Rect(edge + k * (wide + 10) / 2, y, (wide - 10) / 2, 62), T(title), value);
            if (ui.Field(new Rect(edge, y, wide, 62), T("Mode"), T(Modes[Prefs.mode]))) { Prefs.mode = (Prefs.mode + 1) % Modes.Length; Prefs.Save(); return; }
            y += 72;
            if (Prefs.mode != 1)
            {
                if (Prefs.mode > 1) y += ui.Note(edge, y, wide, T(Tells[Prefs.mode]), 16) + 10;
                if (Half(0, "Map", T(map.name))) Go(() => Maps(Prefs.map, n => { Prefs.map = app.maps[n].id; Prefs.Save(); Go(null); }, () => Go(null)));
                if (Half(1, "Class", T(app.rules.classes[app.rules.Fit(Prefs.kind)].name))) Go(Classes);
                y += 72;
            }
            else y += ui.Note(edge, y, wide, T("One player seeks. The others turn into things on the map and hide."), 16) + 10;
            if (Half(0, "Bots", T(Levels[Prefs.level]))) { Prefs.level = (Prefs.level + 1) % 3; Prefs.Save(); }
            if (Prefs.mode == 3) Prefs.side = 0;
            else if (Half(1, Prefs.mode == 1 ? "Your role" : "Side", T(Prefs.mode == 1 ? Prefs.side == 0 ? "Seeker" : "Hider" : Prefs.side == 0 ? "Raiders" : "Wardens"))) { Prefs.side = 1 - Prefs.side; Prefs.Save(); }
            y += 72;
            if (ui.Button(new Rect(edge, y, wide, 52), T("Classes and vehicles"), icon: "guide")) { about = app.rules.Fit(Prefs.kind); held = 0; ui.ToTop("guide list"); ui.ToTop("guide text"); Go(Guide); }
            y += 62;
            if (ui.Button(new Rect(edge, y, wide, 52), T("Settings"))) Go(Setup);
            y += 62;
            if (ui.Button(new Rect(edge, y, (wide - 10) / 2, 52), T("Controls"))) Go(Keys);
            if (ui.Button(new Rect(edge + (wide + 10) / 2, y, (wide - 10) / 2, 52), T("How to play"))) Go(Help);
            ui.EndScroll("front", y + 70);
            Corner(edge);
        }

        /// The logo, and what the game is about.
        void Logo(Vector2 at, float wide)
        {
            float w = Mathf.Min(wide, 390);
            ui.on.Logo(new(at.x, at.y, w, w / Flat.LogoForm));
            ui.on.Tight(Rubik, new(at.x + 2, at.y + w / Flat.LogoForm + 21), T("Take and hold the points"), 15, wide, Paper.With(0.8f));
        }

        /// The account, and what belongs to it, on the right.
        void Corner(float edge)
        {
            // Accounts live on the server, so without one there is nothing to show
            if (!bag.known && !net.there) return;
            const float wide = 230;
            float x = Size.x - edge - wide, y = 18;
            if (bag.p != null) { if (ui.Field(new Rect(x, y, wide, 62), bag.who, T("Level {n}", ("n", Bag.LevelOf(bag.N("xp")))))) Go(vault.Profile); y += 72; }
            else { if (ui.Button(new Rect(x, y, wide, 52), T("Log in"))) Go(vault.Account); y += 62; }
            int left = bag.MissionsLeft;
            foreach (var (name, to) in new (string, Action)[] { ("Inventory", vault.Inventory), ("Shop", vault.Shop), ("Progress", vault.Progress) })
            {
                if (ui.Button(new Rect(x, y, wide, 52), T(name) + (name == "Progress" && left > 0 ? $" ({left})" : ""))) Go(to);
                y += 62;
            }
        }

        // --- Pages behind it ---

        /// A page that can be longer than the screen. `inside` gets the left upper corner and the width, and returns where it ends.
        public void Sheet(string title, Action back, Func<float, float, float, float> inside, Action<Rect> beside = null)
        {
            if (ui.Sheet(title, out var r)) { back(); return; }
            beside?.Invoke(new Rect(r.xMax - 230, 18, 230, 48));
            float y = ui.Scroll("page", r);
            ui.EndScroll("page", inside(r.x, y, r.width) + 12);
        }

        public void Front() => Go(null);

        /// All maps with a photo. `take` hears the number of the chosen one.
        void Maps(string chosen, Action<int> take, Action back, bool few = false) => Sheet(T("Map"), back, (x, y, wide) =>
        {
            // Those that the server does not know come last
            int count = few ? app.maps.FindAll(m => !m.alone).Count : app.maps.Count;
            float each = (wide - 24) / 3, tall = each * 0.6f;
            for (int n = 0; n < count; n++)
            {
                var m = app.maps[n];
                bool now = m.id == chosen;
                var r = new Rect(x + n % 3 * (each + 12), y + n / 3 * (tall + 12), each, tall);
                var photo = app.Card(m.id);
                if (photo) ui.on.Picture(photo, r, Cover(photo, r), Color.white);
                ui.on.Box(r.x, r.yMax - 58, r.width, 58, new Color(0.05f, 0.06f, 0.04f, 0.8f));
                ui.on.Tight(Russo, new(r.x + 14, r.yMax - 32), T(m.name), 21, r.width - 28, now ? Amber : Paper);
                ui.on.Tight(Rubik, new(r.x + 14, r.yMax - 12), $"{T("{n} points on the map", ("n", m.points))} · {m.w * 2}×{m.h * 2} {T("m")}", 14, r.width - 28, Paper.With(0.8f));
                if (now) ui.on.Plate(r, default, 8, Amber, 4);
                if (ui.Hit(r)) take(n);
            }
            return y + (count + 2) / 3 * (tall + 12);
        });

        void Classes() => Sheet(T("Choose your class"), Front, (x, y, wide) =>
        {
            var on = ui.on;
            foreach (var c in app.rules.classes)
            {
                // Those with a vehicle of their own are bought during a match
                if (c.gone || c.ride != null) continue;
                float arms = c.arms.Length * 132, text = wide - arms - 100;
                float high = 104, top = y;
                // The plate lies below the words, so its height is known one picture later at most
                float need = tall.TryGetValue(c.num, out var t) ? t : high;
                on.Plate(new Rect(x, y, wide, need), c.price > 0 ? new Color(0.2f, 0.17f, 0.09f, 0.92f) : Pane, 8, c.num == Prefs.kind ? Amber : default);
                on.Sign("class" + c.num, new(x + 42, y + 48), 54, Paper);
                on.Tight(Russo, new(x + 82, y + 30), T(c.name) + (c.price > 0 ? "   " + T("cost {n}", ("n", c.price)) : ""), 22, text, c.price > 0 ? Amber : Paper);
                float end = y + 38 + ui.Note(x + 82, y + 38, text, $"{T(c.blurb)}. {T(c.skill.name)}: {T(c.skill.blurb)}.{(c.other != null ? $" {T(c.other.skill.name)}: {T(c.other.skill.blurb)}." : "")}{(string.IsNullOrEmpty(c.flaw) ? "" : $" {T("Weakness")}: {T(c.flaw)}.")}", 15);
                tall[c.num] = Mathf.Max(high, end - top + 12);
                for (int n = 0; n < c.arms.Length; n++)
                {
                    if (!Deploy.Arm(ui, new Rect(x + wide - arms + n * 132, y + 8, 124, 88), app.rules.guns[c.arms[n]], c.num == Prefs.kind && n == Prefs.arm, c.price == 0)) continue;
                    Prefs.kind = c.num;
                    Prefs.arm = n;
                    Prefs.Save();
                    Go(null);
                }
                y += need + 10;
            }
            return y;
        });
        readonly Dictionary<int, float> tall = new();

        void Setup() => Sheet(T("Settings"), Front, (x, y, wide) => Settings.Draw(ui, app.meter, app.controls.touch, x + (wide - Mathf.Min(wide, 860)) / 2, y, Mathf.Min(wide, 860), () => { app.testing = true; Prefs.Save(); app.Fight(Prefs.map); }));

        void Keys() => Sheet(T("Controls"), Front, (x, y, wide) => Manual.Draw(ui, app.rules, app.controls.touch, null, x, y, wide));

        void Help() => Sheet(T("How to play"), Front, (x, y, wide) =>
        {
            void Head(string text) { ui.on.Text(Russo, new(x, y + 26), T(text), 23, Amber); y += 38; }
            void Say(string text) => y += ui.Note(x, y, wide, T(text), 18) + 8;
            Head("What is the fight about?");
            Say("Nobody owns the island of Saltwick, and both sides want it. Whoever holds the harbour, the fuel depot and the mountain posts controls the strait.");
            Say("It is all an exercise. Whoever is knocked out is back in the fight a few seconds later.");
            void Line(string icon, string name, string text)
            {
                ui.on.Sign(icon, new(x + 18, y + 18), 34, Paper);
                y += Mathf.Max(40, ui.Note(x + 50, y + 5, wide - 50, $"{T(name)}: {T(text)}.", 18) + 8);
            }
            Head("Skills");
            var told = new HashSet<Skill>();
            foreach (var c in app.rules.classes)
                foreach (var k in new[] { c, c.other })
                    if (k != null && !c.gone && told.Add(k.skill)) Line(k.skill.id, k.skill.name, k.skill.blurb);
            Head("Grenades");
            for (int n = 0; n < app.rules.nades.Count; n++) Line("nade" + n, app.rules.nades[n].name, app.rules.nades[n].blurb);
            Head("Weapons and grenades");
            Line("fire", "Change weapon", app.controls.touch ? "tap the weapon button for the next one, or hold it and slide to the one you want" : "1 to 3, X or the wheel");
            Line("nade0", "Change grenade", app.controls.touch ? "hold the grenade button and slide to the one you want. A tap throws, holding and moving at once aims" : "4 to 7, then G throws");
            Line("zoom", "Aim", "you look through the sight of every weapon. The scopes of Ghost and Longbow bring things 3 and 4 times closer");
            var ninja = app.rules.classes.Find(c => c.ninja && !c.gone);
            if (ninja != null) Line("class" + ninja.num, ninja.name, "jump again beside a wall to kick yourself off it, up to three times. Your steps make no noise");
            Line("night", "Night vision", app.controls.touch ? "the button with goggles. It sees far through any smoke, but only a few steps outside of it" : "N. It sees far through any smoke, but only a few steps outside of it");
            Head("Modes");
            Line("nade0", "Bomb", Tells[2]);
            Line("class4", "Boss raid", Tells[3]);
            Head("Houses");
            Line("enter", "Houses on Dust Plain and White Airfield", "go in through the doors, up the stairs, and shoot from the windows. Bullets break glass and furniture, explosions also tear holes into walls, floors and stairs. Jump to climb through a window");
            Head("Vehicles on open maps");
            Line("enter", "Get in", app.controls.touch ? "the button with a door appears beside a vehicle, and the one with a seat changes places" : "E beside a vehicle, X changes places, Space brakes");
            foreach (var c in Make.All) Line(c.id, c.name, c.about);
            Line("flares", "Helicopter", app.controls.touch ? "the stick flies, the buttons with arrows go up and down, and the one with a weapon changes between the gun and rockets" : "W A S D fly, Space goes up, C down, X changes between the gun and rockets");
            Line("strike", "Artillery", "stop, open the strike map with the fire button and tap an enemy that your team has found. Helicopters can be hit too, but flares lead the missiles away");
            Line("command", "Commander", app.controls.touch ? "the button with the tablet opens a map: choose bombs or supplies, tap a place and send the plane. Everybody close to you heals and hits harder" : "F opens the tablet: choose bombs or supplies, click a place and send the plane. Everybody close to you heals and hits harder");
            Line("drone", "Drone", "the picture fades towards the edge of the signal. Beyond it you have 6 seconds to turn back, or the drone is lost");
            Line("rover", "Ground drone", app.controls.touch ? "the stick drives, the fire button shoots. Everybody of the team inside the ring gets better" : "W A S D drive, the mouse aims and shoots, R loads, F brings you back. Everybody of the team inside the ring gets better");
            Line("missile", "Harpoon", "take it from a rack on the map, keep a vehicle in the sight until it locks on, then fire");
            return y;
        });

        // --- Games with friends ---

        void Online() { if (net.room == null) Door(); else Room(); }

        void Leave() { net.Leave(); why = ""; Go(null); }

        void Enter(string to) { why = ""; net.Enter(to); }

        /// Opens a room or goes into one.
        void Door() => Sheet(T("With friends"), Leave, (x, y, wide) =>
        {
            var on = ui.on;
            wide = Mathf.Min(wide, 760);
            if (why != "") y += ui.Note(x, y, wide, T(why), 20, Red) + 10;
            if (net.Busy) { on.Text(Rubik, new(x, y + 30), T("Connecting") + "…", 26, Amber); return y + 50; }
            y += ui.Note(x, y, wide, T("Create a room and send its code to your friends. Bots take the empty places."), 18) + 12;
            if (ui.Button(new Rect(x, y, wide, 68), T("Create a room"), true)) Enter("");
            y += 88;
            y += ui.Note(x, y, wide, T("Or enter a friend's code"), 18) + 10;
            bool go = ui.Edit("code", new Rect(x, y, 260, 62), ref code, T("Room code"), 5, false, 28, true);
            if (ui.Button(new Rect(x + 272, y, 200, 62), T("Join")) || go)
            {
                if (code.Trim().Length == 5) Enter(code.Trim());
                else why = "Room codes have 5 letters.";
            }
            return y + 70;
        });

        /// The room before a match: who plays on which side, and what the host has chosen.
        void Room()
        {
            why = "";
            var r = net.room;
            bool host = net.Hosting;
            int map = Pack.I(r["map"]), level = Pack.I(r["level"]);
            var key = (string)r["code"];
            Sheet($"{T("Room code")}: {key}", Leave, (x, y, wide) =>
            {
                float half = (wide - 12) / 2;
                bool hunt = r.TryGetValue("hunt", out var seek) && seek is true;
                int mode = r.TryGetValue("mode", out var play) ? Pack.I(play) : hunt ? 1 : 0;
                if (seek != null)
                {
                    if (ui.Field(new Rect(x, y, wide, 62), T("Mode"), T(Modes[mode]), host)) net.Say("mode", ("mode", (mode + 1) % Modes.Length));
                    y += 74;
                }
                if (hunt) ui.Field(new Rect(x, y, half, 62), T("Map"), T(app.maps.Find(m => m.id == Feast)?.name ?? ""), false);
                else if (ui.Field(new Rect(x, y, half, 62), T("Map"), map < 0 ? T("Random") : T(app.maps[map].name), host)) Go(() => Maps(map < 0 ? "" : app.maps[map].id, n => { net.Say("map", ("map", n)); Go(Online); }, () => Go(Online), !net.Full));
                if (ui.Field(new Rect(x + half + 12, y, half, 62), T("Bot difficulty"), T(Levels[Mathf.Clamp(level, 0, 2)]), host)) net.Say("bots", ("level", (level + 1) % 3));
                y += 74;
                var all = Pack.L(r["players"]).ConvertAll(Pack.D);
                // Older servers do not know how many bots there should be, and fill all places
                int places = Mathf.Max(0, (mode == 3 ? 1 : 2) * Match.Squad - all.Count), bots = r.TryGetValue("bots", out var told) ? Mathf.Min(Pack.I(told), places) : -1;
                if (bots >= 0)
                {
                    // With all places taken by bots they also take those that people leave
                    void Many(int n) => net.Say("bots", ("level", level), ("n", n >= places ? Match.Squad * 2 : n));
                    ui.on.Plate(new Rect(x, y, wide, 56), Ink, 8);
                    ui.on.Tight(Rubik, new(x + 16, y + 35), T("Number of bots"), 21, wide - 230, Paper);
                    if (ui.Button(new Rect(x + wide - 200, y + 5, 60, 46), "−", enabled: host && bots > 0, size: 28)) Many(bots - 1);
                    ui.on.Tight(Russo, new(x + wide - 102, y + 37), bots.ToString(), 25, 70, Paper, Side.Middle);
                    if (ui.Button(new Rect(x + wide - 65, y + 5, 60, 46), "+", enabled: host && bots < places, size: 28)) Many(bots + 1);
                    y += 68;
                }
                if (hunt || mode == 3)
                {
                    float room = 52 + (all.Count + 1) / 2 * 27;
                    ui.on.Plate(new Rect(x, y, wide, room), Ink, 8);
                    ui.on.Tight(Russo, new(x + 14, y + 32), T("Players"), 22, half, Amber);
                    for (int k = 0; k < all.Count; k++) ui.on.Tight(Rubik, new(x + 14 + k % 2 * half, y + 62 + k / 2 * 27), (string)all[k]["name"] + (Equals(all[k]["id"], r["host"]) ? $" ({T("host")})" : ""), 20, half - 28, Equals(all[k]["id"], r["you"]) ? Amber : all[k]["on"] is true ? Paper : Paper.With(0.4f));
                    y += room + 12;
                }
                for (int side = 0; side < 2 && !hunt && mode != 3; side++)
                {
                    var team = all.FindAll(p => Pack.I(p["squad"]) == side);
                    bool mine = team.Exists(p => Equals(p["id"], r["you"]));
                    var box = new Rect(x + side * (half + 12), y, half, 262);
                    ui.on.Plate(box, Ink, 8, mine ? Sides[side] : default);
                    ui.on.Tight(Russo, new(box.x + 14, box.y + 36), T(side == 0 ? "Raiders" : "Wardens"), 23, half - 220, Sides[side].Light(0.3f));
                    if (!mine && ui.Button(new Rect(box.xMax - 198, box.y + 8, 190, 44), T("Switch side"), size: 18)) net.Say("squad", ("squad", side));
                    float at = box.y + 78;
                    foreach (var p in team)
                    {
                        ui.on.Tight(Rubik, new(box.x + 14, at), (string)p["name"] + (Equals(p["id"], r["host"]) ? $" ({T("host")})" : ""), 20, half - 28, Equals(p["id"], r["you"]) ? Amber : p["on"] is true ? Paper : Paper.With(0.4f));
                        at += 25;
                    }
                }
                if (!hunt && mode != 3) y += 274;
                if (ui.Button(new Rect(x, y, wide, 66), T(host ? "Start game" : "Waiting for the host"), true, host)) net.Say("start");
                y += 76;
                return y + ui.Note(x, y, wide, T(mode > 1 ? Tells[mode] : hunt ? "One player seeks, another one every round. The others turn into things and hide. The next round starts by itself." : bots >= 0 ? "The bots are shared out so that the teams are even, with up to eight on each side." : "Bots fill the empty spots, eight on each side."), 16);
            }, at => { if (ui.Button(at, T("Copy the code"), size: 18)) Typing.Copy(key); });
        }
    }
}
