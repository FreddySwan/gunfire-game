using UnityEngine;

namespace Gunfire
{
    /// Bombs that stick to vehicles and walls. Whoever carries them has to walk up close.
    public partial class Match
    {
        public const int BySticky = 96;
        public const float StickyT = 3, StickyReach = 2.4f;
        /// What one does to the vehicle it sticks to, on top of the explosion.
        const float StickyHard = 420;

        /// Where a bomb would stick: on an enemy vehicle next to somebody, or on a wall right in front of them that can break.
        public bool CanStick(Fighter f, out Car on, out Vector3 at)
        {
            on = null;
            at = default;
            if (f.charges <= 0 || !f.alive || f.Inside || f.toss > 0 || phase != Phase.Live || AtBomb(f) > 0) return false;
            float near = StickyReach;
            foreach (var c in cars)
            {
                float d = c.Gap(f.x, f.z);
                if (!c.Alive || c.Up || d >= near || Mathf.Abs(c.at.y - f.y) > 2.2f || Ours(c, f) || Crew(c) < 0) continue;
                near = d;
                on = c;
            }
            if (on != null)
            {
                // On the closest place of its side, at the height of the chest
                var q = on.Local(f.x, f.z);
                var to = new Vector2(Mathf.Clamp(q.x, -on.make.wide, on.make.wide), Mathf.Clamp(q.y, -on.make.along, on.make.along));
                at = new Vector3(to.x, Mathf.Min(1.15f, on.make.tall * 0.55f), to.y);
                return true;
            }
            var eye = f.EyeAt;
            var way = Dir(f.aimYaw, f.aimPitch);
            if (!valley.Raycast(eye, way, StickyReach)) return false;
            float far = valley.hitT;
            var side = valley.hitN;
            int prop = valley.PropHit(eye, way, far);
            if (prop < 0 || valley.props[prop].tough <= 0) return false;
            at = eye + way * far + side * 0.04f;
            return true;
        }

        /// Sticks one on. True when there was something to stick it to.
        bool Stick(Fighter f)
        {
            if (!CanStick(f, out var on, out var at)) return false;
            f.charges--;
            f.toss = 0.6f;
            var q = new Shell { id = ++next, by = f.id, sticks = true, fuse = StickyT, dmg = 90, blast = 4.6f, hard = StickyHard, w = BySticky, at = at, was = at };
            if (on != null) { q.seek = on.id; q.pin = at; q.at = q.was = on.Point(at.x, at.y, at.z); }
            shells.Add(q);
            Say(What.Toss, f.id, 0, 0, BySticky);
            return true;
        }

        /// One step of a bomb that sticks somewhere. True when it goes off.
        bool Ticks(Shell q)
        {
            var c = CarOf(q.seek);
            if (c != null) q.at = c.Point(q.pin.x, q.pin.y, q.pin.z);
            if (q.fuse > 0) return false;
            var by = fighters[q.by];
            // Away from the surface a little, so that it does not shield everything behind it
            var mid = c != null ? c.Mid : q.at;
            var from = c != null ? q.at + (q.at - new Vector3(mid.x, q.at.y, mid.z)).normalized * 0.15f : q.at;
            if (c != null) Wound(c, q.hard * (c.make.boom > 0.8f ? 1 : 0.9f), by, q.at, q.w);
            Explode(from, q.blast, q.dmg, by, q.w);
            return true;
        }
    }

    public partial class Brain
    {
        /// Runs up to a vehicle with a bomb. True while that is where the way leads.
        bool Sticks(Match m, Fighter f)
        {
            if (f.charges <= 0 || prey2 == null || !prey2.Alive || prey2.Up) return false;
            float d = prey2.Gap(f.x, f.z);
            if (d > 26 || !m.valley.ClearWalk(f.x, f.z, prey2.at.x, prey2.at.z)) return false;
            if (d < Match.StickyReach - 0.4f) { f.keys |= Keys.Use; return false; }
            way = new Vector2(prey2.at.x, prey2.at.z);
            moving = true;
            fence = false;
            return true;
        }
    }
}
