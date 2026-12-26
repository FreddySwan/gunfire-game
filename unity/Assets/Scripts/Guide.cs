using System.Collections.Generic;
using UnityEngine;
using static Gunfire.Flat;
using static Gunfire.Ui;
using static Gunfire.Words;

namespace Gunfire
{
    /// The guide: every class and every vehicle with its model, its numbers, and what it is good and bad at.
    public partial class Home
    {
        /// What is looked at: the number of a class, or that of a vehicle after 100, and the weapon in the hands.
        int about, held;
        const int Cars = 100;

        void Guide()
        {
            var on = ui.on;
            if (ui.Sheet(T("Classes and vehicles"), out var r)) { Go(null); return; }
            float list = Mathf.Clamp(r.width * 0.23f, 190, 270), text = r.width * 0.4f, middle = r.width - list - text - 32;

            // Everything there is, on the left
            float y = ui.Scroll("guide list", new Rect(r.x, r.y, list, r.height));
            void Head(string name) { on.Tight(Rubik, new(r.x + 4, y + 18), T(name), 15, list, Paper.With(0.65f)); y += 26; }
            void Row(int n, string icon, string name, int price)
            {
                if (ui.Button(new Rect(r.x, y, list, 42), T(name), about == n, true, 17, null, default, Side.Left, icon)) { about = n; held = 0; app.stage.turn = 0; ui.ToTop("guide text"); }
                if (price > 0) on.Text(Rubik, new(r.x + list - 8, y + 14), price.ToString(), 11, about == n ? Dark : Amber, Side.Right, false);
                y += 47;
            }
            Head("Classes");
            foreach (var c in app.rules.classes) if (!c.gone) Row(c.num, "class" + c.num, c.name, c.price);
            Head("Vehicles");
            for (int n = 0; n < Make.All.Length; n++) if (!Make.All[n].bought) Row(Cars + n, Make.All[n].id, Make.All[n].name, 0);
            ui.EndScroll("guide list", y + 6);

            // The model in the middle. A finger turns it
            var kind = about < Cars ? app.rules.classes[about] : null;
            var make = kind == null ? Make.All[about - Cars] : kind.ride != null ? Make.Of(kind.ride) : null;
            var room = new Rect(r.x + list + 16, r.y, middle, r.height - 30);
            // Below the picture, because plates lie above all pictures of a sheet
            app.back.Plate(new Rect(room.x, room.y, room.width, r.height), new Color(0.11f, 0.13f, 0.095f, 0.9f), 8);
            if (app.controls.holding && room.Contains(app.controls.pointer)) app.stage.turn += app.controls.drag.x * 0.012f;
            if (make != null) app.stage.Vehicle(on, room, make, Prefs.side);
            else app.stage.Fighter(on, room, about, held, Prefs.side, bag.Gear());
            on.Tight(Rubik, new(room.center.x, r.yMax - 12), T("Turn it with a finger or the mouse"), 13, middle - 16, Paper.With(0.55f), Side.Middle);

            // Its numbers on the right
            float x = r.xMax - text;
            y = ui.Scroll("guide text", new Rect(x, r.y, text, r.height));
            wide = text - 10;
            left = x;
            top = y;
            on.Tight(Russo, new(x, top + 24), T(kind?.name ?? make.name), 25, wide, Amber);
            top += 34;
            on.Tight(Rubik, new(x, top + 13), kind == null ? T("On open maps, whoever gets in first") : kind.price == 0 ? T("Free class") : T(make != null ? "Class for {n} points, only on open maps" : "Class for {n} points", ("n", kind.price)), 14, wide, Paper.With(0.65f));
            top += 24;
            Say(kind?.blurb ?? make.about, Paper);
            if (kind != null && kind.flaw != "") Say($"{T("Weakness")}: {T(kind.flaw)}", Num.Hex(0xff9a80));
            if (make != null) Vehicle(make); else Soldier(kind);
            if (kind != null) foreach (var s in kind.other != null ? new[] { kind.skill, kind.other.skill } : new[] { kind.skill }) Trick(s);
            ui.EndScroll("guide text", top + 10);
        }

        float left, top, wide;

        void Say(string what, Color c) => top += ui.Note(left, top, wide, T(what) + ".", 15, c) + 6;

        void Title(string name) { ui.on.Tight(Russo, new(left, top + 24), T(name), 17, wide, Amber); top += 34; }

        /// A name, a number and a bar that shows how much that is compared with the most there is.
        void Bar(string name, string value, float k, Color? ink = null)
        {
            var on = ui.on;
            on.Tight(Rubik, new(left, top + 14), T(name), 14, wide * 0.42f, Paper.With(0.8f));
            on.Plate(new Rect(left + wide * 0.44f, top + 5, wide * 0.3f, 8), Color.white.With(0.13f), 4);
            if (k > 0.02f) on.Plate(new Rect(left + wide * 0.44f, top + 5, wide * 0.3f * Mathf.Clamp01(k), 8), ink ?? Amber, 4);
            on.Tight(Rubik, new(left + wide, top + 14), value, 14, wide * 0.24f, Paper, Side.Right);
            top += 23;
        }

        /// From green over yellow to red.
        static Color Risk(float k) => k < 0.35f ? Green : k < 0.8f ? Amber : Red;

        static string One(float v) => v.ToString(v < 10 && v % 1 > 0.04f ? "0.0" : "0", System.Globalization.CultureInfo.InvariantCulture);

        void Soldier(Kind c)
        {
            Title("Protection");
            Bar("Health", One(c.hp), c.hp / 200, Green);
            Bar("Armor", One(c.armor), c.armor / 150, Sky);
            if (c.armor > 0) Bar("Armor stops", $"{c.soak * 100:0}%", c.soak, Sky);
            Bar("Running", $"{One(5.4f * c.speed)} {T("m/s")}", 5.4f * c.speed / 7);
            Title("Weapons");
            var on = ui.on;
            for (int n = 0; n < c.arms.Length; n++)
            {
                var g = app.rules.guns[c.arms[n]];
                if (c.arms.Length > 1 && Deploy.Arm(ui, new Rect(left + n * (wide + 6) / c.arms.Length, top, (wide + 6) / c.arms.Length - 6, 72), g, n == held)) held = n;
            }
            if (c.arms.Length > 1) top += 82;
            Arm(app.rules.guns[c.arms[Mathf.Min(held, c.arms.Length - 1)]]);
        }

        /// What a sort of weapon is good for.
        public static readonly Dictionary<string, (string name, string text)> Families = new()
        {
            ["pistol"] = ("Pistol", "Light and ready at once, but weak from afar"), ["smg"] = ("Submachine gun", "Light and fast, stays accurate on the run, weak beyond 15 metres"), ["rifle"] = ("Rifle", "Good at every distance, best from behind the sights"),
            ["marksman"] = ("Marksman rifle", "Precise through the scope, wild from the hip"), ["sniper"] = ("Sniper rifle", "One shot decides. Useless without the scope, slow to raise"), ["shotgun"] = ("Shotgun", "Final up close, harmless across the street"),
            ["lmg"] = ("Machine gun", "Heavy and wild while you stand. Crouch and it becomes steady"), ["launcher"] = ("Launcher", "Heavy, slow to raise, and strong against vehicles and groups"), ["special"] = ("Special weapon", "Works like nothing else, but only up close"), ["melee"] = ("Melee", "You run fastest with it"),
        };

        void Arm(Gun g)
        {
            Say($"{T(g.name)}: {T(g.blurb)}", Paper.With(0.8f));
            if (!string.IsNullOrEmpty(g.family) && Families.TryGetValue(g.family, out var about)) Say($"{T(about.name)}. {T(about.text)}", Amber.With(0.9f));
            bool twelve = g.id is "salvo" or "flak";
            Bar("Damage", (g.pellets > 1 ? $"{g.pellets}×" : "") + One(g.dmg), g.dmg * g.pellets / 140);
            if (g.blast > 0) Bar("Blast", $"{One(g.blast)} {T("m")}", g.blast / 6);
            if (!twelve && g.kind != Way.Melee) Bar("Shots a second", One(g.rate), g.rate / 14);
            if (g.mag > 0 && g.kind != Way.Melee) Bar(twelve ? "Rockets at once" : "Magazine", g.mag.ToString(), g.mag / 100f);
            if (g.reload > 0 && g.kind != Way.Melee) Bar("Reload", $"{One(g.reload)} {T("s")}", g.reload / (twelve ? 30 : 6), Num.Hex(0xd98a5a));
            Bar("Range", $"{One(Mathf.Min(g.reach, 300))} {T("m")}", g.reach / 130);
            if (g.family is not (null or "" or "melee")) { Bar("Steady when crouched", $"−{g.crouch * 100:0}%", g.crouch, Green); Bar("Ready after", $"{One(g.draw)} {T("s")}", g.draw, Num.Hex(0xd98a5a)); Bar("Pace while shooting", $"{g.walk * 100:0}%", g.walk); }
            if (g.zoom > 1.05f) Bar("Zoom", $"{One(g.zoom)}×", g.zoom / 5);
        }

        void Vehicle(Make m)
        {
            Title("Protection");
            Bar("Hull", One(m.hp), m.hp / 800, Green);
            Bar("Damage from bullets", $"{m.thin * 100:0}%", m.thin, Risk(m.thin));
            Bar("From armour-piercing rounds", $"{m.pen * 100:0}%", m.pen, Risk(m.pen));
            Bar("From explosions", $"{m.boom * 100:0}%", m.boom / 1.7f, Risk(m.boom));
            var hunter = app.rules.guns[app.rules.missile];
            Bar("Harpoon missiles to destroy it", Mathf.CeilToInt(m.hp / (300 + hunter.dmg * m.boom)).ToString(), m.hp / 1000, Green);
            Title("On the move");
            Bar("Speed", $"{m.fast * 3.6f:0} {T("km/h")}", m.fast / 21);
            Bar("Seats", (m.solo ? 1 : m.guns.Length).ToString(), m.guns.Length / 4f);
            if (m.most < 9) Bar("At a time on each side", m.most.ToString(), m.most / 2f);
            void Gun(string id, string name) { Title(name); Arm(app.rules.guns.Find(g => g.id == id)); }
            if (m.id == "battery") { Gun("salvo", "Against vehicles and groups"); Bar("Against vehicles", "+105", 0.75f); Gun("flak", "Against helicopters"); Bar("Hit on a helicopter", "+130", 0.9f); return; }
            foreach (var id in m.guns) if (id != null) Gun(id, app.rules.guns.Find(g => g.id == id).name);
            if (m.more != null) Gun(m.more, app.rules.guns.Find(g => g.id == m.more).name);
        }

        void Trick(Skill s)
        {
            Title(s.name);
            ui.on.Sign(s.id, new(left + 17, top + 17), 32, Paper);
            top += Mathf.Max(38, ui.Note(left + 44, top, wide - 44, T(s.blurb) + ".", 15) + 6);
            Bar("Ready again after", $"{One(s.cool)} {T("s")}", s.cool / 30, Num.Hex(0xd98a5a));
            if (s.time > 0) Bar("Lasts", $"{One(s.time)} {T("s")}", s.time / 45);
        }
    }
}
