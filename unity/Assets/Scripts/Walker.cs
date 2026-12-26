using UnityEngine;

namespace Gunfire
{
    /// The legs of the boss. Every foot stays where it stands until the body has moved on, then it takes a step to where the body will be.
    public class Walker
    {
        /// Where a leg hangs on the hull, how long its links are, how high the ankle is, and where the heel sits above and behind it.
        const float HipX = 0.86f, HipY = 2.55f, Link = 1.15f, Ankle = 0.36f, HeelUp = 0.55f, HeelBack = 0.5f;
        const float StepT = 0.44f, Far = 0.5f, Lift = 0.62f;

        class Leg
        {
            public Transform thigh, shin, heel, foot;
            /// Where the foot stands or comes from, where it goes, and which way it looks.
            public Vector3 from, to;
            public float yaw, yawTo, k = 1;
        }

        readonly Leg[] legs = { new(), new() };
        readonly Transform hull;
        float low, sway, down;
        bool placed;
        int last;

        /// `add` hangs a part of the model on a joint.
        public Walker(Transform root, Transform body, System.Action<string, Transform> add)
        {
            hull = body;
            foreach (var l in legs)
            {
                Transform Joint(string part) { var o = new GameObject(part).transform; o.SetParent(root, false); add(part, o); return o; }
                (l.thigh, l.shin, l.heel, l.foot) = (Joint("thigh"), Joint("shin"), Joint("heel"), Joint("foot"));
            }
        }

        static Vector3 Side(float yaw) => new(Mathf.Cos(yaw), 0, -Mathf.Sin(yaw));

        /// Moves the legs of a body that stands at a place. Gives back where a foot has just come down, if any did.
        public Vector3? Update(Valley valley, Vector3 at, float yaw, Vector3 speed, bool dead, float dt)
        {
            Vector3? landed = null;
            Vector3 On(int n, Vector3 ahead)
            {
                var p = at + Side(yaw) * ((n * 2 - 1) * HipX) + ahead;
                p.y = valley.FloorAt(p.x, p.z);
                // Not onto a wall or down from a roof
                if (Mathf.Abs(p.y - at.y) > 1.4f) p.y = at.y;
                return p;
            }
            if (!placed || (legs[0].to - at).sqrMagnitude > 36)
            {
                placed = true;
                low = at.y;
                for (int n = 0; n < 2; n++) { legs[n].from = legs[n].to = On(n, Vector3.zero); legs[n].yaw = legs[n].yawTo = yaw; legs[n].k = 1; }
            }
            for (int n = 0; n < 2; n++)
            {
                var l = legs[n];
                if (l.k < 1)
                {
                    l.k = Mathf.Min(1, l.k + dt / StepT);
                    // The goal moves along as long as the foot is up
                    if (l.k < 0.7f) l.to = On(n, speed * ((1 - l.k) * StepT + StepT * 0.5f));
                    if (l.k >= 1) { l.from = l.to; l.yaw = l.yawTo; landed = l.to; }
                    continue;
                }
                var other = legs[1 - n];
                var rest = On(n, Vector3.zero);
                float off = Num.Long(rest.x - l.to.x, rest.z - l.to.z), turn = Mathf.Abs(Num.Turn(l.yaw, yaw));
                if (dead || other.k < 1 || off < Far && turn < 0.35f || last == n && Num.Long(On(1 - n, Vector3.zero).x - other.to.x, On(1 - n, Vector3.zero).z - other.to.z) > off) continue;
                l.k = 0;
                l.yawTo = yaw;
                last = n;
            }
            down = Mathf.MoveTowards(down, dead ? 1 : 0, dt * 1.4f);
            // The body follows the ground slowly, sinks a little in the middle of every step and leans over the leg that stands
            low += (at.y - low) * Num.Ease(6, dt);
            float up = legs[0].k < 1 ? legs[0].k : legs[1].k < 1 ? legs[1].k : 1, side = legs[0].k < 1 ? 1 : legs[1].k < 1 ? -1 : 0;
            sway += (side * Mathf.Sin(Mathf.Min(1, up) * Mathf.PI) - sway) * Num.Ease(9, dt);
            float ease = down * down;
            hull.localPosition = new Vector3(sway * 0.1f, low - at.y - 0.1f * Mathf.Abs(sway) - ease * 1.35f, 0);
            hull.localRotation *= Quaternion.Euler(-ease * 17, 0, -sway * 2.2f + ease * 9);
            var back = new Vector3(Mathf.Sin(yaw), 0, Mathf.Cos(yaw));
            for (int n = 0; n < 2; n++)
            {
                var l = legs[n];
                float k = l.k * l.k * (3 - 2 * l.k), rise = Mathf.Sin(l.k * Mathf.PI), ay = Num.Between(l.yaw, l.yawTo, k);
                var foot = Vector3.Lerp(l.from, l.to, k) + new Vector3(0, rise * Lift, 0);
                var ankle = foot + new Vector3(0, Ankle, 0);
                var hip = hull.TransformPoint(new Vector3((n * 2 - 1) * HipX, HipY, 0));
                var hock = ankle + new Vector3(0, HeelUp, 0) + back * HeelBack;
                // The two upper links bend forward at the knee
                var d = hock - hip;
                float far = Mathf.Clamp(d.magnitude, 0.3f, Link * 1.995f);
                hock = hip + d.normalized * far;
                var bend = Vector3.ProjectOnPlane(-back, d).normalized;
                var knee = (hip + hock) / 2 + bend * Mathf.Sqrt(Mathf.Max(0, Link * Link - far * far / 4));
                Hang(l.thigh, hip, knee, back);
                Hang(l.shin, knee, hock, back);
                Hang(l.heel, hock, ankle, back);
                l.foot.SetPositionAndRotation(foot, Quaternion.Euler(-rise * 16, ay * Mathf.Rad2Deg, 0));
            }
            return landed;
        }

        /// Puts a link between two joints. Its own way is down.
        static void Hang(Transform link, Vector3 from, Vector3 to, Vector3 back)
        {
            var up = (from - to).normalized;
            link.SetPositionAndRotation(from, Quaternion.LookRotation(Vector3.ProjectOnPlane(back, up), up));
        }
    }
}
