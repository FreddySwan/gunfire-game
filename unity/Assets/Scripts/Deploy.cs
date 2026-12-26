using System.Collections.Generic;
using UnityEngine;
using static Gunfire.Flat;
using static Gunfire.Ui;
using static Gunfire.Words;

namespace Gunfire
{
    /// The screen before the match and after a knockout: class, main weapon and the place to come back to. Follows src/client/deploy.ts of the browser game.
    public class Deploy
    {
        /// Seconds that a knockout stays in view before the screen opens.
        public const float LookBack = 1.3f;

        readonly Game game;
        /// The number on the clock.
        int second;
        readonly Ui ui;
        public bool open;
        /// Who knocked the player out.
        public string by = "";
        int at = -1;
        bool chosen, went;

        public Deploy(Game g, Ui u) { game = g; ui = u; }

        bool Free(int k) => game.fight.CanSpawn(game.me.squad, k);

        /// Opens and closes by itself. Draws when it is open.
        public void Update()
        {
            var m = game.fight;
            var me = game.me;
            bool ready = m.phase == Phase.Ready, on = me.human && !m.hunt && (ready || (m.phase == Phase.Live && !me.alive && me.down > LookBack && (!m.Bombs || m.stage == Match.Stage.Over) && (!m.Raids || m.lives > 0)));
            if (on != open)
            {
                open = on;
                if (!game.Paused) game.controls.Give(!on);
                went = chosen = false;
            }
            if (!on || game.Paused) return;
            if (!chosen || !Free(at))
            {
                chosen = false;
                int best = Front();
                if (best != at) { at = best; if (went && !ready) m.Deploy(me, best); }
            }
            Draw(m, me, ready);
        }

        void Draw(Match m, Fighter me, bool ready)
        {
            var f = ui.on;
            float edge = 18 + Inset, wide = Size.x - edge * 2, y = 12;
            f.Box(0, 0, Size.x, Size.y, Night);
            float wait = Mathf.Max(0, Match.Respawn - me.down), left = ready || m.Bombs ? m.left : wait > 0 ? wait : Match.Auto - me.down;
            int now = Mathf.Max(0, Mathf.CeilToInt(left));
            if (now != second)
            {
                second = now;
                if ((ready || wait <= 0) && now > 0 && now <= 3) game.Tick();
            }
            f.Text(Russo, new(edge + 28, y + 38), now.ToString(), 34, Amber, Side.Middle, false);
            f.Text(Russo, new(edge + 70, y + 26), T(ready ? "Choose your class" : "Back into the fight"), 26, Paper, Side.Left, false);
            f.Tight(Rubik, new(edge + 70, y + 49), ready ? game.Aim : by != "" ? T("Knocked out by {n}", ("n", by)) : T("Knocked out"), 16, wide - 260, Paper.With(0.8f));
            f.Text(Rubik, new(edge + wide, y + 34), T("{n} points", ("n", me.points)), 20, Amber, Side.Right, false);
            y += 62;

            float one = wide * 0.62f, x = edge + one + 18, other = wide - one - 18;
            Classes(me, new Rect(edge, y, one, Size.y - y - 12));

            // The map and the way back
            var area = new Rect(x, y, other, Size.y - y - 12 - 56 - 34);
            Plan(area);
            f.Tight(Rubik, new(x + other / 2, area.yMax + 23), ready ? T(game.valley.name) : T("You come back here: {s}", ("s", at < 0 || me.nextKind.ride != null ? T("Base") : T("Point {s}", ("s", game.valley.points[at].name)))), 16, other, Paper, Side.Middle);
            var text = went ? T(ready ? "Ready. Waiting for the others" : "Coming back") : T(ready ? "Ready" : "Deploy");
            if (ui.Button(new Rect(x, area.yMax + 34, other, 56), text, true, !went)) { went = true; m.Deploy(me, at); }
        }

        void Classes(Fighter me, Rect r)
        {
            var f = ui.on;
            const float gap = 6, tall = 44;
            float wide = (r.width - gap * 2) / 3, y = r.y;
            // What has been paid for before the match is worn already, and the next life is a free one again
            bool worn = game.fight.phase == Phase.Ready && me.kind.price > 0 && me.nextKind.Is(me.baseKind);
            var k = worn ? me.kind : me.nextKind;
            int arm = worn ? me.arm : me.nextArm;
            var list = game.rules.classes.FindAll(c => !c.gone && (c.ride == null || game.fight.test || System.Array.Exists(game.valley.cars, q => Make.All[q.kind].id == c.ride)));
            for (int n = 0; n < list.Count; n++)
            {
                var c = list[n];
                bool on = c.Is(k);
                var box = new Rect(r.x + n % 3 * (wide + gap), y + n / 3 * (tall + gap), wide, tall);
                if (ui.Button(box, T(c.name) + (c.price > 0 ? "  " + c.price : ""), on, c.price <= me.points && (on || game.fight.Offered(c, me.squad, me)), 17, on || c.price == 0 ? null : new Color(0.27f, 0.22f, 0.1f, 0.95f), default, Side.Left, "class" + c.num)) Pick(c.num, 0);
            }
            y += (list.Count + 2) / 3 * (tall + gap);
            var more = k.flaw != "" ? $" {T("Weakness")}: {T(k.flaw)}." : "";
            y += ui.Flow(r.x, y, r.width, 16, Side.Left, (T(k.blurb) + ".", Amber), ($"{T(k.skill.name)}: {T(k.skill.blurb)}.", Paper), (more, Num.Hex(0xff9a80))) + 8;
            // Some classes have two skills to choose from
            if (k.other != null)
            {
                for (int n = 0; n < 2; n++)
                {
                    var q = n == 0 ? list.Find(c => c.Is(k)) : list.Find(c => c.Is(k)).other;
                    if (ui.Button(new Rect(r.x + n * (r.width + gap) / 2, y, (r.width - gap) / 2, tall), T(q.skill.name), q.skill == k.skill, true, 17, null, default, Side.Left, q.skill.id)) { Prefs.pick = n == 1; Pick(k.num, arm); }
                }
                y += tall + gap + 2;
            }
            if (k.ride != null)
            {
                var ride = Make.Of(k.ride);
                y += ui.Note(r.x, y, r.width, $"{T("Your side can have {n} at a time.", ("n", ride.most))} {T("When you get out you go on as {n}.", ("n", T(me.baseKind.name)))}", 15);
                return;
            }
            float each = (r.width - gap * (k.arms.Length - 1)) / k.arms.Length, high = Mathf.Min(110, r.yMax - y);
            for (int n = 0; n < k.arms.Length; n++) if (Arm(ui, new Rect(r.x + n * (each + gap), y, each, high), game.rules.guns[k.arms[n]], n == arm)) Pick(k.num, n);
        }

        /// A button with a weapon.
        public static bool Arm(Ui ui, Rect r, Gun w, bool on, bool enabled = true)
        {
            var fill = on ? new Color(0.36f, 0.28f, 0.1f, 0.95f) : Pane;
            ui.Press(r, ref fill, enabled);
            ui.on.Plate(r, fill, 8, on ? Amber : default);
            ui.on.Gun(w.num, new Rect(r.x + 6, r.y + 4, r.width - 12, r.height - 32), Color.white.With(enabled ? 1 : 0.6f));
            ui.on.Tight(Rubik, new(r.center.x, r.yMax - 11), T(w.name), 16, r.width - 10, Paper.With(enabled ? 1 : 0.6f), Side.Middle);
            return ui.Hit(r, enabled);
        }

        void Pick(int n, int arm)
        {
            game.fight.Choose(game.me, n, arm, Prefs.pick);
            if (game.rules.classes[n].price > 0) return;
            Prefs.kind = n;
            Prefs.arm = arm;
            Prefs.Save();
        }

        /// The free place that is closest to a point somebody still has to take.
        int Front()
        {
            var all = game.valley.points;
            int best = -1;
            float near = float.PositiveInfinity;
            for (int i = 0; i < all.Count; i++)
            {
                if (!Free(i)) continue;
                for (int k = 0; k < all.Count; k++)
                {
                    if (game.fight.flags[k].owner == game.me.squad) continue;
                    float d = Num.Long(all[k].x - all[i].x, all[k].z - all[i].z);
                    if (d < near) { near = d; best = i; }
                }
            }
            return best;
        }

        void Plan(Rect room)
        {
            var v = game.valley;
            var me = game.me;
            var f = ui.on;
            float k = Mathf.Min(room.width / v.w, room.height / v.h);
            var frame = new Rect(room.center.x - v.w * k / 2, room.center.y - v.h * k / 2, v.w * k, v.h * k);
            f.Box(frame.x - 3, frame.y - 3, frame.width + 6, frame.height + 6, Ink);
            f.Above(game.chart.Picture, frame);
            var home = Vector2.zero;
            foreach (var q in v.spawns[me.squad]) home += new Vector2(q.x, q.y) / v.spawns[me.squad].Length;
            for (int n = -1; n < v.points.Count; n++)
            {
                var p = (n < 0 ? home : new Vector2(v.points[n].x, v.points[n].z)) / Valley.Cell * k + frame.position;
                p = new(Mathf.Clamp(p.x, frame.x + 18, frame.xMax - 18), Mathf.Clamp(p.y, frame.y + 18, frame.yMax - 18));
                bool free = Free(n), on = n == (me.nextKind.ride != null ? -1 : at);
                f.Circle(p, on ? 22 : 18, Hud.Of(n < 0 ? me.squad : game.fight.flags[n].owner), on ? Amber : Color.black.With(0.5f), on ? 3.5f : 2);
                if (n < 0) f.Sign("base", p, 24, Paper);
                else f.Text(Rubik, p + new Vector2(0, 7), v.points[n].name, 19, Paper.With(free ? 1 : 0.6f), Side.Middle, false);
                if (!free || !ui.Hit(new Rect(p.x - 28, p.y - 28, 56, 56))) continue;
                at = n;
                chosen = true;
                if (went && game.fight.phase == Phase.Live) game.fight.Deploy(me, at);
            }
        }
    }
}
