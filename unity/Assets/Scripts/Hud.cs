using System.Collections.Generic;
using UnityEngine;
using static Gunfire.Flat;
using static Gunfire.Ui;
using static Gunfire.Words;

namespace Gunfire
{
    /// Everything flat during a fight: score, map, health, weapons, buttons, names, crosshair. The crosshair and signs are drawn for every picture,
    /// messages twenty times a second and the panels ten times.
    public class Hud
    {
        static readonly Color[] Nades = { Num.Hex(0xa8b86a), Num.Hex(0xd5d8d6), Num.Hex(0xfff0b0), Num.Hex(0xff8a3c) };
        static readonly Vector2[] Cross = { Vector2.up, Vector2.down, Vector2.left, Vector2.right }, Corners = { new(1, 1), new(-1, 1), new(1, -1), new(-1, -1) };
        static readonly (Key key, string icon)[] Small = { (Key.Menu, "list"), (Key.View, "view"), (Key.Board, "badge_trophy") };
        const float Quarter = Mathf.PI / 2;

        readonly Game game;
        readonly Flat panels, messages, top;
        float wait, turn, bannerT, toastT, gainT, markT, hurt, gap = 10, hp = 100, now;
        int moved, gained;
        string banner = "", sub = "", toast = "";
        bool markHead, markKo;
        readonly List<(Fighter by, Fighter to, int w, bool head, float end)> feed = new();
        readonly List<(Vector3 at, string text, Color color, bool big, float end)> numbers = new();
        readonly List<(Vector3 from, float end)> hits = new();
        Matrix4x4 view;

        public Hud(Game g, Canvas canvas)
        {
            game = g;
            panels = new Flat(canvas, "Panels");
            messages = new Flat(canvas, "Messages");
            top = new Flat(canvas, "Hud");
            Plan(g.valley);
        }

        /// The map from above, one point for each square.
        static void Plan(Valley v)
        {
            var px = new Color32[v.w * v.h];
            for (int c = 0; c < px.Length; c++)
                px[c] = v.heights[c] == Valley.Wall ? Num.Hex(0x474d49) : v.heights[c] != v.floors[c] ? Num.Hex(0x6d6a50) : v.kinds[c] == 1 ? Num.Hex(0x8fc4d6) : v.floors[c] < 0.1f ? Num.Hex(0xa99d7c) : Num.Hex(0xbdb08c);
            SetMap(v.w, v.h, px);
        }

        public void Hide() => panels.Visible = messages.Visible = top.Visible = false;
        public void Remove() { panels.Remove(); messages.Remove(); top.Remove(); }

        public void Banner(string text, string more = "", float time = 1.8f) { banner = text; sub = more; bannerT = text != "" ? time : 0; }
        public void Toast(string text) { toast = text; toastT = 2.4f; }
        /// Points for something the player did.
        public void Gain(int n) { gained = gainT > 0 ? gained + n : n; gainT = 1.6f; }
        public void Feed(Fighter by, Fighter to, int w, bool head) { feed.Add((by, to, w, head, now + 6)); if (feed.Count > 4) feed.RemoveAt(0); }
        public void Mark(bool head, bool ko) { markT = ko ? 0.35f : 0.2f; markHead = head; markKo = ko; }
        public void Number(Vector3 at, float d, Color c, bool big = false) { numbers.Add((at, Mathf.RoundToInt(d).ToString(), c, big, now + 0.8f)); if (numbers.Count > 8) numbers.RemoveAt(0); }
        public void Hurt(float d, Vector3 from) { hurt = Mathf.Min(1, hurt + 0.15f + d / 90); hits.Add((from, now + 1.2f)); if (hits.Count > 4) hits.RemoveAt(0); }

        public void Reset()
        {
            feed.Clear();
            numbers.Clear();
            hits.Clear();
            bannerT = toastT = gainT = hurt = 0;
        }

        /// Draws the panels again at once, after the window has changed.
        public void Again() => wait = turn = 0;

        public void Update(float dt)
        {
            now += dt;
            bannerT -= dt;
            toastT -= dt;
            gainT -= dt;
            markT -= dt;
            hurt = Mathf.Max(0, hurt - dt * 1.2f);
            float real = game.me.hp;
            hp = real >= hp ? real : Mathf.Max(real, hp - dt * 55);
            for (int k = feed.Count - 1; k >= 0; k--) if (feed[k].end <= now) feed.RemoveAt(k);
            for (int k = numbers.Count - 1; k >= 0; k--) if (numbers[k].end <= now) numbers.RemoveAt(k);
            for (int k = hits.Count - 1; k >= 0; k--) if (hits[k].end <= now) hits.RemoveAt(k);
            if (moved != Moved) { moved = Moved; Again(); }
            // The screens for choosing a class and for the pause lie over all of this
            bool shown = !game.deploy.open && !game.Paused;
            if (panels.Visible != shown) { panels.Visible = messages.Visible = top.Visible = shown; Again(); }
            if (!shown) return;
            wait -= dt;
            if (wait <= 0) { wait = 0.1f; Panels(panels); panels.Show(); }
            turn -= dt;
            if (turn <= 0) { turn = 0.05f; Messages(messages); messages.Show(); }
            Top(top, dt);
            top.Show();
        }

        public static Color Of(int owner) => owner < 0 ? Num.Hex(0x6b6a5e) : Sides[owner];

        string Cause(int w) => w == Match.BySentry ? T("sentry") : w >= Match.ByNade ? T(game.rules.nades[w - Match.ByNade].name) : "";

        // --- Panels ---

        void Panels(Flat on)
        {
            var m = game.fight;
            var me = game.me;
            var c = game.controls;
            float x0 = 14 + Inset, x1 = Size.x - 14 - Inset;
            Score(on, Size.x / 2);
            Map(on, new(x0, 14));
            if (Prefs.rate)
            {
                var meter = game.meter;
                on.Box(x0 - 3, 200, 182, 44, Ink);
                on.Text(Russo, new(x0 + 8, 231), meter.fps.ToString(), 28, meter.fps >= 40 ? Green : meter.fps >= 30 ? Amber : Red);
                on.Text(Rubik, new(x0 + 66, 230), $"{T("fps")} · {meter.Scale * 100:0}%", 14, Paper.With(0.85f), Side.Left, false);
            }

            // Who knocked out whom
            float y = 92;
            foreach (var q in feed)
            {
                var by = q.by ?? q.to;
                string how = Cause(q.w);
                float a = by != q.to ? Wide(Rubik, by.name, 16) : 0, b = Wide(Rubik, q.to.name, 16), h = how == "" ? 62 : Wide(Rubik, how, 14), skull = q.head ? 22 : 0, wide = a + b + h + skull + 40;
                on.Box(x1 - wide, y, wide, 30, by != me ? Ink : new Color(0.35f, 0.25f, 0.05f, 0.85f));
                on.Text(Rubik, new(x1 - 10, y + 21), q.to.name, 16, Sides[q.to.squad].Light(0.35f), Side.Right, false);
                if (q.head) on.Sign("head", new(x1 - 30 - b, y + 15), 18, Red);
                if (how != "") on.Text(Rubik, new(x1 - 20 - b - skull, y + 20), how, 14, Amber, Side.Right, false);
                else on.Gun(q.w, new Rect(x1 - 20 - b - skull - h, y + 2, h, 26), Color.white);
                if (by != q.to) on.Text(Rubik, new(x1 - wide + 10, y + 21), by.name, 16, Sides[by.squad].Light(0.35f), Side.Left, false);
                y += 35;
            }

            c.chips.Clear();
            if (me.alive)
            {
                Life(on, new(x0, Size.y));
                Weapon(on, Size.x / 2, Size.y);
                if (c.touch) Buttons(on);
            }
            if (c.touch)
                foreach (var (key, icon) in Small)
                {
                    var at = c.buttons[key].at;
                    on.Box(at.x - 30, at.y - 28, 60, 56, key == Key.View && Prefs.first ? Amber.With(0.5f) : Ink);
                    on.Sign(icon, at, 30, Paper);
                }
            if (c[Key.Board]) Board(on);
        }

        /// Score, clock and points.
        void Score(Flat on, float mid)
        {
            var m = game.fight;
            for (int side = 0; side < 2; side++)
            {
                bool a = side == 0;
                float x = a ? mid - 300 : mid + 124, full = 152 * Mathf.Min(1, m.score[side] / (float)Match.Goal);
                on.Box(x, 14, 176, 60, Ink);
                on.Text(Russo, new(a ? x + 164 : x + 12, 47), m.score[side].ToString(), 32, side == game.me.squad ? Amber : Paper, a ? Side.Right : Side.Left);
                on.Tight(Rubik, new(a ? x + 12 : x + 164, 44), T(a ? "Raiders" : "Wardens"), 15, 82, Paper.With(0.75f), a ? Side.Left : Side.Right);
                on.Box(x + 12, 56, 152, 8, Color.white.With(0.16f));
                on.Box(a ? x + 164 - full : x + 12, 56, full, 8, Sides[side]);
            }
            on.Box(mid - 118, 14, 236, 88, Ink);
            int left = Mathf.Max(0, Mathf.CeilToInt(m.left));
            on.Text(Russo, new(mid, 46), $"{left / 60}:{left % 60:00}", 30, m.phase == Phase.Live && left <= 60 ? Red : Paper, Side.Middle);
            for (int k = 0; k < m.flags.Count; k++)
            {
                var q = m.flags[k];
                var at = new Vector2(mid + (k - (m.flags.Count - 1) / 2f) * 43, 77);
                on.Circle(at, 17, Of(q.owner), Color.white.With(0.35f), 1.5f);
                if (q.lean != 0 && Mathf.Abs(q.lean) < 1) on.Arc(at, 19, -Quarter, -Quarter + Num.Tau * Mathf.Abs(q.lean), 24, Sides[q.lean < 0 ? 0 : 1], 4);
                on.Text(Rubik, at + new Vector2(0, 6), game.valley.points[k].name, 17, Paper, Side.Middle, false);
            }
        }

        /// Map around the player, north is up.
        void Map(Flat on, Vector2 at)
        {
            var m = game.fight;
            var me = game.me;
            var v = game.valley;
            var frame = new Rect(at.x, at.y, 176, 176);
            const float cells = 46;
            var here = new Vector2(game.focus.x, game.focus.z);
            var corner = new Vector2(Mathf.Clamp(here.x / Valley.Cell - cells / 2, 0, v.w - cells), Mathf.Clamp(here.y / Valley.Cell - cells / 2, 0, v.h - cells));
            float scale = frame.width / cells / Valley.Cell;
            Vector2 On(float x, float z) => new((x - corner.x * Valley.Cell) * scale + frame.x, (z - corner.y * Valley.Cell) * scale + frame.y);
            on.Box(frame.x - 3, frame.y - 3, 182, 182, Ink);
            on.Map(frame, corner, cells);
            void Square(Vector2 p, float r, Color c) => on.Box(p.x - r, p.y - r, r * 2, r * 2, c);
            foreach (var c in m.crates)
            {
                var p = On(c.x, c.z);
                if (!frame.Contains(p)) continue;
                Square(p, 5, Color.black);
                Square(p, 4, Amber);
            }
            foreach (var q in m.sentries)
            {
                var p = On(q.at.x, q.at.z);
                if (frame.Contains(p) && m.fighters[q.by].squad == me.squad) Square(p, 4, Green);
            }
            for (int k = 0; k < m.flags.Count; k++)
            {
                var p = On(v.points[k].x, v.points[k].z);
                p = new(Mathf.Clamp(p.x, frame.x + 11, frame.xMax - 11), Mathf.Clamp(p.y, frame.y + 11, frame.yMax - 11));
                on.Circle(p, 11, Of(m.flags[k].owner), Color.black.With(0.4f), 1.5f);
                on.Text(Rubik, p + new Vector2(0, 4), v.points[k].name, 12, Paper, Side.Middle, false);
            }
            foreach (var f in m.fighters)
            {
                if (!f.alive || f == me || (f.squad != me.squad && !game.spotted[f.id])) continue;
                var p = On(f.x, f.z);
                if (frame.Contains(p)) on.Circle(p, 4, f.squad == me.squad ? Green : Num.Hex(0xff4a33), Color.black.With(0.6f), 1);
            }
            var spot = On(here.x, here.y);
            Vector2 d = new(-Mathf.Sin(game.yaw), -Mathf.Cos(game.yaw)), n = new(-d.y, d.x);
            on.Quad(spot + d * 9, spot - d * 6 + n * 6, spot - d * 3, spot - d * 6 - n * 6, Color.white);
        }

        /// Health, armour, class and points. `at` is the corner on the lower left.
        void Life(Flat on, Vector2 at)
        {
            var me = game.me;
            float full = me.kind.hp, y = at.y - 74, x = at.x + 96, high = me.armor > 0 ? 18 : 32;
            bool low = me.hp < full * 0.35f;
            on.Box(at.x, y, 280, 58, Ink);
            on.Text(Russo, new(at.x + 12, y + 41), Mathf.CeilToInt(me.hp).ToString(), 34, low ? Red : Paper);
            on.Box(x, y + 13, 172, high, Color.white.With(0.14f));
            on.Box(x, y + 13, 172 * Mathf.Clamp01(hp / full), high, Color.white.With(0.45f));
            on.Box(x, y + 13, 172 * Mathf.Clamp01(me.hp / full), high, low ? Red : Green);
            if (me.armor > 0)
            {
                on.Box(x, y + 36, 172, 9, Color.white.With(0.14f));
                on.Box(x, y + 36, 172 * Mathf.Min(1, me.armor / Mathf.Max(100, me.kind.armor)), 9, Num.Hex(0x7fb8e0));
            }
            x = at.x;
            void Tag(string icon, string text, Color c)
            {
                if (text == "") return;
                float wide = Wide(Rubik, text, 16) + (icon != "" ? 40 : 20);
                on.Box(x, y - 34, wide, 28, Ink);
                if (icon != "") on.Sign(icon, new(x + 17, y - 20), 20, c);
                on.Text(Rubik, new(x + (icon != "" ? 31 : 10), y - 14), text, 16, c, Side.Left, false);
                x += wide + 6;
            }
            Tag("class" + me.kind.num, T(me.kind.name), Paper);
            Tag("badge_gem", me.points.ToString(), Amber);
            Tag("", me.safe > 0 ? T("Protected") : me.slow > 0 ? T("Soaked!") : "", Sky);
        }

        /// The weapon in the hands, the others next to it, and grenades. A tap takes one of them.
        void Weapon(Flat on, float mid, float bottom)
        {
            var me = game.me;
            var c = game.controls;
            var arm = me.hand;
            float y = bottom - 84, x = mid - 170;
            var name = arm.gold ? T("Golden {w}", ("w", T(arm.w.name))) : T(arm.w.name);
            on.Box(x, y, 236, 70, Ink);
            on.Gun(arm.w.num, new Rect(x + 6, y + 4, 106, 48), arm.gold ? Num.Hex(0xffd977) : Color.white);
            on.Tight(Rubik, new(x + 10, y + 63), name, 13, 112, Paper.With(0.85f));
            if (arm.w.kind == Way.Melee) on.Sign("inf", new(x + 176, y + 34), 44, Paper);
            else
            {
                on.Text(Russo, new(x + 180, y + 40), arm.ammo.ToString(), 34, arm.ammo <= arm.Mag * 0.25f ? Red : Paper, Side.Right);
                on.Text(Rubik, new(x + 188, y + 39), "/" + arm.spare, 18, arm.spare <= 0 ? Red : Paper);
                on.Box(x + 130, y + 52, 96, 7, Color.white.With(0.14f));
                on.Box(x + 130, y + 52, 96f * arm.ammo / Mathf.Max(1, arm.Mag), 7, Amber);
            }
            // Weapons on the back
            for (int k = 0; k < me.packs.Count; k++)
            {
                var q = me.packs[k];
                var at = new Rect(x + k * 80, y - 48, 76, 42);
                bool none = q.ammo + q.spare <= 0;
                on.Box(at, k == me.slot ? Amber.With(0.42f) : Ink);
                on.Gun(q.w.num, new Rect(at.x + 4, at.y + 3, 68, 27), Color.white.With(none ? 0.35f : 1));
                if (q.w.kind == Way.Melee) on.Sign("inf", new(at.x + 64, at.y + 34), 15, Paper);
                else on.Text(Rubik, new(at.x + 71, at.y + 38), q.ammo.ToString(), 12, none ? Red : Paper, Side.Right, false);
                c.chips.Add((at, false, k));
            }
            // Grenades, two by two
            for (int k = 0; k < me.nades.Length; k++)
            {
                var at = new Rect(x + 244 + k % 2 * 48, y - 48 + k / 2 * 60, 44, 56);
                bool some = me.nades[k] > 0;
                on.Box(at, k == c.kind ? Amber.With(0.42f) : Ink);
                on.Sign("nade" + k, new(at.x + 22, at.y + 21), 28, Nades[k].With(some ? 1 : 0.3f));
                on.Text(Rubik, new(at.x + 22, at.y + 50), me.nades[k].ToString(), 14, Paper.With(some ? 1 : 0.4f), Side.Middle, false);
                c.chips.Add((at, true, k));
            }
        }

        void Buttons(Flat on)
        {
            var c = game.controls;
            var me = game.me;
            c.hidden.Clear();
            if (me.hand.w.kind == Way.Melee) { c.hidden.Add(Key.Reload); c.hidden.Add(Key.Zoom); }
            if (me.packs.Count < 2) c.hidden.Add(Key.Swap);
            foreach (var (key, (at, r)) in c.buttons)
            {
                if (key is Key.Menu or Key.View or Key.Board || c.hidden.Contains(key)) continue;
                bool held = c[key] || (key == Key.Zoom && c.zoom) || (key == Key.Slide && c[Key.Crouch]) || (key == Key.Skill && me.act > 0), off = (key == Key.Nade && me.nades[c.kind] <= 0) || (key == Key.Skill && me.cool > 0 && me.act <= 0);
                var fill = key == Key.Fire ? new Color(0.82f, 0.36f, 0.12f, 0.72f) : new Color(0.078f, 0.094f, 0.066f, 0.5f);
                on.Circle(at, r, held ? fill.Light(0.25f) : fill, held ? Amber : new Color(0.95f, 0.92f, 0.85f, off ? 0.2f : 0.55f));
                float a = off ? 0.35f : 1;
                switch (key)
                {
                    case Key.Swap:
                        int n = game.NextSlot();
                        on.Gun(me.packs[n > 0 ? n - 1 : me.slot].w.num, new Rect(at.x - 34, at.y - 22, 68, 44), Color.white.With(a));
                        break;
                    case Key.Skill:
                        on.Sign(me.kind.skill.id, at, r * 1.05f, Amber.With(a));
                        if (!off) break;
                        on.Text(Russo, at + new Vector2(0, 9), Mathf.CeilToInt(me.cool).ToString(), 26, Paper, Side.Middle);
                        on.Arc(at, r, -Quarter, -Quarter + Num.Tau * (1 - me.cool / Mathf.Max(0.1f, me.kind.skill.cool)), 40, Amber, 4);
                        break;
                    case Key.Nade: on.Sign("nade" + c.kind, at, r * 1.05f, Nades[c.kind].With(a)); break;
                    default: on.Sign(key.ToString().ToLowerInvariant(), at, r * (key == Key.Fire ? 1.1f : 1), Paper.With(a)); break;
                }
            }
        }

        /// Everybody's knockouts and points.
        void Board(Flat on)
        {
            float wide = Mathf.Min(960, Size.x - 40), x = (Size.x - wide) / 2, col = wide / 2 - 32;
            on.Box(x, 108, wide, 340, Deep);
            for (int side = 0; side < 2; side++)
            {
                float left = x + 16 + side * (wide / 2), y = 170;
                on.Text(Rubik, new(left, 138), T(side == 0 ? "Raiders" : "Wardens"), 20, Sides[side].Light(0.3f), Side.Left, false);
                for (int k = 0; k < 3; k++) on.Sign(k == 0 ? "fire" : k == 1 ? "badge_skull" : "badge_gem", new(left + col - (2 - k) * 62 - 12, 132), 20, Paper.With(0.7f));
                foreach (var f in Table(game.fight, side))
                {
                    if (f == game.me) on.Box(left - 8, y - 22, col + 16, 31, Amber.With(0.25f));
                    on.Sign("class" + f.kind.num, new(left + 10, y - 6), 19, Paper);
                    on.Tight(Rubik, new(left + 28, y), f.name, 17, col - 220, Paper.With(f.alive ? 1 : 0.5f));
                    for (int k = 0; k < 3; k++) on.Text(Rubik, new(left + col - (2 - k) * 62, y), (k == 0 ? f.kills : k == 1 ? f.deaths : f.points).ToString(), 17, Paper, Side.Right, false);
                    y += 34;
                }
            }
        }

        public static List<Fighter> Table(Match m, int side)
        {
            var all = m.fighters.FindAll(f => f.squad == side);
            all.Sort((a, b) => (b.kills * 100 - b.deaths + b.assists * 30).CompareTo(a.kills * 100 - a.deaths + a.assists * 30));
            return all;
        }

        // --- Messages ---

        void Messages(Flat on)
        {
            var mid = Size / 2;
            var me = game.me;
            Task(on, mid);
            if (bannerT > 0)
            {
                float a = Mathf.Min(1, bannerT * 3);
                on.Text(Russo, new(mid.x, Size.y * 0.29f), banner, 38, Paper.With(a), Side.Middle);
                on.Text(Rubik, new(mid.x, Size.y * 0.29f + 30), sub, 19, Amber.With(a), Side.Middle);
            }
            if (toastT > 0) on.Text(Rubik, new(mid.x, Size.y * 0.66f), toast, 19, Paper.With(Mathf.Min(1, toastT * 3)), Side.Middle);
            if (gainT > 0) on.Text(Russo, new(mid.x + 60, mid.y + 44), "+" + gained, 22, Amber.With(Mathf.Min(1, gainT * 3)));
            if (!me.alive && game.focus != me && game.fight.phase == Phase.Live) on.Text(Rubik, new(mid.x, Size.y - 40), T("Watching {n}", ("n", game.focus.name)), 19, Paper, Side.Middle);
        }

        /// What to do next, and how far somebody is with taking the point they stand on.
        void Task(Flat on, Vector2 mid)
        {
            var m = game.fight;
            var me = game.me;
            if (m.phase != Phase.Live || !me.alive || bannerT > 0) return;
            int k = game.valley.PointAt(me.x, me.z);
            string text = "";
            bool hot = false;
            if (me.packs[0].ammo + me.packs[0].spare <= 0 && me.packs[0].w.kind != Way.Melee) { text = T("No ammo! Find a green box"); hot = true; }
            else if (k >= 0)
            {
                var q = m.flags[k];
                float lean = q.lean * (me.squad == 1 ? 1 : -1);
                var name = ("s", (object)game.valley.points[k].name);
                bool held = q.owner == me.squad && lean >= 1;
                int foes = q.n[1 - me.squad];
                if (foes > 0) { text = T("{s} is contested. Push them out!", name); hot = true; }
                else if (held) text = T("Point {s} is yours", name);
                if (!held && foes != q.n[me.squad])
                {
                    bool freeing = q.owner == 1 - me.squad;
                    on.Box(mid.x - 122, 142, 244, 26, Ink);
                    on.Box(mid.x - 119, 145, 238 * Mathf.Clamp01(freeing ? 1 + lean : lean), 20, Sides[me.squad]);
                    on.Text(Rubik, new(mid.x, 161), T(foes > q.n[me.squad] ? "Losing {s}" : freeing ? "Clearing {s}" : "Taking {s}", name), 15, Paper, Side.Middle);
                }
            }
            else if (m.flags[game.goal].owner == me.squad) text = T("Hold all points");
            else text = T("Take point {s}", ("s", game.valley.points[game.goal].name));
            on.Text(Rubik, new(mid.x, 128), text, 18, hot ? Amber : Paper, Side.Middle);
        }

        // --- Every picture ---

        /// Where something in the world lies on the screen. False when it is behind the camera.
        bool Project(Vector3 p, out Vector2 q)
        {
            var c = view * new Vector4(p.x, p.y, p.z, 1);
            q = new Vector2((c.x / c.w * 0.5f + 0.5f) * Size.x, (0.5f - c.y / c.w * 0.5f) * Size.y);
            return c.w > 0.1f;
        }

        void Top(Flat on, float dt)
        {
            var s = Size;
            var mid = s / 2;
            var me = game.me;
            var cam = game.camera;
            view = cam.projectionMatrix * cam.worldToCameraMatrix;
            if (me.alive && me.blind > 0) on.Box(0, 0, s.x, s.y, new Color(1, 1, 0.96f, Mathf.Min(1, me.blind / 0.8f)));
            bool low = me.alive && me.hp < me.kind.hp * 0.35f;
            if (hurt > 0 || low)
            {
                var full = new Color(0.75f, 0.06f, 0.03f, Mathf.Max(hurt * 0.5f, low ? 0.25f : 0));
                on.Quad(new(0, 0), new(130, 0), new(130, s.y), new(0, s.y), full, full.With(0));
                on.Quad(new(s.x, 0), new(s.x - 130, 0), new(s.x - 130, s.y), new(s.x, s.y), full, full.With(0));
            }
            if (!game.deploy.open) Signs(on, s);
            foreach (var n in numbers)
            {
                float left = n.end - now;
                if (Project(n.at, out var q)) on.Text(Russo, q + new Vector2(26, -30 - (0.8f - left) * 50), n.text, n.big ? 27 : 21, n.color.With(Mathf.Min(1, left * 3)), Side.Middle);
            }
            if (me.alive) Aim(on, mid, dt);
            if (markT > 0) foreach (var d in Corners) on.Line(mid + d * 9, mid + d * 18, 3.5f, markKo ? Red : markHead ? Amber : Color.white);
            foreach (var h in hits)
            {
                float a = Num.Turn(game.yaw, Mathf.Atan2(-(h.from.x - me.x), -(h.from.z - me.z)));
                on.Arc(mid, 120, -Quarter - a - 0.28f, -Quarter - a + 0.28f, 14, new Color(1, 0.25f, 0.12f, Mathf.Min(0.9f, h.end - now)), 9);
            }
            var c = game.controls;
            if (!c.stickOn) return;
            on.Circle(c.stick, Controls.Stick + 10, Color.black.With(0.2f), Color.white.With(0.35f), 2);
            on.Circle(c.stick + c.knob * 52, 27, Color.white.With(0.45f), Color.white.With(0.8f), 2);
        }

        /// Points as signs that show through walls, and names of the team.
        void Signs(Flat on, Vector2 s)
        {
            var m = game.fight;
            for (int k = 0; k < m.flags.Count; k++)
            {
                var p = game.valley.points[k];
                float far = Num.Long(p.x - game.focus.x, p.z - game.focus.z);
                if (far < 5 || !Project(new Vector3(p.x, game.valley.FloorAt(p.x, p.z) + 7.4f, p.z), out var q) || q.x < 0 || q.x > s.x) continue;
                q.y = Mathf.Clamp(q.y, 150, s.y * 0.6f);
                bool goal = k == game.goal;
                float a = goal ? 1 : 0.62f;
                on.Circle(q, goal ? 20 : 16, Of(m.flags[k].owner).With(a), Color.black.With(0.45f * a));
                on.Text(Rubik, q + new Vector2(0, 7), p.name, goal ? 20 : 16, Paper.With(a), Side.Middle, false);
                on.Text(Rubik, q + new Vector2(0, 38), $"{far:0} {T("m")}", 14, Paper.With(a), Side.Middle);
            }
            var eye = game.camera.transform.position;
            foreach (var f in m.fighters)
            {
                if (f == game.me || f == game.focus || !f.alive || f.squad != game.me.squad) continue;
                var at = new Vector3(f.x, f.y + 2.05f, f.z);
                if ((at - eye).sqrMagnitude > 900 || !game.town.InSight(f.x, f.z) || !Project(at, out var q)) continue;
                on.Text(Rubik, q, f.name, 13, Num.Hex(0xb9ffd0, 0.95f), Side.Middle, false);
            }
        }

        /// The gap is the real spread of the shots.
        void Aim(Flat on, Vector2 mid, float dt)
        {
            var me = game.me;
            var w = me.hand.w;
            bool zoom = game.Zoomed;
            var c = game.onFoe >= 0 ? Num.Hex(0xff5a3c) : Color.white;
            float to = w.kind == Way.Melee ? 8 : 4 + Mathf.Tan(Match.SpreadOf(w, Num.Long(me.vx, me.vz), me.ground, zoom, me.heat, me.crouch)) / Mathf.Tan(game.camera.fieldOfView * Mathf.Deg2Rad / 2) * mid.y;
            gap += (to - gap) * Num.Ease(20, dt);
            if (!(zoom && game.eyes))
                foreach (var d in Cross)
                {
                    on.Line(mid + d * gap, mid + d * (gap + 11), 4.5f, Color.black.With(0.5f));
                    on.Line(mid + d * gap, mid + d * (gap + 11), 2.5f, c);
                }
            on.Box(mid.x - 1.5f, mid.y - 1.5f, 3, 3, c);
            if (me.reload > 0) on.Arc(mid, 34, -Quarter, -Quarter + Num.Tau * (1 - me.reload / (w.reload * me.kind.load)), 40, Amber, 4);
        }
    }
}
