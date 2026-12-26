using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// One sort of vehicle: how it moves, what it withstands and which guns it has.
    public class Make
    {
        public string id, name, about;
        /// Half of the length and of the width, and the height.
        public float along, wide, tall;
        public float hp, fast, pull, turn;
        /// Can turn on the spot and goes through hay and crates without slowing down much.
        public bool tracks;
        /// The gun of every seat, by its id, or null for whoever only rides along. The first seat drives.
        public string[] guns;
        /// Where the gun of a seat turns: ahead, up, and how far its barrel reaches. Then how fast it turns and how far it goes down and up.
        public Vector3[] pivot;
        public float[] swing;
        public Vector2[] tilt;
        /// The share of the damage that bullets, guns made for this, and explosions do.
        public float thin, pen, boom;
        /// The seat whose rider stands in the open, and how high.
        public int open = -1;
        public float stand;
        /// Belongs to a class and comes with it. Nobody else can get into it when it is `solo`.
        public bool bought, solo, flies;
        /// A second gun of the driver.
        public string more;
        /// How far to the right of the middle its gun sits. Missiles then leave from the other side.
        public float aside;
        /// What is lower than this does not stop it.
        public float step = 0.4f;
        /// How many of them a side can have at the same time, and what it brings to destroy one.
        public int most = 99, worth = 100;

        public static readonly Make[] All = {
            new() { id = "truck", name = "Hummer", about = "fast, carries four and has no gun", along = 2.35f, wide = 1.1f, tall = 1.85f, hp = 260, fast = 19, pull = 9, turn = 1.75f, thin = 0.35f, pen = 0.9f, boom = 1.25f,
                guns = new string[] { null, null, null, null }, pivot = new Vector3[4], swing = new float[4], tilt = new Vector2[4] },
            new() { id = "gunner", name = "Hummer with a machine gun", about = "fast, but whoever fires sits in the open", along = 2.35f, wide = 1.1f, tall = 1.85f, hp = 300, fast = 17.5f, pull = 8, turn = 1.7f, thin = 0.33f, pen = 0.85f, boom = 1.2f, open = 1, stand = 0.82f,
                guns = new[] { null, "mounted", null, null }, pivot = new[] { default, new Vector3(-0.15f, 2.2f, 1.15f), default, default }, swing = new[] { 0, 6f, 0, 0 }, tilt = new[] { default, new Vector2(-0.4f, 0.8f), default, default } },
            new() { id = "ifv", name = "Fighting vehicle", about = "carries four, its cannon goes through light armour", along = 3.3f, wide = 1.5f, tall = 2.5f, hp = 600, fast = 13, pull = 6, turn = 1.25f, tracks = true, thin = 0.05f, pen = 0.6f, boom = 0.9f,
                guns = new[] { "autocannon", null, null, null }, pivot = new[] { new Vector3(0.2f, 2.12f, 2.35f), default, default, default }, swing = new[] { 2.4f, 0, 0, 0 }, tilt = new[] { new Vector2(-0.2f, 0.7f), default, default, default } },
            new() { id = "tank", name = "Tank", about = "slow, and only missiles, cannons, artillery and other tanks hurt it much", bought = true, most = 2, worth = 250, along = 3.5f, wide = 1.75f, tall = 2.45f, hp = 800, fast = 10.5f, pull = 4.5f, turn = 1, tracks = true, thin = 0, pen = 0.2f, boom = 0.6f,
                guns = new[] { "cannon", "mounted" }, pivot = new[] { new Vector3(0.1f, 1.9f, 4.6f), new Vector3(-0.35f, 2.72f, 1.05f) }, swing = new[] { 1.5f, 5 }, tilt = new[] { new Vector2(-0.16f, 0.42f), new Vector2(-0.3f, 0.8f) } },
            new() { id = "heli", name = "Helicopter", about = "fast and high up, but every weapon reaches it, and missiles bring it down", bought = true, solo = true, flies = true, more = "pods", most = 1, worth = 250, along = 4.3f, wide = 1.3f, tall = 3.3f, hp = 560, fast = 21, pull = 11, turn = 1.9f, thin = 0.3f, pen = 0.8f, boom = 1.2f,
                guns = new[] { "chin" }, pivot = new[] { new Vector3(3, 0.5f, 1.5f) }, swing = new[] { 5f }, tilt = new[] { new Vector2(-1.2f, 0.3f) } },
            new() { id = "battery", name = "Artillery", about = "strikes places on the map from far away, but has no gun and thin armour", bought = true, solo = true, most = 1, worth = 250, along = 4.45f, wide = 1.3f, tall = 2.7f, hp = 380, fast = 11, pull = 4.5f, turn = 1.1f, thin = 0.3f, pen = 1, boom = 1.7f,
                guns = new string[] { null }, pivot = new[] { new Vector3(-2.9f, 1.75f, 3.8f) }, swing = new[] { 1.2f }, tilt = new Vector2[1] },
            // The boss of the raids walks on two legs. Nothing but explosions hurts it
            new() { id = "mech", name = "Walker", about = "the boss of the raids. Walks on two legs, and only rockets and other explosives hurt it", bought = true, solo = true, most = 1, worth = 600, along = 1.3f, wide = 1.5f, tall = 5.3f, hp = 1500, fast = 4.6f, pull = 5, turn = 1.3f, tracks = true, thin = 0, pen = 0, boom = 1,
                guns = new[] { "mounted" }, pivot = new[] { new Vector3(0, 4.15f, 2.05f) }, swing = new[] { 1.7f }, tilt = new[] { new Vector2(-0.95f, 0.7f) }, aside = 2, step = 1.3f },
        };
        public static Make Of(string id) { foreach (var m in All) if (m.id == id) return m; return null; }

        /// Places along the outline, for what it runs into.
        Vector2[] rim;
        public Vector2[] Rim
        {
            get
            {
                if (rim != null) return rim;
                var all = new List<Vector2>();
                int n = Mathf.CeilToInt(along * 2 / 0.9f), m = Mathf.CeilToInt(wide * 2 / 0.9f);
                for (int k = 0; k <= n; k++) for (int s = -1; s < 2; s += 2) all.Add(new Vector2(s * wide, along * (2f * k / n - 1)));
                for (int k = 1; k < m; k++) for (int s = -1; s < 2; s += 2) all.Add(new Vector2(wide * (2f * k / m - 1), s * along));
                return rim = all.ToArray();
            }
        }
    }

    /// A vehicle on the map.
    public class Car
    {
        public int id, kind, side;
        public Make make;
        /// Where it stands at first and comes back to: x, z and yaw.
        public Vector3 home;
        public Vector3 at, was;
        /// Speed along its axis, and how fast it turns.
        public float yaw, wasYaw, v, turn, hp;
        /// Who sits where, or -1.
        public int[] riders;
        /// The guns with their magazines, where they point, and when they fired last.
        public Arm[] arms;
        public float[] aim, wasAim, tilt, wasTilt;
        /// Seconds until a lost one is back, that nobody has sat in it, and since it was hit.
        public float dead, idle, hurt = 9;
        /// Who has it in the sight of a launcher, until when, and whether a missile is on its way.
        public float locked, hunted;
        /// How many times as much it withstands as others of its kind.
        public float thick = 1;
        public bool brakes;
        /// Somebody put it there in the test mode: it stays, but does not come back.
        public bool put;
        /// Whose class it belongs to, or -1, and the other gun of the driver.
        public int own = -1;
        public Arm more;
        /// How something that flies moves, whether flares are out, and what the artillery fires at: where, which helicopter, how many are left and when the next one starts.
        public Vector3 fly;
        public float decoy, next;
        public Vector3 target;
        public int bird, left;

        public bool Alive => hp > 0;
        public bool Empty { get { foreach (int n in riders) if (n >= 0) return false; return true; } }
        public Vector3 Mid => at + new Vector3(0, make.tall * 0.55f, 0);
        public Vector3 Speed => make.flies ? fly : Match.Dir(yaw, 0) * v;
        /// How high something that flies is above the ground.
        public float above;
        public bool Up => make.flies && above > 1.5f;

        /// A place of its own, to the right, up and ahead, in the world.
        public Vector3 Point(float right, float up, float ahead)
        {
            float s = Mathf.Sin(yaw), c = Mathf.Cos(yaw);
            return new Vector3(at.x + right * c - ahead * s, at.y + up, at.z - right * s - ahead * c);
        }

        /// The other way round: to the right and ahead of the middle.
        public Vector2 Local(float x, float z)
        {
            float s = Mathf.Sin(yaw), c = Mathf.Cos(yaw), dx = x - at.x, dz = z - at.z;
            return new Vector2(dx * c - dz * s, -dx * s - dz * c);
        }

        public Vector3 Pivot(int seat) => Point(0, make.pivot[seat].y, make.pivot[seat].x);
        /// Where the shots come from. Rockets leave the pods on the wings by turns.
        public Vector3 Muzzle(int seat) => make.flies && arms[seat].w.shell > 0 ? Point(arms[seat].ammo % 2 * 4.2f - 2.1f, 1, 1.1f) : Beside(seat, make.aside) + Match.Dir(aim[seat], tilt[seat]) * make.pivot[seat].z;
        /// Where the missiles leave the box on the other arm.
        public Vector3 Pod => Beside(0, -make.aside) + Match.Dir(aim[0], tilt[0]);
        Vector3 Beside(int seat, float right) => Pivot(seat) + new Vector3(Mathf.Cos(aim[seat]), 0, -Mathf.Sin(aim[seat])) * right;

        /// How far somebody stands from its sides.
        public float Gap(float x, float z)
        {
            var q = Local(x, z);
            return Num.Long(Mathf.Max(0, Mathf.Abs(q.x) - make.wide), Mathf.Max(0, Mathf.Abs(q.y) - make.along));
        }

        /// Where a ray enters it, or a negative number.
        public float Hit(Vector3 o, Vector3 d)
        {
            float s = Mathf.Sin(yaw), c = Mathf.Cos(yaw), low = 0, high = float.PositiveInfinity;
            var q = Local(o.x, o.z);
            Vector3 a = new(q.x, o.y - at.y, q.y), b = new(d.x * c - d.z * s, d.y, -d.x * s - d.z * c), from = new(-make.wide, 0.2f, -make.along), to = new(make.wide, make.tall, make.along);
            for (int k = 0; k < 3; k++)
            {
                if (Mathf.Abs(b[k]) < 1e-7f) { if (a[k] < from[k] || a[k] > to[k]) return -1; continue; }
                float t0 = (from[k] - a[k]) / b[k], t1 = (to[k] - a[k]) / b[k];
                low = Mathf.Max(low, Mathf.Min(t0, t1));
                high = Mathf.Min(high, Mathf.Max(t0, t1));
            }
            return low <= high ? low : -1;
        }
    }

    /// Ways to one place for a vehicle, or for somebody on foot, over the whole map.
    public class Flow
    {
        const int Turns = 14;
        readonly ushort[] far;
        readonly byte[] cost;
        readonly Valley v;

        /// Costs of all cells: 0 is closed.
        public static byte[] Costs(Valley v, bool wide)
        {
            var all = new byte[v.w * v.h];
            for (int c = 0; c < all.Length; c++)
            {
                int worst = 1;
                for (int j = wide ? -1 : 0; j <= (wide ? 1 : 0) && worst > 0; j++)
                    for (int i = wide ? -1 : 0; i <= (wide ? 1 : 0); i++)
                    {
                        int x = c % v.w + i, y = c / v.w + j, e = y * v.w + x;
                        if (x < 0 || y < 0 || x >= v.w || y >= v.h) { worst = 0; break; }
                        if (v.heights[e] == v.floors[e]) continue;
                        // Hay and crates give way to anything with an engine
                        if (!wide || v.propIn[e] < 0 || v.props[v.propIn[e]].whole <= 0) { worst = 0; break; }
                        worst = 3;
                    }
                all[c] = (byte)worst;
            }
            return all;
        }

        public Flow(Valley valley, byte[] costs, int goal)
        {
            v = valley;
            cost = costs;
            far = new ushort[costs.Length];
            System.Array.Fill(far, ushort.MaxValue);
            // The closest open cell stands in for a closed one
            int best = -1, low = int.MaxValue;
            for (int c = 0; c < costs.Length; c++)
            {
                int dx = c % v.w - goal % v.w, dz = c / v.w - goal / v.w, d = dx * dx + dz * dz;
                if (costs[c] > 0 && d < low) { low = d; best = c; }
            }
            if (best < 0) return;
            var rings = new Queue<int>[3 * 7 + 1];
            for (int k = 0; k < rings.Length; k++) rings[k] = new Queue<int>();
            far[best] = 0;
            rings[0].Enqueue(best);
            for (int d = 0, empty = 0; empty < rings.Length; d++)
            {
                var ring = rings[d % rings.Length];
                empty = ring.Count == 0 ? empty + 1 : 0;
                while (ring.Count > 0)
                {
                    int c = ring.Dequeue();
                    if (far[c] != d) continue;
                    for (int j = -1; j < 2; j++)
                        for (int i = -1; i < 2; i++)
                        {
                            int e = c + j * v.w + i;
                            if ((i == 0 && j == 0) || e < 0 || e >= costs.Length || costs[e] == 0 || (i != 0 && j != 0 && (costs[c + i] == 0 || costs[c + j * v.w] == 0))) continue;
                            int to = d + costs[e] * (i != 0 && j != 0 ? 7 : 5);
                            if (to >= far[e]) continue;
                            far[e] = (ushort)to;
                            rings[to % rings.Length].Enqueue(e);
                        }
                }
            }
        }

        /// Cells to go, about.
        public float From(float x, float z) { int c = v.CellAt(x, z); return c < 0 || far[c] == ushort.MaxValue ? 9999 : far[c] / 5f; }

        bool Clear(float ax, float az, float bx, float bz)
        {
            int n = Mathf.CeilToInt(Num.Long(bx - ax, bz - az));
            for (int k = 1; k <= n; k++) { int c = v.CellAt(ax + (bx - ax) * k / n, az + (bz - az) * k / n); if (c < 0 || cost[c] != 1) return false; }
            return true;
        }

        /// A place further along the way that can be reached straight from here.
        public Vector2 Next(float x, float z)
        {
            int c = v.CellAt(x, z);
            var go = new Vector2(x, z);
            if (c < 0) return v.Center(v.w * v.h / 2);
            for (int n = 0; n < Turns; n++)
            {
                int best = c;
                for (int j = -1; j < 2; j++)
                    for (int i = -1; i < 2; i++)
                    {
                        int e = c + j * v.w + i;
                        if (e >= 0 && e < far.Length && far[e] < far[best]) best = e;
                    }
                if (best == c) break;
                c = best;
                var p = v.Center(c);
                if (n > 1 && !Clear(x, z, p.x, p.y)) break;
                go = p;
            }
            return go;
        }
    }

    /// Vehicles, whoever sits in them, and the launchers against them. Only the open map has any.
    public partial class Match
    {
        /// What a knockout was made with, when somebody was run over: this and the number of the vehicle.
        public const int ByCar = 80;
        const float Again = 35, RackT = 30, LockT = 1.1f, Aside = 0.4f;
        public const float LockFar = 120;

        public readonly List<Car> cars = new();
        /// Seconds until a rack has another launcher.
        public float[] racks = new float[0];
        /// How many launchers fit on a rack. `racks` holds the seconds until all of them are back, one after the other.
        public const int Tubes = 4;
        public int OnRack(int k) => Tubes - Mathf.CeilToInt(racks[k] / RackT - 0.01f);
        public Flow[] roads = new Flow[0], paths = new Flow[0];
        /// How well a vehicle gets over each cell: 0 not at all, 1 freely, more when something breaks.
        public byte[] lanes = new byte[0];

        void Park()
        {
            racks = new float[valley.racks.Length];
            if (valley.cars.Length == 0 && !Raids) return;
            Lanes();
            foreach (var q in valley.cars)
            {
                if (Make.All[q.kind].bought) continue;
                cars.Add(Build(q));
            }
        }

        /// The ways of vehicles to every point, and those of people to the racks.
        void Lanes()
        {
            if (lanes.Length > 0) return;
            byte[] wide = Flow.Costs(valley, true), foot = Flow.Costs(valley, false);
            lanes = wide;
            roads = valley.points.ConvertAll(p => new Flow(valley, wide, p.cell)).ToArray();
            paths = System.Array.ConvertAll(valley.racks, p => new Flow(valley, foot, valley.CellAt(p.x, p.y)));
        }

        protected Car Build(Valley.Bay q)
        {
            var m = Make.All[q.kind];
            int n = m.guns.Length;
            var c = new Car { id = ++next, kind = q.kind, make = m, side = q.side, home = q.home, riders = new int[n], arms = new Arm[n], aim = new float[n], wasAim = new float[n], tilt = new float[n], wasTilt = new float[n] };
            for (int k = 0; k < n; k++) if (m.guns[k] != null) c.arms[k] = new Arm { w = rules.guns.Find(g => g.id == m.guns[k]) };
            if (m.more != null) c.more = new Arm { w = rules.guns.Find(g => g.id == m.more) };
            Home(c);
            return c;
        }

        /// As new, where it belongs.
        void Home(Car c)
        {
            c.at = c.was = new Vector3(c.home.x, valley.FloorAt(c.home.x, c.home.y), c.home.y);
            c.yaw = c.wasYaw = c.home.z;
            c.hp = c.make.hp;
            c.v = c.turn = c.dead = c.idle = c.locked = c.hunted = 0;
            c.hurt = 9;
            for (int k = 0; k < c.riders.Length; k++)
            {
                c.riders[k] = -1;
                c.aim[k] = c.wasAim[k] = c.yaw;
                c.tilt[k] = c.wasTilt[k] = 0;
                if (c.arms[k] == null) continue;
                Load(c.arms[k]);
            }
            if (c.more != null) Load(c.more);
        }

        static void Load(Arm p) { p.ammo = p.Mag; p.spare = p.Mag * p.w.spare; }

        // --- Getting in and out ---

        public Fighter Rider(Car c, int seat) => c.riders[seat] >= 0 ? fighters[c.riders[seat]] : null;

        /// The side that sits in it, or -1.
        public int Crew(Car c) { foreach (int n in c.riders) if (n >= 0) return fighters[n].squad; return -1; }

        /// The first free seat: the wheel, then a gun, then the rest.
        public static int Free(Car c)
        {
            if (c.riders[0] < 0) return 0;
            for (int k = 1; k < c.riders.Length; k++) if (c.riders[k] < 0 && c.arms[k] != null) return k;
            for (int k = 1; k < c.riders.Length; k++) if (c.riders[k] < 0) return k;
            return -1;
        }

        public bool CanBoard(Fighter f, Car c) => c.Alive && !c.make.solo && f.alive && f.car == null && f.flies == null && Free(c) >= 0 && Crew(c) != 1 - f.squad;

        /// What the button for getting in would do here: a vehicle, or the number of a rack, or neither.
        public Car CarNear(Fighter f)
        {
            Car best = null;
            float near = 2;
            foreach (var c in cars)
            {
                float d = c.Gap(f.x, f.z);
                if (d < near && Mathf.Abs(c.at.y - f.y) < 2 && CanBoard(f, c)) { near = d; best = c; }
            }
            return best;
        }

        public int RackNear(Fighter f)
        {
            for (int k = 0; k < racks.Length; k++)
                if (OnRack(k) > 0 && Num.Long(valley.racks[k].x - f.x, valley.racks[k].y - f.z) < 2 && !f.packs.Exists(p => p.w.hunts)) return k;
            return -1;
        }

        public void Sit(Fighter f, Car c, int seat)
        {
            if (f.car != null) f.car.riders[f.seat] = -1;
            f.car = c;
            f.seat = seat;
            c.riders[seat] = f.id;
            c.idle = 0;
            f.hand = c.arms[seat] ?? f.packs[f.slot];
            f.reload = f.heat = f.slide = f.crouch = f.dash = f.run = f.vault = 0;
            f.lift = f.hover = false;
            f.fire = 0.4f;
            if (f.kind.skill.id is "cloak" or "siege") f.act = 0;
            Say(What.Board, f.id, c.id, seat);
            Seat(f);
        }

        /// Puts somebody where their seat is.
        protected void Seat(Fighter f)
        {
            var c = f.car;
            bool open = f.Exposed;
            var p = open ? c.Point(0, c.make.stand, c.make.pivot[f.seat].x - 0.35f) : c.Point((f.seat % 2 * 2 - 1) * 0.45f, 0.1f, 0.4f - f.seat / 2 * 0.9f);
            (f.x, f.y, f.z) = (p.x, p.y, p.z);
            var v = c.Speed;
            (f.vx, f.vy, f.vz) = (v.x, 0, v.z);
            f.ground = true;
            f.jumps = 0;
        }

        void Leave(Fighter f)
        {
            var c = f.car;
            c.riders[f.seat] = -1;
            f.car = null;
            f.hand = f.packs[f.slot];
            f.reload = f.heat = 0;
            f.fire = 0.4f;
            bool mine = c.own == f.id;
            Say(What.Leave, f.id, c.id, 0, mine ? 1 : 0);
            if (mine) Plain(f, c);
            if (c.make.flies && c.at.y > valley.FloorAt(c.at.x, c.at.z) + 2.5f) { Bail(f, c); return; }
            float side = f.seat % 2 == 0 ? -1 : 1, wide = c.make.wide + 0.6f, along = c.make.along + 0.6f;
            f.x = c.at.x;
            f.z = c.at.z;
            foreach (var q in new[] { new Vector2(side * wide, 0.3f), new Vector2(-side * wide, 0.3f), new Vector2(side * wide, -1.6f), new Vector2(-side * wide, -1.6f), new Vector2(0, -along), new Vector2(0, along) })
            {
                var p = c.Point(q.x, 0, q.y);
                if (!valley.Free(p.x, p.z, Fighter.Radius) || cars.Exists(o => o != c && o.Alive && o.Gap(p.x, p.z) < 0.3f)) continue;
                f.x = p.x;
                f.z = p.z;
                break;
            }
            f.y = valley.FloorAt(f.x, f.z);
            f.vx = f.vy = f.vz = 0;
            f.was = f.Place;
        }

        /// Gets in or out, or takes a launcher. True when there was something to do.
        bool Use(Fighter f)
        {
            if (f.car != null) { Leave(f); return true; }
            if (f.flies != null || f.vault > 0) return false;
            var c = CarNear(f);
            if (c != null) { Sit(f, c, Free(c)); return true; }
            int k = RackNear(f);
            if (k < 0) return false;
            racks[k] += RackT;
            Lend(f);
            Say(What.Launcher, f.id, 0, k);
            return true;
        }

        /// Hands over a launcher.
        public void Lend(Fighter f, bool draw = true)
        {
            var p = new Arm { w = rules.guns[rules.missile] };
            p.ammo = p.Mag;
            p.spare = p.Mag * p.w.spare;
            // It takes the place of the second weapon until it is empty
            f.kept = f.packs.Count > 2 ? f.packs[1] : null;
            if (f.kept != null) f.packs[1] = p; else f.packs.Insert(Mathf.Min(1, f.packs.Count), p);
            if (draw || !f.packs.Contains(f.hand)) { HoldArm(f, f.packs.IndexOf(p)); f.forced = false; }
            else f.slot = f.packs.IndexOf(f.hand);
        }

        /// Throws an empty launcher away.
        void Discard(Fighter f)
        {
            int k = f.packs.FindIndex(p => p.w.hunts);
            if (k < 0 || f.packs[k].ammo + f.packs[k].spare > 0 || f.fire > 0) return;
            bool had = f.slot == k;
            if (f.kept != null) f.packs[k] = f.kept; else f.packs.RemoveAt(k);
            f.kept = null;
            if (had) HoldArm(f, 0); else f.slot = f.packs.IndexOf(f.hand);
        }

        /// One step of somebody who sits in a vehicle.
        void Ride(Fighter f)
        {
            var c = f.car;
            f.cool = Mathf.Max(0, f.cool - Tick);
            if (phase != Phase.Live) return;
            if (f.Has(Keys.Use) && !f.used) { f.used = true; Leave(f); return; }
            f.used = f.Has(Keys.Use);
            if (f.Has(Keys.Skill) && !f.pressed && f.cool <= 0 && c.own == f.id) Trick(f, c);
            f.pressed = f.Has(Keys.Skill);
            if ((((int)f.keys >> Fighter.SlotBits) & 3) > 0 && c.more != null)
            {
                // Two guns for one seat
                (c.arms[f.seat], c.more) = (c.more, c.arms[f.seat]);
                f.hand = c.arms[f.seat];
                f.reload = f.heat = 0;
                f.fire = 0.25f;
                Say(What.Swap, f.id);
            }
            else if ((((int)f.keys >> Fighter.SlotBits) & 3) > 0)
                for (int k = 1; k < c.riders.Length; k++)
                {
                    int to = (f.seat + k) % c.riders.Length;
                    if (c.riders[to] >= 0) continue;
                    Sit(f, c, to);
                    break;
                }
            Seat(f);
            if (!Swivel(f)) return;
            // Shots go where the barrel points, which takes a while to follow the eyes
            float yaw = f.aimYaw, pitch = f.aimPitch;
            f.aimYaw = c.aim[f.seat];
            f.aimPitch = c.tilt[f.seat];
            Trigger(f);
            f.aimYaw = yaw;
            f.aimPitch = pitch;
        }

        /// Turns the gun of somebody after their eyes. False when their seat has none.
        protected bool Swivel(Fighter f)
        {
            var c = f.car;
            f.yaw = f.aimYaw;
            f.pitch = f.aimPitch;
            if (c.arms[f.seat] == null) return false;
            var m = c.make;
            float most = m.swing[f.seat] * Tick;
            c.aim[f.seat] += Mathf.Clamp(Num.Turn(c.aim[f.seat], f.aimYaw), -most, most);
            c.tilt[f.seat] = Mathf.Clamp(Mathf.MoveTowards(c.tilt[f.seat], f.aimPitch, most * 0.8f), m.tilt[f.seat].x, m.tilt[f.seat].y);
            return true;
        }

        // --- Driving ---

        void Roll()
        {
            for (int k = 0; k < racks.Length; k++) racks[k] = Mathf.Max(0, racks[k] - Tick);
            Scout();
            cars.RemoveAll(Gone);
            foreach (var c in cars)
            {
                if (!c.Alive)
                {
                    if (c.make.flies) Fall(c);
                    if (c.make.bought || c.put) { c.dead -= Tick; continue; }
                    c.dead -= Tick;
                    if (c.dead <= 0 && Clear(c)) Home(c);
                    continue;
                }
                c.hurt += Tick;
                c.locked = Mathf.Max(0, c.locked - Tick);
                c.hunted = Mathf.Max(0, c.hunted - Tick);
                // The crew keeps it running while nobody shoots at it
                if (c.hurt > 10 && c.hp < c.make.hp && !c.Empty && c.make.step < 1) c.hp = Mathf.Min(c.make.hp, c.hp + c.make.hp * 0.012f * Tick);
                c.decoy = Mathf.Max(0, c.decoy - Tick);
                if (!Driven(c)) Go(c);
                if (!c.Alive) continue;
                Meet(c);
                if (c.make.id == "battery") Battery(c);
                if (!c.Empty) { c.idle = 0; continue; }
                c.idle += Tick;
                if (c.make.bought || c.put) continue;
                if (c.idle < 50 || Num.Long(c.at.x - c.home.x, c.at.z - c.home.y) < 8) continue;
                // Left somewhere: goes back when nobody is around
                bool alone = Clear(c);
                foreach (var f in fighters) if (f.alive && Num.Long(f.x - c.at.x, f.z - c.at.z) < 25) alone = false;
                if (alone) Home(c);
            }
            foreach (var f in fighters)
            {
                if (!f.alive) continue;
                if (f.car != null) Seat(f);
                else { Discard(f); if (f.kind.id == "engineer" && (tick + f.id) % 15 == 0) Repair(f); }
                Track(f);
            }
        }

        /// One step of a vehicle on its way.
        protected void Go(Car c) { if (c.make.flies) Soar(c); else Drive(c); }

        /// Whether it moves together with what its driver sends.
        protected virtual bool Driven(Car c) => false;

        /// Whether there is room where a vehicle belongs.
        bool Clear(Car c)
        {
            foreach (var o in cars) if (o != c && o.Alive && !o.make.flies && Num.Long(o.at.x - c.home.x, o.at.z - c.home.y) < 6) return false;
            foreach (var f in fighters) if (f.alive && Num.Long(f.x - c.home.x, f.z - c.home.y) < 4.5f) return false;
            return true;
        }

        void Repair(Fighter f)
        {
            foreach (var c in cars)
            {
                if (!c.Alive || c.hp >= c.make.hp || Crew(c) == 1 - f.squad || c.Gap(f.x, f.z) > 2.5f || Mathf.Abs(c.at.y - f.y) > 2) continue;
                c.hp = Mathf.Min(c.make.hp, c.hp + 14);
                f.fixes += 14;
                if (f.fixes >= 140) { f.fixes = 0; Earn(f, 40); }
                Say(What.Fixed, f.id, c.id);
                return;
            }
        }

        static readonly float[] Rings = { -0.62f, 0, 0.62f };

        /// How deep two vehicles are in each other, when the first one is somewhere else than now.
        static float Depth(Car a, float x, float z, float yaw, Car b, out Vector2 way)
        {
            float deep = 0;
            way = default;
            foreach (float i in Rings)
                foreach (float j in Rings)
                {
                    float ax = x - Mathf.Sin(yaw) * i * a.make.along, az = z - Mathf.Cos(yaw) * i * a.make.along, bx = b.at.x - Mathf.Sin(b.yaw) * j * b.make.along, bz = b.at.z - Mathf.Cos(b.yaw) * j * b.make.along;
                    float far = Mathf.Max(0.01f, Num.Long(bx - ax, bz - az)), d = a.make.wide + b.make.wide - far;
                    if (d > deep) { deep = d; way = new Vector2(bx - ax, bz - az) / far; }
                }
            return deep;
        }

        /// Whether a vehicle has room somewhere. What gives way to it is left in `work`.
        bool Fits(Car c, float x, float z, float yaw)
        {
            work.Clear();
            float s = Mathf.Sin(yaw), k = Mathf.Cos(yaw);
            foreach (var p in c.make.Rim)
            {
                int e = valley.CellAt(x + p.x * k - p.y * s, z - p.x * s - p.y * k);
                if (e < 0) return false;
                if (valley.heights[e] - c.at.y + valley.Lift(c.at.x, c.at.z) < c.make.step) continue;
                int n = valley.propIn[e];
                if (guess != null && guess.Contains(n)) continue;
                if (n < 0 || valley.props[n].tough <= 0) return false;
                if (!work.Contains(n)) work.Add(n);
            }
            foreach (var o in cars)
                if (o != c && o.Alive && !o.make.flies && Depth(c, x, z, yaw, o, out _) is var d && d > 0.02f && d > Depth(c, c.at.x, c.at.z, c.yaw, o, out _)) return false;
            return true;
        }

        /// What a vehicle would run into somewhere in `t` seconds, when everybody goes on as now: 0 nothing, 1 something that breaks, 2 a wall, 3 another vehicle.
        public int Ahead(Car c, float x, float z, float yaw, float t)
        {
            int worst = 0;
            float s = Mathf.Sin(yaw), k = Mathf.Cos(yaw), wide = c.make.wide + 0.25f, along = c.make.along + 0.3f;
            for (int i = -1; i < 2; i++)
                for (int j = -2; j < 3; j++)
                {
                    if (i == 0 && j is > -2 and < 2) continue;
                    float px = i * wide, pz = j * 0.5f * along;
                    int e = valley.CellAt(x + px * k - pz * s, z - px * s - pz * k);
                    if (e < 0) return 2;
                    if (valley.heights[e] - valley.floors[e] < c.make.step) continue;
                    int n = valley.propIn[e];
                    if (n < 0 || valley.props[n].tough <= 0) return 2;
                    worst = 1;
                }
            foreach (var o in cars)
            {
                if (o == c || !o.Alive || o.make.flies) continue;
                float reach = c.make.along + o.make.along + 1;
                var at = o.at + o.Speed * Mathf.Min(t, 1.3f);
                if (Mathf.Abs(at.x - x) > reach || Mathf.Abs(at.z - z) > reach) continue;
                float room = c.make.wide + o.make.wide + 0.7f, near = Between(c, x, z, yaw, o, at);
                // Whoever stands close already may get away from there
                if (near < room && near < Between(c, c.at.x, c.at.z, c.yaw, o, o.at) + 0.02f) return 3;
            }
            return worst;
        }

        /// How close the middle lines of two vehicles get.
        static float Between(Car a, float x, float z, float yaw, Car b, Vector3 at)
        {
            float best = 99, sa = Mathf.Sin(yaw), ca = Mathf.Cos(yaw), sb = Mathf.Sin(b.yaw), cb = Mathf.Cos(b.yaw), la = a.make.along - a.make.wide * 0.6f, lb = b.make.along - b.make.wide * 0.6f;
            for (int i = -2; i < 3; i++)
            {
                // The closest place on the other line to a place on this one, and the other way round
                float px = x - sa * i * 0.5f * la, pz = z - ca * i * 0.5f * la, m = Mathf.Clamp(-(px - at.x) * sb - (pz - at.z) * cb, -lb, lb);
                best = Mathf.Min(best, Num.Long(px - at.x + sb * m, pz - at.z + cb * m));
                px = at.x - sb * i * 0.5f * lb;
                pz = at.z - cb * i * 0.5f * lb;
                m = Mathf.Clamp(-(px - x) * sa - (pz - z) * ca, -la, la);
                best = Mathf.Min(best, Num.Long(px - x + sa * m, pz - z + ca * m));
            }
            return best;
        }

        /// Goes there if there is room, over whatever breaks.
        bool Shift(Car c, float x, float z, float yaw)
        {
            if (!Fits(c, x, z, yaw)) return false;
            c.at = new Vector3(x, valley.FloorAt(x, z), z);
            c.yaw = yaw;
            if (work.Count == 0) return true;
            var by = Rider(c, 0) ?? fighters[0];
            foreach (int n in work.ToArray()) Chip(n, 9999, by);
            c.v *= c.make.tracks ? 0.93f : 0.7f;
            return true;
        }

        void Drive(Car c)
        {
            var m = c.make;
            var f = Rider(c, 0);
            c.was = c.at;
            c.wasYaw = c.yaw;
            for (int k = 0; k < c.aim.Length; k++) { c.wasAim[k] = c.aim[k]; c.wasTilt[k] = c.tilt[k]; }
            float gas = f != null ? f.mz : 0, steer = f != null ? f.mx : 0;
            c.brakes = f == null || f.Has(Keys.Jump) || c.left > 0;
            if (c.left > 0) steer = 0;
            float want = c.brakes ? 0 : gas * m.fast * (gas < 0 ? 0.45f : 1), rate = c.brakes ? m.pull * 2.2f : Mathf.Abs(gas) < 0.05f ? 4 : want * c.v < 0 ? m.pull * 2 : m.pull * (1.25f - 0.8f * Mathf.Abs(c.v) / m.fast);
            c.v = Mathf.MoveTowards(c.v, want, rate * Tick);
            // Wheels only turn what moves, tracks turn on the spot. Backwards everything is the other way round
            float grip = m.tracks ? (c.v < -0.5f ? -1 : 1) : Mathf.Clamp(c.v / 4.5f, -1, 1);
            c.turn += (-steer * m.turn * grip * (1 - 0.4f * Mathf.Abs(c.v) / m.fast) - c.turn) * Mathf.Min(1, Tick * 7);
            if (Mathf.Abs(c.turn) < 0.003f) c.turn = 0;
            if (c.turn == 0 && Mathf.Abs(c.v) < 0.02f) { c.v = 0; return; }
            float yaw = c.yaw + c.turn * Tick;
            if (c.turn != 0 && !Shift(c, c.at.x, c.at.z, yaw)) c.turn = 0;
            // Guns that nobody holds, and those on the roof of a hull, turn along with it
            float round = c.yaw - c.wasYaw;
            for (int k = 0; k < c.aim.Length; k++) if (c.riders[k] < 0 || c.arms[k] == null) c.aim[k] += round;
            var d = Dir(c.yaw, 0) * (c.v * Tick);
            if (Shift(c, c.at.x + d.x, c.at.z + d.z, c.yaw)) return;
            Shove(c, d);
            float speed = Mathf.Abs(c.v);
            // Along a wall it scrapes on, against one it stops
            bool x = Mathf.Abs(d.x) > Mathf.Abs(d.z);
            if (Shift(c, c.at.x + (x ? d.x : 0), c.at.z + (x ? 0 : d.z), c.yaw)) { c.v *= 0.93f; return; }
            if (speed > 5) events.Add(new Happening { what = What.Bump, to = c.id, d = speed, a = c.Point(0, 0.8f, Mathf.Sign(c.v) * m.along) });
            c.v *= -0.2f;
            if (Shift(c, c.at.x + (x ? 0 : d.x * 0.6f), c.at.z + (x ? d.z * 0.6f : 0), c.yaw)) c.v = 0;
        }

        /// Pushes another vehicle out of the way.
        void Shove(Car c, Vector3 d)
        {
            if (guess != null) return;
            foreach (var o in cars)
            {
                if (o == c || !o.Alive || o.make.flies || Depth(c, c.at.x + d.x, c.at.z + d.z, c.yaw, o, out var way) <= 0.02f) continue;
                float push = Mathf.Min(0.12f, d.magnitude) * Mathf.Clamp(c.make.hp / o.make.hp, 0.2f, 1);
                if (Fits(o, o.at.x + way.x * push, o.at.z + way.y * push, o.yaw) && work.Count == 0) o.at += new Vector3(way.x, 0, way.y) * push;
            }
        }

        /// People in the way of a vehicle: enemies are run over, everybody else is pushed aside.
        void Meet(Car c)
        {
            foreach (var f in fighters)
            {
                if (!Within(f, c, out var q, out float over, out float ahead)) continue;
                var by = Rider(c, 0);
                float speed = Mathf.Abs(c.v);
                if (by != null && by.squad != f.squad && speed > 3.5f && q.y * c.v > 0 && f.rolled <= 0)
                {
                    f.rolled = 0.5f;
                    Hurt(f, by, speed * 11 + (c.make.tracks ? 40 : 0), false, new Vector3(f.x, f.y + 0.9f, f.z), ByCar + c.kind, c.at);
                    if (!f.alive) continue;
                }
                Yield(f, c, q, over, ahead, speed);
            }
        }

        /// Puts somebody next to a vehicle that they are in.
        void Yield(Fighter f, Car c, Vector2 q, float over, float ahead, float speed)
        {
            float sx = q.x < 0 ? -1 : 1, sz = q.y < 0 ? -1 : 1;
            Vector3 Beside() => c.Point(sx * (c.make.wide + Aside + 0.02f), 0, q.y);
            Vector3 Before() => c.Point(q.x, 0, sz * (c.make.along + Aside + 0.02f));
            bool side = over < ahead || speed > 2;
            var to = side ? Beside() : Before();
            if (!valley.Free(to.x, to.z, 0.3f)) { to = side ? Before() : Beside(); if (!valley.Free(to.x, to.z, 0.3f)) return; }
            f.x = to.x;
            f.z = to.z;
        }

        /// How far somebody has got into a vehicle from the side and from the ends. False when they are not in it.
        bool Within(Fighter f, Car c, out Vector2 q, out float over, out float ahead)
        {
            q = default;
            over = ahead = 0;
            if (!f.alive || f.car != null || Mathf.Abs(f.x - c.at.x) > 5 || Mathf.Abs(f.z - c.at.z) > 5 || f.y > c.at.y + c.make.tall - 0.3f || f.y + 1.7f < c.at.y) return false;
            q = c.Local(f.x, f.z);
            over = c.make.wide + Aside - Mathf.Abs(q.x);
            ahead = c.make.along + Aside - Mathf.Abs(q.y);
            return over > 0 && ahead > 0;
        }

        /// Nobody walks through a vehicle. Only pushes, so that a player's game can work it out before the server does.
        protected void Avoid(Fighter f)
        {
            foreach (var c in cars) if (c.Alive && Within(f, c, out var q, out float over, out float ahead)) Yield(f, c, q, over, ahead, Mathf.Abs(c.v));
        }

        // --- Damage ---

        /// The first vehicle on a line, whoever it belongs to, except the one somebody sits in. Leaves the distance in `hitT`.
        Car CarHit(Fighter by, Vector3 o, Vector3 d, float far)
        {
            Car best = null;
            hitT = far;
            foreach (var c in cars)
            {
                if (!c.Alive || c == by.car) continue;
                var to = c.at - o;
                float m = to.x * d.x + to.z * d.z;
                if (m < -5 || to.x * to.x + to.z * to.z > (far + 6) * (far + 6)) continue;
                float t = c.Hit(o, d);
                if (t >= 0 && t < hitT) { best = c; hitT = t; }
            }
            return best;
        }

        bool Ours(Car c, Fighter by) { int crew = Crew(c); return crew == by.squad || (crew < 0 && c.side == by.squad); }

        /// Bullets, flames and blades.
        void Dent(Car c, Gun g, float dmg, Fighter by, Vector3 at)
        {
            float k = g.pen ? c.make.pen : c.make.thin * (g.kind == Way.Melee ? 0.6f : 1);
            if (dmg * k >= 1) { Wound(c, dmg * k, by, at, g.num); return; }
            events.Add(new Happening { what = What.Clank, by = by.id, to = c.id, d = 0, a = at });
        }

        public void Wound(Car c, float dmg, Fighter by, Vector3 at, int w)
        {
            if (!c.Alive || Ours(c, by) || Iron(c)) return;
            float d = Mathf.Max(1, Mathf.Floor(dmg / c.thick + 0.5f));
            c.hp -= d;
            c.hurt = 0;
            events.Add(new Happening { what = What.Clank, by = by.id, to = c.id, d = d, a = at });
            foreach (int n in c.riders) if (n >= 0) { fighters[n].brain?.OnHurt(by); if (by.squad != fighters[n].squad) fighters[n].hitBy[by.id] = time; }
            if (c.hp > 0) return;
            c.hp = 0;
            c.dead = c.make.bought ? 14 : Again;
            c.v = c.turn = c.left = 0;
            events.Add(new Happening { what = What.Wreck, by = by.id, to = c.id, n = c.kind, w = w, a = c.at });
            if (mode == Mode.Battle && (by.squad != c.side || c.side < 0)) score[by.squad] += WreckGives;
            Earn(by, c.make.bought ? c.make.worth : c.make.hp >= 500 ? 200 : 100);
            // Whoever goes down with it keeps the class until the next start
            c.own = -1;
            for (int k = 0; k < c.riders.Length; k++)
            {
                var f = Rider(c, k);
                if (f == null) continue;
                Leave(f);
                if (f.chute) { f.x = f.below.x; f.z = f.below.y; f.y = valley.FloorAt(f.x, f.z); f.was = f.Place; f.chute = false; f.ground = true; }
                f.safe = f.act = 0;
                Hurt(f, by, 999, false, f.Place + Vector3.up, w, by.Place);
            }
            Explode(c.Mid, 4.5f, 45, by, w);
        }

        /// What an explosion does to vehicles around it. The one that was hit straight takes `hard` on top.
        void Blast(Vector3 at, float r, float dmg, Fighter by, int w)
        {
            for (int k = 0; k < cars.Count; k++)
            {
                var c = cars[k];
                if (!c.Alive || c == by.car) continue;
                float d = Mathf.Max(0, c.Gap(at.x, at.z));
                if (d < r && at.y < c.at.y + c.make.tall + r * 0.5f && at.y > c.at.y - r * 0.7f) Wound(c, dmg * c.make.boom * (1 - d / r * 0.75f), by, new Vector3(at.x, Mathf.Max(at.y, 0.6f), at.z), w);
            }
        }

        /// Whether a shell runs into a vehicle in this step.
        bool Rams(Shell q, Fighter by)
        {
            var d = q.at - q.was;
            float far = d.magnitude;
            if (far < 1e-4f) return false;
            var c = CarHit(by, q.was, d / far, far + 0.05f);
            // A missile that brushes past the vehicle it follows goes off there as well
            if (c == null && q.seek > 0 && CarOf(q.seek) is { Alive: true } near && !Ours(near, by) && (near.Up ? (near.Mid - q.at).magnitude < 3 : near.Gap(q.at.x, q.at.z) < 1.1f && q.at.y < near.at.y + near.make.tall + 1.2f)) { hitT = far; c = near; }
            if (c == null) return false;
            q.at = q.was + d / far * hitT;
            if (q.hard > 0) Wound(c, q.hard, by, q.at, q.w);
            return true;
        }

        // --- Missiles ---

        /// The vehicle that somebody with a launcher has in sight, and for how long.
        void Track(Fighter f)
        {
            // Only a look through the sight finds a vehicle
            if (f.car != null || !f.hand.w.hunts || f.hand.ammo <= 0 || !f.Has(Keys.Zoom)) { f.locks = 0; f.lockT = 0; return; }
            Car best = null;
            float gap = 0.16f;
            var eye = f.EyeAt;
            var d = Dir(f.aimYaw, f.aimPitch);
            foreach (var c in cars)
            {
                if (!c.Alive || c.decoy > 0 || Crew(c) != 1 - f.squad) continue;
                var to = c.Mid - eye;
                float far = to.magnitude, a = Vector3.Angle(to, d) * Mathf.Deg2Rad;
                if (far > LockFar || a > gap + 1.2f / far + (c.id == f.locks ? 0.05f : 0) || !valley.CanSee(eye, c.Mid + new Vector3(0, 0.5f, 0))) continue;
                gap = a;
                best = c;
            }
            if (best == null) { f.lockT = Mathf.Max(0, f.lockT - Tick * 2); if (f.lockT <= 0) f.locks = 0; return; }
            if (best.id != f.locks) { f.locks = best.id; f.lockT = 0; }
            f.lockT = Mathf.Min(1, f.lockT + Tick / LockT);
            best.locked = 0.3f;
        }

        public Car CarOf(int id) => id > 0 ? cars.Find(c => c.id == id) : null;

        /// Turns a missile towards its vehicle. It climbs over whatever stands in between and comes down on the roof.
        void Steer(Shell q)
        {
            var d = q.v.normalized;
            if (q.seek == 0) { q.seek = Ahead(q, d); if (q.seek > 0) q.looks = false; }
            var c = CarOf(q.seek);
            // Whoever is led away flies on and misses, but does not fall out of the sky
            if (c is { decoy: > 0 } && Num.Long(c.at.x - q.at.x, c.at.z - q.at.z) < 60) { q.seek = 0; q.looks = false; q.fuse = Mathf.Min(q.fuse, 1.4f); d = (d + new Vector3(Rnd() - 0.5f, 0.2f + Rnd() * 0.3f, Rnd() - 0.5f)).normalized; }
            else if (c is { Alive: true })
            {
                c.hunted = 0.3f;
                // It aims at where the vehicle will be when it gets there
                var goal = c.Mid + c.Speed * Mathf.Min(1.2f, (c.Mid - q.at).magnitude / 55);
                float left = Num.Long(goal.x - q.at.x, goal.z - q.at.z), turn = 4.2f;
                bool open = valley.CanSee(q.at, goal + new Vector3(0, 0.6f, 0));
                var over = goal + new Vector3(0, Mathf.Clamp((left - 9) * 0.5f, 0, 15), 0);
                if (!c.Up && over.y > goal.y && !valley.Raycast(q.at, (over - q.at).normalized, Mathf.Min(12, (over - q.at).magnitude))) goal = over;
                // Something is in the way: up first, until there is a way down
                else if (!open && left > 6) goal = q.at + new Vector3((goal.x - q.at.x) / left * 4, 9, (goal.z - q.at.z) / left * 4);
                // The closer it is, the sharper it turns, so that it never flies around its target in a circle
                if (left < 26) turn = Mathf.Lerp(16, 4.2f, left / 26);
                var want = (goal - q.at).normalized;
                float off = Mathf.Acos(Mathf.Clamp(Vector3.Dot(d, want), -1, 1)), k = Mathf.Min(1, turn * Tick / Mathf.Max(1e-4f, off));
                d = off < 0.002f || off > 3.1f ? want : (d * Mathf.Sin((1 - k) * off) + want * Mathf.Sin(k * off)).normalized;
            }
            q.v = d * Mathf.Min(58, q.v.magnitude + 40 * Tick);
        }

        /// The enemy vehicle closest to the way that a missile flies, or 0.
        int Ahead(Shell q, Vector3 d)
        {
            int best = 0;
            float gap = 0.35f;
            foreach (var c in cars)
            {
                if (!c.Alive || c.decoy > 0 || Crew(c) != 1 - fighters[q.by].squad) continue;
                var to = c.Mid - q.at;
                float off = Vector3.Angle(to, d) * Mathf.Deg2Rad;
                if (off > gap || to.magnitude > 90 || !valley.CanSee(q.at, c.Mid + new Vector3(0, 0.5f, 0))) continue;
                gap = off;
                best = c.id;
            }
            return best;
        }
    }

    // --- Bots ---

    public partial class Brain
    {
        /// The vehicle to get into, the one to shoot at, and the rack to fetch a launcher from.
        Car board, prey2;
        public bool Prey => prey2 != null;
        int rack = -1, seat;
        float boardT, waitT, carT, crewT, slipT, huntT, jamT, thinkT, wheel, pedal, spotT;
        /// The place at a point where a bot wants to stop with its vehicle, and which point that belongs to.
        int spot = -1, spotFor = -1;
        /// Straight on something is in the way.
        bool dodge;
        Vector2 carWas;

        void Unboard() { board = prey2 = null; rack = spot = spotFor = -1; dodge = false; thinkT = wheel = pedal = spotT = boardT = waitT = carT = crewT = slipT = huntT = jamT = 0; }

        /// Whether a weapon does anything to a vehicle.
        static bool Hurts(Gun g, Car c) => g.hunts || g.pen && c.make.pen > 0 || g.kind == Way.Lob && g.dmg > 50 || g.kind != Way.Lob && g.kind != Way.Melee && g.kind != Way.Honk && c.make.thin > 0.2f;

        /// The closest vehicle with enemies in it that can be seen.
        void SpotCar(Match m, Fighter f)
        {
            prey2 = null;
            if (m.cars.Count == 0 || f.blind > 0.3f) return;
            float near = f.hand.w.hunts || f.packs.Exists(p => p.w.hunts) ? 115 : f.car != null ? 95 : 60, best = float.PositiveInfinity;
            var eye = f.EyeAt + (f.car != null ? new Vector3(0, 1, 0) : Vector3.zero);
            foreach (var c in m.cars)
            {
                float d = Num.Long(c.at.x - f.x, c.at.z - f.z);
                // Helicopters go for the artillery first
                float like = f.car != null && f.car.make.flies && c.make.id == "battery" ? d * 0.4f : d;
                if (!c.Alive || d >= near || like >= best || m.Crew(c) != 1 - f.squad) continue;
                if (!m.valley.CanSee(eye, c.Mid + new Vector3(0, 0.6f, 0)) || m.Veiled(f, eye, c.Mid)) continue;
                best = like;
                prey2 = c;
            }
        }

        /// Takes the launcher out while there is a vehicle around, and puts it away again. True while somebody shoots at a vehicle.
        bool Hunts(Match m, Fighter f)
        {
            if (m.cars.Count == 0) return false;
            int k = f.packs.FindIndex(p => p.w.hunts && p.ammo + p.spare > 0);
            if (k < 0 && prey2 != null) k = f.packs.FindIndex(p => p.w.id == "spike" && p.ammo + p.spare > 0);
            huntT = prey2 != null ? 5 : huntT - Match.Tick;
            if (prey2 != null && k >= 0)
            {
                if (f.slot != k) f.keys |= (Keys)((k + 1) << Fighter.SlotBits);
                return f.slot == k;
            }
            // It stays out for a moment, in case the vehicle shows up again
            if ((f.hand.w.hunts || f.hand.w.id == "spike") && f.reload <= 0 && (huntT <= 0 || seen != null)) f.keys |= (Keys)(1 << Fighter.SlotBits);
            return prey2 != null && seen == null && Hurts(f.hand.w, prey2);
        }

        /// Walks to a vehicle with a free seat, or to a launcher when the other side has armour close by. True when that is where the way leads.
        bool Seek(Match m, Fighter f, float dt)
        {
            if (m.cars.Count == 0) return false;
            if (Sticks(m, f)) return true;
            boardT -= dt;
            if (board != null)
            {
                if (boardT <= 0 || !m.CanBoard(f, board) || Mathf.Abs(board.v) > 5 || Num.Long(board.at.x - f.x, board.at.z - f.z) > 50) { board = null; boardT = 1 + m.Rnd() * 2; }
                else if (board.Gap(f.x, f.z) < 1.4f) { f.keys |= Keys.Use; way = new Vector2(board.at.x, board.at.z); moving = true; fence = false; return true; }
                else if (m.valley.ClearWalk(f.x, f.z, board.at.x, board.at.z)) { way = new Vector2(board.at.x, board.at.z); moving = true; fence = false; return true; }
                else board = null;
            }
            if (rack >= 0)
            {
                if (m.OnRack(rack) <= 0 || f.packs.Exists(p => p.w.hunts)) rack = -1;
                else
                {
                    var p = m.valley.racks[rack];
                    if (Num.Long(p.x - f.x, p.y - f.z) < 1.6f) f.keys |= Keys.Use;
                    way = Num.Long(p.x - f.x, p.y - f.z) < 8 && m.valley.ClearWalk(f.x, f.z, p.x, p.y) ? p : m.paths[rack].Next(f.x, f.z);
                    moving = true;
                    fence = false;
                    return true;
                }
            }
            if (boardT > 0) return false;
            boardT = 1.5f + m.Rnd();
            if (Armour(m, f)) return Seek(m, f, 0);
            bool far = aim >= 0 && m.valley.Distance(aim, m.valley.CellAt(f.x, f.z)) > 22;
            Car best = null;
            float low = 40;
            foreach (var c in m.cars)
            {
                if (!m.CanBoard(f, c) || c.make.flies || Mathf.Abs(c.v) > 4 || c.hp < c.make.hp * 0.25f) continue;
                float d = Num.Long(c.at.x - f.x, c.at.z - f.z) + (c.make.guns[0] == null && c.make.guns[1] == null ? 8 : 0);
                if (d >= low || (!far && c.kind < 2)) continue;
                int coming = 0, seats = 0;
                for (int n = f.squad * Match.Squad; n < (f.squad + 1) * Match.Squad; n++) if (n != f.id && m.fighters[n].alive && !m.fighters[n].human && m.fighters[n].brain.board == c) coming++;
                foreach (int n in c.riders) if (n < 0) seats++;
                if (coming >= seats || !m.valley.ClearWalk(f.x, f.z, c.at.x, c.at.z)) continue;
                low = d;
                best = c;
            }
            if (best == null) return false;
            board = best;
            boardT = 12;
            return Seek(m, f, 0);
        }

        /// Finds a rack when it is this one's turn to deal with armour.
        bool Armour(Match m, Fighter f)
        {
            if (f.hand.w.kind == Way.Lob || f.packs.Exists(p => p.w.hunts || p.w.id == "spike" && p.ammo + p.spare > 0)) return false;
            bool near = false;
            foreach (var c in m.cars) if (c.Alive && m.Crew(c) == 1 - f.squad && Num.Long(c.at.x - f.x, c.at.z - f.z) < 120) near = true;
            if (!near) return false;
            int have = 0;
            for (int n = f.squad * Match.Squad; n < (f.squad + 1) * Match.Squad; n++)
                if (n != f.id && m.fighters[n].alive && (m.fighters[n].packs.Exists(p => p.w.hunts) || (!m.fighters[n].human && m.fighters[n].brain.rack >= 0))) have++;
            if (have > 1) return false;
            float low = 34;
            for (int k = 0; k < m.racks.Length; k++)
            {
                float d = m.paths[k].From(f.x, f.z);
                if (m.OnRack(k) > 0 && d < low) { low = d; rack = k; }
            }
            return rack >= 0;
        }

        /// Everything a bot does in a vehicle.
        void Travel(Match m, Fighter f, float dt)
        {
            var c = f.car;
            var v = m.valley;
            board = null;
            moving = false;
            if ((m.tick + f.id) % Look == 0) { LookAround(m, f, dt * Look); SpotCar(m, f); if (seen != null && !seen.alive) seen = null; }
            var gun = c.arms[f.seat];
            aimT -= dt;
            carT += dt;
            if (aim < 0 || aimT <= 0)
            {
                aimT = 7 + m.Rnd() * 6;
                for (int k = 0; k < m.flags.Count; k++) near[k] = (int)m.roads[k].From(f.x, f.z) + Parked(m, f, k) * 14 + (k == aim && jamT > 0 ? 80 : 0);
                aim = Plan(m, f);
            }
            int at = v.PointAt(c.at.x, c.at.z);
            var driver = m.Rider(c, 0);
            bool task = at >= 0 && (m.flags[at].owner != f.squad || m.flags[at].n[1 - f.squad] > 0);

            if (c.make.id == "tank" && f.seat == 0 && f.cool <= 0 && !f.pressed && (c.hunted > 0 || c.locked > 0.3f || c.hp < c.make.hp * 0.3f && c.hurt < 1) && m.Rnd() < 0.04f * (1 + m.level)) f.keys |= Keys.Skill;
            if (c.make.id == "battery") { Shell(m, f, c, dt); return; }
            if (gun != null) Point(m, f, c, gun, dt);
            else if (driver != f) { yaw = Num.Between(yaw, c.yaw, Mathf.Min(1, dt * 4)); f.yaw = f.aimYaw = yaw; f.aimPitch = f.pitch = 0; }

            if (c.make.flies) { Hover(m, f, c, gun, dt); return; }
            if (driver != f)
            {
                // Nobody drives any more: take over, or go on foot
                crewT = driver == null ? crewT + dt : 0;
                if (crewT > 1.2f + f.seat * 0.5f) { crewT = 0; if (Match.Free(c) == 0 && f.seat == c.riders.Length - 1 || c.riders.Length == 2) f.keys |= (Keys)(1 << Fighter.SlotBits); else f.keys |= Keys.Use; }
                // Whoever has no gun gets out where there is work to do
                if (gun == null && carT > 1 && Mathf.Abs(c.v) < 4 && (task || (at >= 0 && at == aim) || (driver != null && !driver.human && driver.brain.jamT > 0 && Mathf.Abs(c.v) < 1) || c.hp < c.make.hp * 0.25f)) f.keys |= Keys.Use;
                return;
            }

            bool armed = gun != null || (c.riders.Length > 1 && c.arms[1] != null && c.riders[1] >= 0), foe = armed && (seen != null || prey2 != null);
            float left = m.roads[aim].From(c.at.x, c.at.z);
            // A car without guns is only a way to get there
            if (left < 3.5f && !armed && task && Mathf.Abs(c.v) < 4) { f.keys |= Keys.Use; return; }
            if (c.make.hp < 500 && c.hp < c.make.hp * 0.2f && Mathf.Abs(c.v) < 6) { f.keys |= Keys.Use; return; }
            if (gun == null) { yaw = c.yaw; f.yaw = f.aimYaw = yaw; f.aimPitch = f.pitch = 0; }
            // Wait for whoever is on the way to it
            if (carT < 7 || waitT > 0)
            {
                waitT -= dt;
                bool more = false;
                for (int n = f.squad * Match.Squad; n < (f.squad + 1) * Match.Squad; n++)
                {
                    var o = m.fighters[n];
                    if (o.alive && o.car == null && Match.Free(c) >= 0 && (o.human ? c.Gap(o.x, o.z) < 7 && Mathf.Abs(c.v) < 7 : o.brain.board == c)) more = true;
                }
                if (more && carT < 9) { f.keys |= Keys.Jump; return; }
            }
            // Everybody stops at a place of their own around the point
            if (spotFor != aim || spotT <= 0) { spot = Berth(m, c); spotFor = aim; spotT = 2 + m.Rnd(); }
            spotT -= dt;
            var end = v.Center(spot);
            float last = Num.Long(end.x - c.at.x, end.y - c.at.z);
            if (last < 6 && !armed && task && Mathf.Abs(c.v) < 5) { f.keys |= Keys.Use; return; }
            if (last < (at == aim ? 3 : 1.6f) || (last < 7 && foe && task && at == aim))
            {
                f.keys |= Keys.Jump;
                spotT = 2;
                if (!task && !foe) aimT = Mathf.Min(aimT, 0.5f);
                return;
            }

            var to = last < 26 && Straight(m, c, end, last < 12) ? end : left < 4 ? end : m.roads[aim].Next(c.at.x, c.at.z);
            jamT -= dt;
            slipT += dt;
            if (slipT > 3)
            {
                slipT = 0;
                var here = new Vector2(c.at.x, c.at.z);
                // Somebody else stands in the way for good
                if ((here - carWas).magnitude < 1.5f) { spotT = 0; if (left < 14) { jamT = 10; aimT = 0; } }
                carWas = here;
            }
            // Slower near the end, and while there is something to shoot at
            float most = last < 7 ? 0.5f : last < 14 ? 0.75f : 1;
            if (foe && gun != null) most *= prey2 != null ? 0.6f : 0.75f;
            Steer(m, f, c, to, most, dt);
        }

        /// Where a vehicle stops at its point: close to it, on free ground, and away from where others stand or want to.
        int Berth(Match m, Car c)
        {
            var v = m.valley;
            var p = v.points[aim];
            int best = p.cell, mid = v.CellAt(p.x, p.z);
            float low = float.PositiveInfinity;
            for (int j = -11; j < 12; j++)
                for (int i = -11; i < 12; i++)
                {
                    int x = mid % v.w + i, y = mid / v.w + j, e = y * v.w + x;
                    if (x < 1 || y < 1 || x >= v.w - 1 || y >= v.h - 1 || m.lanes[e] == 0) continue;
                    var at = v.Center(e);
                    float cost = Num.Long(at.x - p.x, at.y - p.z) * 0.3f + Num.Long(at.x - c.at.x, at.y - c.at.z) * 0.45f + (v.PointAt(at.x, at.y) == aim ? 0 : 25) + (m.lanes[e] - 1);
                    if (cost >= low) continue;
                    foreach (var o in m.cars)
                    {
                        if (o == c || !o.Alive || o.make.flies) continue;
                        float room = c.make.along + o.make.along + 1.2f;
                        if (Num.Long(o.at.x - at.x, o.at.z - at.y) < room && Mathf.Abs(o.v) < 2) cost += 60;
                        var by = m.Rider(o, 0);
                        if (by is not { human: false } || by.brain.spot < 0 || by.brain.spotFor != aim || by.squad != m.Rider(c, 0)?.squad) continue;
                        var q = v.Center(by.brain.spot);
                        if (Num.Long(q.x - at.x, q.y - at.y) < room) cost += 60;
                    }
                    if (cost < low) { low = cost; best = e; }
                }
            return best;
        }

        /// Whether nothing solid lies between a vehicle and a place.
        static bool Straight(Match m, Car c, Vector2 to, bool rough)
        {
            float dx = to.x - c.at.x, dz = to.y - c.at.z;
            int n = Mathf.CeilToInt(Num.Long(dx, dz));
            for (int k = 1; k < n; k++) { int e = m.valley.CellAt(c.at.x + dx * k / n, c.at.z + dz * k / n); if (e < 0 || m.lanes[e] == 0 || (m.lanes[e] > 1 && !rough)) return false; }
            return true;
        }

        static readonly float[] Wheels = { 0, 0.3f, -0.3f, 0.65f, -0.65f, 1, -1 }, Pedals = { 1, 0.4f, -1 };

        /// Tries a few ways to turn the wheel in thought, and takes the one that leads on without running into anything.
        void Steer(Match m, Fighter f, Car c, Vector2 to, float most, float dt)
        {
            thinkT -= dt;
            if (thinkT <= 0)
            {
                thinkT = 0.12f;
                float best = float.NegativeInfinity, was = wheel, gas = pedal, far = Num.Long(to.x - c.at.x, to.y - c.at.z);
                foreach (float g in Pedals)
                    foreach (float w in Wheels)
                    {
                        if (g < 0 && Mathf.Abs(w) is > 0 and < 1) continue;
                        float score = Try(m, f, c, to, far, w, g) - Mathf.Abs(w - was) * 0.25f - (g < 0 != gas < 0 ? 0.8f : 0);
                        if (score > best) { best = score; wheel = w; pedal = g; }
                    }
                // Tracks turn on the spot
                if (c.make.tracks && Mathf.Abs(Num.Turn(c.yaw, YawTo(to.x - c.at.x, to.y - c.at.z))) > 1)
                    foreach (int w in Turns)
                    {
                        float score = Try(m, f, c, to, far, w, 0) - (w != was ? 0.25f : 0);
                        if (score > best) { best = score; wheel = w; pedal = 0; }
                    }
            }
            f.mx = wheel;
            f.mz = pedal > 0 ? Mathf.Min(pedal, most) : pedal;
            // Small corrections while nothing is in the way
            if (pedal > 0 && Mathf.Abs(wheel) < 0.5f && !dodge) f.mx = Mathf.Clamp(-Num.Turn(c.yaw, YawTo(to.x - c.at.x, to.y - c.at.z)) * 2.4f, -1, 1);
            foreach (var o in m.fighters)
            {
                // Brakes for people of its own side
                if (!o.alive || o.car != null || o.squad != f.squad) continue;
                var q = c.Local(o.x, o.z);
                if (Mathf.Abs(q.x) < c.make.wide + 0.5f && q.y > 0 && q.y < c.make.along + 2 + Mathf.Abs(c.v) * 0.5f) f.mz = Mathf.Min(f.mz, 0.25f);
            }
        }

        static readonly int[] Turns = { 1, -1 };

        /// How good it would be to drive like this for the next two seconds.
        float Try(Match m, Fighter f, Car c, Vector2 to, float far, float w, float g)
        {
            var k = c.make;
            const float dt = 0.3f;
            float x = c.at.x, z = c.at.z, yaw = c.yaw, v = c.v, turn = c.turn, near = far, cost = 0;
            for (int n = 1; n < 7; n++)
            {
                v = Mathf.MoveTowards(v, g * k.fast * (g < 0 ? 0.45f : 1), k.pull * dt);
                float grip = k.tracks ? v < -0.5f ? -1 : 1 : Mathf.Clamp(v / 4.5f, -1, 1);
                turn += (-w * k.turn * grip * (1 - 0.4f * Mathf.Abs(v) / k.fast) - turn) * 0.85f;
                yaw += turn * dt;
                x -= Mathf.Sin(yaw) * v * dt;
                z -= Mathf.Cos(yaw) * v * dt;
                near = Mathf.Min(near, Num.Long(to.x - x, to.y - z));
                int hit = m.Ahead(c, x, z, yaw, n * dt);
                if (n == 3 && w == 0 && g == 1) dodge = false;
                if (hit == 1) cost += k.tracks ? 0.1f : 0.5f;
                if (hit < 2) continue;
                // The sooner it hits, the worse
                cost += (7 - n) * (hit == 3 ? 2.8f : 2f) + Mathf.Abs(v) * 0.25f;
                if (w == 0 && g == 1) dodge = true;
                break;
            }
            float off = Mathf.Abs(Num.Turn(yaw, YawTo(to.x - x, to.y - z)));
            // Whoever meets somebody passes on the right
            return far - near - (far > 5 ? off * 1.6f : 0) - cost - (g < 0 ? 4 : 0) + (w > 0 ? 0.15f : 0);
        }

        /// How many other vehicles of its side stand at a point already or are on the way to it.
        static int Parked(Match m, Fighter f, int k)
        {
            int n = 0;
            foreach (var c in m.cars) if (c != f.car && c.Alive && !c.make.flies && m.Rider(c, 0) is Fighter by && by.squad == f.squad && (by.human ? m.roads[k].From(c.at.x, c.at.z) < 7 : by.brain.aim == k)) n++;
            return n;
        }

        /// Aims the gun of a vehicle and fires it.
        void Point(Match m, Fighter f, Car c, Arm arm, float dt)
        {
            var g = arm.w;
            var sk = Skills[m.level];
            bool big = prey2 != null && Hurts(g, prey2) && (g.pen || g.shell > 0 || seen == null);
            if (!big && seen == null)
            {
                seenT = Mathf.Max(0, seenT - dt);
                float back = alarmT > 0 ? YawTo(alarm.x - f.x, alarm.y - f.z) : c.yaw;
                alarmT -= dt;
                if (c.make.flies) return;
                yaw = Num.Between(yaw, back, Mathf.Min(1, dt * 2));
                f.yaw = f.aimYaw = yaw;
                f.pitch = f.aimPitch = 0;
                if (arm.ammo < arm.Mag * 0.4f) f.keys |= Keys.Reload;
                return;
            }
            seenT += dt;
            errT -= dt;
            if (errT <= 0)
            {
                errT = 0.3f + m.Rnd() * 0.3f;
                float e = sk[1] * (0.7f + 1 / (0.6f + seenT)) * (Mathf.Abs(c.v) > 3 ? 1.2f : 0.8f) * (big ? 0.5f : 1);
                ex = (m.Rnd() - 0.5f) * 2 * e;
                ey = (m.Rnd() - 0.5f) * e;
            }
            var from = c.Pivot(f.seat);
            var there = big ? prey2.Mid : new Vector3(seen.x, seen.y + (g.shell > 0 ? 0.3f : 1) - seen.Low * 0.6f, seen.z);
            var speed = big ? prey2.Speed : new Vector3(seen.vx, 0, seen.vz);
            float d = Num.Long(there.x - from.x, there.z - from.z), t = g.shell > 0 ? d / g.shell : 0;
            there += speed * t;
            f.aimYaw = YawTo(there.x - from.x, there.z - from.z) + ex;
            f.aimPitch = Mathf.Atan2(there.y - from.y + 2 * t * t, d) + ey;
            f.yaw = yaw = f.aimYaw;
            f.pitch = f.aimPitch;
            bool near = big || d < g.reach * 0.75f;
            if (seenT > sk[0] && near && Mathf.Abs(Num.Turn(c.aim[f.seat], f.aimYaw)) < 0.05f + 0.8f / Mathf.Max(3, d) && Mathf.Abs(c.tilt[f.seat] - f.aimPitch) < 0.12f && m.Rnd() < sk[3] + 0.15f) f.keys |= Keys.Fire;
        }
    }
}
