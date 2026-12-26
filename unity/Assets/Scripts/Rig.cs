using UnityEngine;

namespace Gunfire
{
    /// The camera behind the shoulder. Follows src/client/rig.ts of the browser game.
    public class Rig
    {
        public Vector3 place;
        public float back = 3.1f;
        float side = 0.72f;
        /// Height of the ground below and how far the head is lowered, both smooth.
        public float y, low;
        Vector2 at, to;
        bool known;

        public void Reset(float high) { known = false; y = high; back = 3.1f; side = 0.72f; }

        static float Free(Valley v, Vector3 o, Vector3 d, float far, float gap) => v.Raycast(o, d, far + gap, false) ? Mathf.Max(0, v.hitT - gap) : far;

        public void Third(Valley v, Vector3 p, float lower, float yaw, float pitch, bool zoomed, float dt)
        {
            low += (lower - low) * Num.Ease(12, dt);
            var now = new Vector2(p.x, p.z);
            if (!known || (now - at).magnitude >= 3) at = to = now;
            known = true;
            if (dt > 0) { var lag = (now - to) / (dt * 20); at = now - lag + (at - to + lag) * Mathf.Exp(-20 * dt); }
            to = now;
            y = Mathf.Clamp(y + (p.y - y) * Num.Ease(14, dt), p.y - 0.45f, p.y + 0.45f);
            var o = new Vector3(at.x, y + 1.72f - low, at.y);
            float s = Mathf.Sin(yaw), c = Mathf.Cos(yaw), wide = zoomed ? 0.62f : 0.72f;
            var right = new Vector3(c, 0, -s);
            float hardSide = Free(v, o, right, wide, 0.2f), beside = side;
            side += (Mathf.Min(wide, Free(v, o, right, wide, 0.45f)) - side) * Num.Ease(10, dt);
            side = Mathf.Max(Mathf.Min(side, hardSide), beside - 9 * dt);
            var from = o + right * side;
            float far = zoomed ? 1.9f : 3.1f;
            var d = new Vector3(s * Mathf.Cos(pitch), -Mathf.Sin(pitch), c * Mathf.Cos(pitch));
            float hard = Free(v, from, d, far, 0.15f), soft = hard;
            for (float q = -0.9f; q < 1; q += 1.8f)
            {
                // Fan out from the shoulder, so nearby corners count before they block
                float a = Mathf.Atan2(q, far), ca = Mathf.Cos(a), sa = Mathf.Sin(a);
                soft = Mathf.Min(soft, Mathf.Max(0.5f, Free(v, from, new Vector3(d.x * ca + d.z * sa, d.y, d.z * ca - d.x * sa), far, 0.25f)));
            }
            float was = back;
            back += (soft - back) * Num.Ease(soft < back ? 14 : 4, dt);
            back = Mathf.Max(Mathf.Min(back, hard), was - 14 * dt);
            place = from + d * back;
            place.y = Mathf.Max(0.25f, place.y);
        }
    }
}
