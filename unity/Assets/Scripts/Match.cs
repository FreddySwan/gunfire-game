using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    public enum Phase { Ready, Live, Done }
    public enum What { Live, Spawn, Done, Free, Take, Ammo, Swap, Dash, Slide, Jump, Reload, Toss, Boom, Shot, Hit, Ko }

    /// Something that happened during a step. Who did it, whom it met, and where.
    public struct Happening
    {
        public What what;
        public int by, to, n;
        public bool head;
        public float d;
        public Vector3 a, b, normal;
    }

    public class Gun
    {
        public float dmg, rate, reload, spread, run, bloom, kick, sway, reach, speed, zoom, rush;
        public int mag, spare;
    }

    /// The match itself: lives, shots, capture points and the score. Follows src/sim/world.ts of the browser game, with one class.
    /// It draws nothing. What happened during a step is left in `events`.
    public class Match
    {
        public const float Tick = 1f / 30, Ready = 5, Long = 600, Hold = 10, Respawn = 5, Auto = 20;
        public const int Squad = 8, Goal = 250;
        public const float HeadY = 1.57f, HeadR = 0.28f, BodyTop = 1.36f, FragSpeed = 16, FragR = 4.2f;

        public class Flag { public int owner = -1; /** From -1 for all Raiders to 1 for all Wardens. */ public float lean; public readonly int[] n = new int[2]; }
        public class Frag { public int by; public Vector3 at, was, v; public float fuse = 1.6f; }

        public readonly Valley valley;
        public readonly List<Gun> guns = new();
        public readonly List<Fighter> fighters = new();
        public readonly List<Flag> flags = new();
        public readonly List<Frag> frags = new();
        public readonly float[] boxes;
        public Phase phase = Phase.Ready;
        public float left = Ready, time;
        public readonly int[] score = new int[2];
        public int winner = -1, tick;
        public readonly List<Happening> events = new();
        /// 0 easy, 1 normal, 2 hard.
        public int level = 1;
        readonly System.Random rng;
        readonly float[] held = new float[2];
        float hitT;
        bool hitHead;

        public float Rnd() => (float)rng.NextDouble();
        public int Pick(int n) => rng.Next(n);

        public Match(Valley v, List<object> weapons, List<object> names, int seed = 0)
        {
            valley = v;
            rng = seed != 0 ? new System.Random(seed) : new System.Random();
            foreach (var o in weapons)
            {
                var w = Pack.D(o);
                float G(string k) => w.TryGetValue(k, out var q) ? Pack.F(q) : 0;
                // The Assault class loads faster
                guns.Add(new Gun { dmg = G("dmg"), rate = G("rate"), mag = (int)G("mag"), reload = G("reload") * 0.75f, spread = G("spread"), run = G("run"), bloom = G("bloom"), kick = G("kick"),
                    sway = G("sway"), reach = G("range"), speed = G("speed"), zoom = G("zoom"), spare = (int)G("spare"), rush = G("rush") });
            }
            foreach (var _ in v.points) flags.Add(new Flag());
            boxes = new float[v.ammoSpots.Length];
            var pool = new List<object>(names);
            for (int i = 0; i < Squad * 2; i++)
            {
                int k = Pick(pool.Count);
                fighters.Add(new Fighter { id = i, squad = i < Squad ? 0 : 1, name = (string)pool[k], brain = new Brain(), alive = false });
                pool.RemoveAt(k);
            }
            foreach (var f in fighters) Spawn(f);
        }

        public Gun GunOf(Fighter f) => guns[f.slot];

        public static Vector3 Dir(float yaw, float pitch)
        {
            float c = Mathf.Cos(pitch);
            return new Vector3(-Mathf.Sin(yaw) * c, Mathf.Sin(pitch), -Mathf.Cos(yaw) * c);
        }

        void Say(What what, int by = 0, int to = 0, int n = 0) => events.Add(new Happening { what = what, by = by, to = to, n = n });

        public bool CanSpawn(int squad, int at) => at < 0 || (flags[at].owner == squad && flags[at].n[1 - squad] == 0);

        public void Deploy(Fighter f, int at) { f.at = at; f.ready = true; }

        void Spawn(Fighter f)
        {
            int at = CanSpawn(f.squad, f.at) ? f.at : -1;
            var best = Vector3.zero;
            float top = float.NegativeInfinity;
            if (at < 0)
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
            f.hp = 100;
            f.slot = 0;
            for (int k = 0; k < 2; k++) { f.ammo[k] = guns[k].mag; f.spare[k] = guns[k].mag * guns[k].spare; }
            f.reload = f.heat = f.rush = f.down = f.toss = 0;
            f.fire = 0.25f;
            f.hurt = 9;
            f.ready = false;
            f.at = -1;
            f.frags = 1;
            f.safe = phase == Phase.Live ? 2.5f : 0;
            f.was = f.Place;
            f.brain.Wake(this, f);
            if (phase == Phase.Live) Say(What.Spawn, f.id);
        }

        /// How many people stand close to a place.
        float Crowd(float x, float z)
        {
            int n = 0;
            foreach (var o in fighters) if (o.alive && Num.Long(o.x - x, o.z - z) < 1.5f) n++;
            return n;
        }

        public void Step()
        {
            events.Clear();
            tick++;
            time += Tick;
            left -= Tick;
            if (phase == Phase.Ready && left <= 0) { phase = Phase.Live; left = Long; Say(What.Live); }
            bool live = phase == Phase.Live;
            foreach (var f in fighters)
            {
                f.was = f.Place;
                f.wasYaw = f.yaw;
                f.wasPitch = f.pitch;
                if (!f.human) f.brain.Think(this, f, Tick);
                if (f.alive)
                {
                    Apply(f);
                    f.rush = Mathf.Max(0, f.rush - Tick);
                    f.hurt += Tick;
                    f.safe = Mathf.Max(0, f.safe - Tick);
                    if (live && f.hurt > 5 && f.hp < 60) f.hp = Mathf.Min(60, f.hp + 8 * Tick);
                }
                else if (live)
                {
                    f.down += Tick;
                    if (f.down >= Respawn && (f.ready || f.down >= Auto)) Spawn(f);
                }
            }
            Fly();
            if (!live) return;
            HoldPoints();
            Stock();
            int ahead = score[0] - score[1];
            if (ahead != 0 && (Mathf.Max(score[0], score[1]) >= Goal || left <= 0))
            {
                phase = Phase.Done;
                winner = ahead > 0 ? 0 : 1;
                Say(What.Done, winner);
            }
        }

        void HoldPoints()
        {
            foreach (var q in flags) q.n[0] = q.n[1] = 0;
            foreach (var f in fighters)
            {
                if (!f.alive || f.y - valley.FloorAt(f.x, f.z) >= 2.4f) continue;
                int k = valley.PointAt(f.x, f.z);
                if (k >= 0) flags[k].n[f.squad]++;
            }
            for (int k = 0; k < flags.Count; k++)
            {
                var q = flags[k];
                int more = q.n[1] - q.n[0], owner = q.owner;
                if (more != 0)
                {
                    int side = more > 0 ? 1 : 0;
                    float rate = (1 + (Mathf.Min(3, Mathf.Abs(more)) - 1) / 2f) / 8 * Tick;
                    q.lean = Mathf.Clamp(q.lean + (side == 1 ? rate : -rate), -1, 1);
                    if (owner == 1 - side && (side == 1 ? q.lean >= 0 : q.lean <= 0))
                    {
                        q.owner = -1;
                        q.lean = 0;
                        Say(What.Free, side, 0, k);
                        Replan();
                    }
                    else if (owner != side && Mathf.Abs(q.lean) == 1) { q.owner = side; Say(What.Take, side, 0, k); Replan(); }
                }
                else if (q.n[0] == 0) q.lean = Mathf.MoveTowards(q.lean, owner < 0 ? 0 : owner * 2 - 1, Tick / 16);
                if (q.owner < 0) continue;
                held[q.owner] += Tick;
                if (held[q.owner] >= Hold) { held[q.owner] -= Hold; score[q.owner]++; }
            }
        }

        void Replan() { foreach (var f in fighters) f.brain.Replan(); }

        /// Ammo boxes fill the spare magazines of whoever walks over them.
        void Stock()
        {
            for (int k = 0; k < boxes.Length; k++) if (boxes[k] > 0) boxes[k] = Mathf.Max(0, boxes[k] - Tick);
            // Everybody looks around a few times a second
            foreach (var f in fighters)
            {
                if (!f.alive || (tick + f.id) % 4 != 0) continue;
                for (int k = 0; k < boxes.Length; k++)
                {
                    var at = valley.ammoSpots[k];
                    if (boxes[k] > 0 || Mathf.Abs(at.x - f.x) > 1.2f || Num.Long(at.x - f.x, at.y - f.z) > 1.2f || Mathf.Abs(f.y - valley.FloorAt(at.x, at.y)) > 1.2f) continue;
                    bool any = false;
                    for (int n = 0; n < 2; n++)
                    {
                        int most = (int)(guns[n].mag * Mathf.Max(2, guns[n].spare) * 1.5f);
                        if (f.spare[n] >= most) continue;
                        f.spare[n] = Mathf.Min(most, f.spare[n] + Mathf.Max(guns[n].mag, Mathf.CeilToInt(most / 6f)));
                        any = true;
                    }
                    if (!any) continue;
                    boxes[k] = 18;
                    Say(What.Ammo, f.id);
                    if (f.slot == 1 && f.ammo[0] == 0) Swap(f);
                }
            }
        }

        void Swap(Fighter f)
        {
            int to = 1 - f.slot;
            if (f.ammo[to] + f.spare[to] <= 0) return;
            f.slot = to;
            f.reload = f.heat = 0;
            f.fire = 0.35f;
            Say(What.Swap, f.id);
        }

        public static float SpreadOf(Gun g, float v, bool ground, bool zoom, float heat, float crouch)
        {
            float running = Mathf.Clamp01((v - 0.8f) / 4);
            return (g.spread * (1 + (g.run - 1) * running) * (1 + g.bloom * heat) + (ground ? 0 : 0.03f)) * (zoom ? 0.55f : 1) * (1 - 0.3f * crouch);
        }

        void Apply(Fighter f)
        {
            const Keys hands = Keys.Fire | Keys.Toss | Keys.Skill;
            if (f.vault > 0) f.keys &= ~hands;
            f.toss = Mathf.Max(0, f.toss - Tick);
            f.fire = Mathf.Max(0, f.fire - Tick);
            var g = guns[f.slot];
            float dash = f.dash, slide = f.slide;
            bool up = f.ground;
            f.Move(valley, g.speed * (f.rush > 0 ? 1.35f : 1), phase != Phase.Live, Tick);
            if (f.dash > dash) Say(What.Dash, f.id);
            if (f.slide > 0 && slide <= 0) Say(What.Slide, f.id);
            if (up && !f.ground && (f.vy > 2 || f.vault > 0)) Say(What.Jump, f.id);
            if (phase != Phase.Live) return;
            if (f.Has(hands)) f.safe = 0;
            if (f.Has(Keys.Swap) || (f.ammo[f.slot] + f.spare[f.slot] <= 0 && f.fire <= 0)) Swap(f);
            g = guns[f.slot];
            int s = f.slot;
            bool fire = f.Has(Keys.Fire);
            if (f.reload > 0)
            {
                f.reload -= Tick;
                if (f.reload <= 0)
                {
                    f.reload = 0;
                    int n = Mathf.Min(g.mag - f.ammo[s], f.spare[s]);
                    f.ammo[s] += n;
                    f.spare[s] -= n;
                }
            }
            else if (f.spare[s] > 0 && (f.ammo[s] <= 0 || (f.Has(Keys.Reload) && f.ammo[s] < g.mag))) { f.reload = g.reload; Say(What.Reload, f.id); }
            else if (fire && f.fire <= 0 && f.ammo[s] > 0) { f.fire = 1 / g.rate; f.ammo[s]--; Shoot(f, g); }
            f.heat = Mathf.Clamp01(f.heat + (fire && f.ammo[s] > 0 && f.reload <= 0 ? Tick / 1.6f : -Tick * 1.5f));
            if (f.Has(Keys.Toss) && f.frags > 0 && f.toss <= 0)
            {
                f.frags--;
                f.toss = 0.8f;
                var q = new Frag { by = f.id };
                TossFrom(f, q);
                frags.Add(q);
                Say(What.Toss, f.id);
            }
        }

        /// Where a grenade leaves the hand and how fast. The aiming line uses this too.
        public static void TossFrom(Fighter f, Frag q)
        {
            var d = Dir(f.aimYaw, Mathf.Min(1.4f, f.aimPitch + 0.12f));
            q.at = q.was = new Vector3(f.x + d.x * 0.5f, f.y + 1.5f - f.Low + d.y * 0.3f, f.z + d.z * 0.5f);
            q.v = new Vector3(d.x * FragSpeed + f.vx * 0.4f, d.y * FragSpeed + 1.5f, d.z * FragSpeed + f.vz * 0.4f);
        }

        /// Moves a grenade by one step and bounces it.
        public void Drift(Frag q, float dt)
        {
            q.v.y -= 16 * dt;
            float far = q.v.magnitude;
            var d = q.v / far;
            if (valley.Raycast(q.at, d, far * dt))
            {
                q.at += d * Mathf.Max(0, valley.hitT - 0.02f);
                if (valley.hitN.x != 0) q.v.x *= -0.5f;
                else if (valley.hitN.z != 0) q.v.z *= -0.5f;
                else q.v = new Vector3(q.v.x * 0.7f, q.v.y * -0.45f, q.v.z * 0.7f);
            }
            else q.at += q.v * dt;
        }

        void Fly()
        {
            for (int k = frags.Count - 1; k >= 0; k--)
            {
                var q = frags[k];
                q.was = q.at;
                q.fuse -= Tick;
                Drift(q, Tick);
                if (q.fuse > 0) continue;
                frags.RemoveAt(k);
                Explode(q.at + new Vector3(0, 0.1f, 0), fighters[q.by]);
            }
        }

        void Explode(Vector3 at, Fighter by)
        {
            events.Add(new Happening { what = What.Boom, a = at });
            foreach (var f in fighters)
            {
                if (!f.alive || (f.squad == by.squad && f != by)) continue;
                var d = new Vector3(f.x, f.y + 0.8f, f.z) - at;
                float far = Mathf.Max(0.1f, d.magnitude);
                if (far > FragR) continue;
                d /= far;
                if (far > 0.6f && valley.Raycast(new Vector3(at.x, at.y + 0.2f, at.z), d, far - 0.3f)) continue;
                float k = 1 - far / FragR * 0.75f;
                f.vx += d.x * 8 * k;
                f.vz += d.z * 8 * k;
                f.vy = Mathf.Max(f.vy, 4 * k);
                f.ground = false;
                Hurt(f, by, 60 * k * (f == by ? 0.5f : 1), false, new Vector3(f.x, f.y + 1, f.z), -1);
            }
        }

        void Shoot(Fighter f, Gun g)
        {
            float wide = SpreadOf(g, Num.Long(f.vx, f.vz), f.ground, f.Has(Keys.Zoom), f.heat, f.crouch), a = Rnd() * Num.Tau, r = Mathf.Sqrt(Rnd()) * wide;
            var d = Dir(f.aimYaw + Mathf.Cos(a) * r, f.aimPitch + Mathf.Sin(a) * r);
            var o = f.EyeAt;
            bool solid = valley.Raycast(o, d, g.reach);
            float far = solid ? valley.hitT : g.reach;
            var n = valley.hitN;
            var hit = Strike(f, o, d, far);
            float t = hit != null ? hitT : far;
            var end = o + d * t;
            events.Add(new Happening { what = What.Shot, by = f.id, n = f.slot, a = o, b = end, normal = solid && hit == null ? n : Vector3.zero });
            if (hit == null) return;
            float fall = Mathf.Max(0.55f, 1 - Mathf.Max(0, t - g.reach * 0.35f) / g.reach);
            Hurt(hit, f, g.dmg * fall * (hitHead ? 1.8f : 1), hitHead, end, f.slot);
            if (g.rush > 0) f.rush = Mathf.Max(f.rush, g.rush);
        }

        /// The first enemy on a line, or null.
        Fighter Strike(Fighter by, Vector3 o, Vector3 d, float far)
        {
            Fighter best = null;
            hitT = far;
            hitHead = false;
            float a = d.x * d.x + d.z * d.z;
            foreach (var f in fighters)
            {
                if (!f.alive || f.squad == by.squad) continue;
                float lx = f.x - o.x, lz = f.z - o.z, flat = lx * lx + lz * lz, b = lx * d.x + lz * d.z;
                // Far off the line
                if (b < -1 || flat * a - b * b > 0.3f * a) continue;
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

        void Hurt(Fighter to, Fighter by, float dmg, bool head, Vector3 at, int w)
        {
            if (to.safe > 0 || phase != Phase.Live) return;
            float d = Mathf.Floor(dmg + 0.5f);
            to.hp -= d;
            to.hurt = 0;
            events.Add(new Happening { what = What.Hit, by = by.id, to = to.id, d = d, head = head, a = at });
            if (by != to) to.brain.OnHurt(by);
            if (to.hp > 0) return;
            to.hp = to.down = 0;
            to.alive = to.ready = false;
            to.deaths++;
            to.at = -1;
            if (by != to) { by.kills++; score[by.squad]++; }
            events.Add(new Happening { what = What.Ko, by = by.id, to = to.id, head = head, n = w });
        }
    }
}
