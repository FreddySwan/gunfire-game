using System.Collections.Generic;
using UnityEngine;
using static Gunfire.Flat;

namespace Gunfire
{
    /// Everything flat: score, map, health, weapons, buttons, names, crosshair. This part is drawn every frame, the panels below it a few times a second.
    public class Hud
    {
        public static readonly Color Ink = new(0.078f, 0.094f, 0.066f, 0.72f), Paper = Num.Hex(0xf2ecd9), Amber = Num.Hex(0xe9a92c), Green = Num.Hex(0x8fd45a), Red = Num.Hex(0xff6a4d);
        static readonly Color[] Sides = { Num.Hex(0xd0682f), Num.Hex(0x4d8fc6) };
        public static readonly string[] Letters = { "A", "B", "C", "D", "E" };
        static readonly Vector2[] Cross = { Vector2.up, Vector2.down, Vector2.left, Vector2.right };

        readonly Game game;
        readonly Flat panels, top;
        float wait, bannerT, toastT, markT, hurt, gap = 10;
        int moved;
        string banner = "", sub = "", toast = "";
        bool markHead, markKo;
        readonly List<(Fighter by, Fighter to, int w, bool head, float end)> feed = new();
        readonly List<(Vector3 at, string text, bool head, float end)> numbers = new();
        readonly List<(Vector3 from, float end)> hits = new();
        float now;
        /// Places to come back to, as they lie on the screen.
        public readonly List<(Rect box, int at)> places = new();
        Matrix4x4 view;

        public Hud(Game g, Canvas canvas)
        {
            game = g;
            panels = new Flat(canvas, "Panels");
            top = new Flat(canvas, "Hud");
            var v = g.valley;
            var px = new Color32[v.w * v.h];
            for (int c = 0; c < px.Length; c++)
                px[c] = v.heights[c] == Valley.Wall ? Num.Hex(0x474d49) : v.heights[c] != v.floors[c] ? Num.Hex(0x6d6a50) : v.floors[c] < 0.1f ? Num.Hex(0xa99d7c) : Num.Hex(0xbdb08c);
            SetMap(v.w, v.h, px);
        }

        public void Banner(string text, string more = "", float time = 1.8f) { banner = text; sub = more; bannerT = time; }
        public void Toast(string text) { toast = text; toastT = 2.2f; }
        public void Feed(Fighter by, Fighter to, int w, bool head) { feed.Add((by, to, w, head, now + 6)); if (feed.Count > 4) feed.RemoveAt(0); }
        public void Mark(bool head, bool ko) { markT = ko ? 0.35f : 0.2f; markHead = head; markKo = ko; }
        public void Number(Vector3 at, float d, bool head) { numbers.Add((at, Mathf.RoundToInt(d).ToString(), head, now + 0.8f)); if (numbers.Count > 8) numbers.RemoveAt(0); }
        public void Hurt(float d, Vector3 from) { hurt = Mathf.Min(1, hurt + 0.15f + d / 90); hits.Add((from, now + 1.2f)); if (hits.Count > 4) hits.RemoveAt(0); }

        public void Reset()
        {
            feed.Clear();
            numbers.Clear();
            hits.Clear();
            bannerT = toastT = hurt = 0;
        }

        public void Update(float dt)
        {
            now += dt;
            bannerT -= dt;
            toastT -= dt;
            markT -= dt;
            hurt = Mathf.Max(0, hurt - dt * 1.2f);
            for (int k = feed.Count - 1; k >= 0; k--) if (feed[k].end <= now) feed.RemoveAt(k);
            for (int k = numbers.Count - 1; k >= 0; k--) if (numbers[k].end <= now) numbers.RemoveAt(k);
            for (int k = hits.Count - 1; k >= 0; k--) if (hits[k].end <= now) hits.RemoveAt(k);
            wait -= dt;
            if (wait <= 0 || moved != Moved)
            {
                wait = 0.1f;
                moved = Moved;
                Panels(panels);
            }
            Top(top, dt);
        }

        /// Draws the panels again at once, after the window has changed.
        public void Again() => wait = 0;

        static Color Of(int owner) => owner < 0 ? Num.Hex(0x6b6a5e) : Sides[owner];

        // --- Panels, a few times a second -----------------------------------------------------------------

        void Panels(Flat on)
        {
            var m = game.fight;
            var me = game.me;
            var s = Size;
            float mid = s.x / 2;

            // Score, clock and points
            for (int side = 0; side < 2; side++)
            {
                bool a = side == 0;
                float x = a ? mid - 330 : mid + 124, full = 178f * m.score[side] / Match.Goal;
                on.Box(x, 14, 206, 68, Ink);
                on.Text(Russo, new(a ? x + 192 : x + 14, 50), m.score[side].ToString(), 34, side == me.squad ? Amber : Paper, a ? Side.Right : Side.Left);
                on.Box(x + 14, 62, 178, 9, new Color(1, 1, 1, 0.16f));
                on.Box(a ? x + 192 - full : x + 14, 62, full, 9, Sides[side]);
            }
            on.Box(mid - 118, 14, 236, 92, Ink);
            int left = Mathf.Max(0, Mathf.CeilToInt(m.left));
            on.Text(Russo, new(mid, 48), $"{left / 60}:{left % 60:00}", 32, Paper, Side.Middle);
            for (int k = 0; k < m.flags.Count; k++)
            {
                var q = m.flags[k];
                var at = new Vector2(mid + (k - 2) * 43, 80);
                on.Circle(at, 17, Of(q.owner), new Color(1, 1, 1, 0.35f), 1.5f);
                if (q.lean != 0 && Mathf.Abs(q.lean) < 1) on.Arc(at, 19, -Mathf.PI / 2, -Mathf.PI / 2 + Num.Tau * Mathf.Abs(q.lean), 24, Sides[q.lean < 0 ? 0 : 1], 4);
                on.Text(Rubik, at + new Vector2(0, 6), Letters[k], 17, Paper, Side.Middle, false);
            }

            // Map around the player, north is up
            var frame = new Rect(14, 14, 176, 176);
            const float cells = 46;
            var here = new Vector2(game.focus.x, game.focus.z);
            var corner = new Vector2(Mathf.Clamp(here.x / Valley.Cell - cells / 2, 0, game.valley.w - cells), Mathf.Clamp(here.y / Valley.Cell - cells / 2, 0, game.valley.h - cells));
            float scale = frame.width / cells / Valley.Cell;
            Vector2 On(float x, float z) => new((x - corner.x * Valley.Cell) * scale + frame.x, (z - corner.y * Valley.Cell) * scale + frame.y);
            on.Box(11, 11, 182, 182, Ink);
            on.Map(frame, corner, cells);
            for (int k = 0; k < m.flags.Count; k++)
            {
                var p = game.valley.points[k];
                var at = On(p.x, p.z);
                at = new(Mathf.Clamp(at.x, frame.x + 11, frame.xMax - 11), Mathf.Clamp(at.y, frame.y + 11, frame.yMax - 11));
                on.Circle(at, 11, Of(m.flags[k].owner), new Color(0, 0, 0, 0.4f), 1.5f);
                on.Text(Rubik, at + new Vector2(0, 4), Letters[k], 12, Paper, Side.Middle, false);
            }
            foreach (var f in m.fighters)
            {
                if (!f.alive || f == me || (f.squad != me.squad && !game.spotted[f.id])) continue;
                var at = On(f.x, f.z);
                if (frame.Contains(at)) on.Circle(at, 4, f.squad == me.squad ? Green : Num.Hex(0xff4a33), new Color(0, 0, 0, 0.6f), 1);
            }
            {
                var at = On(here.x, here.y);
                Vector2 d = new(-Mathf.Sin(game.yaw), -Mathf.Cos(game.yaw)), n = new(-d.y, d.x);
                on.Quad(at + d * 9, at - d * 6 + n * 6, at - d * 3, at - d * 6 - n * 6, Color.white);
            }

            // Frames a second, the reason for this whole trial
            var meter = game.meter;
            on.Box(11, 200, 182, 62, Ink);
            on.Text(Russo, new(22, 232), meter.fps.ToString(), 32, meter.fps >= 40 ? Green : meter.fps >= 30 ? Amber : Red);
            on.Text(Rubik, new(82, 230), "кадрів/с", 17, Paper);
            on.Text(Rubik, new(22, 253), $"{(meter.whole > 0 ? meter.whole : meter.mine):0} мс проц. · чіткість {meter.Scale * 100:0}%", 12, Paper.With(0.8f), Side.Left, false);

            // Who knocked out whom
            float y = 92;
            foreach (var q in feed)
            {
                string how = q.w < 0 ? "граната" : q.head ? "влучно" : "×";
                float a = q.by != q.to ? Wide(Rubik, q.by.name, 17) : 0, b = Wide(Rubik, q.to.name, 17), wide = a + b + Wide(Rubik, how, 14) + 44;
                on.Box(s.x - 14 - wide, y, wide, 30, q.by != me ? Ink : new Color(0.35f, 0.25f, 0.05f, 0.8f));
                on.Text(Rubik, new(s.x - 24, y + 21), q.to.name, 17, Sides[q.to.squad].Light(0.35f), Side.Right, false);
                on.Text(Rubik, new(s.x - 36 - b, y + 20), how, 14, Amber, Side.Right, false);
                if (q.by != q.to) on.Text(Rubik, new(s.x - 4 - wide, y + 21), q.by.name, 17, Sides[q.by.squad].Light(0.35f), Side.Left, false);
                y += 35;
            }

            if (me.alive)
            {
                // Health
                bool low = me.hp < 35;
                on.Box(14, s.y - 74, 300, 58, Ink);
                on.Text(Russo, new(28, s.y - 32), Mathf.CeilToInt(me.hp).ToString(), 38, low ? Red : Paper);
                for (int k = 0; k < 10; k++) on.Box(124 + k * 18, s.y - 57, 15, 24, me.hp > k * 10 ? low ? Red : Green : new Color(1, 1, 1, 0.13f));
                on.Box(14, s.y - 108, 124, 28, Ink);
                on.Text(Rubik, new(26, s.y - 88), "Штурмовик", 16, Paper, Side.Left, false);
                if (me.safe > 0)
                {
                    on.Box(144, s.y - 108, 136, 28, Ink);
                    on.Text(Rubik, new(154, s.y - 88), "Під захистом", 16, Num.Hex(0x8fd0ff), Side.Left, false);
                }
                // Weapon
                var g = m.GunOf(me);
                int ammo = me.ammo[me.slot];
                on.Box(mid - 104, s.y - 98, 208, 82, Ink);
                on.Text(Rubik, new(mid + 92, s.y - 76), me.slot == 0 ? "Вістря" : "Гадюка", 16, Paper, Side.Right, false);
                on.Text(Russo, new(mid + 14, s.y - 40), ammo.ToString(), 36, ammo > g.mag * 0.25f ? Paper : Red, Side.Right);
                on.Text(Rubik, new(mid + 24, s.y - 41), "/ " + me.spare[me.slot], 20, Paper);
                on.Box(mid - 92, s.y - 31, 184, 7, new Color(1, 1, 1, 0.14f));
                on.Box(mid - 92, s.y - 31, 184f * ammo / g.mag, 7, Amber);
                if (game.controls.touch) Buttons(on);
            }
            var menu = game.controls.buttons[Key.Menu].at;
            on.Box(menu.x - 30, menu.y - 28, 60, 56, Ink);
            for (int k = 0; k < 3; k++) on.Box(menu.x - 16, menu.y - 12 + k * 10, 32, 4, Paper);
            places.Clear();
            if (!me.alive && m.phase == Phase.Live) Return(on, s);
            on.Show();
        }

        void Buttons(Flat on)
        {
            var c = game.controls;
            var me = game.me;
            const float line = 3;
            foreach (var b in c.buttons)
            {
                var key = b.Key;
                if (key == Key.Menu) continue;
                var (at, r) = b.Value;
                bool held = c[key] || (key == Key.Zoom && c.zoom) || (key == Key.Slide && c[Key.Crouch]), off = (key == Key.Frag && me.frags <= 0) || (key == Key.Skill && me.cool > 0);
                var fill = key == Key.Fire ? new Color(0.82f, 0.36f, 0.12f, 0.72f) : new Color(0.078f, 0.094f, 0.066f, 0.5f);
                on.Circle(at, r, held ? fill.Light(0.25f) : fill, held ? Amber : new Color(0.95f, 0.92f, 0.85f, off ? 0.2f : 0.55f));
                var ink = Paper.With(off ? 0.35f : 1);
                Vector2 P(float x, float y) => at + new Vector2(x, y);
                switch (key)
                {
                    case Key.Fire:
                        on.Circle(at, 15, Color.clear, ink, 3);
                        foreach (var d in Cross) on.Line(at + d * 9, at + d * 24, line, ink);
                        break;
                    case Key.Jump:
                        for (int k = 0; k < 2; k++) on.Lines(ink, 4, P(-15, k * 13 - 2), P(0, k * 13 - 16), P(15, k * 13 - 2));
                        break;
                    case Key.Zoom:
                        on.Circle(at, 14, Color.clear, ink, 3);
                        on.Line(P(-7, 0), P(7, 0), line, ink);
                        on.Line(P(0, -7), P(0, 7), line, ink);
                        break;
                    case Key.Slide:
                        on.Circle(P(-12, -9), 5, ink, Color.clear);
                        on.Lines(ink, 4, P(-9, 0), P(2, 7), P(17, 7));
                        on.Line(P(-17, 15), P(18, 15), line, ink);
                        break;
                    case Key.Reload:
                        on.Arc(at, 14, -0.6f, 4.4f, 28, ink, line + 0.5f);
                        on.Quad(P(6, -18), P(19, -11), P(7, -3), P(7, -3), ink);
                        break;
                    case Key.Swap:
                        on.Text(Rubik, P(0, 1), me.slot == 0 ? "Гадюка" : "Вістря", 14, ink, Side.Middle, false);
                        on.Text(Rubik, P(0, 19), me.ammo[1 - me.slot].ToString(), 15, Amber, Side.Middle, false);
                        break;
                    case Key.Skill:
                        for (int k = 0; k < 2; k++) on.Lines(Amber.With(ink.a), 5, P(-13 + k * 13, -13), P(k * 13, 0), P(-13 + k * 13, 13));
                        if (me.cool > 0) on.Arc(at, r, -Mathf.PI / 2, -Mathf.PI / 2 + Num.Tau * (1 - me.cool / Fighter.DashCool), 40, Amber, 4);
                        break;
                    case Key.Frag:
                        on.Circle(P(0, 4), 13, Num.Hex(0x6f7a3a, ink.a), Color.clear);
                        on.Box(at.x - 5, at.y - 15, 10, 8, ink);
                        on.Line(P(5, -14), P(13, -4), line, ink);
                        break;
                }
            }
        }

        /// Where to come back after a knockout.
        void Return(Flat on, Vector2 s)
        {
            var me = game.me;
            float wait = Mathf.Max(0, Match.Respawn - me.down), y = s.y - 214;
            on.Box(s.x / 2 - 300, y - 58, 600, 160, Ink);
            on.Text(Rubik, new(s.x / 2, y - 24), wait > 0 ? $"Повернення через {Mathf.CeilToInt(wait)}" : "Повертаємось", 24, Paper, Side.Middle);
            for (int k = -1; k < 5; k++)
            {
                var box = new Rect(s.x / 2 - 282 + (k + 1) * 95, y, 88, 80);
                bool open = game.fight.CanSpawn(me.squad, k), chosen = game.returnAt == k && open;
                on.Box(box, chosen ? Amber.With(0.85f) : new Color(1, 1, 1, open ? 0.12f : 0.04f));
                on.Text(Rubik, box.center + new Vector2(0, 8), k < 0 ? "База" : Letters[k], 22, chosen ? Ink : Paper.With(open ? 1 : 0.3f), Side.Middle, false);
                if (open) places.Add((box, k));
            }
        }

        // --- Every frame ------------------------------------------------------------------------------------

        /// Where a place in the world lies on the screen. False when it is behind the camera.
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
            var m = game.fight;
            var me = game.me;
            var cam = game.camera;
            view = cam.projectionMatrix * cam.worldToCameraMatrix;
            if (hurt > 0 || (me.alive && me.hp < 35))
            {
                var full = new Color(0.75f, 0.06f, 0.03f, Mathf.Max(hurt * 0.5f, me.alive && me.hp < 35 ? 0.25f : 0));
                on.Quad(new(0, 0), new(130, 0), new(130, s.y), new(0, s.y), full, full.With(0));
                on.Quad(new(s.x, 0), new(s.x - 130, 0), new(s.x - 130, s.y), new(s.x, s.y), full, full.With(0));
            }

            // Points as signs that show through walls
            for (int k = 0; k < m.flags.Count; k++)
            {
                var p = game.valley.points[k];
                float far = Num.Long(p.x - game.focus.x, p.z - game.focus.z);
                if (far < 5 || !Project(new Vector3(p.x, game.valley.FloorAt(p.x, p.z) + 7.4f, p.z), out var q) || q.x < 0 || q.x > s.x) continue;
                q.y = Mathf.Clamp(q.y, 150, s.y - 260);
                bool goal = k == game.goal;
                float a = goal ? 1 : 0.62f;
                on.Circle(q, goal ? 20 : 16, Of(m.flags[k].owner).With(a), new Color(0, 0, 0, 0.45f * a));
                on.Text(Rubik, q + new Vector2(0, 7), Letters[k], goal ? 20 : 16, Paper.With(a), Side.Middle, false);
                on.Text(Rubik, q + new Vector2(0, 38), Mathf.RoundToInt(far) + " м", 14, Paper.With(a), Side.Middle);
                if (goal && me.alive && bannerT <= 0) on.Text(Rubik, q + new Vector2(0, -28), (m.flags[k].owner != me.squad ? "Захопи точку " : "Утримуй точку ") + Letters[k], 17, Paper, Side.Middle);
            }
            var eye = cam.transform.position;
            foreach (var f in m.fighters)
            {
                if (f == me || !f.alive || f.squad != me.squad) continue;
                var at = new Vector3(f.x, f.y + 2.05f, f.z);
                if ((at - eye).sqrMagnitude > 900 || !game.town.InSight(f.x, f.z) || !Project(at, out var q)) continue;
                on.Text(Rubik, q, f.name, 13, Num.Hex(0xb9ffd0, 0.85f), Side.Middle);
            }
            foreach (var n in numbers)
            {
                float left = n.end - now;
                if (Project(n.at, out var q)) on.Text(Russo, q + new Vector2(26, -30 - (0.8f - left) * 50), n.text, n.head ? 26 : 21, (n.head ? Amber : Paper).With(Mathf.Min(1, left * 3)), Side.Middle);
            }

            if (me.alive)
            {
                // The gap is the real spread of the shots
                var c = game.onFoe >= 0 ? Num.Hex(0xff5a3c) : Color.white;
                float wide = Match.SpreadOf(m.GunOf(me), Num.Long(me.vx, me.vz), me.ground, game.controls.zoom, me.heat, me.crouch);
                gap += (4 + Mathf.Tan(wide) / Mathf.Tan(cam.fieldOfView * Mathf.Deg2Rad / 2) * mid.y - gap) * 0.3f;
                foreach (var d in Cross)
                {
                    on.Line(mid + d * gap, mid + d * (gap + 11), 4.5f, new Color(0, 0, 0, 0.5f));
                    on.Line(mid + d * gap, mid + d * (gap + 11), 2.5f, c);
                }
                on.Box(mid.x - 1.5f, mid.y - 1.5f, 3, 3, c);
                if (me.reload > 0) on.Arc(mid, 34, -Mathf.PI / 2, -Mathf.PI / 2 + Num.Tau * (1 - me.reload / m.GunOf(me).reload), 40, Amber, 4);
            }
            if (markT > 0)
            {
                var c = markKo ? Num.Hex(0xff5a3c) : markHead ? Amber : Color.white;
                for (int k = 0; k < 4; k++)
                {
                    var d = new Vector2(k % 2 * 2 - 1, k / 2 * 2 - 1);
                    on.Line(mid + d * 9, mid + d * 18, 3.5f, c);
                }
            }
            foreach (var q in hits)
            {
                float a = -Mathf.PI / 2 - Num.Turn(game.yaw, Mathf.Atan2(-(q.from.x - me.x), -(q.from.z - me.z)));
                on.Arc(mid, 120, a - 0.28f, a + 0.28f, 14, new Color(1, 0.25f, 0.12f, Mathf.Min(0.9f, q.end - now)), 9);
            }
            if (game.controls.stickOn)
            {
                on.Circle(game.controls.stick, Controls.Stick + 10, new Color(0, 0, 0, 0.2f), new Color(1, 1, 1, 0.35f), 2);
                on.Circle(game.controls.stick + game.controls.knob * 52, 27, new Color(1, 1, 1, 0.45f), new Color(1, 1, 1, 0.8f), 2);
            }
            if (bannerT > 0)
            {
                float a = Mathf.Min(1, bannerT * 3);
                on.Text(Russo, new(mid.x, s.y * 0.29f), banner, 40, Paper.With(a), Side.Middle);
                on.Text(Rubik, new(mid.x, s.y * 0.29f + 30), sub, 19, Amber.With(a), Side.Middle);
            }
            if (m.phase == Phase.Ready) on.Text(Russo, new(mid.x, s.y * 0.38f), Mathf.CeilToInt(m.left).ToString(), 80, Paper, Side.Middle);
            if (toastT > 0) on.Text(Rubik, new(mid.x, s.y * 0.68f), toast, 19, Paper.With(Mathf.Min(1, toastT * 3)), Side.Middle);
            on.Show();
        }
    }
}
