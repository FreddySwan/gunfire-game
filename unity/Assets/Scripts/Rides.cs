using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// Classes that start in a vehicle of their own: tanks, helicopters and artillery. Only open maps have them.
    public partial class Match
    {
        /// The artillery hits what the team knows: this close to somebody who was seen no longer ago than so many seconds, and not too close to itself.
        public const float Known = 6, Around = 12, Least = 40, SkyFar = 190, Salvo = 26, Flak = 14;
        public const int Rockets = 12, Missiles = 3;
        /// How high helicopters get, and how fast they sink without anybody in them.
        const float Ceiling = 34;

        /// Where everybody was seen last by the other side, and when.
        public readonly Vector3[] seenAt = new Vector3[Squad * 2];
        public readonly float[] seenT = new float[Squad * 2];
        int salvoGun = -1, flakGun;

        /// Whether the map has vehicles that belong to a class, and the side has none too many of this one.
        public bool Offered(Kind k, int squad, Fighter who = null) => test || (k.chief ? !Led(squad, who) : k.ride == null || !Bombs && System.Array.Exists(valley.cars, q => Make.All[q.kind].id == k.ride) && Out(k.ride, squad) < Make.Of(k.ride).most);

        /// How many of them a side has right now.
        public int Out(string ride, int squad)
        {
            int n = 0;
            foreach (var c in cars) if (c.make.id == ride && c.Alive && c.own >= 0 && fighters[c.own].squad == squad) n++;
            return n;
        }

        public bool Spotted(Fighter f) => f.alive && time - seenT[f.id] < Known;

        /// Everybody of a side looks out for the others, one after the other.
        void Scout()
        {
            int turn = tick % Squad;
            for (int side = 0; side < 2; side++)
            {
                var eye = fighters[side * Squad + turn];
                for (int n = (1 - side) * Squad; n < (2 - side) * Squad; n++)
                {
                    var o = fighters[n];
                    if (!o.alive) continue;
                    if (o.marked > 0 || reveal[side] > 0) { Seen(o); continue; }
                    if (!eye.alive || eye.flies != null || time - seenT[n] < 0.5f || o.Unseen(eye.x, eye.z)) continue;
                    float dx = o.x - eye.x, dz = o.z - eye.z, far = Num.Long(dx, dz), most = o.car is Car car ? car.Up ? 190 : 110 : eye.car != null && eye.car.Up ? 95 : 65;
                    if (far > most || (far > 15 && Vector3.Dot(Dir(eye.yaw, 0), new Vector3(dx, 0, dz)) < far * 0.2f)) continue;
                    var from = eye.car != null ? eye.car.at + new Vector3(0, eye.car.make.tall + 0.2f, 0) : eye.EyeAt;
                    var to = o.car != null ? o.car.Mid + new Vector3(0, 0.6f, 0) : new Vector3(o.x, o.y + 1.2f, o.z);
                    if (valley.CanSee(from, to) && !Veiled(eye, from, to)) Seen(o);
                }
            }
        }

        void Seen(Fighter o) { seenT[o.id] = time; seenAt[o.id] = o.car != null ? o.car.at : o.Place; }

        // --- Coming and going ---

        /// Puts somebody into the vehicle of their class, next to where it belongs.
        void Mount(Fighter f, Make m)
        {
            Valley.Bay bay = null;
            foreach (var q in valley.cars) if (Make.All[q.kind] == m && q.side == f.squad) bay = q;
            if (put is Vector3 there) bay = new Valley.Bay { kind = System.Array.IndexOf(Make.All, m), side = f.squad, home = there };
            else if (bay == null && test) { var s = valley.spawns[f.squad][0]; bay = new Valley.Bay { kind = System.Array.IndexOf(Make.All, m), side = f.squad, home = s }; }
            if (bay == null) return;
            var c = Build(bay);
            c.own = f.id;
            c.put = test;
            Settle(c);
            cars.Add(c);
            Sit(f, c, 0);
            f.yaw = f.aimYaw = f.wasYaw = c.yaw;
            f.was = f.Place;
            f.cool = 0;
        }

        /// Finds room for a new vehicle around the place where it belongs.
        void Settle(Car c)
        {
            var m = c.make;
            for (int n = 0; n < 40; n++)
            {
                // Round and round, a little further out each time
                float a = n * 2.4f, r = n == 0 ? 0 : 3.5f + n * 0.7f, x = c.home.x + Mathf.Cos(a) * r, z = c.home.y + Mathf.Sin(a) * r;
                bool ok = Fits(c, x, z, c.yaw) && work.Count == 0;
                foreach (var o in cars) if (Num.Long(o.at.x - x, o.at.z - z) < o.make.along + m.along + (m.flies && o.make.flies ? 5 : 0)) ok = false;
                if (!ok) continue;
                c.at = new Vector3(x, valley.FloorAt(x, z), z);
                break;
            }
            if (m.flies) c.at.y += c.above = 12;
            c.was = c.at;
        }

        /// Puts a vehicle of a class on the map without anybody in it, for pictures and tests.
        public Car Place(int kind, int squad)
        {
            var bay = System.Array.Find(valley.cars, q => q.kind == kind && q.side == squad);
            if (bay == null) return null;
            cars.Add(Build(bay));
            return cars[^1];
        }

        void Unmount(Fighter f)
        {
            var c = f.car;
            c.riders[f.seat] = -1;
            f.car = null;
            if (c.own != f.id) return;
            f.points += f.kind.price;
            cars.Remove(c);
        }

        /// Whoever leaves the vehicle of their class goes on as the class they had before.
        void Plain(Fighter f, Car c)
        {
            c.own = -1;
            var k = f.baseKind;
            f.kind = k;
            f.arm = f.baseArm;
            f.hp = k.hp;
            f.armor = Mathf.Max(k.armor, 50);
            for (int n = 0; n < 4; n++) f.nades[n] = k.nades[n];
            f.cool = f.act = 0;
            ArmWith(f, k.arms[Mathf.Min(f.arm, k.arms.Length - 1)], false);
        }

        /// Whatever belonged to a class and has been left or lost does not come back.
        bool Gone(Car c) => c.put ? !c.Alive && c.dead <= 0 : c.make.bought && (c.Alive ? c.own < 0 && c.Empty && c.idle > (c.make.solo ? 12 : 30) : c.dead <= 0);

        /// Jumps out of a helicopter with a parachute.
        void Bail(Fighter f, Car c)
        {
            f.x = c.at.x;
            f.z = c.at.z;
            f.y = c.at.y - 0.5f;
            f.vx = f.vy = f.vz = 0;
            f.ground = false;
            f.chute = true;
            f.safe = Mathf.Max(f.safe, 1);
            // The machine goes down ahead, and whoever left it comes down behind
            var on = Dir(c.yaw, 0);
            on.y = 0;
            float rush = c.fly.x * on.x + c.fly.z * on.z;
            if (rush < 13) c.fly += on * (13 - rush);
            f.below = new Vector2(f.x, f.z);
            for (int n = 0; n < 160; n++)
            {
                float a = n * 2.4f, r = Mathf.Sqrt(n) * 1.4f, x = f.x - on.x * 7 + Mathf.Cos(a) * r, z = f.z - on.z * 7 + Mathf.Sin(a) * r;
                if (!valley.Free(x, z, 0.9f)) continue;
                f.below = new Vector2(x, z);
                break;
            }
            f.was = f.Place;
        }

        /// Sinks towards the free place below. The wishes of the player move that place as long as it stays free.
        protected void Glide(Fighter f)
        {
            f.yaw = f.aimYaw;
            f.pitch = f.aimPitch;
            float s = Mathf.Sin(f.yaw), k = Mathf.Cos(f.yaw), wx = (f.mx * k - f.mz * s) * 5 * Tick, wz = (-f.mx * s - f.mz * k) * 5 * Tick;
            if (valley.Free(f.below.x + wx, f.below.y + wz, 0.9f)) f.below += new Vector2(wx, wz);
            float high = f.y - valley.FloorAt(f.x, f.z), left = Mathf.Max(0.2f, high / 6.5f);
            f.vx = Mathf.Clamp((f.below.x - f.x) / left, -9, 9);
            f.vz = Mathf.Clamp((f.below.y - f.z) / left, -9, 9);
            f.vy = -6.5f;
            f.x += f.vx * Tick;
            f.z += f.vz * Tick;
            f.y += f.vy * Tick;
            f.ground = false;
            if (high > 0.25f) return;
            f.x = f.below.x;
            f.z = f.below.y;
            f.y = valley.FloorAt(f.x, f.z);
            f.vx = f.vy = f.vz = 0;
            f.ground = true;
            f.chute = false;
        }

        // --- Helicopters ---

        /// The highest thing below the hull of something that flies.
        float Under(Car c, float x, float z)
        {
            float s = Mathf.Sin(c.yaw), k = Mathf.Cos(c.yaw), top = 0;
            foreach (var p in c.make.Rim) top = Mathf.Max(top, valley.TopAt(x + p.x * k - p.y * s, z - p.x * s - p.y * k));
            return top;
        }

        void Soar(Car c)
        {
            var m = c.make;
            var f = Rider(c, 0);
            c.was = c.at;
            c.wasYaw = c.yaw;
            c.wasAim[0] = c.aim[0];
            c.wasTilt[0] = c.tilt[0];
            if (f == null) { if (c.at.y > valley.FloorAt(c.at.x, c.at.z) + 0.05f) { c.hp = 0; c.dead = 14; Say(What.Wreck, -1, c.id, c.kind); events[^1] = At(events[^1], c.at); } return; }
            // The nose follows the eyes, and wishes are those of a walker
            float most = m.turn * Tick, off = Num.Turn(c.yaw, f.aimYaw), was = c.yaw;
            c.yaw += Mathf.Clamp(off * Mathf.Min(1, Tick * 5), -most, most);
            c.turn = (c.yaw - was) / Tick;
            float s = Mathf.Sin(c.yaw), k = Mathf.Cos(c.yaw), n = Mathf.Max(1, Num.Long(f.mx, f.mz)), mx = f.mx / n * 0.7f, mz = f.mz / n * (f.mz < 0 ? 0.6f : 1);
            float up = (f.Has(Keys.Jump) ? 1 : 0) - (f.Has(Keys.Slide | Keys.Crouch) ? 1 : 0);
            var want = new Vector3((mx * k - mz * s) * m.fast, up * 7.5f, (-mx * s - mz * k) * m.fast);
            c.fly += (want - c.fly) * Mathf.Min(1, Tick * 1.5f);
            float floor = Under(c, c.at.x, c.at.z);
            // On the ground it only goes up again
            if (c.at.y <= floor + 0.02f && up <= 0) { c.fly = new Vector3(0, Mathf.Max(0, c.fly.y), 0); c.at.y = floor; }
            float nx = c.at.x + c.fly.x * Tick, nz = c.at.z + c.fly.z * Tick;
            if (Under(c, nx, c.at.z) < c.at.y + 0.3f || c.fly.x == 0) c.at.x = nx; else Scrape(c, ref c.fly.x);
            if (Under(c, c.at.x, nz) < c.at.y + 0.3f || c.fly.z == 0) c.at.z = nz; else Scrape(c, ref c.fly.z);
            floor = Under(c, c.at.x, c.at.z);
            c.at.y += c.fly.y * Tick;
            float high = valley.FloorAt(c.at.x, c.at.z) + Ceiling;
            if (c.at.y < floor) { c.at.y = Mathf.Min(floor, c.at.y + 9 * Tick); if (c.at.y >= floor - 0.01f) c.fly.y = Mathf.Max(0, c.fly.y); }
            else if (c.at.y > high) { c.at.y = high; c.fly.y = Mathf.Min(0, c.fly.y); }
            // The map ends at the bank around it
            c.at.x = Mathf.Clamp(c.at.x, 5, valley.w * Valley.Cell - 5);
            c.at.z = Mathf.Clamp(c.at.z, 5, valley.h * Valley.Cell - 5);
            c.above = c.at.y - valley.FloorAt(c.at.x, c.at.z);
            // Two of them keep apart
            foreach (var o in cars)
            {
                if (o == c || !o.make.flies || !o.Alive) continue;
                var d = c.at - o.at;
                if (d.magnitude < 8) c.fly += d.normalized * 12 * Tick;
            }
            c.v = -c.fly.x * s - c.fly.z * k;
        }

        static Happening At(Happening e, Vector3 a) { e.a = a; return e; }

        void Scrape(Car c, ref float speed)
        {
            float v = Mathf.Abs(speed);
            speed *= -0.25f;
            if (v < 5) return;
            events.Add(new Happening { what = What.Bump, to = c.id, d = v, a = c.Point(0, 1.5f, 3) });
            if (guess != null) return;
            c.hp = Mathf.Max(1, c.hp - v * 2);
            c.hurt = 0;
        }

        /// A lost one spins down to the ground.
        void Fall(Car c)
        {
            c.was = c.at;
            c.wasYaw = c.yaw;
            float floor = valley.TopAt(c.at.x, c.at.z);
            if (c.at.y <= floor + 0.01f) { c.fly = Vector3.zero; c.turn = 0; return; }
            c.fly = new Vector3(c.fly.x * 0.985f, c.fly.y - 14 * Tick, c.fly.z * 0.985f);
            c.yaw += 4.2f * Tick;
            float x = c.at.x + c.fly.x * Tick, z = c.at.z + c.fly.z * Tick;
            if (valley.TopAt(x, z) < c.at.y) { c.at.x = x; c.at.z = z; }
            c.at.y += c.fly.y * Tick;
            if (c.at.y > floor) return;
            c.at.y = floor;
            events.Add(new Happening { what = What.Boom, a = c.at + Vector3.up, d = 5 });
        }

        // --- Skills ---

        void Trick(Fighter f, Car c)
        {
            var s = f.kind.skill;
            if (s.id is not ("flares" or "screen")) return;
            f.cool = s.cool;
            f.act = s.time;
            Say(What.Skill, f.id, 0, s.num);
            if (s.id == "flares") { c.decoy = s.time; c.locked = 0; return; }
            c.decoy = 3;
            for (int k = -2; k < 3; k++)
            {
                var d = Dir(c.yaw + k * 0.55f, 0);
                var at = new Vector3(c.at.x + d.x * 7, 0, c.at.z + d.z * 7);
                AddZone(Stuff.Flour, f.id, new Vector3(at.x, valley.FloorAt(at.x, at.z) + 1.4f, at.z), 4, 9);
            }
        }

        // --- Artillery ---

        public enum Order { Go, Load, Still, Close, Unknown, Far }

        /// What stands in the way of a strike at a place, or on a helicopter.
        public Order Can(Fighter f, Vector3 at, Car bird = null)
        {
            if (f.car == null || f.car.make.id != "battery" || f.car.left > 0 || f.cool > 0 || phase != Phase.Live) return Order.Load;
            if (Mathf.Abs(f.car.v) > 0.6f) return Order.Still;
            float far = Num.Long(at.x - f.x, at.z - f.z);
            if (bird != null) return !bird.Alive || !KnownCar(bird, f.squad) ? Order.Unknown : far > SkyFar ? Order.Far : Order.Go;
            if (far < Least) return Order.Close;
            for (int n = (1 - f.squad) * Squad; n < (2 - f.squad) * Squad; n++)
                if (Spotted(fighters[n]) && !(fighters[n].car?.Up ?? false) && Num.Long(seenAt[n].x - at.x, seenAt[n].z - at.z) < Around) return Order.Go;
            return Order.Unknown;
        }

        public bool KnownCar(Car c, int squad) { foreach (int n in c.riders) if (n >= 0 && fighters[n].squad != squad && Spotted(fighters[n])) return true; return false; }

        /// Fires at a place, or at a helicopter.
        public virtual Order Strike(Fighter f, Vector3 at, Car bird = null)
        {
            var can = Can(f, at, bird);
            if (can != Order.Go) return can;
            var c = f.car;
            c.target = new Vector3(at.x, valley.FloorAt(at.x, at.z), at.z);
            c.bird = bird?.id ?? 0;
            c.left = bird != null ? Missiles : Rockets;
            c.next = 0.7f;
            f.cool = bird != null ? Flak : Salvo;
            f.act = 0;
            Say(What.Skill, f.id, 0, f.kind.skill.num);
            return can;
        }

        /// Raises the boxes while it stands, turns them, and fires one rocket after the other.
        void Battery(Car c)
        {
            if (salvoGun < 0) { salvoGun = rules.guns.FindIndex(g => g.id == "salvo"); flakGun = rules.guns.FindIndex(g => g.id == "flak"); }
            var f = Rider(c, 0);
            float most = c.make.swing[0] * Tick * (c.left > 0 ? 2.2f : 1);
            bool up = f != null && Mathf.Abs(c.v) < 0.3f;
            float want = c.left > 0 ? Mathf.Atan2(-(c.target.x - c.at.x), -(c.target.z - c.at.z)) : c.yaw;
            c.aim[0] += Mathf.Clamp(Num.Turn(c.aim[0], want), -most, most);
            c.tilt[0] = Mathf.MoveTowards(c.tilt[0], up ? 0.95f : 0, most * 0.6f);
            if (c.left <= 0) return;
            if (f == null) { c.left = 0; return; }
            c.next -= Tick;
            if (c.next > 0 || c.tilt[0] < 0.8f || Mathf.Abs(Num.Turn(c.aim[0], want)) > 0.15f) return;
            c.left--;
            var from = c.Muzzle(0);
            if (c.bird > 0)
            {
                c.next = 0.45f;
                var g = rules.guns[flakGun];
                shells.Add(new Shell { id = ++next, by = f.id, at = from, was = from, v = Dir(c.aim[0], c.tilt[0]) * g.shell, fuse = 7, dmg = g.dmg, blast = g.blast, contact = true, w = g.num, hard = 130, fall = 0, seek = c.bird });
                Say(What.Shot, f.id, 0, 0, g.num);
                return;
            }
            c.next = 0.24f;
            {
                // The first ones come down around the edge, the last ones in the middle
                var g = rules.guns[salvoGun];
                float a = Rnd() * Num.Tau, r = Mathf.Sqrt(Rnd()) * 9, x = c.target.x + Mathf.Cos(a) * r, z = c.target.z + Mathf.Sin(a) * r;
                float top = valley.TopAt(x, z), far = Num.Long(x - from.x, z - from.z);
                shells.Add(new Shell { id = ++next, by = f.id, at = from, was = from, from = from, to = new Vector3(x, top > 50 ? 0 : top, z), takes = 2.4f + far / 110, dmg = g.dmg, blast = g.blast, heavy = 105, contact = true, w = g.num });
                Say(What.Shot, f.id, 0, 0, g.num);
            }
        }

        /// How high the arc of a rocket is.
        static float Crown(Shell q) => 24 + Num.Long(q.to.x - q.from.x, q.to.z - q.from.z) * 0.3f;

        /// One step along the arc. True when it is down.
        bool Arc(Shell q)
        {
            q.k += Tick / q.takes;
            float k = Mathf.Min(1, q.k);
            q.at = Vector3.Lerp(q.from, q.to, k) + new Vector3(0, Crown(q) * 4 * k * (1 - k), 0);
            q.v = (q.at - q.was) / Tick;
            return k >= 1;
        }

        void Land(Shell q)
        {
            var by = fighters[q.by];
            var at = q.at + new Vector3(0, 0.2f, 0);
            Explode(at, q.blast, q.dmg, by, q.w);
            foreach (var c in cars)
            {
                if (!c.Alive || c.make.flies && c.Up) continue;
                float d = c.Gap(at.x, at.z);
                if (d < 3.6f) Wound(c, q.heavy * (1 - d / 5) * (c.make.hp > 500 ? 1 : 0.8f), by, at, q.w);
            }
        }

        /// Seconds until a rocket of the other side comes down close to somebody, or a large number.
        public float Incoming(Fighter f)
        {
            float first = 99;
            foreach (var q in shells) if (q.takes > 0 && fighters[q.by].squad != f.squad && Num.Long(q.to.x - f.x, q.to.z - f.z) < 13) first = Mathf.Min(first, (1 - q.k) * q.takes);
            return first;
        }
    }

    // --- Bots ---

    public partial class Brain
    {
        float flyT, side1 = 1, orderT, moveT;

        /// A class with a vehicle that would help right now, or null.
        static Kind Called(Match m, Fighter f)
        {
            Kind best = null;
            float most = 0;
            foreach (var c in m.rules.classes)
            {
                if (c.ride == null || c.price > f.points || !m.Offered(c, f.squad)) continue;
                // Each of them is the answer to another one
                float want = 1 + (c.ride == "battery" ? m.Out("heli", 1 - f.squad) * 2 + m.Out("tank", 1 - f.squad) : c.ride == "heli" ? m.Out("battery", 1 - f.squad) * 2 + m.Out("tank", 1 - f.squad) * 0.7f : m.Out("tank", 1 - f.squad) * 0.6f);
                want *= 0.5f + m.Rnd();
                if (want > most) { most = want; best = c; }
            }
            return best;
        }

        /// Flies a helicopter: to where the fight is, then in a wide curve around whatever it shoots at.
        void Hover(Match m, Fighter f, Car c, Arm gun, float dt)
        {
            flyT -= dt;
            if (flyT <= 0) { flyT = 3 + m.Rnd() * 4; side1 = Side(m); }
            bool weak = c.hp < c.make.hp * 0.35f, foe = seen != null || prey2 != null;
            if ((c.hunted > 0 || c.locked > 0.1f) && f.cool <= 0 && !f.pressed && m.Rnd() < (m.level > 1 ? 0.2f : m.level > 0 ? 0.07f : 0.03f)) f.keys |= Keys.Skill;
            var home = m.valley.spawns[f.squad][0];
            var p = m.valley.points[aim];
            Vector2 to = weak ? new Vector2(home.x, home.y) : prey2 != null ? new Vector2(prey2.at.x, prey2.at.z) : seen != null ? new Vector2(seen.x, seen.z) : new Vector2(p.x, p.z);
            float dx = to.x - c.at.x, dz = to.y - c.at.z, far = Num.Long(dx, dz), want = YawTo(dx, dz);
            if (!foe) { f.aimYaw = f.yaw = yaw = far > 14 ? want : c.yaw + 0.5f; f.aimPitch = f.pitch = -0.15f; if (gun.ammo < gun.Mag * 0.5f) f.keys |= Keys.Reload; }
            else
            {
                // Rockets are for vehicles, the gun for everybody else
                bool pods = gun.w.shell > 0, should = prey2 != null && far < 85 || seen == null;
                if (pods != should && c.more.ammo + c.more.spare > 0 && f.reload <= 0 && flyT > 2.5f) { f.keys |= (Keys)(1 << Fighter.SlotBits); flyT = 2.4f; }
            }
            float a = Num.Turn(c.yaw, want), go = weak ? far > 6 ? 1 : 0 : foe ? far > 52 ? 0.9f : far < 30 ? -0.8f : 0.15f : far > 16 ? 1 : 0.2f, wide = foe && !weak ? 0.75f * side1 : 0;
            f.mz = Mathf.Cos(a) * go;
            f.mx = -Mathf.Sin(a) * go + wide;
            float high = c.at.y - m.valley.FloorAt(c.at.x, c.at.z), like = weak ? 22 : foe ? 15 : 18;
            if (high < like - 1.5f || Num.Long(c.fly.x, c.fly.z) < 1.5f && Mathf.Abs(go) > 0.5f) f.keys |= Keys.Jump;
            else if (high > like + 2) f.keys |= Keys.Slide;
        }

        /// Chooses what the artillery fires at. It drives away when somebody has found it.
        void Shell(Match m, Fighter f, Car c, float dt)
        {
            orderT -= dt;
            moveT -= dt;
            f.yaw = f.aimYaw = yaw = c.yaw;
            f.aimPitch = f.pitch = 0;
            if (c.hurt < 1 && moveT < -6) moveT = 5;
            var home = m.valley.spawns[f.squad][0];
            if (moveT > 0 && c.left <= 0)
            {
                int near = 0;
                for (int k = 0; k < m.flags.Count; k++) if (m.roads[k].From(home.x, home.y) < m.roads[near].From(home.x, home.y)) near = k;
                if (m.roads[near].From(c.at.x, c.at.z) > 14)
                {
                    var to = m.roads[near].Next(c.at.x, c.at.z);
                    Steer(m, f, c, to, 0.9f, dt);
                    return;
                }
            }
            f.keys |= Keys.Jump;
            if (f.cool > 0 || c.left > 0 || orderT > 0) return;
            orderT = 1.2f + m.Rnd() * (3 - m.level);
            foreach (var o in m.cars)
                if (o.make.flies && o.Up && o.Alive && m.Crew(o) == 1 - f.squad && m.Strike(f, o.at, o) == Match.Order.Go) return;
            float best = 1.9f;
            var at = Vector3.zero;
            for (int n = (1 - f.squad) * Match.Squad; n < (2 - f.squad) * Match.Squad; n++)
            {
                if (!m.Spotted(m.fighters[n]) || m.Can(f, m.seenAt[n]) != Match.Order.Go) continue;
                float sum = 0;
                for (int k = (1 - f.squad) * Match.Squad; k < (2 - f.squad) * Match.Squad; k++)
                {
                    var o = m.fighters[k];
                    if (!m.Spotted(o) || Num.Long(m.seenAt[k].x - m.seenAt[n].x, m.seenAt[k].z - m.seenAt[n].z) > 10) continue;
                    // Whoever drives fast is somewhere else by then
                    sum += o.car == null ? 1 : Mathf.Abs(o.car.v) > 6 ? 0.4f : o.car.make.hp > 500 ? 3 : 2;
                }
                if (sum > best) { best = sum; at = m.seenAt[n]; }
            }
            if (at != Vector3.zero) m.Strike(f, at);
        }
    }
}
