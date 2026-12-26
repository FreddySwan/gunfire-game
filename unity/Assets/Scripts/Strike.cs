using System.Collections.Generic;
using UnityEngine;
using static Gunfire.Flat;
using static Gunfire.Ui;
using static Gunfire.Words;

namespace Gunfire
{
    /// The map of the artillery: enemies that the team has found, and the place where the rockets come down.
    public class Strike
    {
        readonly Game game;
        readonly Ui ui;
        public bool open;
        bool held, picked;
        /// The place that is chosen, and the helicopter if it is one.
        Vector3 at;
        Car bird;

        public Strike(Game g, Ui u) { game = g; ui = u; }

        bool Can => game.me.human && game.me.alive && game.me.car is { Alive: true } c && c.make.id == "battery" && game.fight.phase == Phase.Live;

        /// Opens with the button for the skill or for firing. Draws when it is open.
        public void Update()
        {
            bool press = !open && Can && !game.Paused && (game.controls[Key.Skill] || game.controls[Key.Fire]);
            if (press && !held) Show(true);
            held = press;
            if (open && !Can) Show(false);
            if (open && !game.Paused) Draw();
        }

        void Show(bool on)
        {
            open = on;
            picked = false;
            bird = null;
            if (!game.Paused) game.controls.Give(!on);
        }

        void Draw()
        {
            var m = game.fight;
            var me = game.me;
            var v = game.valley;
            var f = ui.on;
            float edge = 18 + Inset, tall = Size.y - 24, wide = Size.x - edge * 2;
            f.Box(0, 0, Size.x, Size.y, Deep.With(0.97f));
            float k = Mathf.Min(tall / v.h, wide * 0.62f / v.w);
            var frame = new Rect(edge, 12 + (tall - v.h * k) / 2, v.w * k, v.h * k);
            f.Box(frame.x - 3, frame.y - 3, frame.width + 6, frame.height + 6, Ink);
            f.Above(game.chart.Picture, frame);
            Vector2 On(float x, float z) => frame.position + new Vector2(x, z) / Valley.Cell * k;
            float metre = k / Valley.Cell;
            f.clip = frame;
            var own = On(me.x, me.z);
            // Too close to fire at
            f.Circle(own, Match.Least * metre, Color.black.With(0.25f), Paper.With(0.35f), 1.5f);
            for (int n = 0; n < v.points.Count; n++)
            {
                var p = On(v.points[n].x, v.points[n].z);
                f.Circle(p, 13, Hud.Of(m.flags[n].owner).With(0.85f), Color.black.With(0.5f), 2);
                f.Text(Rubik, p + new Vector2(0, 5), v.points[n].name, 15, Paper, Side.Middle, false);
            }
            foreach (var o in m.fighters) if (o.squad == me.squad && o.alive && o != me && !(o.car != null && o.car.riders[0] != o.id)) f.Circle(On(o.x, o.z), 4.5f, Num.Hex(0x4fd17a), Color.black.With(0.5f), 1.5f);
            // Everybody the team knows about, paler the longer nobody has seen them
            var near = float.PositiveInfinity;
            Fighter hit = null, best = null;
            float most = 0;
            foreach (var o in m.fighters)
            {
                if (o.squad == me.squad || !m.Spotted(o) || (o.car != null && o.car.riders[0] != o.id && o.car.riders[0] >= 0)) continue;
                var where = o.car != null && o.car.Up ? o.car.at : m.seenAt[o.id];
                var p = On(where.x, where.z);
                float a = 1 - 0.6f * (m.time - m.seenT[o.id]) / Match.Known;
                f.Circle(p, o.car != null ? 14 : 7, Num.Hex(0xff3b1f).With(a), Color.black.With(0.6f * a), 2);
                if (o.car != null) f.Sign(o.car.make.id, p, 22, Paper.With(a));
                float far = (p - game.controls.pointer).magnitude;
                if (far < near) { near = far; hit = o; }
                // Without a choice the largest group is taken
                if (m.Can(me, where, o.car != null && o.car.Up ? o.car : null) is Match.Order.Close or Match.Order.Far or Match.Order.Unknown) continue;
                float sum = o.car != null ? o.car.Up ? 2.5f : 3 : 0;
                foreach (var q in m.fighters) if (q.squad != me.squad && m.Spotted(q) && Num.Long(m.seenAt[q.id].x - where.x, m.seenAt[q.id].z - where.z) < 10) sum++;
                if (sum > most) { most = sum; best = o; }
            }
            if (!picked && best != null) Take(best);
            if (bird != null) at = bird.at;
            var order = m.Can(me, at, bird);
            bool some = picked || best != null;
            if (some)
            {
                var p = On(at.x, at.z);
                var ink = order is Match.Order.Close or Match.Order.Unknown or Match.Order.Far ? Red : Amber;
                f.Circle(p, Mathf.Max(16, 9 * metre), ink.With(0.2f), ink, 3);
                f.Line(p - new Vector2(22, 0), p + new Vector2(22, 0), 2, ink);
                f.Line(p - new Vector2(0, 22), p + new Vector2(0, 22), 2, ink);
                f.Line(own, p, 1.5f, ink.With(0.5f));
            }
            f.Circle(own, 12, Paper, Ink, 2);
            f.Sign("battery", own, 20, Dark);
            f.clip = null;
            if (ui.Tapped(frame))
            {
                game.controls.tapped = false;
                picked = true;
                // A finger close to somebody means them
                if (hit != null && near < 34) Take(hit);
                else { bird = null; var p = (game.controls.pointer - frame.position) / k * Valley.Cell; at = new Vector3(p.x, 0, p.y); }
                ui.click();
            }

            float x = frame.xMax + 20, room = edge + wide - x, y = 12;
            f.Tight(Russo, new(x, y + 30), T("Strike map"), 27, room, Paper);
            y += 44;
            y += ui.Note(x, y, room, T("Red are enemies that your team has found, also by drones and helicopters. Tap one of them. Only places close to a known enemy can be hit."), 15) + 10;
            float cool = Mathf.Max(me.cool, 0);
            var state = me.car.left > 0 ? (T("Firing"), Amber) : cool > 0 ? (T("Loading: {n} s", ("n", Mathf.CeilToInt(cool))), Amber) : (T("Loaded"), Green);
            f.Tight(Russo, new(x, y + 22), state.Item1, 21, room, state.Item2);
            f.Box(x, y + 32, room, 6, Color.white.With(0.15f));
            f.Box(x, y + 32, room * (1 - Mathf.Clamp01(cool / (me.car.bird > 0 ? Match.Flak : Match.Salvo))), 6, state.Item2);
            y += 50;
            var why = !some ? T("Nobody has been found right now") : order switch
            {
                Match.Order.Close => T("Too close, at least {n} m", ("n", (int)Match.Least)),
                Match.Order.Far => T("Too far away"),
                Match.Order.Unknown => T("No known enemy there"),
                Match.Order.Still => T("Wait until the truck stands still"),
                _ => T(bird != null ? "{n} missiles go for the helicopter" : "{n} rockets, about 9 m around the mark", ("n", bird != null ? Match.Missiles : Match.Rockets)),
            };
            f.Tight(Rubik, new(x, y + 18), why, 17, room, order == Match.Order.Go ? Paper : Num.Hex(0xff9a80));
            if (some) f.Tight(Rubik, new(x, y + 40), $"{T("Distance")}: {Num.Long(at.x - me.x, at.z - me.z):0} {T("m")}", 15, room, Paper.With(0.7f));
            float low = Size.y - 12;
            if (ui.Button(new Rect(x, low - 52, room, 52), T("Back to the truck"))) { Show(false); return; }
            if (ui.Button(new Rect(x, low - 126, room, 64), T("Fire"), true, some && order == Match.Order.Go, 26) && m.Strike(me, at, bird) == Match.Order.Go) Show(false);
        }

        void Take(Fighter o)
        {
            bird = o.car != null && o.car.Up ? o.car : null;
            at = bird != null ? bird.at : game.fight.seenAt[o.id];
        }
    }
}
