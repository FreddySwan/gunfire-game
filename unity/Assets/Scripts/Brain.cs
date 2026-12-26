using UnityEngine;

namespace Gunfire
{
    /// Decisions of a bot. It fills in the same wishes that a player's screen and keys do. Follows src/sim/bots.ts of the browser game.
    public partial class Brain
    {
        /// Seconds before the first shot, error of the aim, turning speed, and how often the trigger is pulled.
        static readonly float[][] Skills = { new[] { 0.75f, 0.085f, 4.5f, 0.45f }, new[] { 0.45f, 0.05f, 6.5f, 0.6f }, new[] { 0.26f, 0.028f, 10, 0.8f } };
        /// Bots look around and check their way this often, in steps, and take turns with it.
        const int Look = 4, Path = 6;

        public int aim = -1;
        public Fighter seen;
        /// Whoever the drone goes for.
        Fighter prey;
        public bool moving;
        public Vector2 way;
        /// Where they last stood outside of a house.
        Vector2 porch;
        float yaw, pitch, seenT, lostT = 9, lookT, stayCell, aimT, stayT, strafe = 1, strafeT, ex, ey, errT, stuckT, px, pz, sideT, wait, alarmT, fragT, skillT;
        int foeId = -1, cell = -1, box = -1;
        bool duck, fence, flying;
        Vector2 alarm;
        readonly int[] near = new int[16];
        static readonly int[] Hard = { 0, 3, 2 }, Corner = { 0, 3 }, Cover = { 1, 2 };

        /// Starts a new life.
        public void Wake(Match m, Fighter f)
        {
            yaw = f.yaw;
            pitch = stayT = alarmT = seenT = 0;
            foeId = aim = cell = box = den = -1;
            settled = false;
            System.Array.Clear(doubt, 0, doubt.Length);
            seen = null;
            lostT = 9;
            moving = false;
            way = new Vector2(f.x, f.z);
            fragT = 3 + m.Rnd() * 5;
            skillT = 2 + m.Rnd() * 6;
            Unboard();
            wait = m.Rnd() * (m.phase == Phase.Live ? 0.4f : 1.5f);
        }

        /// Chooses a class for the next life. Usually takes the best one it can pay for, sometimes saves.
        public void Dress(Match m, Fighter f)
        {
            if (m.hunt || m.test) return;
            if (m.cars.Count > 0 && Called(m, f) is Kind called && m.Rnd() < 0.55f) { m.Choose(f, called.num, 0); return; }
            // Somebody has to lead, but the place is left free where people play
            if (m.rules.classes.Find(c => c.chief) is Kind chief && chief.price <= f.points && m.Offered(chief, f.squad, f) && !m.fighters.Exists(o => o.squad == f.squad && (o.human || o != f && !o.alive && o.nextKind.chief)) && m.Rnd() < 0.6f) { m.Choose(f, chief.num, 0); return; }
            int rich = 0, n = m.rules.free[m.Pick(m.rules.free.Count)].num;
            foreach (var c in m.rules.classes) if (c.price > 0 && !c.gone && !c.chief && c.ride == null && c.price <= f.points) rich++;
            if (rich > 0 && m.Rnd() < 0.4f)
            {
                int k = m.Pick(rich);
                foreach (var c in m.rules.classes) if (c.price > 0 && !c.gone && !c.chief && c.ride == null && c.price <= f.points && k-- == 0) n = c.num;
            }
            m.Choose(f, n, m.Pick(m.rules.classes[n].arms.Length), m.Rnd() < 0.5f);
        }

        public void Replan() => aimT = Mathf.Min(aimT, 0.5f);

        public void OnHurt(Fighter by) { alarm = new Vector2(by.x, by.z); alarmT = 1.5f; }

        static float YawTo(float dx, float dz) => Mathf.Atan2(-dx, -dz);

        public void Think(Match m, Fighter f, float dt)
        {
            f.keys = Keys.None;
            f.mx = f.mz = 0;
            if (m.hunt) { Play(m, f, dt); return; }
            if (m.phase != Phase.Live) return;
            var v = m.valley;
            if (!f.alive)
            {
                if (f.ready || (m.Raids && f.squad == 1) || (m.Bombs && m.stage != Match.Stage.Over)) return;
                Dress(m, f);
                m.Deploy(f, Landing(m, f));
                return;
            }
            wait -= dt;
            if (wait > 0) return;
            if (busy && m.AtBomb(f) > 0 && (seen == null || m.worker == f.id && f.hurt > 1)) { f.keys = Keys.Use | Keys.Crouch; if ((m.tick + f.id) % Look == 0) LookAround(m, f, dt * Look); return; }
            busy = false;
            if (f.flies != null) { Steer(m, f, f.flies, dt); return; }
            if (f.car != null) { Travel(m, f, dt); return; }
            int turn = m.tick + f.id;
            Order(m, f);
            if (turn % Look == 0) { LookAround(m, f, dt * Look); SpotCar(m, f); }
            if (seen != null && !seen.alive) seen = null;
            // Goggles on while there is smoke around
            if (f.kind.ninja && m.clouds.Exists(c => Num.Long(c.x - f.x, c.z - f.z) < 16)) f.keys |= Keys.Night;
            // Rockets are no good at arm's length
            if (f.kind.skill.hover && turn % Look == 0 && f.packs.Count > 1 && f.reload <= 0 && !f.hand.w.hunts)
            {
                float d = seen != null ? Num.Long(seen.x - f.x, seen.z - f.z) : 99;
                int best = f.packs[0].ammo + f.packs[0].spare <= 0 || (d < 8 && f.packs[1].ammo + f.packs[1].spare > 0) ? 1 : 0;
                if (f.slot != best && f.slot < 2) f.keys |= (Keys)((best + 1) << Fighter.SlotBits);
            }
            // The pistol of an Infiltrator is for whoever watches them come
            if (f.kind.ninja && turn % Look == 0 && f.packs.Count > 1 && f.reload <= 0 && !f.hand.w.hunts && f.packs[1].w.kind == Way.Ray)
            {
                float d = seen != null ? Num.Long(seen.x - f.x, seen.z - f.z) : 99;
                int best = d > 4.5f && d < f.packs[1].w.reach && f.packs[1].ammo + f.packs[1].spare > 0 && Mathf.Abs(Num.Turn(seen.yaw, YawTo(f.x - seen.x, f.z - seen.z))) < 0.8f ? 1 : 0;
                if (f.slot != best && f.slot < 2) f.keys |= (Keys)((best + 1) << Fighter.SlotBits);
            }
            // A blade is no use against somebody far away or behind something
            if (seen != null && f.hand.w.kind == Way.Melee && turn % Look == 0)
            {
                float ox = seen.x - f.x, oz = seen.z - f.z;
                bool turned = Mathf.Abs(Num.Turn(seen.yaw, Mathf.Atan2(ox, oz))) > 1;
                if (Num.Long(ox, oz) > (turned ? 18 : 12) || !v.ClearWalk(f.x, f.z, seen.x, seen.z)) seen = null;
            }
            var foe = seen;
            // Whoever has a bomb for it runs up to a vehicle instead of shooting at it
            bool stick = f.charges > 0 && prey2 != null && foe == null && Sticks(m, f), hunt = !stick && Hunts(m, f);
            if (hunt) foe = null;
            Vector3? post = hunt ? prey2.Mid - new Vector3(0, 1, 0) : foe == null ? Post(m, f) : null;
            // Whoever is on the way to a vehicle or a launcher does not stop for everybody
            bool any = foe != null || post != null;
            if (any && (board != null || rack >= 0) && f.hurt > 2 && !hunt) { any = false; foe = null; }
            if (any) seenT += dt;
            fragT -= dt;
            skillT -= dt;
            alarmT -= dt;
            sideT -= dt;

            var sk = Skills[m.level];
            var g = f.hand.w;
            bool close = g.kind == Way.Melee;
            float wantYaw = yaw, wantPitch = 0;
            if (any)
            {
                moving = false;
                var there = foe != null ? foe.Place : post.Value;
                float speed = foe != null ? Num.Long(foe.vx, foe.vz) : 0, low = foe != null ? foe.Low : 0;
                float dx = there.x - f.x, dz = there.z - f.z, d = Num.Long(dx, dz);
                errT -= dt;
                if (errT <= 0)
                {
                    errT = 0.25f + m.Rnd() * 0.3f;
                    float calm = Num.Long(f.vx, f.vz) < 1.5f ? 0.7f : 1, quick = 1 + Mathf.Max(0, speed - 6) * 0.35f;
                    float e = sk[1] * calm * quick * (g.mag == 1 && g.zoom > 2 ? 0.4f : 1) * (1 + 1 / (0.6f + seenT));
                    ex = (m.Rnd() - 0.5f) * 2 * e;
                    ey = (m.Rnd() - 0.5f) * e;
                }
                wantYaw = YawTo(dx, dz) + ex;
                float drop = g.shell > 30 ? d * 0.0006f - 0.02f : g.shell > 0 ? d * 0.004f - 0.05f : g.kind == Way.Lob ? d * 0.012f : 0;
                // Rockets go for the ground at somebody's feet
                wantPitch = Mathf.Atan2(there.y + (g.shell > 0 && g.dmg > 100 && f.y > there.y + 0.5f ? 0.2f : 1) - low * 0.6f - f.y - Fighter.Eye + f.Low, d) + ey + drop;
                if (g.hunts) { wantPitch -= ey + drop; wantYaw -= ex; f.keys |= Keys.Zoom; }
                float reach = g.reach * (close ? 0.88f : g.kind == Way.Honk ? 0.8f : 1);
                if (seenT > sk[0] && Mathf.Abs(Num.Turn(yaw, wantYaw)) < (close ? 0.45f : 0.12f) && d < reach && (!g.hunts || f.lockT >= 1) && (close || g.kind == Way.Flame || m.Rnd() < sk[3])) f.keys |= Keys.Fire;
                float like = g.kind == Way.Honk ? 4 : g.reach < 20 ? 6 : g.pellets > 1 ? 5 : g.zoom > 2 ? 24 : 12;
                strafeT -= dt;
                if (strafeT <= 0)
                {
                    strafeT = 0.5f + m.Rnd() * 0.9f;
                    strafe = Side(m);
                    float r = m.Rnd();
                    if (r < (f.kind.ninja ? 0.35f : 0.08f)) f.keys |= Keys.Jump;
                    else if (r < 0.2f && d > 5) f.keys |= Keys.Slide;
                    duck = r > 0.7f && d > 9 && !close && v.CanSee(new Vector3(f.x, f.y + 0.95f, f.z), there + new Vector3(0, 1.1f, 0));
                }
                // Everybody uses the weapon the way it wants to be used: scopes and long distances from behind the sights, machine guns low
                if (g.family is "sniper" or "marksman" || d > 16 && g.family is "rifle" or "lmg" or "pistol") f.keys |= Keys.Zoom;
                if (duck || g.family == "lmg" && d > 11 && v.CanSee(new Vector3(f.x, f.y + 0.95f, f.z), there + new Vector3(0, 1.1f, 0))) f.keys |= Keys.Crouch;
                if (close)
                {
                    // There is one way to win: run up to them
                    f.mx = d > 4 ? strafe * 0.35f : 0;
                    f.mz = d > 1.4f ? 1 : 0;
                }
                else
                {
                    f.mx = strafe * 0.75f;
                    // An Infiltrator only shoots on the way to the blade
                    f.mz = f.kind.ninja ? 1 : d > like + 3 ? 0.7f : d < like - 4 ? -0.6f : 0;
                }
            }
            else
            {
                if (turn % Path == 0 || (moving && Num.Long(way.x - f.x, way.y - f.z) < 0.6f)) Go(m, f, dt * Path);
                if (alarmT > 0) wantYaw = YawTo(alarm.x - f.x, alarm.y - f.z);
                else if (moving) wantYaw = YawTo(way.x - f.x, way.y - f.z);
                else
                {
                    lookT -= dt;
                    if (lookT <= 0)
                    {
                        // Holding: watch the way the other side comes from
                        lookT = 1.2f + m.Rnd() * 1.8f;
                        var n = v.NextStep(f.x, f.z, v.goals.Length - 1 - f.squad);
                        ex = YawTo(n.x - f.x, n.y - f.z) + (m.Rnd() - 0.5f) * 1.6f;
                    }
                    wantYaw = ex;
                }
                if (f.hand.ammo < f.hand.Mag * 0.4f) f.keys |= Keys.Reload;
            }

            // In the air as long as there is something to shoot at, then down to fill the tank
            var skill = f.kind.skill;
            if (skill.jet)
            {
                flying = any && f.cool < skill.cool * (flying ? 0.97f : 0.25f);
                // Up first. Whoever can hangs there then instead of burning everything at once
                if (flying) f.keys = (f.keys | (skill.hover && f.y - v.FloorAt(f.x, f.z) > 3.4f ? Keys.None : Keys.Skill)) & ~(Keys.Crouch | Keys.Slide);
                else if (skill.hover && !f.ground) f.keys |= Keys.Crouch;
            }

            float most = sk[2] * dt;
            yaw += Mathf.Clamp(Num.Turn(yaw, wantYaw) * Mathf.Min(1, dt * 12), -most, most);
            pitch += (wantPitch - pitch) * Mathf.Min(1, dt * 10);
            f.yaw = f.aimYaw = yaw;
            f.pitch = f.aimPitch = pitch;

            if (windT > 0) Wind(f, dt); else Grenade(m, f, foe);
            if (!skill.jet && f.cool <= 0 && skillT <= 0)
            {
                skillT = skill.id == "blitz" ? 0.1f : 0.4f + m.Rnd() * 0.6f;
                if (Wants(m, f, foe)) f.keys |= Keys.Skill;
            }

            // No route leads through houses. Whoever got into one goes back to where they came from
            int here = v.CellAt(f.x, f.z);
            if (here < 0 || v.home[here] == null) porch = new Vector2(f.x, f.z);
            else if (moving) way = porch;
            if (!moving) return;
            if (fence) f.keys |= Keys.Jump;
            float a = Num.Turn(yaw, YawTo(way.x - f.x, way.y - f.z));
            f.mz = Mathf.Cos(a);
            f.mx = -Mathf.Sin(a);
            stuckT += dt;
            if (stuckT > 0.8f)
            {
                if (Num.Long(f.x - px, f.z - pz) < 0.5f) { sideT = 0.4f; strafe = Side(m); f.keys |= Keys.Jump; }
                stuckT = 0;
                px = f.x;
                pz = f.z;
            }
            if (sideT > 0) f.mx = strafe;
            // Wait for fire on the way to die down instead of walking into it
            if (m.zones.Count > 0)
            {
                var me = new Vector2(f.x, f.z);
                if (Burns(m, f, me + (way - me).normalized * 1.6f) && !Burns(m, f, me)) f.mx = f.mz = 0;
            }
            // Spread out from team-mates walking the same line
            for (int k = f.squad * Match.Squad; k < f.id; k++)
            {
                var o = m.fighters[k];
                if (!o.alive || Mathf.Abs(o.x - f.x) >= 1.2f || Mathf.Abs(o.z - f.z) >= 1.2f) continue;
                f.mx *= 0.5f;
                f.mz *= 0.5f;
                break;
            }
        }

        static bool Burns(Match m, Fighter f, Vector2 at)
        {
            foreach (var z in m.zones) if (z.kind == Match.Stuff.Sauce && m.fighters[z.by].squad != f.squad && Num.Long(z.at.x - at.x, z.at.z - at.y) < z.r + 0.4f) return true;
            return false;
        }

        /// Where to aim for a sentry gun or a drone of the other side, as if somebody stood there.
        static Vector3? Post(Match m, Fighter f)
        {
            float reach = Mathf.Min(38, f.hand.w.reach);
            foreach (var q in m.drones)
                if (m.fighters[q.by].squad != f.squad && f.hand.w.kind is Way.Ray or Way.Flame && (q.at - f.Place).magnitude < reach && (q.id + f.id) % 3 != 0 && m.valley.CanSee(f.EyeAt, q.at)) return q.at - new Vector3(0, 1, 0);
            foreach (var s in m.sentries)
                if (m.fighters[s.by].squad != f.squad && Num.Long(s.at.x - f.x, s.at.z - f.z) < Match.SentryReach + 4 && m.valley.CanSee(f.EyeAt, s.at + new Vector3(0, Match.SentryEye, 0))) return s.at - new Vector3(0, 0.45f, 0);
            return null;
        }

        /// Whether this is a good moment for the skill of the class.
        bool Wants(Match m, Fighter f, Fighter foe)
        {
            bool any = foe != null;
            var id = f.kind.skill.id;
            switch (id)
            {
                case "command": return false;
                case "dash": return any && (f.hurt < 1 || m.Rnd() < 0.25f);
                case "blitz": return any ? Num.Long(foe.x - f.x, foe.z - f.z) > 3 : f.hurt < 0.5f;
                case "cloak": return any ? f.reload > 0 || f.hurt < 1 : moving && m.Rnd() < 0.35f;
                case "siege": return any && seenT > 0.6f && f.hurt < 1.5f;
                case "heal":
                case "scan":
                    foreach (var o in m.fighters)
                    {
                        float d = Num.Long(o.x - f.x, o.z - f.z);
                        if (o.alive && (id == "heal" ? o.squad == f.squad && o.hp < 60 && d < 3.5f : !any && o.squad != f.squad && d < 26)) return true;
                    }
                    return false;
                case "ammo":
                case "plates":
                    foreach (var o in m.fighters)
                        if (o.alive && o.squad == f.squad && (o.Place - f.Place).sqrMagnitude < 25 && (id == "ammo" ? o.hand.w.kind != Way.Melee && o.hand.spare < o.hand.Mag * 1.6f : o.armor < 30 && (any || f.hurt < 4 || o.hurt < 4))) return true;
                    return false;
                case "shroud": return any ? Num.Long(foe.x - f.x, foe.z - f.z) is > 2 and < 10 : f.hurt < 1 || (m.valley.PointAt(f.x, f.z) is var p && p >= 0 && m.flags[p].owner != f.squad && m.Rnd() < 0.3f);
                case "wall": return any && Num.Long(foe.x - f.x, foe.z - f.z) is > 3 and < 13;
                case "rover":
                case "drone": return !any && f.hurt > 5 && (!moving || m.Rnd() < 0.12f);
                case "sentry": return any ? seenT > 0.3f && m.Rnd() < 0.5f : !moving && m.Rnd() < 0.4f;
            }
            return any && f.hurt < 1;
        }

        /// Flies to the closest enemy, or to the next point, and lets go of a bomb above somebody.
        void Steer(Match m, Fighter f, Drone q, float dt)
        {
            if (q.ground) { Roll(m, f, q, dt); return; }
            // Somebody has found the pilot
            if (f.hurt < 0.6f || (q.bombs == 0 && q.t < 12)) { if (!f.pressed) f.keys |= Keys.Skill; return; }
            if ((m.tick + f.id) % 9 == 0 || (prey != null && !prey.alive))
            {
                prey = null;
                float near = 45;
                for (int n = (1 - f.squad) * Match.Squad; n < (2 - f.squad) * Match.Squad; n++)
                {
                    var o = m.fighters[n];
                    float d = Num.Long(o.x - q.at.x, o.z - q.at.z);
                    if (!o.alive || d >= near || Num.Long(o.x - f.x, o.z - f.z) > Drone.Reach || !(o.marked > 0 || m.Over(q, o))) continue;
                    near = d;
                    prey = o;
                }
            }
            var p = m.valley.points[aim >= 0 ? aim : m.Pick(m.flags.Count)];
            // A bomb needs about a second to get down
            var to = prey != null ? new Vector2(prey.x + prey.vx * 0.7f, prey.z + prey.vz * 0.7f) : new Vector2(p.x + Mathf.Cos(m.time * 0.5f) * 12, p.z + Mathf.Sin(m.time * 0.5f) * 12);
            // Never out of reach of the signal
            var way = to - new Vector2(f.x, f.z);
            if (way.magnitude > Drone.Reach * 0.86f) to = new Vector2(f.x, f.z) + way.normalized * (Drone.Reach * 0.86f);
            float dx = to.x - q.at.x, dz = to.y - q.at.z, far = Num.Long(dx, dz), want = YawTo(dx, dz), most = 3.5f * dt;
            if (far > 2) q.yaw += Mathf.Clamp(Num.Turn(q.yaw, want), -most, most);
            f.aimYaw = q.yaw;
            f.aimPitch = -0.7f;
            float a = Num.Turn(q.yaw, want), go = Mathf.Min(1, far / 5);
            f.mz = Mathf.Cos(a) * go;
            f.mx = -Mathf.Sin(a) * go;
            float high = q.at.y - m.valley.FloorAt(q.at.x, q.at.z);
            if (high < 8 || q.v.sqrMagnitude < 0.4f && far > 4) f.keys |= Keys.Jump;
            else if (high > 11) f.keys |= Keys.Slide;
            if (prey != null && far < 1.6f && m.Rnd() < 0.15f && m.Over(q, prey)) f.keys |= Keys.Fire;
        }

        float snagT, sideRoll;

        /// Drives the one on the ground along the way to the closest point, stops for enemies and shoots at them.
        void Roll(Match m, Fighter f, Drone q, float dt)
        {
            bool slow = Num.Long(q.v.x, q.v.z) < 0.7f;
            if (f.hurt < 0.6f || q.t < 1 || snagT > 5) { snagT = 0; if (!f.pressed) f.keys |= Keys.Skill; return; }
            if ((m.tick + f.id) % 9 == 0 || (prey != null && !prey.alive))
            {
                prey = null;
                float near = 34;
                for (int n = (1 - f.squad) * Match.Squad; n < (2 - f.squad) * Match.Squad; n++)
                {
                    var o = m.fighters[n];
                    float d = Num.Long(o.x - q.at.x, o.z - q.at.z);
                    if (!o.alive || o.Inside || d >= near || o.Unseen(q.at.x, q.at.z)) continue;
                    var p = new Vector3(o.x, o.y + 1 - o.Low * 0.6f, o.z);
                    if (!m.valley.CanSee(q.Muzzle, p) || m.Veiled(q.Muzzle, p)) continue;
                    near = d;
                    prey = o;
                }
            }
            float turn = 3 * dt, yaw = q.yaw;
            if (prey != null)
            {
                snagT = 0;
                var to = new Vector3(prey.x, prey.y + 1.1f - prey.Low * 0.7f, prey.z) - q.Muzzle;
                float off = Num.Turn(yaw, YawTo(to.x, to.z) + Mathf.Sin(m.time * 1.7f + f.id) * 0.03f);
                f.aimYaw = yaw + Mathf.Clamp(off, -turn, turn);
                f.aimPitch = Mathf.Atan2(to.y, Num.Long(to.x, to.z));
                if (Mathf.Abs(off) < 0.09f && q.bombs > 0) f.keys |= Keys.Fire;
                f.mx = Mathf.Sin(m.time * 0.9f + f.id) * 0.7f;
                return;
            }
            var way = m.valley.NextStep(q.at.x, q.at.z, aim >= 0 ? aim : 0);
            if (q.Far(f.Place) > Drone.Reach * 0.8f) way = new Vector2(f.x, f.z);
            float want = YawTo(way.x - q.at.x, way.y - q.at.z), a = Num.Turn(yaw, want);
            f.aimYaw = yaw + Mathf.Clamp(a, -turn, turn);
            f.aimPitch = 0;
            snagT = slow ? snagT + dt : 0;
            if (snagT > 1 && sideRoll <= 0) { sideRoll = 0.8f; strafe = Side(m); }
            sideRoll -= dt;
            f.mz = Mathf.Cos(a);
            f.mx = sideRoll > 0 ? strafe : -Mathf.Sin(a);
        }

        static float Side(Match m) => m.Rnd() < 0.5f ? -1 : 1;

        /// Nearest enemy in sight. Keeps a target for a moment after losing it.
        void LookAround(Match m, Fighter f, float dt)
        {
            if (f.blind > 0.3f) { seenT = 0; seen = null; return; }
            Fighter best = null;
            float close = 60;
            var from = f.EyeAt;
            for (int k = (1 - f.squad) * Match.Squad; k < (2 - f.squad) * Match.Squad; k++)
            {
                var o = m.fighters[k];
                if (!o.alive || o.Inside) continue;
                float dx = o.x - f.x, dz = o.z - f.z, d = Num.Long(dx, dz);
                if (d >= close || o.Unseen(f.x, f.z)) continue;
                if (d > 3 && Mathf.Abs(Num.Turn(yaw, YawTo(dx, dz))) > (o.id == foeId ? 2 : 1.05f)) continue;
                var to = new Vector3(o.x, o.y + 1.2f - o.Low, o.z);
                if (!m.valley.CanSee(from, to) || m.Veiled(f, from, to)) continue;
                best = o;
                close = d;
            }
            seen = best;
            if (best != null)
            {
                if (best.id != foeId) { foeId = best.id; seenT = 0; }
                lostT = 0;
                return;
            }
            lostT += dt;
            if (foeId >= 0 && lostT < 1.2f && m.fighters[foeId].alive) { alarm = new Vector2(m.fighters[foeId].x, m.fighters[foeId].z); alarmT = 1; }
            if (lostT > 2) { foeId = -1; seenT = 0; }
        }

        float windT, windYaw, windPitch;
        int windK;

        /// Holds a grenade back for a moment, then lets go.
        void Wind(Fighter f, float dt)
        {
            windT -= dt;
            f.aimYaw = windYaw;
            f.aimPitch = windPitch;
            f.keys = f.keys & ~(Keys.Fire | Keys.Zoom) | (windT > 0 ? Keys.Hold : Keys.Toss) | (Keys)(windK << Fighter.NadeBits);
        }

        /// Throws whatever fits the moment: something that hurts at a known enemy, cover or a flash before entering a point.
        void Grenade(Match m, Fighter f, Fighter foe)
        {
            if (fragT > 0 || !f.kind.Throws) return;
            fragT = 0.5f;
            var at = Vector3.zero;
            int[] kinds;
            if (foe != null) { if (m.Rnd() >= 0.3f) return; at = foe.Place; kinds = Hard; }
            // Somebody just went behind a corner
            else if (foeId >= 0 && lostT < 1.5f && alarmT > 0) { if (m.Rnd() >= 0.4f) return; at = new Vector3(alarm.x, 0, alarm.y); kinds = Corner; }
            else if (aim >= 0 && m.flags[aim].owner == 1 - f.squad && m.Rnd() < 0.4f) { at = new Vector3(m.valley.points[aim].x, 0, m.valley.points[aim].z); kinds = Cover; }
            else return;
            if (foe == null) at.y = m.valley.FloorAt(at.x, at.z);
            int have = 0;
            foreach (int q in kinds) if (f.nades[q] > 0) have++;
            float d = Num.Long(at.x - f.x, at.z - f.z);
            if (have == 0 || d < 6.5f || d > 20) return;
            int k = 0, pick = m.Pick(have);
            foreach (int q in kinds) if (f.nades[q] > 0 && pick-- == 0) k = q;
            float v = m.rules.nades[k].speed, arc = 0.5f * Mathf.Asin(Mathf.Min(1, 16 * d * 0.8f / (v * v)));
            // The arm goes back first
            (windT, windK, windYaw, windPitch) = (0.4f, k, YawTo(at.x - f.x, at.z - f.z) + (m.Rnd() - 0.5f) * 0.12f, Mathf.Max(-0.2f, arc - 0.2f + (at.y - f.y) / d));
            Wind(f, 0);
            fragT = 6 + m.Rnd() * 9;
        }

        /// Near points that are not theirs, or that somebody is taking from them, and not all the same one.
        int Plan(Match m, Fighter f)
        {
            if (m.Raids) return f.id == m.boss ? Stalk(m, f) : m.camp;
            int best = 0;
            float low = float.PositiveInfinity;
            for (int k = 0; k < m.flags.Count; k++)
            {
                var q = m.flags[k];
                int mates = 0;
                for (int n = f.squad * Match.Squad; n < (f.squad + 1) * Match.Squad; n++)
                {
                    var o = m.fighters[n];
                    if (o != f && !o.human && o.alive && o.brain.aim == k) mates++;
                }
                bool ours = q.owner == f.squad;
                float cost = near[k] + mates * (ours ? 22 : 11) + (ours && q.n[1 - f.squad] == 0 ? 55 : 0) - (aim == k ? 8 : 0) + m.Rnd() * 14;
                if (cost < low) { low = cost; best = k; }
            }
            return best;
        }

        /// Where to come back: the point of ours that is closest to where it is needed, or the base.
        public int Landing(Match m, Fighter f)
        {
            var v = m.valley;
            var b = v.spawns[f.squad][0];
            int home = v.CellAt(b.x, b.y);
            for (int k = 0; k < m.flags.Count; k++)
            {
                near[k] = Mathf.Min(Valley.Far, v.Distance(k, home));
                for (int q = 0; q < m.flags.Count; q++) if (m.CanSpawn(f.squad, q)) near[k] = Mathf.Min(near[k], v.Distance(k, v.points[q].cell));
            }
            int goal = Plan(m, f), best = -1, low = v.Distance(goal, home);
            for (int q = 0; q < m.flags.Count; q++)
            {
                int d = v.Distance(goal, v.points[q].cell);
                if (m.CanSpawn(f.squad, q) && d < low) { low = d; best = q; }
            }
            return best;
        }

        /// Decides where to walk and finds the next corner on the way.
        void Go(Match m, Fighter f, float dt)
        {
            var v = m.valley;
            int here = v.CellAt(f.x, f.z);
            if (m.Bombs) { stayCell -= dt; Siege(m, f, dt); return; }
            aimT -= dt;
            stayT -= dt;
            stayCell -= dt;
            // Detour for a crate that is close by
            foreach (var c in m.crates)
            {
                if (c.y >= 3 || (c.id + f.id) % 2 != 0 || Num.Long(c.x - f.x, c.z - f.z) >= 14 || !v.ClearWalk(f.x, f.z, c.x, c.z)) continue;
                moving = true;
                fence = false;
                way = new Vector2(c.x, c.z);
                return;
            }
            if (!(m.Raids && f.squad == 1) && Seek(m, f, dt)) return;
            // Nearly out: fetch an ammo box
            int points = m.flags.Count;
            if (f.hand.w.kind != Way.Melee && (f.slot > 0 || f.hand.ammo + f.hand.spare < f.hand.Mag))
            {
                if (box < 0 || m.boxes[box] > 0)
                {
                    box = -1;
                    int low = 40;
                    for (int k = 0; k < m.boxes.Length; k++)
                    {
                        int d = v.Distance(points + k, here);
                        if (m.boxes[k] <= 0 && d < low) { low = d; box = k; }
                    }
                }
                if (box >= 0) { Walk(v, f, points + box, v.goals[points + box]); return; }
            }
            else box = -1;

            if (m.Raids) { Raid(m, f, dt); return; }

            // Somebody who is taking a point sees it through, and one in four stays a while to guard it
            int at = v.PointAt(f.x, f.z);
            bool stay = false;
            if (at >= 0 && at == aim)
            {
                var q = m.flags[at];
                stay = q.owner != f.squad || q.n[1 - f.squad] > 0;
                if (!stay && stayT < -30) stayT = f.id % 4 == 3 ? 14 + m.Rnd() * 14 : 0;
                stay = stay || stayT > 0;
            }
            if (!stay && (aimT <= 0 || aim < 0))
            {
                aimT = 6 + m.Rnd() * 6;
                for (int k = 0; k < m.flags.Count; k++) near[k] = v.Distance(k, here);
                int old = aim;
                aim = Plan(m, f);
                if (aim != old) { cell = -1; stayT = -99; }
            }
            // Walk to a cell, stay a few seconds, then choose another
            if (cell < 0 || (here == cell && stayCell <= 0))
            {
                var cells = v.points[aim].cells;
                cell = cells[m.Pick(cells.Count)];
                stayCell = 1e9f;
            }
            if (here == cell && stayCell > 1e6f) stayCell = 2 + m.Rnd() * 4;
            Walk(v, f, aim, cell);
        }

        void Walk(Valley v, Fighter f, int goal, int target)
        {
            fence = false;
            moving = v.CellAt(f.x, f.z) != target;
            if (!moving) return;
            var to = v.Center(target);
            var me = new Vector2(f.x, f.z);
            if ((to - me).sqrMagnitude < 144 && v.ClearWalk(f.x, f.z, to.x, to.y)) { way = to; return; }
            way = v.NextStep(f.x, f.z, goal);
            var d = way - me;
            float far = Mathf.Max(0.01f, d.magnitude);
            if (v.CellAt(f.x, f.z) == v.goals[goal] && far < 0.7f)
            {
                way = to;
                d = way - me;
                far = Mathf.Max(0.01f, d.magnitude);
            }
            d /= far;
            fence = v.FenceNear(f.x + d.x * 0.5f, f.z + d.y * 0.5f, 0.5f);
        }
    }
}
