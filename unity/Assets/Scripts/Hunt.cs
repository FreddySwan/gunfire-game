using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// Hide and seek: one side looks like things that lie around on the map, the other has to find them. A class of its own for the wishes of
    /// bots is further below. Nobody holds points here, and whoever hides carries no weapon and has one life.
    public partial class Match
    {
        /// Seconds to hide while the seeker sees nothing, and to find everybody.
        public const float HideFor = 25, SeekFor = 210;
        const float Reach = 14, MissCosts = 2, FindBrings = 40;

        public bool hunt;
        /// The seeker still waits with closed eyes.
        public bool Hiding => hunt && phase == Phase.Live && left > SeekFor;
        public bool Frozen(Fighter f) => phase != Phase.Live || (Bombs && (stage == Stage.Lull || worker == f.id)) || (Hiding && f.squad == 0);
        public bool Hides(Fighter f) => hunt && f.squad == 1;
        public Valley.Decoy Looks(Fighter f) => f.lure > 0 && f.lure <= valley.decoys.Length ? valley.decoys[f.lure - 1] : null;

        /// How many are still hidden.
        public int Hidden { get { int n = 0; foreach (var f in fighters) if (f.squad == 1 && !f.gone && f.alive) n++; return n; } }

        /// Class and weapons are the same for everybody on a side.
        void Outfit(Fighter f)
        {
            var c = rules.classes[f.squad == 0 ? 0 : Medic];
            f.kind = f.nextKind = f.baseKind = c;
            f.arm = f.nextArm = f.baseArm = 0;
            f.armor = f.cool = f.act = 0;
            f.hp = c.hp;
            for (int k = 0; k < 4; k++) f.nades[k] = 0;
            ArmWith(f, c.arms[0], false);
            int keep = f.squad == 0 ? 0 : f.packs.Count - 1;
            var p = f.packs[keep];
            f.packs.Clear();
            f.packs.Add(p);
            HoldArm(f, 0);
            f.lure = f.squad == 1 && valley.decoys.Length > 0 ? 1 + Pick(valley.decoys.Length) : 0;
            f.veer = f.yaw;
        }

        /// A thing keeps its side towards the same place while whoever is in it looks around.
        protected static void Veer(Fighter f) { if (Num.Long(f.vx, f.vz) > 0.5f) f.veer = f.yaw; }

        /// What hands do in this game.
        void Play(Fighter f)
        {
            bool skill = f.Has(Keys.Skill) && f.cool <= 0;
            if (f.squad == 1)
            {
                Veer(f);
                if (skill && !f.pressed) Change(f);
                f.pressed = f.Has(Keys.Skill);
                return;
            }
            if (Hiding) return;
            if (skill) Listen(f);
            f.hand.spare = 999;
            Trigger(f);
        }

        /// Turns into the thing under the crosshair, or into any other one.
        void Change(Fighter f)
        {
            int n = valley.ItemOn(f.EyeAt, Dir(f.aimYaw, f.aimPitch), Reach);
            int kind = n >= 0 ? valley.items[n].kind : (f.lure + Pick(valley.decoys.Length - 1)) % valley.decoys.Length;
            Become(f, kind);
        }

        public void Become(Fighter f, int kind)
        {
            f.lure = kind + 1;
            f.cool = 1;
            events.Add(new Happening { what = What.Change, by = f.id, n = f.lure, a = f.Place });
        }

        /// Bells ring wherever somebody hides.
        void Listen(Fighter f)
        {
            f.cool = f.kind.skill.cool;
            events.Add(new Happening { what = What.Skill, by = f.id, n = rules.skills.FindIndex(s => s.id == "scan") });
            foreach (var o in fighters) if (o.squad == 1 && o.alive) events.Add(new Happening { what = What.Bell, by = o.id, a = o.Place + new Vector3(0, 0.6f, 0) });
        }

        /// Whether a ray meets the thing somebody has turned into, and how far away.
        bool Meets(Fighter f, Vector3 o, Vector3 d, out float t)
        {
            var q = Looks(f);
            t = 0;
            return q != null && Valley.Drum(f.Place, q.r, q.h, o, d, out t);
        }

        void Hunt()
        {
            int hidden = Hidden, seekers = 0;
            foreach (var f in fighters) if (f.squad == 0 && !f.gone) seekers++;
            if (hidden > 0 && seekers > 0 && left > 0) return;
            phase = Phase.Done;
            winner = hidden > 0 ? 1 : 0;
            foreach (var f in fighters) if (f.squad == 1 && f.alive) Earn(f, 300);
            events.Add(new Happening { what = What.Done, by = winner, late = left <= 0 });
        }
    }

    public partial class Brain
    {
        int den = -1, denItem = -1;
        Vector2 nook;
        bool settled;
        float roamT, lieT, fakeT;
        Vector3 fake;
        readonly float[] doubt = new float[16];

        void Play(Match m, Fighter f, float dt)
        {
            if (m.phase != Phase.Live || !f.alive) return;
            wait -= dt;
            if (f.squad == 1) Lurk(m, f, dt); else if (!m.Hiding) Search(m, f, dt);
        }

        /// The way to a goal and then to a place beside it. True once there.
        bool Reach(Match m, Fighter f, int goal, Vector2 to, float dt)
        {
            var v = m.valley;
            float far = Num.Long(to.x - f.x, to.y - f.z);
            if (far < 0.35f) return true;
            if ((m.tick + f.id) % Path == 0 || Num.Long(way.x - f.x, way.y - f.z) < 0.5f)
            {
                way = far < 16 && v.ClearWalk(f.x, f.z, to.x, to.y) ? to : v.NextStep(f.x, f.z, goal);
                int here = v.CellAt(f.x, f.z);
                fence = here >= 0 && v.FenceNear(f.x + (way.x - f.x) * 0.5f, f.z + (way.y - f.z) * 0.5f, 0.9f);
            }
            float want = YawTo(way.x - f.x, way.y - f.z);
            yaw += Mathf.Clamp(Num.Turn(yaw, want), -9 * dt, 9 * dt);
            float a = Num.Turn(yaw, want);
            f.mz = Mathf.Cos(a) * Mathf.Min(1, far + 0.2f);
            f.mx = -Mathf.Sin(a) * Mathf.Min(1, far + 0.2f);
            if (fence) f.keys |= Keys.Jump;
            stuckT += dt;
            sideT -= dt;
            if (stuckT > 0.8f)
            {
                if (Num.Long(f.x - px, f.z - pz) < 0.5f) { sideT = 0.4f; strafe = Side(m); f.keys |= Keys.Jump; }
                stuckT = 0;
                px = f.x;
                pz = f.z;
            }
            if (sideT > 0) f.mx = strafe;
            return false;
        }

        /// Looks for a thing to stand next to. The further from the seeker the better.
        void Den(Match m, Fighter f)
        {
            var v = m.valley;
            float top = float.NegativeInfinity;
            var foe = m.fighters[0];
            den = 0;
            denItem = -1;
            nook = v.Center(v.goals[0]);
            for (int n = 0; n < 24 && v.items.Length > 0; n++)
            {
                int k = m.Pick(v.items.Length);
                var q = v.items[k];
                float turn = m.Rnd() * Num.Tau, r = v.decoys[q.kind].r * 2 + 0.25f + m.Rnd() * 0.8f;
                var at = new Vector2(q.at.x + Mathf.Cos(turn) * r, q.at.z + Mathf.Sin(turn) * r);
                int c = v.CellAt(at.x, at.y), best = -1, low = 12;
                if (c < 0 || !v.Free(at.x, at.y, Fighter.Radius + 0.05f)) continue;
                for (int g = 0; g < v.goals.Length; g++) if (v.Distance(g, c) is var far && far < low) { low = far; best = g; }
                if (best < 0) continue;
                var mid = v.Center(v.goals[best]);
                if (!v.ClearWalk(mid.x, mid.y, at.x, at.y)) continue;
                float like = m.Rnd() * 14 + Mathf.Min(24, Num.Long(at.x - foe.x, at.y - foe.z)) * (f.hurt < 3 ? 1 : 0.3f);
                foreach (var o in m.fighters) if (o != f && o.squad == 1 && o.alive && Num.Long(o.x - at.x, o.z - at.y) < 5) like -= 14;
                if (like <= top) continue;
                (top, den, denItem, nook) = (like, best, k, at);
            }
            settled = false;
            lieT = 22 + m.Rnd() * 40;
        }

        void Lurk(Match m, Fighter f, float dt)
        {
            if (wait > 0) return;
            var v = m.valley;
            if (den < 0) Den(m, f);
            float near = 99;
            bool seen = false;
            foreach (var o in m.fighters)
            {
                if (o.squad == 1 || !o.alive || m.Hiding) continue;
                near = Mathf.Min(near, Num.Long(o.x - f.x, o.z - f.z));
                if ((m.tick + f.id) % Look == 0 && Num.Long(o.x - f.x, o.z - f.z) < 24 && v.CanSee(o.EyeAt, f.Place + new Vector3(0, 0.8f, 0))) seen = true;
            }
            if ((m.tick + f.id) % Look == 0) moving = seen;
            if (settled)
            {
                lieT -= dt;
                if (f.hurt < 0.4f && near < 30) { Den(m, f); return; }
                // Sometimes somebody loses their nerve while nobody looks
                if (lieT < 0) { if (!moving && near > 14 && m.left > 12) Den(m, f); else lieT = 5; }
                return;
            }
            // Whoever is on the way stands still like a thing while the seeker looks
            if (moving && f.hurt > 3 && near > 5 && !m.Hiding) { f.yaw = f.aimYaw = yaw; return; }
            settled = Reach(m, f, den, nook, dt);
            if (settled && denItem >= 0 && f.lure != v.items[denItem].kind + 1) m.Become(f, v.items[denItem].kind);
            f.yaw = f.aimYaw = yaw;
            f.pitch = f.aimPitch = 0;
        }

        void Search(Match m, Fighter f, float dt)
        {
            var v = m.valley;
            var sk = Skills[m.level];
            roamT -= dt;
            skillT -= dt;
            fakeT -= dt;
            if ((m.tick + f.id) % Look == 0)
            {
                float step = dt * Look, top = 1;
                Fighter best = null;
                foreach (var o in m.fighters)
                {
                    if (o.squad == 0 || !o.alive) { doubt[o.id] = 0; continue; }
                    float dx = o.x - f.x, dz = o.z - f.z, d = Num.Long(dx, dz);
                    bool see = d < 26 && (d < 2 || Mathf.Abs(Num.Turn(yaw, YawTo(dx, dz))) < 0.95f) && v.CanSee(f.EyeAt, o.Place + new Vector3(0, 0.6f, 0));
                    float pace = Num.Long(o.vx, o.vz), smart = 0.8f + m.level * 0.4f;
                    // Things that walk are easy to tell. The others only look a little wrong from close by
                    if (!see) doubt[o.id] = Mathf.Max(0, doubt[o.id] - step * 0.06f);
                    else doubt[o.id] = Mathf.Min(1.6f, doubt[o.id] + step * smart * (pace > 0.6f ? 1.6f * (1.2f - d / 26) : 0.75f * Mathf.Max(0, 1 - d / 15)) + (o.hurt < 1 ? step * 2 : 0));
                    if (see && doubt[o.id] >= top) { top = doubt[o.id]; best = o; }
                }
                seen = best;
            }
            if (f.cool <= 0 && skillT <= 0 && seen == null)
            {
                f.keys |= Keys.Skill;
                skillT = 6 + m.Rnd() * 14;
                // Goes where one of the bells was
                var some = m.fighters.FindAll(o => o.squad == 1 && o.alive);
                if (some.Count > 0) { var o = some[m.Pick(some.Count)]; Head(m, f, new Vector2(o.x + (m.Rnd() - 0.5f) * 8, o.z + (m.Rnd() - 0.5f) * 8)); }
            }
            Vector3? post = seen != null && seen.alive ? seen.Place + new Vector3(0, (m.Looks(seen)?.h ?? 1.5f) * 0.55f, 0) : fakeT > 0 ? fake : null;
            if (post is Vector3 at)
            {
                seenT += dt;
                float dx = at.x - f.x, dz = at.z - f.z, d = Num.Long(dx, dz);
                if ((errT -= dt) <= 0)
                {
                    errT = 0.3f + m.Rnd() * 0.3f;
                    ex = (m.Rnd() - 0.5f) * 1.6f * sk[1];
                    ey = (m.Rnd() - 0.5f) * 0.8f * sk[1];
                }
                float want = YawTo(dx, dz) + ex;
                yaw += Mathf.Clamp(Num.Turn(yaw, want), -sk[2] * dt, sk[2] * dt);
                pitch += (Mathf.Atan2(at.y - f.EyeAt.y, d) + ey - pitch) * Mathf.Min(1, dt * 12);
                bool on = Mathf.Abs(Num.Turn(yaw, want)) < 0.08f;
                if (seenT > sk[0] + 0.2f && on && m.Rnd() < sk[3] && (f.hp > 24 || seen != null && seen.hurt < 1.5f)) f.keys |= Keys.Fire;
                if (d > 8 && v.ClearWalk(f.x, f.z, at.x, at.z)) f.mz = 0.8f;
            }
            else
            {
                seenT = 0;
                if (den < 0 || roamT <= 0 || Reach(m, f, den, nook, dt))
                {
                    if (den >= 0 && v.items.Length > 0 && m.Rnd() < 0.45f)
                        for (int n = 0; n < 12; n++)
                        {
                            // Not everything that looks like somebody is somebody
                            var q = v.items[m.Pick(v.items.Length)];
                            if (Num.Long(q.at.x - f.x, q.at.z - f.z) > 12 || !v.CanSee(f.EyeAt, q.at + new Vector3(0, v.decoys[q.kind].h * 0.7f, 0))) continue;
                            fake = q.at + new Vector3(0, v.decoys[q.kind].h * 0.5f, 0);
                            fakeT = 1.1f;
                            break;
                        }
                    Head(m, f, v.Center(v.goals[m.Pick(v.goals.Length)]));
                }
                pitch += (-0.05f - pitch) * Mathf.Min(1, dt * 5);
                // Looks to both sides on the way
                float to = Mathf.Sin(m.time * 1.3f + f.id) * 0.5f;
                f.yaw = f.aimYaw = yaw + to;
                (f.mx, f.mz) = (f.mx * Mathf.Cos(to) + f.mz * Mathf.Sin(to), f.mz * Mathf.Cos(to) - f.mx * Mathf.Sin(to));
                f.pitch = f.aimPitch = pitch;
                if (f.hand.ammo < f.hand.Mag * 0.5f) f.keys |= Keys.Reload;
                return;
            }
            f.yaw = f.aimYaw = yaw;
            f.pitch = f.aimPitch = pitch;
        }

        /// Walks to the goal that is closest to a place.
        void Head(Match m, Fighter f, Vector2 to)
        {
            var v = m.valley;
            float low = float.PositiveInfinity;
            for (int g = 0; g < v.goals.Length; g++)
            {
                var c = v.Center(v.goals[g]);
                float d = Num.Long(c.x - to.x, c.y - to.y);
                if (d < low) { low = d; den = g; nook = c; }
            }
            roamT = 14;
        }
    }
}
