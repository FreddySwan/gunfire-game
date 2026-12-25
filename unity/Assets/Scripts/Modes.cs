using System.Collections.Generic;
using UnityEngine;
using static Gunfire.Words;
using static Gunfire.Flat;

namespace Gunfire
{
    using Chip = Controls.Chip;

    /// The bomb and the boss as the player sees them: what lies on the ground, what is heard, and what is said.
    public partial class Game
    {
        Transform pack;
        float beepT;

        /// What to do in the mode of this match, in one line.
        public string Aim => fight.mode switch
        {
            Mode.Bomb => T("Plant the bomb or stop those who do. The first side to win {n} rounds wins.", ("n", Match.Wins)),
            Mode.Raid => T("Hold out together against {n} waves, then beat the boss.", ("n", Match.Waves)),
            _ => T("Take the points and hold them. The first side with {n} wins.", ("n", Match.Goal)),
        };

        /// Whether a point plays a part in this match.
        public bool Marked(int k) => fight.mode switch { Mode.Battle => true, Mode.Bomb => k == fight.sites[0] || k == fight.sites[1], Mode.Raid => k == fight.camp, _ => false };

        /// The bomb on the ground, or on the back of whoever carries it. It beeps faster and faster once it is set.
        void Bomb(float k, float dt)
        {
            bool on = fight.Bombs && fight.phase == Phase.Live && fight.stage != Match.Stage.Lull;
            if (!on) { if (pack) pack.gameObject.SetActive(false); return; }
            if (!pack)
            {
                pack = new GameObject("Bomb").transform;
                pack.SetParent(town.root.transform, false);
                var box = town.Add(kit.things["ammobox"], town.surface, pack).transform;
                box.localScale = new Vector3(0.62f, 0.62f, 0.62f);
            }
            var by = fight.carrier >= 0 ? fight.fighters[fight.carrier] : null;
            pack.gameObject.SetActive(by == null || (by.alive && by != focus && soldiers[by.id].visible));
            if (by == null) pack.SetPositionAndRotation(fight.bomb, Quaternion.Euler(0, 30, 0));
            else pack.SetPositionAndRotation(Vector3.Lerp(by.was, by.Place, k) + new Vector3(Mathf.Sin(by.yaw) * 0.32f, 1.02f - by.Low * 0.7f, Mathf.Cos(by.yaw) * 0.32f), Quaternion.Euler(90, by.yaw * Mathf.Rad2Deg, 0));
            if (fight.stage != Match.Stage.Set) return;
            beepT -= dt;
            if (beepT > 0) return;
            beepT = Mathf.Lerp(0.14f, 1, Mathf.Clamp01(fight.left / 40));
            sounds.At("tick", fight.bomb, 1);
            effects.Flash(fight.bomb + new Vector3(0, 0.45f, 0), 0.35f);
        }

        /// What only these two modes say. True when nothing else has to be shown.
        bool Staged(in Happening e, Fighter by)
        {
            if (fight.mode < Mode.Bomb) return false;
            bool ours = by != null && by.squad == me.squad;
            if (e.what == What.Live)
            {
                if (fight.Bombs) hud.Banner(T("Go!"), T(me.squad == fight.attack ? "Plant the bomb at one of the two points" : "Do not let them plant the bomb"), 2.2f);
                sounds.Own("live");
                music.Sting("go");
                return true;
            }
            if (e.what == What.Done)
            {
                music.Sting(e.by == me.squad ? "victory" : "defeat");
                hud.Banner(T(e.by == me.squad ? "Victory!" : "Defeat"), fight.Raids ? T(e.by == 0 ? "The boss is beaten" : "The team is out of lives") : "", 3);
                return true;
            }
            if (e.what != What.Beat) return false;
            switch ((Beat)e.n)
            {
                case Gunfire.Beat.Go:
                    town.MendAll();
                    hud.Banner(T("Round {n}", ("n", fight.score[0] + fight.score[1] + 1)), e.to == me.id ? T("You carry the bomb") : T(me.squad == e.by ? "You attack" : "You defend"), 3);
                    sounds.Own("deploy");
                    break;
                case Gunfire.Beat.Planted: hud.Banner(T("The bomb is planted"), T(ours ? "Do not let them reach it" : "Take it apart!"), 2.4f); sounds.Own("plant"); beepT = 0; if (by == me) Did("goal"); break;
                case Gunfire.Beat.Defused: hud.Banner(T("The bomb is taken apart"), by.name, 2); sounds.Own("heal"); if (by == me) Did("goal"); break;
                case Gunfire.Beat.Dropped: if (ours) { hud.Toast(T("The bomb was dropped")); sounds.Own("dud", 0.6f); } break;
                case Gunfire.Beat.Taken: if (by == me) { hud.Banner(T("You carry the bomb"), "", 1.8f); sounds.Own("crate"); } else if (ours) hud.Toast(T("{n} has the bomb", ("n", by.name))); break;
                case Gunfire.Beat.Over:
                    hud.Banner(T(e.by == me.squad ? "Round won" : "Round lost"), $"{fight.score[me.squad]} : {fight.score[1 - me.squad]}", 3);
                    sounds.Own(e.by == me.squad ? "plant" : "dud");
                    break;
                case Gunfire.Beat.Wave: hud.Banner(T("Wave {n}", ("n", e.by)), T("Here they come!"), 2.4f); sounds.Own("live"); music.Sting("go"); break;
                case Gunfire.Beat.Clear: hud.Banner(T("Wave {n} is beaten", ("n", e.by)), T("Health and ammo are full again"), 2.6f); sounds.Own("plant"); break;
                case Gunfire.Beat.Boss: hud.Banner(T("The boss is here!"), T(e.to == 1 ? "A heavy tank. Take launchers from the racks, or get in yourselves" : "A giant with a machine gun. The back is the weak spot"), 4); sounds.Own("finale", 0.5f); music.Sting("go"); break;
            }
            return true;
        }
    }

    public partial class Hud
    {
        /// Rounds won, how many still stand on each side, and the clock or the fuse.
        void Rounds(Flat on, Match m)
        {
            float side = Mathf.Clamp(w * 0.13f, 78, 150), clock = narrow ? 92 : 112;
            for (int k = 0; k < 2; k++)
            {
                int up = 0;
                foreach (var f in m.fighters) if (f.squad == k && f.alive) up++;
                var at = new Rect(k == 0 ? w / 2 - clock / 2 - 4 - side : w / 2 + clock / 2 + 4, U, side, 48);
                on.Plate(at, G1, 4);
                on.Line(Russo, new(at.center.x, U + 17), m.score[k].ToString(), 24, k == game.me.squad ? Amber : Paper, Side.Middle);
                on.Line(Rubik, new(at.center.x, U + 37), T(k == m.attack ? "Attack: {n}" : "Defence: {n}", ("n", up)), narrow ? 11 : 12, Paper.With(0.85f), Side.Middle);
            }
            bool set = m.stage == Match.Stage.Set;
            int left = Mathf.Max(0, Mathf.CeilToInt(m.left));
            on.Plate(new Rect(w / 2 - clock / 2, U, clock, 48), set && now % 1 < 0.5f ? Num.Hex(0x7a2014) : G1, 4);
            on.Line(Russo, new(w / 2, U + 17), $"{left / 60}:{left % 60:00}", 22, set || left <= 15 && m.stage == Match.Stage.Play ? Num.Hex(0xff9a80) : Paper, Side.Middle);
            on.Line(Rubik, new(w / 2, U + 37), T(m.phase == Phase.Ready || m.stage == Match.Stage.Lull ? "Get ready" : set ? "Bomb" : m.stage == Match.Stage.Over ? "Next round" : "Round"), 12, set ? Num.Hex(0xff9a80) : Amber, Side.Middle);
            Board(clock / 2 + side + 4);
        }

        void Board(float half)
        {
            game.controls.chips.RemoveAll(q => q.what == Chip.Board);
            game.controls.chips.Add((new Rect(w / 2 - half, 0, half * 2, U + 48), Chip.Board, 0));
        }

        /// The wave, who is left, and the health of the boss.
        void Assault(Flat on, Match m)
        {
            float side = Mathf.Clamp(w * 0.13f, 78, 150), clock = narrow ? 104 : 130;
            bool live = m.phase == Phase.Live, final = m.wave > Match.Waves;
            for (int k = 0; k < 2; k++)
            {
                var at = new Rect(k == 0 ? w / 2 - clock / 2 - 4 - side : w / 2 + clock / 2 + 4, U, side, 48);
                on.Plate(at, G1, 4);
                on.Line(Russo, new(at.center.x, U + 17), (k == 0 ? m.lives : m.Foes).ToString(), 24, k == 0 ? m.lives == 0 ? Num.Hex(0xff9a80) : Amber : Paper, Side.Middle);
                on.Line(Rubik, new(at.center.x, U + 37), T(k == 0 ? "Lives" : "Enemies"), 12, Paper.With(0.85f), Side.Middle);
            }
            on.Plate(new Rect(w / 2 - clock / 2, U, clock, 48), G1, 4);
            on.Line(Russo, new(w / 2, U + 17), final ? T("Boss") : $"{Mathf.Max(1, m.wave)} / {Match.Waves}", 21, final ? Num.Hex(0xff9a80) : Paper, Side.Middle);
            on.Line(Rubik, new(w / 2, U + 37), !live || m.rest > 0 ? T("Next wave in {n}", ("n", Mathf.CeilToInt(live ? m.rest : m.left))) : T(final ? "Beat it" : "Wave"), 12, Amber, Side.Middle);
            Board(clock / 2 + side + 4);
            if (!live || m.boss < 0 || m.BossLeft <= 0) return;
            float wide = Mathf.Min(w * 0.42f, 420), y = U + 56;
            on.Plate(new Rect(w / 2 - wide / 2 - 4, y, wide + 8, 20), G1, 4);
            on.Plate(new Rect(w / 2 - wide / 2, y + 4, Mathf.Max(6, wide * m.BossLeft), 12), Num.Hex(0xd8402a), 3);
        }

        /// What to do next with a bomb or a boss around.
        void Order(Flat on, Match m)
        {
            var me = game.me;
            if (m.phase != Phase.Live || game.controls[Key.Board]) return;
            string text = "";
            float y = U + (m.Raids && m.boss >= 0 ? 92 : 74);
            if (m.Raids) text = !me.alive && m.lives == 0 ? T("No lives left. The others fight on") : m.rest > 0 ? T("Reload and get ready") : "";
            else if (!me.alive) text = T("You are back in the next round");
            else if (m.worker >= 0 && (m.worker == me.id || (m.stage == Match.Stage.Set && m.fighters[m.worker].squad == me.squad)))
            {
                var bar = new Rect(w / 2 - 110, h * (narrow ? 0.555f : 0.63f), 220, 26);
                on.Plate(bar, Num.Hex(0x141811, 0.75f), 4);
                if (m.toil > 0.01f) on.Plate(new Rect(bar.x, bar.y, 220 * Mathf.Clamp01(m.toil), 26), Btn, 4);
                on.Line(Rubik, bar.center, T(m.stage == Match.Stage.Set ? "Taking the bomb apart" : "Planting the bomb"), 14, Paper, Side.Middle);
                return;
            }
            else if (m.AtBomb(me) is > 0 and var can)
            {
                string hint = (game.controls.touch ? "" : "E  ") + T(can == 1 ? "Hold to plant the bomb" : "Hold to take the bomb apart");
                float all = Wide(Rubik, hint, 17) + 34, top = h * 0.6f;
                on.Plate(new Rect(w / 2 - all / 2, top - 17, all, 34), G1, 4);
                on.Line(Rubik, new(w / 2, top), hint, 17, Amber, Side.Middle);
                return;
            }
            else if (m.stage == Match.Stage.Play)
            {
                string a = game.valley.points[m.sites[0]].name, b = game.valley.points[m.sites[1]].name;
                text = me.squad != m.attack ? T("Defend points {a} and {b}", ("a", a), ("b", b)) : m.carrier == me.id ? T("Carry the bomb to point {a} or {b}", ("a", a), ("b", b)) : m.carrier < 0 ? T("Pick up the bomb") : T("Protect {n}, who has the bomb", ("n", m.fighters[m.carrier].name));
            }
            else if (m.stage == Match.Stage.Set) text = T(me.squad == m.attack ? "Guard the bomb" : "Take the bomb apart");
            if (text != "" && bannerT <= 0) on.Line(Rubik, new(w / 2, y + 10.5f), text, 15, Paper, Side.Middle);
        }

        /// Where the bomb is, for those who may know it.
        bool BombSpot(out Vector3 at)
        {
            var m = game.fight;
            at = m.bomb;
            if (!m.Bombs || m.phase != Phase.Live || m.stage is Match.Stage.Lull or Match.Stage.Over) return false;
            if (m.stage == Match.Stage.Set) return true;
            if (game.me.squad != m.attack || m.carrier == game.me.id) return false;
            if (m.carrier >= 0) at = m.fighters[m.carrier].Place;
            return true;
        }
    }
}
