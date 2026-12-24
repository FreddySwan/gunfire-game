using UnityEngine;

namespace Gunfire
{
    /// Decisions of a bot. It fills in the same wishes that a player's screen and keys do. Follows src/sim/bots.ts of the browser game.
    public class Brain
    {
        /// Seconds before the first shot, error of the aim, turning speed, and how often the trigger is pulled.
        static readonly float[][] Skills = { new[] { 0.75f, 0.085f, 4.5f, 0.45f }, new[] { 0.45f, 0.05f, 6.5f, 0.6f }, new[] { 0.26f, 0.028f, 10, 0.8f } };
        /// Bots look around and check their way this often, in steps, and take turns with it.
        const int Look = 4, Path = 6;

        public int aim = -1;
        public Fighter seen;
        public bool moving;
        public Vector2 way;
        float yaw, pitch, seenT, lostT = 9, lookT, stayCell, aimT, stayT, strafe = 1, strafeT, ex, ey, errT, stuckT, px, pz, sideT, wait, alarmT, fragT, dashT;
        int foeId = -1, cell = -1, box = -1;
        bool duck, fence;
        Vector2 alarm;
        readonly int[] near = new int[16];

        /// Starts a new life.
        public void Wake(Match m, Fighter f)
        {
            yaw = f.yaw;
            pitch = stayT = alarmT = seenT = 0;
            foeId = aim = cell = box = -1;
            seen = null;
            lostT = 9;
            moving = false;
            way = new Vector2(f.x, f.z);
            fragT = 3 + m.Rnd() * 5;
            dashT = 2 + m.Rnd() * 6;
            wait = m.Rnd() * (m.phase == Phase.Live ? 0.4f : 1.5f);
        }

        public void Replan() => aimT = Mathf.Min(aimT, 0.5f);

        public void OnHurt(Fighter by) { alarm = new Vector2(by.x, by.z); alarmT = 1.5f; }

        static float YawTo(float dx, float dz) => Mathf.Atan2(-dx, -dz);

        public void Think(Match m, Fighter f, float dt)
        {
            f.keys = Keys.None;
            f.mx = f.mz = 0;
            if (m.phase != Phase.Live) return;
            var v = m.valley;
            if (!f.alive) { if (!f.ready) m.Deploy(f, Landing(m, f)); return; }
            wait -= dt;
            if (wait > 0) return;
            int turn = m.tick + f.id;
            if (turn % Look == 0) LookAround(m, f, dt * Look);
            if (seen != null && !seen.alive) seen = null;
            var foe = seen;
            if (foe != null) seenT += dt;
            fragT -= dt;
            dashT -= dt;
            alarmT -= dt;
            sideT -= dt;

            var sk = Skills[m.level];
            var g = m.GunOf(f);
            float wantYaw = yaw, wantPitch = 0;
            if (foe != null)
            {
                moving = false;
                float dx = foe.x - f.x, dz = foe.z - f.z, d = Num.Long(dx, dz);
                errT -= dt;
                if (errT <= 0)
                {
                    errT = 0.25f + m.Rnd() * 0.3f;
                    float calm = Num.Long(f.vx, f.vz) < 1.5f ? 0.7f : 1, quick = 1 + Mathf.Max(0, Num.Long(foe.vx, foe.vz) - 6) * 0.35f;
                    float e = sk[1] * calm * quick * (1 + 1 / (0.6f + seenT));
                    ex = (m.Rnd() - 0.5f) * 2 * e;
                    ey = (m.Rnd() - 0.5f) * e;
                }
                wantYaw = YawTo(dx, dz) + ex;
                wantPitch = Mathf.Atan2(foe.y + 1 - foe.Low * 0.6f - f.y - Fighter.Eye + f.Low, d) + ey;
                if (seenT > sk[0] && Mathf.Abs(Num.Turn(yaw, wantYaw)) < 0.12f && d < g.reach && m.Rnd() < sk[3]) f.keys |= Keys.Fire;
                strafeT -= dt;
                if (strafeT <= 0)
                {
                    strafeT = 0.5f + m.Rnd() * 0.9f;
                    strafe = Side(m);
                    float r = m.Rnd();
                    if (r < 0.08f) f.keys |= Keys.Jump;
                    else if (r < 0.2f && d > 5) f.keys |= Keys.Slide;
                    duck = r > 0.7f && d > 9 && v.CanSee(new Vector3(f.x, f.y + 0.95f, f.z), new Vector3(foe.x, foe.y + 1.1f, foe.z));
                }
                if (duck) f.keys |= Keys.Crouch;
                f.mx = strafe * 0.75f;
                f.mz = d > 15 ? 0.7f : d < 8 ? -0.6f : 0;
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
                if (f.ammo[f.slot] < g.mag * 0.4f) f.keys |= Keys.Reload;
            }

            float most = sk[2] * dt;
            yaw += Mathf.Clamp(Num.Turn(yaw, wantYaw) * Mathf.Min(1, dt * 12), -most, most);
            pitch += (wantPitch - pitch) * Mathf.Min(1, dt * 10);
            f.yaw = f.aimYaw = yaw;
            f.pitch = f.aimPitch = pitch;

            Grenade(m, f, foe);
            if (f.cool <= 0 && dashT <= 0)
            {
                dashT = 0.4f + m.Rnd() * 0.6f;
                if (foe != null && (f.hurt < 1 || m.Rnd() < 0.25f)) f.keys |= Keys.Skill;
            }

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

        static float Side(Match m) => m.Rnd() < 0.5f ? -1 : 1;

        /// Nearest enemy in sight. Keeps a target for a moment after losing it.
        void LookAround(Match m, Fighter f, float dt)
        {
            Fighter best = null;
            float close = 60;
            var from = f.EyeAt;
            for (int k = (1 - f.squad) * Match.Squad; k < (2 - f.squad) * Match.Squad; k++)
            {
                var o = m.fighters[k];
                if (!o.alive) continue;
                float dx = o.x - f.x, dz = o.z - f.z, d = Num.Long(dx, dz);
                if (d >= close) continue;
                if (d > 3 && Mathf.Abs(Num.Turn(yaw, YawTo(dx, dz))) > (o.id == foeId ? 2 : 1.05f)) continue;
                if (!m.valley.CanSee(from, new Vector3(o.x, o.y + 1.2f - o.Low, o.z))) continue;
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

        void Grenade(Match m, Fighter f, Fighter foe)
        {
            if (fragT > 0 || f.frags <= 0) return;
            fragT = 0.5f;
            Vector2 at;
            float y;
            if (foe != null && m.Rnd() < 0.3f) { at = new Vector2(foe.x, foe.z); y = foe.y; }
            else if (foe == null && foeId >= 0 && lostT < 1.5f && alarmT > 0 && m.Rnd() < 0.4f) { at = alarm; y = m.valley.FloorAt(at.x, at.y); }
            else return;
            float d = Num.Long(at.x - f.x, at.y - f.z);
            if (d < 6.5f || d > 20) return;
            float arc = 0.5f * Mathf.Asin(Mathf.Min(1, 16 * d * 0.8f / (Match.FragSpeed * Match.FragSpeed)));
            f.aimYaw = YawTo(at.x - f.x, at.y - f.z) + (m.Rnd() - 0.5f) * 0.12f;
            f.aimPitch = Mathf.Max(-0.2f, arc - 0.2f + (y - f.y) / d);
            f.keys = f.keys & ~Keys.Fire | Keys.Toss;
            fragT = 6 + m.Rnd() * 9;
        }

        /// Near points that are not theirs, or that somebody is taking from them, and not all the same one.
        int Plan(Match m, Fighter f)
        {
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
            aimT -= dt;
            stayT -= dt;
            stayCell -= dt;
            // Nearly out: fetch an ammo box
            if (f.slot > 0 || f.ammo[0] + f.spare[0] < m.guns[0].mag)
            {
                if (box < 0 || m.boxes[box] > 0)
                {
                    box = -1;
                    int low = 40;
                    for (int k = 0; k < m.boxes.Length; k++)
                    {
                        int d = v.Distance(5 + k, here);
                        if (m.boxes[k] <= 0 && d < low) { low = d; box = k; }
                    }
                }
                if (box >= 0) { Walk(v, f, 5 + box, v.goals[5 + box]); return; }
            }
            else box = -1;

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
