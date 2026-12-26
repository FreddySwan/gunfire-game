using UnityEngine;
using static Gunfire.Flat;
using static Gunfire.Ui;
using static Gunfire.Words;

namespace Gunfire
{
    /// The tablet of the Commander: a map on which to choose a place for bombs or for crates with supplies.
    public class Tablet
    {
        static readonly Color Glass = Num.Hex(0x0d1a18), Glow = Num.Hex(0x7fe0c4), Case = Num.Hex(0x1b1d1c);
        readonly Game game;
        readonly Ui ui;
        public bool open;
        bool held, picked, goods;
        Vector3 at;

        public Tablet(Game g, Ui u) { game = g; ui = u; }

        bool Can => game.me.human && game.me.alive && game.me.kind.chief && game.me.car == null && game.fight.phase == Phase.Live;

        /// Opens and closes with the button for the skill.
        public void Update()
        {
            bool press = Can && !game.Paused && game.controls[Key.Skill];
            if (press && !held) Show(!open);
            held = press;
            if (open && !Can) Show(false);
            if (open && !game.Paused) Draw();
        }

        void Show(bool on)
        {
            open = on;
            picked = false;
            if (!game.Paused) game.controls.Give(!on);
            ui.click();
        }

        void Draw()
        {
            var m = game.fight;
            var me = game.me;
            var v = game.valley;
            var f = ui.on;
            float edge = 14 + Inset;
            f.Box(0, 0, Size.x, Size.y, Deep.With(0.72f));
            // The case with its rubber corners, and the glass
            var all = new Rect(edge, 10, Size.x - edge * 2, Size.y - 20);
            f.Plate(all, Case, 26);
            foreach (var p in new[] { new Vector2(all.x, all.y), new Vector2(all.xMax - 54, all.y), new Vector2(all.x, all.yMax - 54), new Vector2(all.xMax - 54, all.yMax - 54) }) f.Plate(new Rect(p.x, p.y, 54, 54), Color.black.With(0.45f), 24);
            var glass = new Rect(all.x + 16, all.y + 14, all.width - 32, all.height - 28);
            f.Plate(glass, Glass, 10);
            f.Circle(new Vector2(all.x + 8, all.center.y), 3, Num.Hex(0x36423d), default);

            float k = Mathf.Min((glass.height - 16) / v.h, glass.width * 0.6f / v.w);
            var frame = new Rect(glass.x + 8, glass.y + (glass.height - v.h * k) / 2, v.w * k, v.h * k);
            f.Above(game.chart.Picture, frame);
            f.Box(frame.x, frame.y, frame.width, frame.height, Num.Hex(0x123a34, 0.35f));
            Vector2 On(float x, float z) => frame.position + new Vector2(x, z) / Valley.Cell * k;
            float metre = k / Valley.Cell;
            f.clip = frame;
            for (float g = 20; g < v.w * Valley.Cell; g += 20) f.Box(frame.x + g * metre, frame.y, 1, frame.height, Glow.With(0.12f));
            for (float g = 20; g < v.h * Valley.Cell; g += 20) f.Box(frame.x, frame.y + g * metre, frame.width, 1, Glow.With(0.12f));
            for (int n = 0; n < m.flags.Count; n++)
            {
                if (!game.Marked(n)) continue;
                var p = On(v.points[n].x, v.points[n].z);
                f.Circle(p, 13, Hud.Of(m.flags[n].owner).With(0.85f), Color.black.With(0.5f), 2);
                f.Text(Rubik, p + new Vector2(0, 5), v.points[n].name, 15, Paper, Side.Middle, false);
            }
            foreach (var c in m.crates) f.Sign("parcel", On(c.x, c.z), 16, Amber.With(0.8f));
            foreach (var o in m.fighters)
            {
                if (!o.alive || o == me) continue;
                if (o.squad == me.squad) f.Circle(On(o.x, o.z), 4.5f, Num.Hex(0x4fd17a), Color.black.With(0.5f), 1.5f);
                else if (m.Spotted(o)) f.Circle(On(m.seenAt[o.id].x, m.seenAt[o.id].z), 6, Num.Hex(0xff3b1f).With(1 - 0.6f * (m.time - m.seenT[o.id]) / Match.Known), Color.black.With(0.5f), 1.5f);
            }
            var own = On(me.x, me.z);
            // Where the plane goes to begin with: the largest group for bombs, the own place for crates
            var where = at;
            if (!picked) { where = goods ? me.Place : m.Worth(me, out _); }
            bool some = picked || goods || where != Vector3.zero;
            var ink = goods ? Num.Hex(0x7fe08a) : Num.Hex(0xff6a3c);
            if (some)
            {
                var p = On(where.x, where.z);
                var way = Num.Long(where.x - me.x, where.z - me.z) > 3 ? (p - own).normalized : new Vector2(-Mathf.Sin(me.yaw), -Mathf.Cos(me.yaw));
                // The line of flight, as far as the map goes
                float Room(Vector2 d) => Mathf.Min(Mathf.Abs(d.x) < 0.001f ? 999 : ((d.x > 0 ? frame.xMax : frame.x) - p.x) / d.x, Mathf.Abs(d.y) < 0.001f ? 999 : ((d.y > 0 ? frame.yMax : frame.y) - p.y) / d.y);
                f.Line(p - way * Room(-way), p + way * Room(way), 1.5f, ink.With(0.35f));
                float blink = 0.7f + 0.3f * Mathf.Sin(Time.unscaledTime * 6);
                if (goods) for (int n = -1; n < 2; n++) f.Sign("parcel", p + way * (n * 4.5f * metre), 22, ink);
                else for (int n = 0; n < 6; n++) f.Circle(p + way * ((n - 2.5f) * 4.2f * metre), 5 * metre, ink.With(0.16f), ink.With(0.55f * blink), 1.5f);
                f.Circle(p, 17, default, ink.With(blink), 2.5f);
                f.Line(p - new Vector2(24, 0), p + new Vector2(24, 0), 1.5f, ink);
                f.Line(p - new Vector2(0, 24), p + new Vector2(0, 24), 1.5f, ink);
            }
            f.Circle(own, Match.Around2 * metre, Amber.With(0.1f), Amber.With(0.4f), 1.5f);
            f.Circle(own, 11, Amber, Ink, 2);
            f.Sign("class" + me.kind.num, own, 14, Dark);
            f.clip = null;
            if (ui.Tapped(frame))
            {
                game.controls.tapped = false;
                picked = true;
                var p = (game.controls.pointer - frame.position) / k * Valley.Cell;
                at = new Vector3(p.x, 0, p.y);
                ui.click();
            }

            float x = frame.xMax + 18, room = glass.xMax - 12 - x, y = glass.y + 10;
            f.Tight(Russo, new(x, y + 26), T("Command tablet"), 25, room, Glow);
            y += 40;
            float half = (room - 8) / 2;
            if (ui.Button(new Rect(x, y, half, 58), T("Bombs"), !goods, true, 18, null, default, Side.Left, "plane")) { goods = false; picked = false; }
            if (ui.Button(new Rect(x + half + 8, y, half, 58), T("Supplies"), goods, true, 18, null, default, Side.Left, "parcel")) { goods = true; picked = false; }
            y += 70;
            y += ui.Note(x, y, room, T(goods ? "Three crates come down on parachutes. They hold health, armor, a golden weapon or speed." : "Six bombs come down in a row, along the line from you. They stop vehicles and leave craters. Your team is safe from them."), 15) + 10;
            float cool = Mathf.Max(me.cool, 0);
            f.Tight(Russo, new(x, y + 20), cool > 0 ? T("Next plane in {n} s", ("n", Mathf.CeilToInt(cool))) : T("Plane is ready"), 19, room, cool > 0 ? Amber : Green);
            y += 30;
            if (some) f.Tight(Rubik, new(x, y + 16), $"{T("Distance")}: {Num.Long(where.x - me.x, where.z - me.z):0} {T("m")}", 15, room, Paper.With(0.7f));
            else f.Tight(Rubik, new(x, y + 16), T("Tap a place on the map"), 15, room, Paper.With(0.7f));
            float low = glass.yMax - 10;
            if (ui.Button(new Rect(x, low - 50, room, 50), T("Put it away"))) { Show(false); return; }
            if (ui.Button(new Rect(x, low - 122, room, 64), T("Send the plane"), true, some && m.CanCall(me, where), 24) && m.Call(me, where, goods)) Show(false);
        }
    }
}
