using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// Everybody together against waves of bots, and at the end against a boss: a giant with a machine gun, or a heavy tank where there are vehicles.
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
        /// Who the boss is, or -1, and what they can take when whole.
        public int boss = -1;
        public float bossMost = 1;
        /// The point around which all of it happens.
        public int camp;
        float comeT, volleyT, stallT;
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
                return !f.alive ? 0 : Mathf.Clamp01(f.car != null ? f.car.hp / f.car.make.hp : f.hp / bossMost);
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
                        if (valley.CanSee(o.EyeAt, new Vector3(at.x, valley.floors[c] + 1.5f, at.y))) q -= 6;
                    }
                if (q > top) { top = q; best = new Vector3(at.x, at.y, squad == 1 ? Mathf.Atan2(at.x - p.x, at.y - p.z) : Mathf.Atan2(p.x - at.x, p.z - at.y)); }
            }
            return best;
        }

        void Muster()
        {
            Camp();
            wave = 0;
            rest = 6;
            lives = 5 + Team * (cars.Count > 0 ? 4 : 5);
            stallT = 0;
            left = RaidLong;
            foreach (var f in fighters) if (f.squad == 1) { f.alive = f.ready = false; f.hp = 0; }
        }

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
            volleyT = 8;
            f.points = 9999;
            var tank = rules.classes.Find(c => c.ride == "tank");
            bool rides = tank != null && Offered(tank, 1);
            f.nextKind = f.baseKind = rides ? tank : rules.classes.Find(c => c.heavy);
            f.nextArm = f.baseArm = 0;
            Spawn(f);
            f.safe = 0;
            if (f.car != null) { f.car.thick = 3 + 0.9f * Team; bossMost = f.car.make.hp; }
            else
            {
                f.armor = 0;
                f.hp = bossMost = 700 + 270 * Team;
                f.size = Giant;
            }
            Tell(Beat.Boss, f.id, f.car != null ? 1 : 0, f.Place);
        }

        /// The first waves shoot more softly.
        float Harm(Fighter f) => !Raids || f.squad == 0 ? 1 : f.id == boss ? 0.8f : 0.4f + wave * 0.09f;

        /// How much bigger than others the boss is.
        public const float Giant = 1.45f;

        /// Calls for help when it goes badly, and throws grenades at whoever is close.
        void Rage()
        {
            var f = fighters[boss];
            if (!f.alive) return;
            if (BossLeft < 0.66f - calls * 0.33f && calls < 2) { calls++; foes += 3 + Team / 2; }
            volleyT -= Tick;
            if (volleyT > 0 || f.car != null || f.brain.seen is not { } foe) return;
            volleyT = 9;
            for (int k = -2; k <= 2; k++)
            {
                float d = Mathf.Clamp(Num.Long(foe.x - f.x, foe.z - f.z), 5, 24), yaw = f.aimYaw, pitch = f.aimPitch;
                f.aimYaw = Mathf.Atan2(f.x - foe.x, f.z - foe.z) + k * 0.16f;
                f.aimPitch = 0.45f;
                var q = new Shell { id = ++next, by = f.id, kind = 0, w = ByNade, fuse = 1.9f };
                TossFrom(f, q, Mathf.Sqrt(16 * d) * 0.95f);
                (f.aimYaw, f.aimPitch) = (yaw, pitch);
                shells.Add(q);
            }
            Say(What.Toss, f.id);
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
    }
}
