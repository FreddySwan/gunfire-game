using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// A quadcopter that somebody steers while they stand still, or a small tracked vehicle with a machine gun that heals whoever is around it.
    public class Drone
    {
        /// How far it gets from its pilot, how far it sees enemies, and what it withstands.
        public const float Reach = 60, Sight = 28, Full = 40, Size = 0.42f, Reload = 6;
        /// The picture gets worse from this part of the way on. Beyond the end the connection holds on for a few seconds.
        public const float Fades = 0.68f, Grace = 6;
        public const int Bombs = 3;
        const float Fast = 11, Climb = 5.5f, High = 15;
        /// The one on the ground: what it withstands, how high its middle and its gun are, rounds in the box, seconds to change it, and how far it heals.
        public const float Tough = 140, Rise = 0.36f, Barrel = 0.3f, Change = 2.6f, Aura = 5, Range = 48, Force = 11;
        public const int Box = 60;
        const float Roll = 6.2f;

        public int id, by;
        /// Runs on tracks. Its rounds are counted like bombs.
        public bool ground;
        public Vector3 at, was, v;
        /// `t` is what is left of the battery, `next` the seconds until the next bomb can fall, `load` until another one is on board.
        public float yaw, pitch, wasYaw, hp = Full, t, next = 0.5f, load = Reload;
        /// Seconds until the connection is lost. Runs only outside of the reach.
        public float away = Grace;
        /// Health that it has given to others since its pilot last got points for it.
        public float given;
        public int bombs = Bombs;

        public float Most => ground ? Tough : Full;
        public Vector3 Muzzle => at + new Vector3(0, Barrel, 0);

        public float Far(Vector3 home) => Num.Long(at.x - home.x, at.z - home.z);

        /// From 0 to 1, how much of the picture is gone.
        public float Weak(Vector3 home)
        {
            float k = Mathf.Clamp01((Far(home) / Reach - Fades) / (1 - Fades));
            return 0.6f * k * k + 0.4f * (1 - Mathf.Clamp01(away / Grace));
        }

        /// One step on the ground. It climbs what its pilot could walk up, and walls stop it.
        void Drive(Valley v0, Fighter by, float mx, float mz, float dt)
        {
            float s = Mathf.Sin(yaw), c = Mathf.Cos(yaw), m = Mathf.Max(1, Num.Long(mx, mz)), foot = at.y - Rise;
            float wx = (mx * c - mz * s) / m * Roll, wz = (-mx * s - mz * c) / m * Roll, k = Mathf.Min(1, dt * 5);
            v.x += (wx - v.x) * k;
            v.z += (wz - v.z) * k;
            bool Open(float x, float z) => by.Under(v0, x, z, foot) > Fighter.None && (!v0.FenceNear(x, z, 0.36f) || foot >= v0.fenceTop || v0.easy[Mathf.Max(0, v0.CellAt(x, z))] != 0);
            if (Open(at.x + v.x * dt, at.z)) at.x += v.x * dt; else v.x = 0;
            if (Open(at.x, at.z + v.z * dt)) at.z += v.z * dt; else v.z = 0;
            float floor = by.Stand(v0, at.x, at.z, foot);
            v.y = foot > floor + 0.02f ? v.y - 18 * dt : 0;
            foot = foot < floor ? Mathf.Min(floor, foot + 5 * dt) : Mathf.Max(floor, foot + v.y * dt);
            at.y = foot + Rise;
        }

        /// One step, in the air or on the ground.
        public void Go(Valley v0, Fighter by, float mx, float mz, float up, float dt) { if (ground) Drive(v0, by, mx, mz, dt); else Fly(v0, mx, mz, up, dt); }

        /// One step of flight. Wishes are those of a walker: right, ahead and up, from -1 to 1.
        void Fly(Valley v0, float mx, float mz, float up, float dt)
        {
            float s = Mathf.Sin(yaw), c = Mathf.Cos(yaw), m = Mathf.Max(1, Num.Long(mx, mz));
            var want = new Vector3((mx * c - mz * s) / m * Fast, up * Climb, (-mx * s - mz * c) / m * Fast);
            v += (want - v) * Mathf.Min(1, dt * 3.2f);
            float low = at.y - 0.3f;
            // The land ends somewhere
            float nx = Mathf.Clamp(at.x + v.x * dt, 1, v0.w * Valley.Cell - 1), nz = Mathf.Clamp(at.z + v.z * dt, 1, v0.h * Valley.Cell - 1);
            if (v0.TopAt(nx + Mathf.Sign(v.x) * 0.35f, at.z) < low) at.x = nx; else v.x *= -0.2f;
            if (v0.TopAt(at.x, nz + Mathf.Sign(v.z) * 0.35f) < low) at.z = nz; else v.z *= -0.2f;
            float floor = v0.TopAt(at.x, at.z) + 0.45f;
            at.y += v.y * dt;
            if (at.y < floor) { at.y = floor; v.y = Mathf.Max(0, v.y); }
            else if (at.y > High) { at.y = High; v.y = Mathf.Min(0, v.y); }
        }
    }

    /// What only this game has so far: packs that supply a team, flames, and drones. The server knows none of it.
    public partial class Match
    {
        /// What a knockout was made with, when it was the bomb of a drone.
        public const int ByDrone = 98, ByRover = 97;
        /// Stands for whoever brought a drone down when it was only out of reach for too long.
        public const int Lost = -2;

        public readonly List<Drone> drones = new();

        /// Boxes that supply whoever of the team is close. Called four times a second.
        void Supply(Zone z, Fighter by)
        {
            foreach (var f in fighters)
            {
                if (!f.alive || f.squad != by.squad || Num.Long(f.x - z.at.x, f.z - z.at.z) > z.r || Mathf.Abs(f.y - z.at.y) > 2) continue;
                if (z.kind == Stuff.Plates)
                {
                    float most = Mathf.Max(60, f.kind.armor);
                    if (f.armor >= most) continue;
                    f.armor = Mathf.Min(most, f.armor + 12 * 0.25f);
                    if (f != by && z.fed.TryAdd(f.id, 0)) Earn(by, 25);
                    continue;
                }
                bool first = !z.fed.TryGetValue(f.id, out float at);
                if (!first && time < at) continue;
                bool any = Refill(f);
                if (first && f.kind.Throws) for (int k = 0; k < 4 && !any; k++) if (f.nades[k] < f.kind.nades[k]) { f.nades[k]++; any = true; }
                if (!any) continue;
                z.fed[f.id] = time + 3;
                Say(What.Ammo, f.id);
                if (f != by && first) Earn(by, 25);
            }
        }

        // --- Flames ---

        /// Everybody in a cone in front of the nozzle catches fire.
        void Torch(Fighter f, Gun g)
        {
            var d = Dir(f.aimYaw, f.aimPitch);
            var eye = f.EyeAt - new Vector3(0, 0.15f, 0);
            float force = g.dmg * Force(f);
            bool Caught(Vector3 at, float wide, out float k)
            {
                var to = at - eye;
                float far = Mathf.Max(0.1f, to.magnitude);
                k = 1 - far / g.reach * 0.45f;
                return far < g.reach && Vector3.Angle(to, d) * Mathf.Deg2Rad < 0.1f + wide / Mathf.Max(0.8f, far) && !valley.Raycast(eye, to / far, far - 0.2f);
            }
            for (int n = (1 - f.squad) * Squad; n < (2 - f.squad) * Squad; n++)
            {
                var o = fighters[n];
                if (!o.alive || o.Inside || !Caught(new Vector3(o.x, o.y + 1 - o.Low * 0.6f, o.z), 0.6f, out float k)) continue;
                if (o.safe <= 0) { o.burn = 2.2f; o.burnBy = f.id; }
                Hurt(o, f, force * k, false, new Vector3(o.x, o.y + 1, o.z), g.num, new Vector3(f.x, 0, f.z));
            }
            for (int n = sentries.Count - 1; n >= 0; n--)
                if (fighters[sentries[n].by].squad != f.squad && Caught(sentries[n].at + new Vector3(0, 0.5f, 0), 0.4f, out float k)) Wear(sentries[n], force * k, f);
            for (int n = drones.Count - 1; n >= 0; n--)
                if (fighters[drones[n].by].squad != f.squad && Caught(drones[n].at, 0.5f, out float k)) Wear(drones[n], force * k, f);
            var car = cars.Count > 0 ? CarHit(f, eye, d, g.reach) : null;
            if (car != null) Dent(car, g, force * 1.4f, f, eye + d * hitT);
            else if (valley.Raycast(eye, d, g.reach)) Chip(valley.PropHit(eye, d, valley.hitT), force * 0.6f, f);
        }

        /// Whoever was in the flames burns on for a moment. Smoke puts it out. Called four times a second.
        void Smoulder()
        {
            foreach (var f in fighters)
            {
                if (!f.alive || f.burn <= 0) continue;
                f.burn -= 0.25f;
                foreach (var c in clouds) if ((f.Place + Vector3.up - new Vector3(c.x, c.y, c.z)).magnitude < c.w) f.burn = 0;
                var by = fighters[f.burnBy];
                if (f.burn > 0) Hurt(f, by, 3, false, new Vector3(f.x, f.y + 0.9f, f.z), rules.torch, new Vector3(by.x, 0, by.z));
            }
        }

        /// A strip of burning ground ahead. It ends at walls, and nothing burns where smoke hangs.
        void FireWall(Fighter f, float t)
        {
            var d = Dir(f.aimYaw, 0);
            var o = new Vector3(f.x, f.y + 0.5f, f.z);
            float end = valley.Raycast(o, d, 13) ? valley.hitT : 13;
            for (float far = 3; far < end; far += 2.4f)
            {
                var at = o + d * far;
                at.y = valley.FloorAt(at.x, at.z);
                if (!zones.Exists(z => z.kind == Stuff.Flour && Num.Long(z.at.x - at.x, z.at.z - at.z) < z.r)) AddZone(Stuff.Sauce, f.id, at, 1.7f, t);
            }
        }

        // --- Drones ---

        void Launch(Fighter f, Skill s)
        {
            var d = Dir(f.yaw, 0);
            if (s.id == "rover")
            {
                var foot = new Vector3(f.x + d.x * 0.9f, f.y, f.z + d.z * 0.9f);
                if (f.Under(valley, foot.x, foot.z, f.y) < Fighter.None || valley.FenceNear(foot.x, foot.z, 0.36f)) foot = f.Place;
                foot.y += Drone.Rise;
                drones.Add(f.flies = new Drone { id = ++next, by = f.id, ground = true, hp = Drone.Tough, bombs = Drone.Box, load = Drone.Change, at = foot, was = foot, yaw = f.yaw, wasYaw = f.yaw, t = s.time });
                return;
            }
            var at = new Vector3(f.x + d.x * 0.6f, f.y + 2.1f, f.z + d.z * 0.6f);
            if (valley.TopAt(at.x, at.z) > at.y - 0.4f) at = new Vector3(f.x, f.y + 2.1f, f.z);
            drones.Add(f.flies = new Drone { id = ++next, by = f.id, at = at, was = at, v = new Vector3(0, 3, 0), yaw = f.yaw, wasYaw = f.yaw, t = s.time });
        }

        /// Everything somebody wishes goes to their drone, and they stand where they are. False once it is no longer in the air.
        bool Pilot(Fighter f)
        {
            var q = f.flies;
            if (q == null) return false;
            var keys = f.keys;
            float mx = f.mx, mz = f.mz;
            bool tap = f.Has(Keys.Skill) && !f.pressed;
            f.pressed = f.Has(Keys.Skill);
            f.keys = Keys.None;
            f.mx = f.mz = 0;
            f.Move(valley, 1, phase != Phase.Live, Tick);
            f.keys = keys;
            f.cool = 0;
            f.act = q.t;
            if (tap || phase != Phase.Live || q.t <= 0) { Recall(f); return true; }
            q.yaw = f.aimYaw;
            q.pitch = f.aimPitch;
            q.Go(valley, f, mx, mz, (f.Has(Keys.Jump) ? 1 : 0) - (f.Has(Keys.Slide | Keys.Crouch) ? 1 : 0), Tick);
            if (q.ground) Rattle(f, q);
            else if (f.Has(Keys.Fire) && q.bombs > 0 && q.next <= 0)
            {
                q.bombs--;
                q.next = 0.7f;
                var from = q.at - new Vector3(0, 0.3f, 0);
                shells.Add(new Shell { id = ++next, by = f.id, at = from, was = from, v = new Vector3(q.v.x * 0.6f, -2, q.v.z * 0.6f), fuse = 5, dmg = 85, blast = 3.6f, contact = true, drops = true, w = ByDrone });
                Say(What.Toss, f.id, 0, 0, ByDrone);
            }
            return true;
        }

        /// The machine gun of the one on the ground.
        void Rattle(Fighter f, Drone q)
        {
            if (f.Has(Keys.Reload) && q.bombs < Drone.Box) q.bombs = 0;
            if (!f.Has(Keys.Fire) || q.bombs <= 0 || q.next > 0) return;
            q.bombs--;
            q.next = 0.11f;
            float a = Rnd() * Num.Tau, r = Mathf.Sqrt(Rnd()) * (0.012f + Num.Long(q.v.x, q.v.z) * 0.0022f);
            Vector3 o = q.Muzzle, d = Dir(f.aimYaw + Mathf.Cos(a) * r, f.aimPitch + Mathf.Sin(a) * r);
            float far = valley.Raycast(o, d, Drone.Range) ? valley.hitT : Drone.Range;
            var post = SentryHit(f, o, d, far);
            if (post != null) far = hitT;
            var bird = DroneHit(f, o, d, far);
            if (bird != null) far = hitT;
            var car = cars.Count > 0 ? CarHit(f, o, d, far) : null;
            if (car != null) far = hitT;
            var hit = Strike(f, o, d, far);
            if (hit != null) far = hitT;
            events.Add(new Happening { what = What.Sentry, by = q.id, n = 1, a = o, b = o + d * far });
            if (hit != null) Hurt(hit, f, Drone.Force * (hitHead ? 1.6f : 1) * (1 - 0.4f * Mathf.Clamp01(far / Drone.Range)), hitHead, o + d * far, ByRover, q.at);
            else if (car != null) Dent(car, f.hand.w, Drone.Force * 0.5f, f, o + d * far);
            else if (bird != null) Wear(bird, Drone.Force, f);
            else if (post != null) Wear(post, Drone.Force, f);
            else if (far < Drone.Range) Chip(valley.PropHit(o, d, far), Drone.Force, f);
        }

        /// Whoever of the team is close to it gets better. Called four times a second.
        void Tend(Drone q, Fighter by)
        {
            foreach (var o in fighters)
            {
                if (!o.alive || o.squad != by.squad || o.car != null || o.hp >= o.kind.hp || (o.Place - q.at).magnitude > Drone.Aura) continue;
                float d = Mathf.Min(o.kind.hp - o.hp, 1.75f);
                o.hp += d;
                if (o == by || (q.given += d) < 35) continue;
                q.given = 0;
                Earn(by, 20);
            }
        }

        void Recall(Fighter f)
        {
            drones.Remove(f.flies);
            f.flies = null;
            f.act = 0;
            f.cool = f.kind.skill.cool;
            Say(What.Landed, f.id);
        }

        /// Batteries, bombs, and what they see from above.
        void Buzz()
        {
            for (int k = drones.Count - 1; k >= 0; k--)
            {
                var q = drones[k];
                var by = fighters[q.by];
                if (!by.alive || by.flies != q) { Crash(q, -1); continue; }
                q.t -= Tick;
                q.next -= Tick;
                q.away = q.Far(by.Place) > Drone.Reach ? q.away - Tick : Drone.Grace;
                if (q.away <= 0) { Crash(q, Lost); continue; }
                if (q.ground)
                {
                    if (q.bombs <= 0 && (q.load -= Tick) <= 0) { q.bombs = Drone.Box; q.load = Drone.Change; }
                    if ((tick + q.id) % 15 == 0) Tend(q, by);
                    continue;
                }
                if (q.bombs < Drone.Bombs && (q.load -= Tick) <= 0) { q.bombs++; q.load = Drone.Reload; }
                if ((tick + q.id) % 6 != 0) continue;
                for (int n = (1 - by.squad) * Squad; n < (2 - by.squad) * Squad; n++)
                {
                    var o = fighters[n];
                    if (!o.alive || !Over(q, o)) continue;
                    if (o.marked <= 0) Earn(by, 10);
                    o.marked = Mathf.Max(o.marked, 1.5f);
                }
            }
        }

        /// Whether somebody can be made out from a drone.
        public bool Over(Drone q, Fighter o)
        {
            var at = new Vector3(o.x, o.y + 1.2f, o.z);
            return Num.Long(o.x - q.at.x, o.z - q.at.z) < Drone.Sight && valley.CanSee(q.at, at) && !Veiled(q.at, at);
        }

        /// The first drone of the other side on a line. Leaves the distance in `hitT`.
        Drone DroneHit(Fighter by, Vector3 o, Vector3 d, float far)
        {
            Drone best = null;
            hitT = far;
            foreach (var q in drones)
            {
                if (fighters[q.by].squad == by.squad) continue;
                var to = q.at - o;
                float m = Vector3.Dot(to, d), off = to.sqrMagnitude - m * m;
                if (m <= 0 || off > Drone.Size * Drone.Size) continue;
                float t = m - Mathf.Sqrt(Drone.Size * Drone.Size - off);
                if (t < hitT) { best = q; hitT = Mathf.Max(0, t); }
            }
            return best;
        }

        void Wear(Drone q, float dmg, Fighter by)
        {
            if (q.hp <= 0) return;
            float d = Mathf.Floor(dmg + 0.5f);
            q.hp -= d;
            events.Add(new Happening { what = What.Clank, by = by.id, to = q.id, d = d, a = q.at });
            if (q.hp > 0) return;
            Crash(q, by.id);
            Earn(by, 50);
        }

        void Crash(Drone q, int by)
        {
            q.hp = 0;
            drones.Remove(q);
            var f = fighters[q.by];
            if (f.flies == q) { f.flies = null; f.act = 0; f.cool = f.kind.skill.cool * 1.3f; }
            events.Add(new Happening { what = What.Crash, by = by, to = q.by, a = q.at });
        }
    }
}
