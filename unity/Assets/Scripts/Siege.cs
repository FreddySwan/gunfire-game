using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    public enum Mode { Battle, Hunt, Bomb, Raid }

    /// What happens to a bomb, a round or a wave.
    public enum Beat { Go, Planted, Defused, Dropped, Taken, Over, Wave, Clear, Boss }

    /// Rounds with a bomb: one side carries it to one of two places, the other side stops them. Nobody comes back before the round is over.
    public partial class Match
    {
        /// Rounds to win, and after how many the sides change their tasks.
        public const int Wins = 4, Half = 3;
        const float Lull = 6, Planting = 3.2f, Defusing = 6, Burning = 40, After = 6;
        public enum Stage { Lull, Play, Set, Over }

        public Mode mode;
        /// The side with the bomb, and the two points where it can go off.
        public int attack;
        public readonly int[] sites = { -1, -1 };
        public Stage stage;
        /// Who has the bomb, or -1 while it lies somewhere.
        public int carrier = -1;
        public Vector3 bomb;
        /// Who plants or takes it apart right now, and how far they are.
        public int worker = -1;
        public float toil;
        int planter, rounds;
        /// Which of the two places the bots choose this time, and the way to a bomb that lies on the ground.
        public int plan;
        public Flow trail;
        byte[] steps;

        public bool Bombs => mode == Mode.Bomb;
        float RoundLong => valley.w > 100 ? 150 : 105;
        void Tell(Beat what, int by = 0, int to = 0, Vector3 at = default) => events.Add(new Happening { what = What.Beat, n = (int)what, by = by, to = to, a = at });

        /// Whether somebody could do something about the bomb here: 1 plant it, 2 take it apart.
        public int AtBomb(Fighter f)
        {
            if (!Bombs || phase != Phase.Live || !f.alive || !f.ground) return 0;
            if (stage == Stage.Play && carrier == f.id && PointOf(f) is >= 0 and var k && (k == sites[0] || k == sites[1])) return 1;
            return stage == Stage.Set && f.squad != attack && Num.Long(f.x - bomb.x, f.z - bomb.z) < 1.8f && Mathf.Abs(f.y - bomb.y) < 1.2f ? 2 : 0;
        }

        /// The two points that are closest to the defenders and furthest from the others.
        void Places()
        {
            int Cost(int k)
            {
                Vector3 a = valley.spawns[attack][0], b = valley.spawns[1 - attack][0];
                return valley.Distance(k, valley.CellAt(b.x, b.y)) - valley.Distance(k, valley.CellAt(a.x, a.y));
            }
            var all = new List<int>();
            for (int k = 0; k < flags.Count; k++) all.Add(k);
            all.Sort((a, b) => Cost(a).CompareTo(Cost(b)));
            sites[0] = Mathf.Min(all[0], all[1]);
            sites[1] = Mathf.Max(all[0], all[1]);
            for (int k = 0; k < flags.Count; k++) flags[k].owner = -1;
        }

        void Round()
        {
            if (rounds == Half) attack = 1 - attack;
            rounds++;
            Places();
            stage = Stage.Lull;
            left = Lull;
            worker = -1;
            toil = 0;
            trail = null;
            plan = Pick(2);
            shells.Clear();
            zones.Clear();
            sentries.Clear();
            var able = new List<int>();
            foreach (var f in fighters)
            {
                if (f.gone) continue;
                if (f.flies != null) Recall(f);
                // Whoever has survived keeps what they paid for
                if (f.alive && f.kind.price > 0 && f.nextKind == f.baseKind) { f.points += f.kind.price; f.nextKind = f.kind; f.nextArm = f.arm; }
                f.alive = false;
                f.at = -1;
                Spawn(f);
                f.safe = 0;
                if (f.squad == attack) able.Add(f.id);
            }
            carrier = able.Count > 0 ? able[Pick(able.Count)] : -1;
            Tell(Beat.Go, attack, carrier);
        }

        /// The bomb lies here now, and everybody can toil out the way to it.
        void Lay(Vector3 at)
        {
            bomb = at;
            carrier = -1;
            trail = new Flow(valley, steps ??= Flow.Costs(valley, false), Mathf.Max(0, valley.CellAt(at.x, at.z)));
        }

        void Siege()
        {
            if (stage == Stage.Over)
            {
                if (left > 0) return;
                if (Mathf.Max(score[0], score[1]) < Wins) { Round(); return; }
                phase = Phase.Done;
                winner = score[0] > score[1] ? 0 : 1;
                events.Add(new Happening { what = What.Done, by = winner });
                return;
            }
            if (stage == Stage.Lull)
            {
                if (left <= 0) { stage = Stage.Play; left = RoundLong; Say(What.Live); }
                return;
            }
            if (carrier >= 0 && (!fighters[carrier].alive || fighters[carrier].gone))
            {
                var f = fighters[carrier];
                Lay(new Vector3(f.x, valley.GroundBelow(f.x, f.y, f.z), f.z));
                Tell(Beat.Dropped, f.id, 0, bomb);
            }
            else if (carrier < 0 && stage == Stage.Play)
                foreach (var f in fighters)
                    if (f.alive && f.squad == attack && f.flies == null && Num.Long(f.x - bomb.x, f.z - bomb.z) < 1.3f && Mathf.Abs(f.y - bomb.y) < 1.4f) { carrier = f.id; trail = null; Tell(Beat.Taken, f.id); break; }
            Work();
            if (stage == Stage.Over) return;
            int with = 0, against = 0;
            foreach (var f in fighters) if (f.alive) { if (f.squad == attack) with++; else against++; }
            if (stage == Stage.Set && left <= 0)
            {
                Explode(bomb + new Vector3(0, 0.6f, 0), 15, 420, fighters[planter], ByNade);
                Win(attack);
            }
            else if (against == 0) Win(attack);
            else if (stage == Stage.Play && (with == 0 || (left <= 0 && worker < 0))) Win(1 - attack);
        }

        /// Planting and taking apart takes a while, during which nobody can do anything else.
        void Work()
        {
            Fighter by = worker >= 0 ? fighters[worker] : null;
            if (by == null || !by.Has(Keys.Use) || AtBomb(by) == 0)
            {
                worker = -1;
                toil = 0;
                by = null;
                foreach (var f in fighters) if (f.Has(Keys.Use) && AtBomb(f) > 0) { by = f; worker = f.id; break; }
                if (by == null) return;
            }
            bool set = stage == Stage.Set;
            toil += Tick / (set ? Defusing : Planting);
            if (toil < 1) return;
            worker = -1;
            toil = 0;
            Earn(by, 300);
            if (set) { Tell(Beat.Defused, by.id, 0, bomb); Win(by.squad); return; }
            planter = by.id;
            Lay(new Vector3(by.x, valley.GroundBelow(by.x, by.y, by.z), by.z));
            stage = Stage.Set;
            left = Burning;
            Tell(Beat.Planted, by.id, 0, bomb);
            foreach (var f in fighters) f.brain.Replan();
        }

        void Win(int side)
        {
            stage = Stage.Over;
            left = After;
            worker = -1;
            score[side]++;
            foreach (var f in fighters) if (f.squad == side && !f.gone) Earn(f, 150);
            Tell(Beat.Over, side);
        }
    }

    public partial class Brain
    {
        /// Goes to a place that has a way of its own.
        void March(Match m, Fighter f, Vector3 to, Flow by)
        {
            var v = m.valley;
            moving = true;
            way = Num.Long(to.x - f.x, to.z - f.z) < 14 && v.ClearWalk(f.x, f.z, to.x, to.z) ? new Vector2(to.x, to.z) : by.Next(f.x, f.z);
            var d = new Vector2(way.x - f.x, way.y - f.z);
            d /= Mathf.Max(0.01f, d.magnitude);
            fence = v.FenceNear(f.x + d.x * 0.5f, f.z + d.y * 0.5f, 0.5f);
        }

        /// Keeps the hands on the bomb.
        bool busy;

        /// Where to be while there is a bomb.
        void Siege(Match m, Fighter f, float dt)
        {
            moving = fence = busy = false;
            if (m.stage is Match.Stage.Lull or Match.Stage.Over) return;
            bool carries = f.squad == m.attack;
            float far = Num.Long(m.bomb.x - f.x, m.bomb.z - f.z);
            if (m.stage == Match.Stage.Set)
            {
                // One of them takes it apart, the others keep an eye on it
                if (carries ? far > 7 : far > (Nearest(m, f) ? 1 : 6)) March(m, f, m.bomb, m.trail);
                else if (!carries && m.AtBomb(f) == 2) busy = true;
                return;
            }
            if (carries && m.carrier < 0 && m.trail != null && (Nearest(m, f) || far < 9)) { March(m, f, m.bomb, m.trail); return; }
            if (m.carrier == f.id && m.AtBomb(f) == 1 && m.PointOf(f) == m.sites[m.plan]) { busy = true; return; }
            Hold(m, f, carries ? m.sites[m.plan] : m.sites[(f.id + m.plan) % 2], dt);
        }

        /// Whether nobody else of the bots on this side is closer to the bomb.
        static bool Nearest(Match m, Fighter f)
        {
            float own = Num.Long(m.bomb.x - f.x, m.bomb.z - f.z);
            foreach (var o in m.fighters) if (o != f && o.alive && !o.human && o.squad == f.squad && Num.Long(m.bomb.x - o.x, m.bomb.z - o.z) < own) return false;
            return true;
        }

        /// Walks around in the circle of a point.
        void Hold(Match m, Fighter f, int goal, float dt)
        {
            var v = m.valley;
            int here = v.CellAt(f.x, f.z);
            if (aim != goal) { aim = goal; cell = -1; }
            if (cell < 0 || (here == cell && stayCell <= 0))
            {
                var cells = v.points[aim].cells;
                cell = cells[m.Pick(cells.Count)];
                stayCell = 1e9f;
            }
            if (here == cell && stayCell > 1e6f) stayCell = 2 + m.Rnd() * 5;
            Walk(v, f, aim, cell);
        }
    }
}
