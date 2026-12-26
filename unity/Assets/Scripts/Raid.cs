using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// Everybody together against waves of bots, and at the end against a boss: a machine on two legs with a machine gun and missiles.
    public partial class Match
    {
        public const int Waves = 4;
        const float Rest = 10, RaidLong = 25 * 60;
        /// Every wave: how many come, how healthy they are, and the numbers of their classes.
        static readonly (int count, float hp, int[] kinds)[] Troops =
        {
            (9, 0.7f, new[] { 0, 2, 1 }), (12, 0.85f, new[] { 0, 0, 1, 3 }), (12, 0.95f, new[] { 0, 2, 5, 4, 3 }),
            (14, 1, new[] { 4, 9, 7, 5, 0 }), (6, 1, new[] { 0, 2, 4 }),
        };

        public bool Raids => mode == Mode.Raid;
        /// The wave from 1, enemies that are still to come, and lives that the team has left.
        public int wave, foes, lives;
        /// Seconds until the next wave, 0 while one goes on.
        public float rest;
        /// Who the boss is, or -1.
        public int boss = -1;
        /// The point around which all of it happens.
        public int camp;
        float comeT, volleyT, stallT;
        /// Seconds until everybody of the team gets another launcher against the boss.
        readonly float[] lendT = new float[Squad];
        int stood;
        int calls;

        public int Team { get { int n = 0; foreach (var f in fighters) if (f.squad == 0 && !f.gone) n++; return n; } }
        public int Foes { get { int n = foes; foreach (var f in fighters) if (f.squad == 1 && f.alive) n++; return n; } }

        /// What is left of the boss, from 0 to 1.
        public float BossLeft
        {
            get
            {
                if (boss < 0) return 0;
                var f = fighters[boss];
                return !f.alive ? 0 : Mathf.Clamp01(f.car != null ? f.car.hp / f.car.make.hp : 0);
            }
        }

        /// The point that is about as far from one base as from the other.
        void Camp()
        {
            int low = int.MaxValue;
            Vector3 a = valley.spawns[0][0], b = valley.spawns[1][0];
            for (int k = 0; k < flags.Count; k++)
            {
                int d = Mathf.Abs(valley.Distance(k, valley.CellAt(a.x, a.y)) - valley.Distance(k, valley.CellAt(b.x, b.y)));
                if (d < low) { low = d; camp = k; }
            }
        }

        /// The team starts in the camp. Enemies come from somewhere further out where nobody sees them.
        Vector3 Entry(int squad)
        {
            var p = valley.points[camp];
            var best = new Vector3(p.x, p.z, 0);
            float top = float.NegativeInfinity;
            for (int n = 0; n < 60; n++)
            {
                int c = squad == 0 ? p.landing.Count > 0 ? p.landing[Pick(p.landing.Count)] : p.cell : Pick(valley.w * valley.h);
                int far = valley.Distance(camp, c);
                if (squad == 1 && (far < 18 || far > 34 || valley.heights[c] != valley.floors[c])) continue;
                var at = valley.Center(c);
                float q = Rnd() - Crowd(at.x, at.y) * 9;
                if (squad == 1)
                    foreach (var o in fighters)
                    {
                        if (!o.alive || o.squad == 1) continue;
                        float d = Num.Long(o.x - at.x, o.z - at.y);
                        if (d < 22) q -= 22 - d;
                        if (valley.CanSee(o.EyeAt, new Vector3(at.x, valley.FloorAt(at.x, at.y) + 1.5f, at.y))) q -= 6;
                    }
                if (q > top) { top = q; best = new Vector3(at.x, at.y, squad == 1 ? Mathf.Atan2(at.x - p.x, at.y - p.z) : Mathf.Atan2(p.x - at.x, p.z - at.y)); }
            }
            return best;
        }

        void Muster()
        {
            Camp();
            wave = skip ? Waves : 0;
            rest = 6;
            lives = 5 + Team * (cars.Count > 0 ? 4 : 5);
            stallT = 0;
            left = RaidLong;
            foreach (var f in fighters) if (f.squad == 1) { f.alive = f.ready = false; f.hp = 0; }
        }

        /// Skips the waves before the boss, for pictures and tests.
        public void Last() => skip = true;
        bool skip;

        void Raid()
        {
            int up = 0, down = 0;
            foreach (var f in fighters) if (f.alive) { if (f.squad == 0) up++; else down++; }
            if (left <= 0 || (up == 0 && lives <= 0 && rest <= 0)) { End(1); return; }
            if (rest > 0)
            {
                rest -= Tick;
                if (rest > 0) return;
                rest = 0;
                wave++;
                comeT = 0;
                foes = Mathf.RoundToInt(Troops[wave - 1].count * (0.45f + 0.11f * Team));
                if (wave > Waves) Summon(); else Tell(Beat.Wave, wave);
                return;
            }
            comeT -= Tick;
            if (foes > 0 && comeT <= 0 && down < Mathf.Min(Squad, 2 + wave + Team / 2))
            {
                var f = fighters.Find(o => o.squad == 1 && !o.alive && o.down > 2.5f && o.id != boss);
                if (f != null) { Come(f); foes--; }
                comeT = 0.8f;
            }
            if (boss >= 0) Rage();
            // Whoever got lost on the way tries again from somewhere else
            stallT = stood == foes + down ? stallT + Tick : 0;
            stood = foes + down;
            if (stallT > 45)
            {
                stallT = 0;
                foreach (var f in fighters) if (f.squad == 1 && f.alive && f.id != boss) { float hp = f.hp; f.nextKind = f.kind; Spawn(f); f.hp = hp; }
            }
            // The others run once the boss is gone
            bool fell = wave > Waves && (boss < 0 || !fighters[boss].alive);
            if (!fell && (foes > 0 || down > 0)) return;
            foreach (var f in fighters) if (f.squad == 0 && !f.gone) Earn(f, fell ? 1000 : 250);
            if (fell) { End(0); return; }
            Tell(Beat.Clear, wave);
            lives += 2 + (cars.Count > 0 ? Team / 2 : Team);
            rest = Rest;
            foreach (var f in fighters)
            {
                if (f.squad != 0 || f.gone) continue;
                if (!f.alive) { Spawn(f); continue; }
                f.hp = f.kind.hp;
                Refill(f);
                Refill(f);
            }
        }

        void End(int side)
        {
            phase = Phase.Done;
            winner = side;
            events.Add(new Happening { what = What.Done, by = side, late = left <= 0 });
        }

        /// One more enemy.
        void Come(Fighter f)
        {
            var (_, hp, kinds) = Troops[Mathf.Min(wave, Troops.Length) - 1];
            f.points = 9999;
            f.nextKind = f.baseKind = rules.classes[kinds[Pick(kinds.Length)]];
            f.nextArm = f.baseArm = Pick(f.nextKind.arms.Length);
            Spawn(f);
            f.hp = f.kind.hp * hp;
            f.safe = 0;
        }

        void Summon()
        {
            var f = fighters[Squad];
            if (f.alive) Clear(f, true);
            f.gone = false;
            boss = f.id;
            calls = 0;
            volleyT = 6;
            System.Array.Clear(lendT, 0, Squad);
            f.points = 9999;
            f.nextKind = f.baseKind = rules.classes.Find(c => c.heavy);
            f.nextArm = f.baseArm = 0;
            Spawn(f);
            f.safe = 0;
            var c = Build(new Valley.Bay { kind = System.Array.FindIndex(Make.All, m => m.id == "mech"), side = 1, home = Gate() });
            c.own = f.id;
            c.thick = 0.7f + 0.5f * Team;
            cars.Add(c);
            Sit(f, c, 0);
            f.yaw = f.aimYaw = f.wasYaw = c.yaw;
            f.was = f.Place;
            Tell(Beat.Boss, f.id, 0, f.Place);
        }

        /// Where the boss walks in: far from the team, with a way to the camp that is wide enough.
        Vector3 Gate()
        {
            var p = valley.points[camp];
            var best = new Vector3(p.x, p.z, 0);
            float top = float.NegativeInfinity;
            for (int n = 0; n < 400; n++)
            {
                int c = Pick(valley.w * valley.h);
                if (lanes[c] != 1) continue;
                var at = valley.Center(c);
                float far = roads[camp].From(at.x, at.y);
                if (far > 500) continue;
                float q = -Mathf.Abs(far - 26) - Crowd(at.x, at.y) * 20;
                foreach (var o in cars) if (Num.Long(o.at.x - at.x, o.at.z - at.y) < 7) q -= 99;
                if (q > top) { top = q; best = new Vector3(at.x, at.y, Mathf.Atan2(at.x - p.x, at.y - p.z)); }
            }
            return best;
        }

        /// The first waves shoot more softly.
        float Harm(Fighter f) => !Raids || f.squad == 0 ? 1 : f.id == boss ? 0.15f : 0.4f + wave * 0.09f;

        /// Calls for help when it goes badly, and fires missiles that come down around the team. Everybody gets a launcher against it, and a new one a while after the last.
        void Rage()
        {
            var f = fighters[boss];
            if (!f.alive || f.car == null) return;
            if (BossLeft < 0.66f - calls * 0.33f && calls < 2) { calls++; foes += 2 + Team / 3; }
            for (int n = 0; n < Squad; n++)
            {
                var o = fighters[n];
                if (!o.alive || o.gone || o.car != null || o.flies != null || o.packs.Exists(p => p.w.hunts)) continue;
                bool first = lendT[n] == 0;
                lendT[n] -= Tick;
                if (lendT[n] > 0) continue;
                Lend(o, first || !o.human);
                Say(What.Launcher, o.id, 0, -1);
                lendT[n] = 15;
            }
            var c = f.car;
            if (salvoGun < 0) salvoGun = rules.guns.FindIndex(g => g.id == "salvo");
            volleyT -= Tick;
            if (volleyT <= 0)
            {
                volleyT = 9;
                c.left = 5 + Team / 2;
                c.next = 0.5f;
            }
            if (c.left <= 0) return;
            c.next -= Tick;
            if (c.next > 0) return;
            c.next = 0.16f;
            c.left--;
            // Every missile goes for one of those close by, to where they are going
            Fighter prey = null;
            float low = 70;
            foreach (var o in fighters)
            {
                float d = Num.Long(o.x - c.at.x, o.z - c.at.z) * (0.4f + Rnd());
                if (o.alive && o.squad == 0 && d < low) { low = d; prey = o; }
            }
            if (prey == null) { c.left = 0; return; }
            var from = c.Pod;
            float a = Rnd() * Num.Tau, r = Mathf.Sqrt(Rnd()) * 5, x = prey.x + prey.vx * 0.8f + Mathf.Cos(a) * r, z = prey.z + prey.vz * 0.8f + Mathf.Sin(a) * r, floor = valley.TopAt(x, z);
            var gun = rules.guns[salvoGun];
            shells.Add(new Shell { id = ++next, by = f.id, at = from, was = from, from = from, to = new Vector3(x, floor > 50 ? 0 : floor, z), takes = 2 + Num.Long(x - from.x, z - from.z) / 60, dmg = gun.dmg, blast = 4.4f, heavy = 90, contact = true, w = gun.num });
            Say(What.Shot, f.id, 0, 0, gun.num);
        }
    }

    public partial class Brain
    {
        /// The team stays around the camp, and the others come to where its people are.
        void Raid(Match m, Fighter f, float dt)
        {
            int goal = m.camp;
            if (f.squad == 1)
            {
                Fighter prey = null;
                float near = float.PositiveInfinity;
                foreach (var o in m.fighters)
                {
                    float d = Num.Long(o.x - f.x, o.z - f.z);
                    if (o.alive && o.squad == 0 && d < near) { near = d; prey = o; }
                }
                if (prey != null)
                {
                    int at = m.valley.CellAt(prey.x, prey.z), low = int.MaxValue;
                    if (near < 25 && m.valley.ClearWalk(f.x, f.z, prey.x, prey.z)) { moving = true; fence = false; way = new Vector2(prey.x, prey.z); return; }
                    for (int k = 0; k < m.flags.Count; k++) if (m.valley.Distance(k, at) < low) { low = m.valley.Distance(k, at); goal = k; }
                }
            }
            Hold(m, f, goal, dt);
        }

        /// The point where the boss walks: the one closest to somebody of the team.
        int Stalk(Match m, Fighter f)
        {
            int goal = m.camp;
            float low = float.PositiveInfinity;
            foreach (var o in m.fighters)
                for (int k = 0; k < m.flags.Count && o.alive && o.squad != f.squad; k++)
                {
                    var p = m.valley.points[k];
                    float d = Num.Long(p.x - o.x, p.z - o.z) + near[k] * 0.5f;
                    if (d < low) { low = d; goal = k; }
                }
            return goal;
        }
    }
}
