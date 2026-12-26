using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    public enum Phase { Ready, Live, Done }
    public enum What { Live, Spawn, Done, Free, Take, Ammo, Swap, Skill, Slide, Jump, Reload, Toss, Pop, Boom, Dazzled, Shot, Line, Bonk, Honk, Sentry, Clank, Scrap, Break, Gone, Mend, Hit, Ko, Chain, Assist, Points, Crate, Landed, Crash, Board, Leave, Launcher, Wreck, Fixed, Bump, Change, Bell, Beat, Sortie }
    public enum Loot { Heal, Armor, Golden, Reveal, Rush, Jars, Spring, Dud }

    /// Something that happened during a step: who did it, whom it met, with which weapon, and where.
    public struct Happening
    {
        public What what;
        /// `n` is a number that depends on what happened: the point, the skill, the grenade, the loot or the prop.
        public int by, to, n, w;
        public bool head, lucky, guard, late;
        /// Damage, and how much of it the armor took.
        public float d, soak;
        public Vector3 a, b, normal;
        public int[] who;
    }

    /// The match itself: lives, shots, grenades, skills, capture points and the score. Follows src/sim/world.ts of the browser game.
    /// It draws nothing. What happened during a step is left in `events`.
    public partial class Match
    {
        public const float Tick = 1f / 30, Ready = 12, Long = 600, Hold = 10, Respawn = 5, Auto = 20;
        public const int Squad = 8, Goal = 250;
        public const float HeadY = 1.57f, HeadR = 0.28f, BodyTop = 1.36f;
        const int Medic = 1, Sniper = 3;
        /// What a knockout was made with, when it was no weapon: a sentry gun, or a grenade by its number.
        public const int BySentry = 99, ByNade = 100;
        const float SentryR = 0.34f, SentryTall = 0.95f;
        public const float SentryEye = 0.72f, SentryReach = 18;

        public class Flag { public int owner = -1; /** From -1 for all Raiders to 1 for all Wardens. */ public float lean; public readonly int[] n = new int[2]; }

        /// A grenade, or the shell of a launcher.
        public class Shell
        {
            public int id, by, kind;
            public Vector3 at, was, v;
            public float fuse = 1.6f, dmg = 60, blast = 4.2f;
            public bool contact, burn;
            /// Falls from a drone, so roofs are in its way too.
            public bool drops;
            /// Damage on top for a vehicle that it hits, the vehicle it follows, and how much it falls.
            public float hard, fall = 1;
            public int seek;
            /// Looks for a vehicle by itself while it follows none.
            public bool looks;
            /// A rocket of the artillery only flies along its arc: from where, how long, and how far it is already. `heavy` is what it does to vehicles close to where it lands.
            public Vector3 from, to;
            public float takes, k, heavy;
            /// A bomb that sticks to a wall, or at a place of its own on the vehicle in `seek`.
            public bool sticks;
            public Vector3 pin;
            /// What it is called when it knocks somebody out.
            public int w = ByNade;
        }

        public enum Stuff { Flour, Sauce, Care, Ammo, Plates }

        /// What a smoke grenade, a fire, a medic or a box with supplies leaves behind. `fed` says when somebody gets the next share.
        public class Zone { public int id, by; public Stuff kind; public Vector3 at; public float r = 1, t; public readonly Dictionary<int, float> fed = new(); }
        public class Sentry { public int id, by; public Vector3 at; public float yaw, hp = 110, t, fire = 0.7f; }
        /// `y` is the height above the floor while it falls.
        /// `sent` crates were called by a Commander and hold only good things.
        public class Crate { public int id; public float x, z, y = 14; public bool sent; }
        class Damage { public Fighter to; public float d; public bool head; public Vector3 at; }

        public readonly Valley valley;
        public readonly Rules rules;
        public readonly List<Fighter> fighters = new();
        public readonly List<Flag> flags = new();
        public readonly List<Shell> shells = new();
        public readonly List<Zone> zones = new();
        public readonly List<Sentry> sentries = new();
        public readonly List<Crate> crates = new();
        public readonly float[] boxes;
        public Phase phase = Phase.Ready;
        public float left = Ready, time;
        public readonly int[] score = new int[2];
        /// Seconds that a side sees all enemies.
        public readonly float[] reveal = new float[2];
        public int winner = -1, tick;
        public readonly List<Happening> events = new();
        /// 0 easy, 1 normal, 2 hard.
        public readonly int level;
        /// Smoke that hides people: place and radius of each cloud.
        public readonly List<Vector4> clouds = new();
        readonly System.Random rng;
        readonly float[] held = new float[2];
        int next = 1;
        float crateT = 10, zoneT;
        /// Broken props and the seconds until they stand again.
        readonly Dictionary<int, float> mends = new();
        readonly List<int> work = new(), seen = new();
        readonly List<Damage> dealt = new();
        float[] pull;
        /// Props that gave way while a player's game works out what the server will answer. Nothing really happens then.
        protected HashSet<int> guess;
        /// What the last Strike found.
        float hitT;
        bool hitHead;

        public float Rnd() => (float)rng.NextDouble();
        public int Pick(int n) => rng.Next(n);

        /// The place and its points, with nobody there yet.
        protected Match(Valley v, Rules r)
        {
            valley = v;
            rules = r;
            v.MendAll();
            v.Cover(r.roofs);
            foreach (var _ in v.points) flags.Add(new Flag());
            boxes = new float[v.ammoSpots.Length];
        }

        public Match(Valley v, Rules r, List<object> names, int seed = 0, int hard = 1, bool empty = false, Mode play = Mode.Battle) : this(v, r)
        {
            mode = play;
            hunt = play == Mode.Hunt;
            level = hard;
            rng = seed != 0 ? new System.Random(seed) : new System.Random();
            pull = new float[flags.Count * 2];
            var pool = new List<object>(names);
            for (int i = 0; i < Squad * 2; i++)
            {
                int k = Pick(pool.Count);
                var c = r.classes[0];
                fighters.Add(new Fighter { id = i, squad = i < Squad ? 0 : 1, name = (string)pool[k], brain = new Brain(), alive = false, kind = c, nextKind = c, baseKind = c });
                pool.RemoveAt(k);
            }
            foreach (var f in fighters)
            {
                if (empty) { ArmWith(f, f.kind.arms[0], false); continue; }
                f.brain.Dress(this, f);
                Spawn(f);
                // One seeker is enough
                if (hunt && f.id > 0 && f.id < Squad) Clear(f, true);
            }
            if (hunt) { left = 6; System.Array.Fill(boxes, 1); return; }
            if (Bombs) { attack = Pick(2); Places(); left = Ready; return; }
            Park();
            if (Raids) { Camp(); foreach (var f in fighters) if (f.squad == 1) { if (f.car != null) Unmount(f); f.alive = false; f.hp = 0; } else Spawn(f); }
        }

        public static Vector3 Dir(float yaw, float pitch)
        {
            float c = Mathf.Cos(pitch);
            return new Vector3(-Mathf.Sin(yaw) * c, Mathf.Sin(pitch), -Mathf.Cos(yaw) * c);
        }

        protected void Say(What what, int by = 0, int to = 0, int n = 0, int w = 0) => events.Add(new Happening { what = what, by = by, to = to, n = n, w = w });

        // --- Lives ---

        /// Before the match it counts at once. Later it waits for the next life, where a class with a price is paid for.
        public virtual void Choose(Fighter f, int n, int arm, bool other = false)
        {
            var c = rules.classes[n];
            if (hunt || (c.price > f.points && !test) || c.gone || !Offered(c, f.squad, f)) return;
            if (other && c.other != null) c = c.other;
            f.nextKind = c;
            f.nextArm = Mathf.Clamp(arm, 0, c.arms.Length - 1);
            if (c.price == 0) { f.baseKind = c; f.baseArm = f.nextArm; }
            if (phase == Phase.Ready) Kit(f);
        }

        public bool CanSpawn(int squad, int at) => at < 0 || (mode == Mode.Battle && at < flags.Count && flags[at].owner == squad && flags[at].n[1 - squad] == 0);

        /// Says where to come back, and that somebody is ready to. Before the match only the second part matters.
        public virtual void Deploy(Fighter f, int at) { f.at = at; f.ready = true; }

        /// Class, weapons and armor for a new life.
        void Kit(Fighter f)
        {
            if (hunt) { Outfit(f); return; }
            if ((f.nextKind.price > f.points && !test) || !Offered(f.nextKind, f.squad, f)) { f.nextKind = f.baseKind; f.nextArm = f.baseArm; }
            var c = f.nextKind;
            // Before the match everybody can change their mind
            if (f.car != null) Unmount(f);
            f.points -= c.price;
            f.kind = c;
            f.arm = f.nextArm;
            f.armor = c.armor;
            f.hp = c.hp;
            for (int k = 0; k < 4; k++) f.nades[k] = c.nades[k];
            f.charges = c.charges;
            f.cool = f.act = 0;
            ArmWith(f, c.arms[f.arm], false);
            // The next life is free again unless they ask for more
            if (c.price > 0 && !test) { f.nextKind = f.baseKind; f.nextArm = f.baseArm; }
            if (c.ride != null) Mount(f, Make.Of(c.ride));
        }

        public void ArmWith(Fighter f, int w, bool gold)
        {
            f.packs.Clear();
            void Add(int q)
            {
                var p = new Arm { w = rules.guns[q], gold = gold && f.packs.Count == 0 };
                p.ammo = p.Mag;
                p.spare = p.ammo * p.w.spare;
                f.packs.Add(p);
            }
            Add(w);
            if (f.kind.second >= 0) Add(f.kind.second);
            if (rules.guns[w].kind != Way.Melee) Add(rules.melee);
            f.forced = false;
            HoldArm(f, 0);
            f.fire = 0.25f;
        }

        void HoldArm(Fighter f, int slot)
        {
            f.slot = slot;
            f.hand = f.packs[slot];
            f.reload = f.heat = 0;
            f.fire = f.hand.w.draw;
        }

        /// Takes out another weapon. An empty one stays where it is.
        bool Swap(Fighter f, int slot)
        {
            if (slot < 0 || slot >= f.packs.Count || slot == f.slot || f.packs[slot].ammo + f.packs[slot].spare <= 0) return false;
            f.forced = false;
            HoldArm(f, slot);
            Say(What.Swap, f.id);
            return true;
        }

        void Spawn(Fighter f)
        {
            int at = CanSpawn(f.squad, f.at) && f.nextKind.ride == null ? f.at : -1;
            var best = Vector3.zero;
            float top = float.NegativeInfinity;
            if (Raids && f.nextKind.ride == null) best = Entry(f.squad);
            else if (at < 0)
            {
                foreach (var s in valley.spawns[f.squad])
                {
                    float q = -Crowd(s.x, s.y);
                    if (q > top) { top = q; best = s; }
                }
            }
            else
            {
                var p = valley.points[at];
                for (int n = 0; n < 14; n++)
                {
                    var c = valley.Center(p.landing[Pick(p.landing.Count)]);
                    float q = -Crowd(c.x, c.y) * 100;
                    foreach (var o in fighters)
                    {
                        if (!o.alive || o.squad == f.squad) continue;
                        float far = Num.Long(o.x - c.x, o.z - c.y);
                        q -= Mathf.Max(0, 40 - far);
                        if (far < 60 && valley.CanSee(o.EyeAt, new Vector3(c.x, valley.FloorAt(c.x, c.y) + 1.5f, c.y))) q -= 45;
                    }
                    if (q <= top) continue;
                    top = q;
                    // Look along the way to the point
                    var go = valley.NextStep(c.x, c.y, at);
                    best = new Vector3(c.x, c.y, Mathf.Atan2(-(go.x - c.x), -(go.y - c.y)));
                }
            }
            f.x = best.x;
            f.z = best.y;
            f.y = valley.FloorAt(f.x, f.z);
            f.yaw = f.aimYaw = f.wasYaw = best.z;
            f.pitch = f.aimPitch = f.wasPitch = 0;
            f.Born();
            f.alive = true;
            f.rush = f.slow = f.marked = f.blind = f.chainT = f.down = f.toss = 0;
            f.chain = 0;
            f.hitBy.Clear();
            f.hurt = 9;
            f.ready = false;
            f.at = -1;
            f.safe = phase == Phase.Live ? 2.5f : 0;
            f.was = f.Place;
            Kit(f);
            f.brain.Wake(this, f);
            if (phase == Phase.Live) Say(What.Spawn, f.id, 0, at);
        }

        /// How many people stand close to a place.
        float Crowd(float x, float z)
        {
            int n = 0;
            foreach (var o in fighters) if (o.alive && Num.Long(o.x - x, o.z - z) < 1.5f) n++;
            return n;
        }

        /// Takes somebody out of the match, or lets them in again.
        public void Clear(Fighter f, bool gone)
        {
            if (f.gone == gone) return;
            f.gone = gone;
            if (!gone)
            {
                f.down = Respawn;
                if (phase == Phase.Ready) Spawn(f);
                return;
            }
            if (f.car != null) Leave(f);
            if (f.flies != null) Recall(f);
            f.alive = f.ready = false;
            f.hp = f.act = 0;
        }

        void Earn(Fighter f, int n) { f.points += n; Say(What.Points, f.id, 0, n); }

        // --- Step ---

        public virtual void Step()
        {
            events.Clear();
            tick++;
            time += Tick;
            left -= Tick;
            if (phase == Phase.Ready)
            {
                // Nobody has to wait for the clock once everybody is ready
                bool wait = false;
                foreach (var f in fighters) if (f.human && !f.ready && !hunt) wait = true;
                if (!wait) left = Mathf.Min(left, 2);
                if (left <= 0) Begin();
            }
            bool live = phase == Phase.Live;
            for (int k = 0; k < 2; k++) reveal[k] = Mathf.Max(0, reveal[k] - Tick);
            foreach (var f in fighters)
            {
                f.was = f.Place;
                f.wasYaw = f.yaw;
                f.wasPitch = f.pitch;
                if (f.flies != null) { f.flies.was = f.flies.at; f.flies.wasYaw = f.flies.yaw; }
                if (f.gone) continue;
                if (!f.human) f.brain.Think(this, f, Tick);
                if (test && !f.human) { Tame(f); if (f.gone) continue; }
                bool was = f.alive;
                Turn(f);
                if (was)
                {
                    f.rush = Mathf.Max(0, f.rush - Tick);
                    f.slow = Mathf.Max(0, f.slow - Tick);
                    f.marked = Mathf.Max(0, f.marked - Tick);
                    f.act = Mathf.Max(0, f.act - Tick);
                    f.blind = Mathf.Max(0, f.blind - Tick);
                    f.chainT = Mathf.Max(0, f.chainT - Tick);
                    f.hurt += Tick;
                    f.safe = Mathf.Max(0, f.safe - Tick);
                    f.rolled = Mathf.Max(0, f.rolled - Tick);
                    if (!live) continue;
                    float some = f.kind.hp * 0.6f;
                    if (f.hurt > 5 && f.hp < some && !Hides(f) && f.id != boss) f.hp = Mathf.Min(some, f.hp + 8 * Tick);
                    if (f.kind.num == Medic && !hunt) Nurse(f);
                }
                else if (live)
                {
                    f.down += Tick;
                    if (hunt) { if (f.down >= Respawn && f.squad == 0) Spawn(f); }
                    else if (Bombs) { }
                    else if (Raids) { if (f.squad == 0 && lives > 0 && f.down >= Respawn && (f.ready || f.down >= Auto)) { lives--; Spawn(f); } }
                    else if (f.down >= Respawn && (f.ready || f.down >= Auto)) Spawn(f);
                }
            }
            if (live && cars.Count > 0) Roll();
            Fly();
            if (!live) return;
            if (hunt) { Hunt(); return; }
            if (mode == Mode.Battle) HoldPoints();
            Stock();
            if (!Bombs || crates.Count > 0) Drop();
            Lead();
            Planes();
            Buzz();
            Burn();
            Guard();
            Mend();
            if (Bombs) { Siege(); return; }
            if (Raids) { Raid(); return; }
            if (test) { Prove(); return; }
            int ahead = score[0] - score[1];
            if (ahead != 0 && (Mathf.Max(score[0], score[1]) >= Goal || left <= 0))
            {
                phase = Phase.Done;
                winner = ahead > 0 ? 0 : 1;
                events.Add(new Happening { what = What.Done, by = winner, late = left <= 0 });
            }
        }

        void Begin()
        {
            phase = Phase.Live;
            left = hunt ? HideFor + SeekFor : Long;
            foreach (var f in fighters) f.ready = false;
            if (hunt) { Say(What.Live); return; }
            if (Bombs) { Round(); return; }
            if (Raids) Muster();
            if (test && !Raids) { Say(What.Live); return; }
            for (int n = Mathf.CeilToInt(valley.crateSpots.Length * 0.6f); n > 0; n--) DropCrate();
            Say(What.Live);
        }

        /// Medics heal whoever is close.
        void Nurse(Fighter f)
        {
            for (int n = f.squad * Squad; n < (f.squad + 1) * Squad; n++)
            {
                var o = fighters[n];
                if (o != f && o.alive && o.hp < o.kind.hp && (o.Place - f.Place).sqrMagnitude < 36) o.hp = Mathf.Min(o.kind.hp, o.hp + 5 * Tick);
            }
        }

        /// Broken cover comes back after a while, but never on top of somebody.
        void Mend()
        {
            if (mends.Count == 0) return;
            work.Clear();
            work.AddRange(mends.Keys);
            foreach (int n in work)
            {
                mends[n] -= Tick;
                if (mends[n] > 0 || (tick + n) % 10 != 0) continue;
                var p = valley.props[n];
                bool free = true;
                foreach (var f in fighters) if (f.alive && Num.Long(f.x - p.x, f.z - p.z) < 4) free = false;
                foreach (var s in sentries) if (Num.Long(s.at.x - p.x, s.at.z - p.z) < 2) free = false;
                if (!free) continue;
                mends.Remove(n);
                valley.Break(n, false);
                Say(What.Mend, 0, 0, n);
            }
        }

        /// Nobody takes a point while flying over it.
        public int PointOf(Fighter f) => f.alive && f.y - valley.FloorAt(f.x, f.z) < 2.4f ? valley.PointAt(f.x, f.z) : -1;

        /// The side that holds more points than the other, or -1 while nobody does.
        public int Leader
        {
            get
            {
                int more = 0;
                foreach (var q in flags) if (q.owner >= 0) more += q.owner * 2 - 1;
                return more > 0 ? 1 : more < 0 ? 0 : -1;
            }
        }

        /// What the side gets for a vehicle of the others that it destroyed. Everybody in it counts on top.
        public const int WreckGives = 3;

        void HoldPoints()
        {
            foreach (var q in flags) q.n[0] = q.n[1] = 0;
            System.Array.Clear(pull, 0, pull.Length);
            foreach (var f in fighters)
            {
                int k = PointOf(f);
                if (k < 0) continue;
                flags[k].n[f.squad]++;
                pull[k * 2 + f.squad] += f.kind.take;
            }
            for (int k = 0; k < flags.Count; k++)
            {
                var q = flags[k];
                int more = q.n[1] - q.n[0], owner = q.owner;
                if (more != 0)
                {
                    int side = more > 0 ? 1 : 0;
                    float rate = (1 + (Mathf.Clamp(pull[k * 2 + side] - pull[k * 2 + 1 - side], 1, 3) - 1) / 2) / 8 * Tick;
                    q.lean = Mathf.Clamp(q.lean + (side == 1 ? rate : -rate), -1, 1);
                    // Whoever takes a point first makes it neutral, then theirs
                    if (owner == 1 - side && (side == 1 ? q.lean >= 0 : q.lean <= 0))
                    {
                        q.owner = -1;
                        q.lean = 0;
                        Taken(k, side, false);
                    }
                    else if (owner != side && Mathf.Abs(q.lean) == 1) { q.owner = side; Taken(k, side, true); }
                }
                else if (q.n[0] == 0) q.lean = Mathf.MoveTowards(q.lean, owner < 0 ? 0 : owner * 2 - 1, Tick / 16);
            }
            // Only the side that holds more points than the other scores for them, with every point it has
            int lead = Leader;
            if (lead < 0) return;
            foreach (var q in flags) if (q.owner == lead) held[lead] += Tick;
            while (held[lead] >= Hold) { held[lead] -= Hold; score[lead]++; }
        }

        void Taken(int k, int side, bool full)
        {
            var who = new List<int>();
            foreach (var f in fighters) if (f.squad == side && PointOf(f) == k) who.Add(f.id);
            events.Add(new Happening { what = full ? What.Take : What.Free, n = k, by = side, who = who.ToArray() });
            foreach (int i in who) Earn(fighters[i], full ? 200 : 100);
            foreach (var f in fighters) f.brain.Replan();
        }

        /// Ammo boxes fill the spare magazines of whoever walks over them.
        void Stock()
        {
            for (int k = 0; k < boxes.Length; k++) if (boxes[k] > 0) boxes[k] = Mathf.Max(0, boxes[k] - Tick);
            // Everybody looks around a few times a second
            foreach (var f in fighters)
            {
                if (!f.alive || f.car != null || (tick + f.id) % 4 != 0) continue;
                for (int k = 0; k < boxes.Length; k++)
                {
                    var at = valley.ammoSpots[k];
                    if (boxes[k] > 0 || Mathf.Abs(at.x - f.x) > 1.2f || Num.Long(at.x - f.x, at.y - f.z) > 1.2f || Mathf.Abs(f.y - valley.FloorAt(at.x, at.y)) > 1.2f) continue;
                    if (!Refill(f)) continue;
                    boxes[k] = 18;
                    Say(What.Ammo, f.id);
                }
            }
        }

        /// Adds a spare magazine to everything that fires, up to one and a half times the starting amount. False when there is no room.
        bool Refill(Fighter f)
        {
            bool any = false;
            foreach (var p in f.packs)
            {
                float most = p.Mag * Mathf.Max(2, p.w.spare) * 1.5f;
                if (p.w.kind == Way.Melee || p.w.hunts || p.spare >= Mathf.FloorToInt(most)) continue;
                p.spare = Mathf.FloorToInt(Mathf.Min(most, p.spare + Mathf.Max(p.Mag, Mathf.CeilToInt(most / 6))));
                any = true;
            }
            if (f.charges < f.kind.charges) { f.charges++; any = true; }
            // Whoever only had the spare weapon out because the main one was empty gets the main one back
            if (any && f.forced) Swap(f, 0);
            return any;
        }

        public static float SpreadOf(Gun g, float v, bool ground, bool zoom, float heat, float crouch)
        {
            float running = Mathf.Clamp01((v - 0.8f) / 4);
            return (g.spread * (1 + (g.run - 1) * running) * (1 + g.bloom * heat) + (ground || g.spread == 0 ? 0 : 0.03f)) * (zoom ? g.steady : 1) * (1 - g.crouch * crouch);
        }

        /// How many points a side holds.
        public int Held(int side) { int n = 0; foreach (var q in flags) if (q.owner == side) n++; return n; }

        /// What a bullet still does after so many metres.
        static float Fade(Gun g, float t) => Mathf.Max(g.least, 1 - Mathf.Max(0, t - g.reach * g.near) / g.reach * (1 - g.least) / Mathf.Max(0.05f, Mathf.Min(1 - g.near, 0.6f)));

        /// Running speed with everything that changes it.
        public static float SpeedOf(Fighter f) => f.Uses("siege") ? 0 : f.hand.w.speed * f.kind.speed * (f.rush > 0 ? 1.35f : 1) * (f.slow > 0 && !f.Guarded ? 0.6f : 1);

        /// One step of somebody. Players on a server have sent what they want to do, sometimes for several steps at once.
        protected virtual void Turn(Fighter f) { if (f.alive) Apply(f); }

        protected void Apply(Fighter f)
        {
            const Keys hands = Keys.Fire | Keys.Toss | Keys.Hold | Keys.Skill;
            // Both hands are busy on a fence
            if (f.vault > 0) f.keys &= ~hands;
            f.arming = false;
            f.toss = Mathf.Max(0, f.toss - Tick);
            f.fire = Mathf.Max(0, f.fire - Tick);
            if (f.car != null) { Ride(f); return; }
            if (f.chute) { Glide(f); return; }
            if (Pilot(f)) return;
            float dash = f.dash, slide = f.slide;
            bool up = f.ground;
            f.Move(valley, SpeedOf(f), Frozen(f), Tick);
            if (f.dash > dash) { f.act = f.kind.skill.time; Say(What.Skill, f.id, 0, f.kind.skill.num); }
            if (f.slide > 0 && slide <= 0) Say(What.Slide, f.id);
            if (up && !f.ground && (f.vy > 2 || f.vault > 0) && !f.lift) Say(What.Jump, f.id);
            if (phase != Phase.Live || (Bombs && Frozen(f))) return;
            if (f.Has(hands)) f.safe = 0;
            if (hunt) { Play(f); return; }
            if (f.Has(Keys.Skill) && f.cool <= 0 && !(f.kind.skill.id is "drone" or "rover" && f.pressed)) UseSkill(f);
            f.pressed = f.Has(Keys.Skill);
            if (f.flies != null) return;
            if (f.Has(Keys.Use) && !f.used && (cars.Count == 0 || !Use(f))) Stick(f);
            f.used = f.Has(Keys.Use);
            if (f.car != null) return;
            int slot = ((int)f.keys >> Fighter.SlotBits) & 3;
            if (slot > 0) Swap(f, Mathf.Min(slot, f.packs.Count) - 1);
            // With nothing left the next best weapon comes out by itself
            if (f.hand.ammo + f.hand.spare <= 0 && f.fire <= 0)
                for (int k = 0; k < f.packs.Count; k++)
                    if (f.packs[k].ammo + f.packs[k].spare > 0) { f.forced = Swap(f, k); break; }
            int kind = f.nade = ((int)f.keys >> Fighter.NadeBits) & 3;
            f.arming = f.Has(Keys.Hold) && f.nades[kind] > 0 && f.toss <= 0;
            if (!f.Busy) Trigger(f); else f.heat = Mathf.Max(0, f.heat - Tick * 1.5f);
            if (f.Has(Keys.Toss) && f.nades[kind] > 0 && f.toss <= 0)
            {
                f.nades[kind]--;
                f.toss = 0.8f;
                var q = new Shell { id = ++next, by = f.id, kind = kind, w = ByNade + kind, fuse = rules.nades[kind].fuse };
                TossFrom(f, q, rules.nades[kind].speed);
                shells.Add(q);
                Say(What.Toss, f.id, 0, kind);
            }
        }

        /// Loads and fires whatever is in the hands.
        void Trigger(Fighter f)
        {
            var p = f.hand;
            var g = p.w;
            bool fire = f.Has(Keys.Fire);
            if (f.reload > 0)
            {
                f.reload -= Tick;
                if (f.reload <= 0)
                {
                    f.reload = 0;
                    int n = Mathf.Min(p.Mag - p.ammo, p.spare);
                    p.ammo += n;
                    p.spare -= n;
                }
            }
            else if (p.spare > 0 && (p.ammo <= 0 || (f.Has(Keys.Reload) && p.ammo < p.Mag))) { f.reload = g.reload * f.kind.load; Say(What.Reload, f.id); }
            else if (g.kind == Way.Melee) { if (fire && f.fire <= 0) { f.fire = 1 / g.rate; Swing(f, g); } }
            else if (fire && f.fire <= 0 && p.ammo > 0)
            {
                // Every weapon keeps firing at its own pace while the trigger is held
                f.fire = 1 / (g.rate * (g.ramp ? 0.7f + f.heat * 1.3f : 1));
                p.ammo--;
                Shoot(f, g);
            }
            f.heat = Mathf.Clamp01(f.heat + (fire && p.ammo > 0 && f.reload <= 0 ? Tick / 1.6f : -Tick * 1.5f));
        }

        // --- Grenades and shells ---

        /// Where a grenade leaves the hand and how fast. The aiming line uses this too.
        public static void TossFrom(Fighter f, Shell q, float speed, float aim = 0.12f, float up = 1.5f)
        {
            var d = Dir(f.aimYaw, Mathf.Min(1.4f, f.aimPitch + aim));
            q.at = q.was = new Vector3(f.x + d.x * 0.5f, f.y + 1.5f - f.Low + d.y * 0.3f, f.z + d.z * 0.5f);
            q.v = new Vector3(d.x * speed + f.vx * 0.4f, d.y * speed + up, d.z * speed + f.vz * 0.4f);
        }

        /// Moves a grenade by one step and bounces it. True when it touched something, and then `valley.hitN` says which side.
        public bool Drift(Shell q, float dt)
        {
            q.v.y -= 16 * q.fall * dt;
            float far = Mathf.Max(1e-6f, q.v.magnitude);
            var d = q.v / far;
            if (!valley.Raycast(q.at, d, far * dt, false)) { q.at += q.v * dt; return false; }
            q.at += d * Mathf.Max(0, valley.hitT - 0.02f);
            if (valley.hitN.x != 0) q.v.x *= -0.5f;
            else if (valley.hitN.z != 0) q.v.z *= -0.5f;
            else q.v = new Vector3(q.v.x * 0.7f, q.v.y * -0.45f, q.v.z * 0.7f);
            return true;
        }

        void Launch(Fighter f, Gun g, float yaw, float pitch)
        {
            float speed = g.shell > 0 ? g.shell : 21;
            bool fast = speed > 30;
            var q = new Shell { id = ++next, by = f.id, fuse = 2.2f, dmg = g.dmg * Force(f), contact = true, blast = g.blast > 0 ? g.blast : 4.2f, burn = g.burn, w = g.num, hard = g.id == "cannon" ? 160 : g.hunts ? 300 : g.id == "spike" ? 240 : g.shell > 38 ? 90 : 40, fall = !fast ? 1 : f.car != null ? 0.25f : 0.1f };
            float y = f.aimYaw, p = f.aimPitch;
            f.aimYaw = yaw;
            f.aimPitch = pitch;
            TossFrom(f, q, speed, fast ? 0.02f : 0.12f, fast ? 0 : 1.5f);
            f.aimYaw = y;
            f.aimPitch = p;
            if (f.car != null) 
            {
                // Something may be closer than the end of the barrel
                var from = f.car.Pivot(f.seat);
                q.v = Dir(yaw, pitch) * speed;
                float far = f.car.make.pivot[f.seat].z;
                if (valley.Raycast(from, q.v / speed, far)) far = valley.hitT;
                if (CarHit(f, from, q.v / speed, far) != null) far = hitT;
                q.at = q.was = from + q.v / speed * Mathf.Max(0, far - 0.1f);
            }
            if (g.hunts) { q.fuse = 6; q.fall = 0; q.looks = true; if (f.lockT > 0.35f) q.seek = f.locks; }
            shells.Add(q);
        }

        void Fly()
        {
            for (int k = shells.Count - 1; k >= 0; k--)
            {
                var q = shells[k];
                q.was = q.at;
                if (q.takes > 0) { if (Arc(q)) { shells.RemoveAt(k); Land(q); } continue; }
                q.fuse -= Tick;
                if (q.sticks) { if (Ticks(q)) shells.Remove(q); continue; }
                if (q.seek > 0 || q.looks) Steer(q);
                // Whatever flies goes through windows
                float len = q.v.magnitude * Tick;
                if (len > 1e-4f && valley.Raycast(q.at, q.v.normalized, len) && valley.PropHit(q.at, q.v.normalized, valley.hitT) is >= 0 and var pane && valley.props[pane].what == "glass") Chip(pane, 9, fighters[q.by]);
                bool hit = Drift(q, Tick), pop = (q.drops && valley.TopAt(q.at.x, q.at.z) > q.at.y) || q.fuse <= 0 || (hit && q.contact) || (hit && valley.hitN.y != 0 && rules.nades[q.kind].splat);
                var by = fighters[q.by];
                if (cars.Count > 0 && q.contact && Rams(q, by)) pop = true;
                if (q.contact && !pop)
                    for (int n = (1 - by.squad) * Squad; n < (2 - by.squad) * Squad; n++)
                    {
                        var o = fighters[n];
                        if (o.alive && !o.Inside && (o.Place + new Vector3(0, 0.9f, 0) - q.at).magnitude < 0.95f) pop = true;
                    }
                if (!pop) continue;
                shells.RemoveAt(k);
                Pop(q, by);
            }
        }

        void Pop(Shell q, Fighter by)
        {
            if (q.w == ByPlane) { Land(q); return; }
            var kind = rules.nades[q.kind].id;
            float floor = valley.FloorAt(q.at.x, q.at.z, q.at.y);
            var foot = new Vector3(q.at.x, floor, q.at.z);
            if (kind == "jar")
            {
                Explode(new Vector3(q.at.x, Mathf.Max(valley.FloorAt(q.at.x, q.at.z) + 0.1f, q.at.y), q.at.z), q.blast, q.dmg, by, q.w);
                if (q.burn) AddZone(Stuff.Sauce, q.by, foot, 1.7f, 3.5f);
                return;
            }
            events.Add(new Happening { what = What.Pop, a = q.at, n = q.kind });
            if (kind == "glitter") Dazzle(q);
            else if (kind == "flour")
            {
                // Smoke smothers fire, and nothing catches fire where smoke hangs
                zones.RemoveAll(z => z.kind == Stuff.Sauce && Num.Long(z.at.x - q.at.x, z.at.z - q.at.z) <= 3.6f + z.r * 0.6f);
                AddZone(Stuff.Flour, q.by, foot + new Vector3(0, 1.1f, 0), 3.6f, 10);
            }
            else if (!zones.Exists(z => z.kind == Stuff.Flour && Num.Long(z.at.x - q.at.x, z.at.z - q.at.z) < z.r)) AddZone(Stuff.Sauce, q.by, foot, 2.7f, 6);
        }

        void AddZone(Stuff kind, int by, Vector3 at, float r, float t) => zones.Add(new Zone { id = ++next, kind = kind, by = by, at = at, r = r, t = t });

        void Dazzle(Shell q)
        {
            var by = fighters[q.by];
            foreach (var f in fighters)
            {
                if (!f.alive || f.Inside || (f.squad == by.squad && f != by)) continue;
                var eye = f.EyeAt;
                var to = q.at - eye;
                float d = Mathf.Max(0.1f, to.magnitude);
                if (d > 24 || !valley.CanSee(eye, q.at + new Vector3(0, 0.1f, 0)) || Veiled(f, eye, q.at)) continue;
                float facing = Vector3.Dot(Dir(f.yaw, f.pitch), to) / d, t = 2.4f * (facing > 0.45f ? 1 : facing > -0.1f ? 0.5f : 0.15f) * (1 - d / 24 * 0.5f);
                f.blind = Mathf.Max(f.blind, t);
                if (f == by || t <= 0.8f) continue;
                Say(What.Dazzled, by.id, f.id);
                f.hitBy[by.id] = time;
            }
        }

        /// Whether smoke hides one place from another.
        public bool Veiled(Vector3 a, Vector3 b)
        {
            foreach (var c in clouds)
            {
                var m = new Vector3(c.x, c.y, c.z);
                var d = b - a;
                float k = Mathf.Clamp01(Vector3.Dot(m - a, d) / Mathf.Max(1e-6f, d.sqrMagnitude));
                if ((a + d * k - m).magnitude < c.w * 0.85f) return true;
            }
            return false;
        }

        /// Whether somebody stands in smoke.
        public bool Smoked(Fighter f) => clouds.Exists(c => (f.EyeAt - new Vector3(c.x, c.y, c.z)).magnitude < c.w);

        /// The same for somebody's own eyes. Infiltrators see through it with their goggles on.
        public bool Veiled(Fighter f, Vector3 a, Vector3 b) => !f.Night && Veiled(a, b);

        /// The black smoke of an Infiltrator.
        public const float Shroud = 4.6f;

        void Burn()
        {
            clouds.Clear();
            for (int k = zones.Count - 1; k >= 0; k--)
            {
                var z = zones[k];
                z.t -= Tick;
                if (z.t <= 0) zones.RemoveAt(k);
                else if (z.kind == Stuff.Flour && z.t > 0.8f) clouds.Add(new Vector4(z.at.x, z.at.y, z.at.z, z.r));
            }
            zoneT -= Tick;
            if (zoneT > 0) return;
            zoneT = 0.25f;
            Smoulder();
            // Whoever falls in a fire may leave nothing new behind, so the list stays as it is
            for (int k = 0; k < zones.Count; k++)
            {
                var z = zones[k];
                if (z.kind == Stuff.Flour) continue;
                var by = fighters[z.by];
                if (z.kind is Stuff.Ammo or Stuff.Plates) { Supply(z, by); continue; }
                foreach (var f in fighters)
                {
                    if (!f.alive || f.car != null || Num.Long(f.x - z.at.x, f.z - z.at.z) > z.r) continue;
                    if (z.kind == Stuff.Care)
                    {
                        if (f.squad == by.squad && Mathf.Abs(f.y - z.at.y) < 1.5f) f.hp = Mathf.Max(f.hp, Mathf.Min(f.kind.hp, f.hp + 14 * 0.25f));
                    }
                    else if ((f == by || f.squad != by.squad) && Mathf.Abs(f.y - z.at.y) <= 0.9f)
                        Hurt(f, by, 22 * 0.25f, false, new Vector3(f.x, f.y + 0.6f, f.z), ByNade + 3, new Vector3(by.x, 0, by.z));
                }
            }
        }

        /// Number of the next hole in the ground.
        int digs = 1;

        /// Leaves a hole where something large blew up on open ground.
        void Dig(Vector3 at, float r)
        {
            if (at.y - valley.FloorAt(at.x, at.z) > 1.8f) return;
            float wide = valley.Room(at.x, at.z, Mathf.Clamp(r * 0.42f, 1.6f, 4.5f));
            if (wide <= 0) return;
            valley.Dig(digs++, at.x, at.z, wide);
            foreach (var c in cars) if (!c.make.flies) c.at.y = valley.FloorAt(c.at.x, c.at.z);
            // An old hole closes when a new one needs its place, and lifts whoever stands in it
            foreach (var f in fighters) if (f.alive && f.car == null && valley.Hill(f.x, f.z) - f.y is > 0.02f and < 1.6f) f.y = valley.FloorAt(f.x, f.z, f.y + 1.6f);
            foreach (var s in sentries) if (Num.Long(s.at.x - at.x, s.at.z - at.z) < wide) s.at.y = valley.GroundBelow(s.at.x, s.at.y, s.at.z);
        }

        void Explode(Vector3 at, float r, float dmg, Fighter by, int w)
        {
            events.Add(new Happening { what = What.Boom, a = at, d = r });
            if (r >= 4.5f || (dmg >= 90 && r >= 3.5f)) Dig(at, r);
            valley.Shatter(at, r, bits);
            foreach (int n in bits) Crack(n);
            foreach (var f in fighters)
            {
                if (!f.alive || f.car != null || (f.squad == by.squad && f != by)) continue;
                var d = new Vector3(f.x, f.y + 0.8f, f.z) - at;
                float far = Mathf.Max(0.1f, d.magnitude);
                if (far > r) continue;
                d /= far;
                if (far > 0.6f && valley.Raycast(new Vector3(at.x, at.y + 0.2f, at.z), d, far - 0.3f)) continue;
                float k = 1 - far / r * 0.75f;
                f.vx += d.x * 8 * k;
                f.vz += d.z * 8 * k;
                f.vy = Mathf.Max(f.vy, 4 * k);
                f.ground = false;
                Hurt(f, by, dmg * k * (f == by ? 0.5f : 1), false, new Vector3(f.x, f.y + 1, f.z), w, at);
            }
            for (int k = sentries.Count - 1; k >= 0; k--)
            {
                var s = sentries[k];
                float d = (s.at + new Vector3(0, 0.5f, 0) - at).magnitude;
                if (d < r && fighters[s.by].squad != by.squad) Wear(s, dmg * (1 - d / r * 0.5f), by);
            }
            for (int k = drones.Count - 1; k >= 0; k--)
            {
                float d = (drones[k].at - at).magnitude;
                if (d < r && fighters[drones[k].by].squad != by.squad) Wear(drones[k], dmg * (1 - d / r * 0.5f), by);
            }
            if (cars.Count > 0) Blast(at, r, dmg, by, w);
            // Cover in the open takes twice as much, but a wall in between protects it
            var from = at + new Vector3(0, 0.1f, 0);
            int c = valley.CellAt(at.x, at.z), wide = Mathf.CeilToInt(r / Valley.Cell) + 1;
            for (int j = -wide; j <= wide; j++)
                for (int i = -wide; i <= wide; i++)
                {
                    int e = c + j * valley.w + i, n = c >= 0 && e >= 0 && e < valley.propIn.Length ? valley.propIn[e] : -1;
                    if (n < 0 || valley.props[n].tough <= 0) continue;
                    var p = valley.props[n];
                    var d = new Vector3(p.x, p.foot + 0.6f, p.z) - at;
                    float far = Mathf.Max(0.1f, d.magnitude);
                    if (far - 0.9f >= r) continue;
                    d /= far;
                    if (!valley.Raycast(from, d, far) || valley.PropHit(from, d, valley.hitT) == n) Chip(n, dmg * 2 * (1 - Mathf.Max(0, far - 0.9f) / r), by);
                }
        }

        readonly List<int> bits = new();

        /// Takes a piece out of a house. It stays that way until the match is over.
        void Crack(int n)
        {
            if (valley.props[n].tough <= 0) return;
            valley.Break(n, true);
            Say(What.Break, 0, 0, n);
        }

        /// Damages a prop. Wood falls apart, a barrel goes off and can set off its neighbours.
        void Chip(int n, float dmg, Fighter by)
        {
            if (guess != null) { guess.Add(n); return; }
            if (n < 0 || valley.props[n].tough <= 0) return;
            var p = valley.props[n];
            if (p.Firm) return;
            p.tough -= dmg;
            if (p.tough > 0) return;
            if (p.block)
            {
                p.tough = 1;
                bits.Clear();
                bits.Add(n);
                for (int k = 0; k < bits.Count; k++) valley.Loose(bits[k], bits);
                foreach (int k in bits) Crack(k);
                return;
            }
            valley.Break(n, true);
            mends[n] = 75;
            Say(What.Break, 0, 0, n);
            if (p.what == "barrel") Explode(new Vector3(p.x, p.foot + 0.6f, p.z), 4.2f, 75, by, ByNade);
        }

        // --- Weapons ---

        float Force(Fighter f) => (f.hand.gold ? 1.25f : 1) * (Near(f) ? Stirred : 1) * Harm(f);

        static readonly float[] Sides = { 0, -0.18f, 0.18f, -0.36f, 0.36f };

        void Swing(Fighter f, Gun g)
        {
            Uncloak(f);
            Say(What.Bonk, f.id);
            var o = f.EyeAt;
            seen.Clear();
            // A swing is wide: the middle counts first, then both sides of it
            foreach (float side in Sides)
            {
                var a = Dir(f.aimYaw + side, f.aimPitch);
                var hit = Strike(f, o, a, g.reach);
                if (hit == null || valley.Raycast(o, a, hitT)) continue;
                bool back = Mathf.Abs(Num.Turn(hit.yaw, f.aimYaw)) < 0.9f;
                hit.vx += a.x * 5;
                hit.vz += a.z * 5;
                Hurt(hit, f, g.dmg * (back ? 2 : 1), back, new Vector3(hit.x, hit.y + 1.2f, hit.z), g.num, new Vector3(f.x, 0, f.z));
                return;
            }
            var d = Dir(f.aimYaw, f.aimPitch);
            bool solid = valley.Raycast(o, d, g.reach);
            float far = solid ? valley.hitT : g.reach;
            var gun = SentryHit(f, o, d, far);
            var bird = DroneHit(f, o, d, far);
            var car = cars.Count > 0 ? CarHit(f, o, d, far) : null;
            if (car != null) Dent(car, g, g.dmg, f, o + d * hitT);
            else if (bird != null) Wear(bird, g.dmg, f);
            else if (gun != null) Wear(gun, g.dmg * 1.5f, f);
            else if (solid) Chip(valley.PropHit(o, d, far), g.dmg, f);
        }

        void Shoot(Fighter f, Gun g)
        {
            // The flash of a hunter's shot shows everybody where it came from
            if (f.kind.skill.id == "cloak" && f.car == null)
            {
                Uncloak(f);
                if (f.slot == 0) f.marked = Mathf.Max(f.marked, 2.5f);
            }
            float wide = SpreadOf(g, Num.Long(f.vx, f.vz), f.ground, f.Has(Keys.Zoom), f.heat, f.crouch);
            if (g.kind == Way.Honk) { Blow(f, g); return; }
            Say(What.Shot, f.id, 0, 0, g.num);
            if (g.kind == Way.Flame) { Torch(f, g); return; }
            if (g.kind == Way.Lob) { Launch(f, g, f.aimYaw + (Rnd() * 2 - 1) * wide, f.aimPitch + (Rnd() * 2 - 1) * wide); return; }
            float power = g.dmg * Force(f);
            dealt.Clear();
            for (int n = 0; n < g.pellets; n++)
            {
                float a = Rnd() * Num.Tau, r = Mathf.Sqrt(Rnd()) * wide, rest = g.reach, force = 1;
                var d = Dir(f.aimYaw + Mathf.Cos(a) * r, f.aimPitch + Mathf.Sin(a) * r);
                var o = f.car != null ? f.car.Pivot(f.seat) : f.EyeAt;
                // Goes round again only for wood that lets the bullet through
                for (int hole = 0; hole < 4; hole++)
                {
                    bool solid = valley.Raycast(o, d, rest);
                    float far = solid ? valley.hitT : rest;
                    var side = solid ? valley.hitN : Vector3.zero;
                    var post = SentryHit(f, o, d, far);
                    if (post != null) { far = hitT; side = Vector3.zero; }
                    var bird = DroneHit(f, o, d, far);
                    if (bird != null) { far = hitT; side = Vector3.zero; }
                    var car = cars.Count > 0 ? CarHit(f, o, d, far) : null;
                    if (car != null) { far = hitT; side = Vector3.zero; bird = null; post = null; }
                    Fighter hit = null;
                    seen.Clear();
                    if (g.pierce)
                    {
                        // Keeps going: hurts everyone on the line
                        for (var q = Strike(f, o, d, far); q != null; q = Strike(f, o, d, far)) { seen.Add(q.id); Deal(q, power * force, o + d * hitT); }
                    }
                    else hit = Strike(f, o, d, far);
                    float t = hit != null ? hitT : far;
                    events.Add(new Happening { what = What.Line, by = f.id, w = g.num, a = o, b = o + d * t, normal = hit != null ? Vector3.zero : side });
                    if (hit != null) { Deal(hit, power * force * Fade(g, g.reach - rest + t), o + d * t); break; }
                    if (car != null) { Dent(car, g, power * force, f, o + d * t); break; }
                    if (bird != null) { Wear(bird, power * force, f); break; }
                    if (post != null) { Wear(post, power * force * g.wreck, f); break; }
                    int prop = solid ? valley.PropHit(o, d, t) : -1;
                    if (prop < 0) break;
                    // Wood takes some of the force and lets the rest through. Everything else stops the bullet
                    float soft = valley.props[prop].left, end = valley.Through(prop, o, d, t) + 0.02f;
                    Chip(prop, power * force * g.wreck, f);
                    if (soft == 0 || end >= rest) break;
                    if (!g.punch) force *= soft;
                    rest -= end;
                    o += d * end;
                }
            }
            // Shooting at everything that stands around does not pay
            if (hunt && dealt.Count == 0) Hurt(f, f, MissCosts, false, f.EyeAt, g.num, f.Place);
            foreach (var o in dealt)
            {
                var q = o.to;
                Hurt(q, f, o.d, o.head, o.at, g.num, new Vector3(f.x, 0, f.z));
                if (g.slow > 0 && !q.Guarded) q.slow = g.slow;
                if (g.mark > 0) q.marked = g.mark;
                else if (f.kind.num == Sniper) q.marked = Mathf.Max(q.marked, 2.5f);
                if (g.rush > 0) f.rush = Mathf.Max(f.rush, g.rush);
                if (g.heal > 0 && f.alive) f.hp = Mathf.Min(f.kind.hp, f.hp + o.d * g.heal);
            }
        }

        /// Collects what one shot does to somebody.
        void Deal(Fighter q, float dmg, Vector3 at)
        {
            var o = dealt.Find(x => x.to == q);
            if (o == null) dealt.Add(o = new Damage { to = q, at = at });
            o.d += dmg * (hitHead ? 1.8f : 1);
            o.head |= hitHead;
        }

        void Blow(Fighter f, Gun g)
        {
            var d = Dir(f.aimYaw, f.aimPitch);
            events.Add(new Happening { what = What.Honk, by = f.id, w = g.num, a = f.EyeAt, b = d });
            for (int n = (1 - f.squad) * Squad; n < (2 - f.squad) * Squad; n++)
            {
                var o = fighters[n];
                var to = o.Place - f.Place;
                float far = Mathf.Max(0.01f, to.magnitude);
                if (!o.alive || o.car != null || far > g.reach) continue;
                to /= far;
                if (Vector3.Dot(to, d) < 0.85f || valley.Raycast(new Vector3(f.x, f.y + 1.5f, f.z), to, far)) continue;
                float k = 1 - far / g.reach * 0.6f;
                if (!o.Guarded)
                {
                    o.vx += to.x * 19 * k;
                    o.vz += to.z * 19 * k;
                    o.vy = 5;
                    o.ground = false;
                    o.vault = 0;
                }
                Hurt(o, f, g.dmg * Force(f) * k, false, new Vector3(o.x, o.y + 1, o.z), g.num, new Vector3(f.x, 0, f.z));
            }
        }

        /// The first enemy on a line, or null. Leaves out whoever is in `seen`.
        Fighter Strike(Fighter by, Vector3 o, Vector3 d, float far)
        {
            Fighter best = null;
            hitT = far;
            hitHead = false;
            float a = d.x * d.x + d.z * d.z;
            for (int n = (1 - by.squad) * Squad; n < (2 - by.squad) * Squad; n++)
            {
                var f = fighters[n];
                if (!f.alive || f.Inside) continue;
                if (f.lure > 0)
                {
                    if (!seen.Contains(f.id) && Meets(f, o, d, out float at) && at < hitT) { best = f; hitT = at; hitHead = false; }
                    continue;
                }
                float lx = f.x - o.x, lz = f.z - o.z, flat = lx * lx + lz * lz, b = lx * d.x + lz * d.z;
                // Far off the line
                if (b < -1 || flat * a - b * b > 0.3f * a || seen.Contains(f.id)) continue;
                float low = f.Low, ly = f.y + HeadY - low - o.y, m = b + ly * d.y, off = flat + ly * ly - m * m;
                if (m > 0 && off < HeadR * HeadR)
                {
                    float t = m - Mathf.Sqrt(HeadR * HeadR - off);
                    if (t < hitT) { best = f; hitT = Mathf.Max(0, t); hitHead = true; }
                }
                float q = b * b - a * (flat - Fighter.Radius * Fighter.Radius);
                if (a <= 1e-6f || q <= 0) continue;
                float u = (b - Mathf.Sqrt(q)) / a, y = o.y + d.y * u;
                if (u > 0 && u < hitT && y > f.y && y < f.y + BodyTop - low) { best = f; hitT = u; hitHead = false; }
            }
            return best;
        }

        /// `w` is what did it, and `from` where it came from.
        void Hurt(Fighter to, Fighter by, float dmg, bool head, Vector3 at, int w, Vector3 from)
        {
            if (!to.alive || to.safe > 0 || Iron(to) || phase != Phase.Live || to.Uses("blitz")) return;
            bool lucky = by != to && Rnd() < 0.08f;
            // The open back of a heavy class
            float wx = from.x - to.x, wz = from.z - to.z;
            bool back = to.kind.heavy && Num.Long(wx, wz) > 0.2f && Mathf.Abs(Num.Turn(to.yaw, Mathf.Atan2(-wx, -wz))) > 1.75f, guard = !back && to.Guarded;
            head |= back;
            float d = Mathf.Max(1, Mathf.Floor(dmg * (lucky ? 2 : 1) * (guard ? 0.4f : 1) * (back ? 1.6f : 1) + 0.5f)), soak = back ? 0 : Mathf.Min(to.armor, Mathf.Floor(d * to.kind.soak + 0.5f));
            Uncloak(to);
            to.armor -= soak;
            to.hp -= d - soak;
            to.hurt = 0;
            events.Add(new Happening { what = What.Hit, by = by.id, to = to.id, w = w, d = d, soak = soak, guard = guard, lucky = lucky, head = head, a = at });
            if (by != to)
            {
                to.brain.OnHurt(by);
                if (by.squad != to.squad) to.hitBy[by.id] = time;
            }
            if (to.hp > 0) return;
            if (to.car != null) Leave(to);
            to.hp = to.down = 0;
            to.alive = to.ready = false;
            to.deaths++;
            to.at = -1;
            if (by != to) { by.kills++; if (mode < Mode.Bomb) score[by.squad]++; if (hunt) by.hp = Mathf.Min(by.kind.hp, by.hp + FindBrings); }
            events.Add(new Happening { what = What.Ko, by = by.id, to = to.id, head = head, w = w, lucky = lucky });
            if (by != to) Credit(by, to);
        }

        /// Points for a knockout, for a quick row of them and for whoever helped.
        void Credit(Fighter by, Fighter to)
        {
            by.chain = by.chainT > 0 ? by.chain + 1 : 1;
            by.chainT = 6;
            // A knockout at a point pays more: it is what the match is about
            bool at = valley.PointAt(to.x, to.z) >= 0 || valley.PointAt(by.x, by.z) >= 0;
            Earn(by, 100 + (at ? 50 : 0) + Mathf.Min(3, by.chain - 1) * 50);
            if (by.chain > 1) Say(What.Chain, by.id, 0, by.chain);
            foreach (var (id, when) in to.hitBy)
            {
                var o = fighters[id];
                if (o == by || time - when >= 8 || o.squad != by.squad) continue;
                o.assists++;
                Earn(o, 50);
                Say(What.Assist, id, to.id);
            }
        }

        // --- Skills ---

        static void Uncloak(Fighter f) { if (f.Uses("cloak")) f.act = 0; }

        /// Everything but dashes and the jetpack, which are part of the movement.
        void UseSkill(Fighter f)
        {
            var s = f.kind.skill;
            if (s.dash || s.jet || s.id == "command") return;
            f.cool = s.cool;
            f.act = s.time;
            var e = new Happening { what = What.Skill, by = f.id, n = s.num };
            if (s.id == "heal") AddZone(Stuff.Care, f.id, new Vector3(f.x, valley.FloorAt(f.x, f.z, f.y), f.z), 3.4f, s.time);
            else if (s.id == "ammo") AddZone(Stuff.Ammo, f.id, new Vector3(f.x, valley.FloorAt(f.x, f.z, f.y), f.z), 4, s.time);
            else if (s.id == "plates") AddZone(Stuff.Plates, f.id, new Vector3(f.x, valley.FloorAt(f.x, f.z, f.y), f.z), 4, s.time);
            else if (s.id == "wall") FireWall(f, s.time);
            else if (s.id == "shroud")
            {
                zones.RemoveAll(z => z.kind == Stuff.Sauce && Num.Long(z.at.x - f.x, z.at.z - f.z) <= Shroud + z.r * 0.6f);
                AddZone(Stuff.Flour, f.id, new Vector3(f.x, valley.FloorAt(f.x, f.z, f.y) + 1.3f, f.z), Shroud, 9);
            }
            else if (s.id is "drone" or "rover") Launch(f, s);
            else if (s.id == "sentry")
            {
                // In front of the feet, or right there when something is in the way
                var d = Dir(f.yaw, 0);
                float far = valley.Raycast(new Vector3(f.x, f.y + 0.4f, f.z), d, 2.4f) ? Mathf.Max(0, valley.hitT - 0.5f) : 1.8f;
                var at = new Vector3(f.x + d.x * far, 0, f.z + d.z * far);
                int c = valley.CellAt(at.x, at.z);
                if (c < 0 || Mathf.Abs(valley.GroundBelow(at.x, f.y + 0.3f, at.z) - f.y) >= 0.6f) { at = new Vector3(f.x, 0, f.z); c = valley.CellAt(f.x, f.z); }
                at.y = valley.GroundBelow(at.x, f.y + 0.3f, at.z);
                sentries.RemoveAll(q => q.by == f.id);
                sentries.Add(new Sentry { id = ++next, by = f.id, at = at, yaw = f.yaw, t = s.time });
            }
            else if (s.id == "scan")
            {
                var hit = new List<int>();
                foreach (var o in fighters)
                {
                    if (!o.alive || o.squad == f.squad || Num.Long(o.x - f.x, o.z - f.z) >= 30) continue;
                    o.marked = Mathf.Max(o.marked, s.time);
                    hit.Add(o.id);
                }
                e.who = hit.ToArray();
            }
            events.Add(e);
        }

        void Guard()
        {
            for (int k = sentries.Count - 1; k >= 0; k--)
            {
                var s = sentries[k];
                s.t -= Tick;
                s.fire -= Tick;
                if (s.t <= 0) { sentries.RemoveAt(k); continue; }
                var by = fighters[s.by];
                Fighter foe = null;
                float near = SentryReach;
                var eye = s.at + new Vector3(0, SentryEye, 0);
                for (int n = (1 - by.squad) * Squad; n < (2 - by.squad) * Squad; n++)
                {
                    var o = fighters[n];
                    float d = Num.Long(o.x - s.at.x, o.z - s.at.z);
                    if (!o.alive || o.Inside || d >= near || o.Unseen(s.at.x, s.at.z)) continue;
                    var p = new Vector3(o.x, o.y + 1 - o.Low, o.z);
                    if (valley.CanSee(eye, p) && !Veiled(eye, p)) { near = d; foe = o; }
                }
                if (foe == null) continue;
                float off = Num.Turn(s.yaw, Mathf.Atan2(-(foe.x - s.at.x), -(foe.z - s.at.z)));
                s.yaw += Mathf.Clamp(off, -4.5f * Tick, 4.5f * Tick);
                if (Mathf.Abs(off) > 0.2f || s.fire > 0) continue;
                s.fire = 0.2f;
                // Close targets are hit most of the time, far and fast ones less often
                bool hit = Rnd() < 0.85f - near / SentryReach * 0.3f - Mathf.Min(0.25f, Num.Long(foe.vx, foe.vz) * 0.03f);
                var to = new Vector3(foe.x, foe.y + 1 - foe.Low, foe.z);
                events.Add(new Happening { what = What.Sentry, by = s.id, a = eye, b = hit ? to : to + new Vector3(Rnd() - 0.5f, Rnd() - 0.5f, Rnd() - 0.5f) * 1.6f });
                if (hit) Hurt(foe, by, 7, false, to, BySentry, s.at);
            }
        }

        /// The first sentry gun of the other side on a line. Leaves the distance in `hitT`.
        Sentry SentryHit(Fighter by, Vector3 o, Vector3 d, float far)
        {
            Sentry best = null;
            hitT = far;
            foreach (var s in sentries)
            {
                if (fighters[s.by].squad == by.squad) continue;
                float lx = s.at.x - o.x, lz = s.at.z - o.z, a = d.x * d.x + d.z * d.z, b = lx * d.x + lz * d.z, q = b * b - a * (lx * lx + lz * lz - SentryR * SentryR);
                if (a < 1e-6f || q < 0) continue;
                float t = (b - Mathf.Sqrt(q)) / a, y = o.y + d.y * t;
                if (t > 0 && t < hitT && y > s.at.y && y < s.at.y + SentryTall) { best = s; hitT = t; }
            }
            return best;
        }

        void Wear(Sentry s, float dmg, Fighter by)
        {
            if (s.hp <= 0) return;
            float d = Mathf.Floor(dmg + 0.5f);
            s.hp -= d;
            var at = s.at + new Vector3(0, 0.6f, 0);
            events.Add(new Happening { what = What.Clank, by = by.id, to = s.id, d = d, a = at });
            if (s.hp > 0) return;
            sentries.Remove(s);
            events.Add(new Happening { what = What.Scrap, by = by.id, to = s.by, a = at });
            Earn(by, 50);
        }

        // --- Crates ---

        void DropCrate()
        {
            work.Clear();
            for (int k = 0; k < valley.crateSpots.Length; k++)
            {
                var q = valley.crateSpots[k];
                int c = valley.CellAt(q.x, q.y);
                if (c >= 0 && valley.heights[c] == valley.floors[c] && !crates.Exists(o => o.x == q.x && o.z == q.y)) work.Add(k);
            }
            if (work.Count == 0) return;
            var at = valley.crateSpots[work[Pick(work.Count)]];
            crates.Add(new Crate { id = ++next, x = at.x, z = at.y });
        }

        void Drop()
        {
            crateT -= Tick;
            if (crateT <= 0 && !Bombs)
            {
                crateT = 12;
                if (crates.Count < valley.crateSpots.Length * 0.7f) DropCrate();
            }
            for (int k = crates.Count - 1; k >= 0; k--)
            {
                var c = crates[k];
                c.y = Mathf.Max(0, c.y - 7 * Tick);
                if (c.y >= 0.5f || (tick + k) % 3 != 0) continue;
                foreach (var f in fighters)
                {
                    if (!f.alive || f.car != null || Num.Long(f.x - c.x, f.z - c.z) >= 1.25f || Mathf.Abs(f.y - valley.FloorAt(c.x, c.z)) >= 1.2f) continue;
                    crates.RemoveAt(k);
                    Open(f, c);
                    break;
                }
            }
        }

        void Open(Fighter f, Crate c)
        {
            var loot = c.sent ? Sent[Pick(Sent.Length)] : (Loot)Pick(8);
            // The side that is behind gets a second try after the two bad results
            if (loot is Loot.Dud or Loot.Spring && score[f.squad] < score[1 - f.squad]) loot = (Loot)Pick(8);
            // The weapon stays. It only gets better, for as long as this life lasts
            if (loot == Loot.Golden) ArmWith(f, f.packs[0].w.num, true);
            else Refill(f);
            switch (loot)
            {
                case Loot.Heal: f.hp = Mathf.Min(f.kind.hp, f.hp + 50); break;
                case Loot.Armor: f.armor = Mathf.Min(Mathf.Max(100, f.kind.armor), f.armor + 50); break;
                case Loot.Reveal: reveal[f.squad] = 7; break;
                case Loot.Rush: f.rush = 9; break;
                case Loot.Jars: if (f.kind.Throws) for (int n = 0; n < 4; n++) if (f.kind.nades[n] > 0) f.nades[n]++; break;
                case Loot.Spring: f.vy = 13; f.ground = false; f.jumps = 9; break;
            }
            events.Add(new Happening { what = What.Crate, by = f.id, n = (int)loot, a = new Vector3(c.x, valley.FloorAt(c.x, c.z), c.z) });
        }
    }
}
