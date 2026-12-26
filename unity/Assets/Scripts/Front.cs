using System.Collections.Generic;
using UnityEngine;
using static Gunfire.Pack;

namespace Gunfire
{
    using Note = Dictionary<string, object>;

    /// A match on the server with everything that this game has: vehicles, drones, all classes and the open maps. The server follows the same
    /// rules, see Host.cs in unity/server, so the player's own vehicle, drone and parachute are worked out at once, like walking.
    public class Front : Link
    {
        /// Has to be the same as in Host.cs.
        public const int Version = 10;

        int salvo, flak;
        /// Where the own vehicle was drawn last. Repeating steps moves it on its own.
        Car drove;
        Vector3 droveAt;
        float droveYaw;

        public Front(Valley v, Rules r, Net n) : base(v, r, n) { }

        protected override void Ready()
        {
            racks = new float[valley.racks.Length];
            guess = new HashSet<int>();
            salvo = rules.guns.FindIndex(g => g.id == "salvo");
            flak = rules.guns.FindIndex(g => g.id == "flak");
        }

        protected override bool Exact => true;

        /// Whether the player drives, so that their vehicle moves at once.
        Car Wheel => fighters[you].car is Car c && c.riders[0] == you ? c : null;

        // --- What the player wants ---

        public override void Choose(Fighter f, int n, int a, bool other = false)
        {
            var c = rules.classes[n];
            if (hunt || c.price > f.points || c.gone || !Offered(c, f.squad, f)) return;
            f.nextKind = KindOf(n, other);
            f.nextArm = Mathf.Clamp(a, 0, c.arms.Length - 1);
            chose = Net.Now;
            net.Say("class", ("i", n), ("arm", f.nextArm), ("o", other));
        }

        public override Order Strike(Fighter f, Vector3 at, Car bird = null)
        {
            var can = Can(f, at, bird);
            if (can == Order.Go) net.Say("strike", ("x", at.x), ("z", at.z), ("bird", bird?.id ?? 0));
            return can;
        }

        public override bool Call(Fighter f, Vector3 at, bool crates)
        {
            if (!CanCall(f, at)) return false;
            net.Say("strike", ("x", at.x), ("z", at.z), ("bird", crates ? -2 : -1));
            return true;
        }

        // --- Updates from the server ---

        public override void Step()
        {
            foreach (var c in cars)
            {
                c.was = c.at;
                c.wasYaw = c.yaw;
                for (int k = 0; k < c.aim.Length; k++) { c.wasAim[k] = c.aim[k]; c.wasTilt[k] = c.tilt[k]; }
                c.hurt += Tick;
            }
            foreach (var d in drones) { d.was = d.at; d.wasYaw = d.yaw; }
            drove = Wheel;
            if (drove != null) (droveAt, droveYaw) = (drove.at, drove.yaw);
            base.Step();
            if (drove == null || drove != Wheel) return;
            bool far = (drove.at - droveAt).sqrMagnitude > 36;
            drove.was = far ? drove.at : droveAt;
            drove.wasYaw = far ? drove.yaw : droveYaw;
        }

        protected override void World(Note s)
        {
            base.World(s);
            if (s.TryGetValue("bm", out var told))
            {
                var q = L(told);
                (attack, sites[0], sites[1], stage, carrier, bomb, worker, toil) = (I(q[0]), I(q[1]), I(q[2]), (Stage)I(q[3]), I(q[4]), At(q, 5), I(q[8]), F(q[9]));
            }
            if (s.TryGetValue("bo", out told))
            {
                var q = L(told);
                (wave, rest, foes, lives, boss, camp) = (I(q[0]), F(q[1]), I(q[2]), I(q[3]), I(q[4]), I(q[5]));
            }
            var list = L(s["rk"]);
            // Rounds with a bomb have no racks
            if (racks.Length != list.Count) racks = new float[list.Count];
            for (int k = 0; k < racks.Length; k++) racks[k] = F(list[k]);
            var here = new HashSet<int>();
            foreach (var o in L(s["v"]))
            {
                var q = L(o);
                int id = I(q[0]);
                here.Add(id);
                var c = CarOf(id);
                if (c == null)
                {
                    c = Build(new Valley.Bay { kind = I(q[1]), side = I(q[2]), home = new Vector3(F(q[3]), F(q[5]), F(q[6])) });
                    c.id = id;
                    c.at = c.was = At(q, 3);
                    cars.Add(c);
                }
                float hp = F(q[9]);
                if (hp < c.hp - 0.5f) c.hurt = 0;
                c.hp = hp;
                c.own = I(q[10]);
                int bits = I(q[11]);
                c.brakes = (bits & 1) != 0;
                c.locked = (bits & 2) != 0 ? 0.3f : 0;
                c.hunted = (bits & 4) != 0 ? 0.3f : 0;
                c.decoy = F(q[12]);
                c.left = I(q[13]);
                int at = 17;
                for (int k = 0; k < c.riders.Length; k++)
                {
                    c.riders[k] = I(q[at++]);
                    bool gun = c.arms[k] != null;
                    if (gun)
                    {
                        int w = I(q[at++]);
                        if (c.arms[k].w.num != w && c.more != null && c.more.w.num == w) (c.arms[k], c.more) = (c.more, c.arms[k]);
                        c.arms[k].ammo = I(q[at++]);
                    }
                    if (gun || c.make.id == "battery") at += 2;
                }
            }
            cars.RemoveAll(c => !here.Contains(c.id));
            here.Clear();
            foreach (var f in fighters) f.flies = null;
            foreach (var o in L(s["d"]))
            {
                var q = L(o);
                int id = I(q[0]);
                here.Add(id);
                var d = drones.Find(k => k.id == id);
                if (d == null) drones.Add(d = new Drone { id = id, by = I(q[1]), at = At(q, 2), was = At(q, 2), yaw = F(q[5]), wasYaw = F(q[5]), ground = F(q[15]) > 0 });
                (d.hp, d.bombs, d.t, d.load, d.away) = (F(q[7]), I(q[8]), F(q[9]), F(q[10]), F(q[14]));
                fighters[d.by].flies = d;
            }
            drones.RemoveAll(d => !here.Contains(d.id));
            foreach (var f in fighters)
            {
                var q = Row(s, f.id);
                f.car = CarOf(I(q[15]));
                f.seat = I(q[16]);
                f.gone = (I(q[17]) & 32) != 0;
            }
        }

        protected override void Mine(Fighter f, Note m, List<object> row)
        {
            int bits = I(row[17]);
            f.lure = row.Count > 19 ? I(row[19]) : 0;
            f.chute = (bits & 1) != 0;
            f.hover = (bits & 2) != 0;
            f.lift = (I(row[8]) & (int)Is.Lifts) != 0;
            f.floats = m["fl"] is true;
            f.burn = F(m["burn"]);
            f.charges = I(m["ch"]);
            f.baseKind = rules.classes[I(m["base"])];
            var sight = L(m["lock"]);
            f.locks = I(sight[0]);
            f.lockT = F(sight[1]);
            if (m.TryGetValue("below", out var o)) { var q = L(o); f.below = new Vector2(F(q[0]), F(q[1])); }
            guess.Clear();
            if (f.car is Car c && m.TryGetValue("car", out o))
            {
                var q = D(o);
                if (c.riders[0] == you)
                {
                    var at = L(q["at"]);
                    (c.at, c.yaw, c.v, c.turn, c.fly) = (At(at, 0), F(at[3]), F(at[4]), F(at[5]), At(at, 6));
                }
                var aim = L(q["aim"]);
                (c.aim[f.seat], c.tilt[f.seat]) = (F(aim[0]), F(aim[1]));
                Arm Gun(string k, Arm old)
                {
                    if (!q.TryGetValue(k, out var g)) return old;
                    var p = L(g);
                    var a = ArmOf(I(p[0]), old);
                    (a.ammo, a.spare) = (I(p[1]), I(p[2]));
                    return a;
                }
                c.arms[f.seat] = Gun("gun", c.arms[f.seat]);
                if (f.seat == 0) c.more = Gun("more", c.more);
                if (q.TryGetValue("bird", out var bird)) c.bird = I(bird);
                if (c.arms[f.seat] != null) f.hand = c.arms[f.seat];
            }
            if (f.flies is Drone d && m.TryGetValue("bird", out o))
            {
                var q = L(o);
                (d.at, d.v, d.yaw, d.next) = (At(q, 0), At(q, 3), F(q[6]), F(q[7]));
            }
            if (!m.TryGetValue("seen", out o)) return;
            for (int n = 0; n < seenT.Length; n++) seenT[n] = -99;
            foreach (var one in L(o))
            {
                var q = L(one);
                seenAt[I(q[0])] = At(q, 1);
                seenT[I(q[0])] = time - F(q[4]);
            }
        }

        /// Vehicles and drones of everybody else.
        protected override void Rest(Note a, Note b, float k)
        {
            var mine = Wheel;
            foreach (var o in L(b["v"]))
            {
                var q = L(o);
                var c = CarOf(I(q[0]));
                if (c == null) continue;
                var p = Same(a, "v", q);
                float On(int n) => Mathf.Lerp(F(p[n]), F(q[n]), k);
                float Round(int n) => Num.Between(F(p[n]), F(q[n]), k);
                if (c != mine)
                {
                    var from = At(p, 3);
                    var to = At(q, 3);
                    // Back where it belongs, not on its way there
                    c.at = (to - from).sqrMagnitude > 25 ? to : Vector3.Lerp(from, to, k);
                    if ((c.at - c.was).sqrMagnitude > 25) c.was = c.at;
                    (c.yaw, c.v, c.turn) = (Round(6), On(7), On(8));
                    c.fly = Vector3.Lerp(At(p, 14), At(q, 14), k);
                }
                c.above = c.at.y - valley.FloorAt(c.at.x, c.at.z);
                int at = 17;
                for (int s = 0; s < c.riders.Length; s++)
                {
                    at++;
                    if (c.arms[s] != null) at += 2;
                    else if (c.make.id != "battery") continue;
                    if (fighters[you].car != c || fighters[you].seat != s || c.arms[s] == null) { c.aim[s] = Round(at); c.tilt[s] = On(at + 1); }
                    at += 2;
                }
            }
            foreach (var o in L(b["d"]))
            {
                var q = L(o);
                int id = I(q[0]);
                var d = drones.Find(n => n.id == id);
                if (d == null || d.by == you) continue;
                var p = Same(a, "d", q);
                d.at = Vector3.Lerp(At(p, 2), At(q, 2), k);
                d.yaw = Num.Between(F(p[5]), F(q[5]), k);
                d.pitch = Mathf.Lerp(F(p[6]), F(q[6]), k);
                d.v = At(q, 11);
            }
        }

        /// The same thing in another update, or as it is now when that did not have it.
        static List<object> Same(Note s, string list, List<object> now)
        {
            double id = (double)now[0];
            foreach (var o in L(s[list])) if ((double)L(o)[0] == id) return L(o);
            return now;
        }

        protected override void Flying(Shell s, List<object> q)
        {
            int bits = I(q[5]);
            s.contact = (bits & 1) != 0;
            s.drops = (bits & 2) != 0;
            s.seek = (bits & 4) != 0 ? 1 : 0;
            s.sticks = (bits & 8) != 0;
            s.by = I(q[6]);
            s.w = I(q[7]);
            if (q.Count < 13) return;
            (s.takes, s.k, s.to) = (F(q[8]), F(q[9]), At(q, 10));
        }

        protected override void Other(Fighter f, List<object> p, List<object> q, float k, float on, float gap)
        {
            base.Other(f, p, q, k, on, gap);
            int bits = I(q[17]);
            f.kind = KindOf(I(q[14]), (bits & 16) != 0);
            f.chute = (bits & 1) != 0;
            f.hover = (bits & 2) != 0;
            f.burn = (bits & 4) != 0 ? 1 : 0;
            f.arming = (bits & 64) != 0;
            f.nade = bits >> 7 & 3;
            f.act = (bits & 8) != 0 ? 1 : 0;
            f.points = I(q[18]);
            // The way a thing is turned comes instead of where somebody looks
            f.lure = q.Count > 19 ? I(q[19]) : 0;
            f.veer = f.yaw;
            if (f.alive && f.car != null) Seat(f);
        }

        /// Numbers in the order of `Host.Told`.
        protected override void Heard(object said)
        {
            var q = L(said);
            float N(int k) => k < q.Count ? F(q[k]) : 0;
            Vector3 V(int k) => new(N(k), N(k + 1), N(k + 2));
            int bits = (int)N(5);
            var e = new Happening { what = (What)(int)N(0), by = (int)N(1), to = (int)N(2), n = (int)N(3), w = (int)N(4), head = (bits & 1) != 0, lucky = (bits & 2) != 0, guard = (bits & 4) != 0, late = (bits & 8) != 0, d = N(6), soak = N(7), a = V(8), b = V(11), normal = V(14) };
            if (q.Count >= 17) e.who = q.GetRange(17, q.Count - 17).ConvertAll(I).ToArray();
            bool mine = e.by == you;
            switch (e.what)
            {
                // The own shot was already seen and heard: only the bullets are new. Rockets of the artillery start later than the order
                case What.Shot: e.late = mine && e.w != salvo && e.w != flak; break;
                case What.Bonk or What.Honk or What.Jump or What.Slide: if (mine) return; break;
                case What.Toss: if (mine && e.w is not (ByDrone or BySticky)) return; break;
                case What.Skill: if (mine && rules.skills[e.n].dash) return; break;
                case What.Bump: if (Wheel?.id == e.to) return; break;
                case What.Spawn: if (mine) { sent.Clear(); fighters[you].yaw = F(Row(now, you)[4]); } break;
                case What.Break: if (valley.props[e.n].block) valley.Break(e.n, true); break;
                case What.Done: winner = e.by; break;
            }
            events.Add(e);
        }

        // --- The player ---

        /// The same as `Apply` in the match, but only what moves.
        protected override void Repeat(Fighter f, Wish c)
        {
            int before = events.Count;
            Advance(f, c);
            // Whatever it ran into was heard the first time
            events.RemoveRange(before, events.Count - before);
        }

        /// False when the hands have nothing to fire with.
        bool Advance(Fighter f, Wish c)
        {
            (f.aimYaw, f.aimPitch) = (c.ay, c.ap);
            if (f.car == null && !f.chute && f.flies == null)
            {
                Walk(f, c);
                Avoid(f);
                return true;
            }
            (f.mx, f.mz, f.yaw, f.pitch, f.keys) = (c.mx, c.mz, c.yaw, c.pitch, c.keys);
            if (f.car is Car car)
            {
                if (phase != Phase.Live) { Seat(f); return false; }
                bool gun = Swivel(f);
                if (f.seat == 0 && car.Alive) Go(car);
                Seat(f);
                return gun;
            }
            if (f.chute) { Glide(f); return false; }
            var d = f.flies;
            f.keys = Keys.None;
            f.mx = f.mz = 0;
            f.Move(valley, 1, phase != Phase.Live, Tick);
            f.keys = c.keys;
            d.yaw = f.aimYaw;
            d.pitch = f.aimPitch;
            d.Go(valley, f, c.mx, c.mz, (f.Has(Keys.Jump) ? 1 : 0) - (f.Has(Keys.Slide | Keys.Crouch) ? 1 : 0), Tick);
            return false;
        }

        protected override bool Arms => true;
        protected override bool Go(Fighter f, Wish c) => Advance(f, c);
    }
}
