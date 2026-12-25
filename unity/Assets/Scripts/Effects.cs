using System.Collections.Generic;
using System.Runtime.InteropServices;
using Unity.Collections;
using UnityEngine;
using UnityEngine.Rendering;

namespace Gunfire
{
    /// Bullets in flight, flashes, smoke, dust and marks. Everything lies in one list that is drawn with one call.
    public class Effects
    {
        const int Most = 220, Marks = 70, Room = Marks + Most + 420;
        const int Soft = 0, Star = 1, Streak = 2, Shaded = 3, Mark = 4, Flames = 5, Plus = 6, Blazes = 7;

        /// Colour, how many metres a second, length and width of the bullets of a weapon. The rest look like the rifle's.
        static readonly Dictionary<string, (Color color, float fast, float tail, float wide)> Shots = new() {
            ["hose"] = (new Color(0.55f, 0.9f, 1), 46, 1.3f, 0.07f), ["calmer"] = (new Color(0.5f, 1, 0.7f), 110, 1, 0.02f), ["labeler"] = (new Color(1, 0.45f, 0.3f), 150, 3, 0.024f),
            ["woofer"] = (new Color(1, 0.9f, 0.7f), 210, 9, 0.045f), ["postcard"] = (new Color(1, 0.9f, 0.7f), 200, 7, 0.034f), ["ghost"] = (new Color(0.8f, 0.9f, 1), 190, 4, 0.02f),
            ["whisper"] = (new Color(0.6f, 0.8f, 1), 120, 1, 0.016f), ["mounted"] = (new Color(1, 0.75f, 0.35f), 170, 5, 0.035f), ["autocannon"] = (new Color(1, 0.6f, 0.25f), 150, 6, 0.075f) };

        class Bit
        {
            public int kind;
            public Vector3 at, v, end, normal;
            public float size, grow, turn, life, all, pull, tail;
            public Color color;
        }

        [StructLayout(LayoutKind.Sequential)]
        struct Corner { public Vector3 at; public Color32 color; public Vector3 st; }

        readonly Valley valley;
        readonly Bit[] bits = new Bit[Most];
        int live, mark, marks, n;
        readonly Mesh mesh = new();
        /// The same things again, turned to the small camera above. Only made while somebody looks through it.
        readonly Mesh mesh2 = new();
        readonly MeshRenderer shown2;
        bool two;
        Vector3 right2, up2;
        /// How large and how turned each spot is that faces the eye. Everything else has a size of 0.
        readonly Vector2[] round = new Vector2[Room];
        readonly Material mat = Town.Make("Fx");
        NativeArray<Corner> list = new(Room * 4, Allocator.Persistent);
        Vector3 right, up, eye;

        static float Rnd() => Random.value;
        static float Rnd(float a, float b) => Random.Range(a, b);

        public Effects(Valley v, Town town)
        {
            valley = v;
            for (int k = 0; k < Most; k++) bits[k] = new Bit();
            foreach (var mesh in new[] { mesh, mesh2 }) Form(mesh);
            town.Add(mesh, mat).gameObject.layer = Above.Main;
            shown2 = town.Add(mesh2, mat);
            shown2.gameObject.layer = Above.Own;
            shown2.enabled = false;
            n = Marks;
        }

        static void Form(Mesh mesh)
        {
            mesh.MarkDynamic();
            mesh.SetVertexBufferParams(Room * 4, new VertexAttributeDescriptor(VertexAttribute.Position), new VertexAttributeDescriptor(VertexAttribute.Color, VertexAttributeFormat.UNorm8, 4), new VertexAttributeDescriptor(VertexAttribute.TexCoord0));
            var ix = new ushort[Room * 6];
            for (int k = 0; k < Room; k++)
                for (int q = 0; q < 6; q++) ix[k * 6 + q] = (ushort)(k * 4 + (q == 0 || q == 3 ? 0 : q == 1 ? 1 : q == 5 ? 3 : 2));
            mesh.SetIndexBufferParams(ix.Length, IndexFormat.UInt16);
            mesh.SetIndexBufferData(ix, 0, 0, ix.Length);
            mesh.subMeshCount = 1;
        }

        public void Close() { list.Dispose(); Object.Destroy(mesh); Object.Destroy(mesh2); Object.Destroy(mat); }

        public void Watch(Vector3 at, Vector3 r, Vector3 u) { eye = at; right = r; up = u; }

        /// The second camera, which has to ask again for every picture.
        public void Watch2(Vector3 at, Vector3 r, Vector3 u) { two = true; right2 = r; up2 = u; }

        Bit New(int kind, Vector3 at, float size, Color color, float life)
        {
            var b = live < Most ? bits[live++] : bits[Random.Range(0, Most)];
            b.kind = kind;
            b.at = at;
            b.v = b.normal = b.end = Vector3.zero;
            b.size = size;
            b.grow = b.pull = 0;
            b.tail = 1;
            b.turn = Rnd() * Num.Tau;
            b.color = color;
            b.life = b.all = life;
            return b;
        }

        public void Puff(Vector3 at, Vector3 v, float size, float life, Color color, float grow = 1.5f) { var b = New(Soft, at, size, color, life); b.v = v; b.grow = grow; }

        public void Flash(Vector3 at, float size = 0.34f) => New(Star, at, size * Rnd(0.8f, 1.2f), new Color(1, 0.55f, 0.2f), 0.05f);

        /// `late` is how many metres the bullet has flown before it gets here.
        public void Bullet(Vector3 from, Vector3 to, Vector3 normal, string id, bool small = false, float late = 0)
        {
            var d = to - from;
            float far = d.magnitude;
            if (far < 0.5f) return;
            var how = Shots.TryGetValue(id, out var q) ? q : (color: new Color(1, 0.82f, 0.45f), fast: small ? 150 : 165, tail: small ? 2.2f : 4, wide: 0.022f);
            var b = New(Streak, from, how.wide, how.color, 0);
            b.v = d / far * how.fast;
            b.all = far / how.fast;
            b.life = b.all + late / how.fast;
            b.at -= b.v / how.fast * late;
            b.tail = how.tail;
            b.end = to;
            b.normal = normal;
        }

        public void Spark(Vector3 at, Vector3 v, Color color, float life)
        {
            var b = New(Streak, at, 0.012f, color, life * Rnd(0.6f, 1));
            b.v = v;
            b.pull = 9;
            b.tail = 0;
        }

        public void Struck(Vector3 at, Vector3 from)
        {
            var d = (from - at).normalized;
            for (int k = 0; k < 3; k++) Puff(at + d * 0.25f, d * 0.8f + new Vector3(Rnd() - 0.5f, Rnd() * 0.6f, Rnd() - 0.5f), 0.09f, 0.35f, new Color(0.5f, 0.44f, 0.34f, 0.65f));
        }

        public void Boom(Vector3 at, float r = 4.2f)
        {
            New(Star, at, 0.8f * r, new Color(1, 0.5f, 0.15f), 0.12f);
            New(Soft, at, 1.2f, new Color(1, 0.75f, 0.4f, 0.9f), 0.14f).grow = 14;
            for (int k = 0; k < 11; k++)
            {
                float a = k * 0.571f, c = Mathf.Cos(a), s = Mathf.Sin(a);
                Puff(at + new Vector3(c, Rnd(), s) * 0.5f, new Vector3(c * 2.2f, 1 + Rnd() * 1.6f, s * 2.2f), 0.7f, 1.1f + Rnd() * 0.7f, new Color(0.36f, 0.34f, 0.31f, 0.62f), 1.4f);
            }
            for (int k = 0; k < 14; k++) Spark(at, new Vector3(Rnd() - 0.5f, Rnd() * 0.7f, Rnd() - 0.5f) * 22, new Color(1, 0.6f, 0.2f), 0.5f);
            float y = valley.GroundBelow(at.x, at.y, at.z);
            if (at.y - y < 1) Stick(new Vector3(at.x, y, at.z), Vector3.up, 1.3f);
        }

        static Vector3 Any(float low) => new Vector3(Rnd() - 0.5f, Rnd() * low, Rnd() - 0.5f);

        /// An empty case that flies out of a weapon.
        public void Shell(Vector3 at, Vector3 side, bool red)
        {
            var b = New(Streak, at, 0.011f, red ? new Color(0.75f, 0.2f, 0.12f, 0) : new Color(0.85f, 0.62f, 0.2f, 0), 0.55f);
            b.v = side * Rnd(1.6f, 2.6f) + new Vector3(0, Rnd(1.6f, 2.6f), 0);
            b.pull = 9;
            b.tail = -0.05f;
        }

        /// Pieces of a crate, a sentry gun or of somebody's clothes.
        public void Pieces(Vector3 at, int count, float fast, params Color[] colors)
        {
            for (int k = 0; k < count; k++)
            {
                var b = New(Streak, at + (Any(1) - new Vector3(0, 0.5f, 0)) * 0.5f, Rnd(0.02f, 0.045f), colors[k % colors.Length].With(0), Rnd(0.5f, 0.9f));
                b.v = Any(0.8f) * fast;
                b.pull = 12;
                b.tail = -0.12f;
            }
        }

        /// The white burst of a flashbang.
        public void Sparkle(Vector3 at)
        {
            New(Star, at, 4.5f, new Color(1, 0.98f, 0.9f), 0.16f);
            for (int k = 0; k < 6; k++) Puff(at, new Vector3(Mathf.Cos(k * 1.05f) * 3, 1, Mathf.Sin(k * 1.05f) * 3), 0.4f, 1.2f, new Color(0.88f, 0.9f, 0.9f, 0.5f));
            for (int k = 0; k < 16; k++) Spark(at, Any(0.7f) * 22, new Color(1, 0.95f, 0.8f), 0.4f);
        }

        /// A tongue of fire that flies along and grows until it goes out after `far` metres.
        public void Blaze(Vector3 at, Vector3 d, float far, float size)
        {
            float fast = 19 * Rnd(0.9f, 1.1f);
            var b = New(Blazes, at, size * 0.18f, new Color(1, Rnd(0.36f, 0.5f), 0.08f, 0.85f), far / fast);
            b.v = d * fast;
            b.pull = -1.5f;
            b.grow = size / b.life;
        }

        // Fire, smoke and light that are there for as long as somebody asks for them. Before Update().
        public void Flame(Vector3 at, float tall, float turn, Color color) => Spot(Flames, at, tall, turn, color);
        public void Cross(Vector3 at, float size, Color color) => Spot(Plus, at, size, 0, color);

        /// Leaves a mark where a bullet met something.
        void Hit(Bit b)
        {
            var q = b.normal;
            var end = b.end;
            if (q == Vector3.zero) return;
            Puff(end + q * 0.08f, q * 1.2f + new Vector3(0, 0.4f, 0), 0.1f, 0.5f, new Color(0.68f, 0.64f, 0.55f, 0.6f), 0.7f);
            if (Rnd() < 0.5f)
                for (int k = 0; k < 3; k++) Spark(end + q * 0.03f, (q + new Vector3(Rnd() - 0.5f, Rnd() - 0.5f, Rnd() - 0.5f) * 1.4f) * 4, new Color(1, 0.7f, 0.35f), 0.22f);
            Stick(end, q, 0.075f);
        }

        void Four(int k, Vector3 at, Vector3 a, Vector3 b, int kind, Color c)
        {
            Color32 q = c;
            list[k * 4] = new Corner { at = at - a - b, color = q, st = new Vector3(-1, -1, kind) };
            list[k * 4 + 1] = new Corner { at = at + a - b, color = q, st = new Vector3(1, -1, kind) };
            list[k * 4 + 2] = new Corner { at = at + a + b, color = q, st = new Vector3(1, 1, kind) };
            list[k * 4 + 3] = new Corner { at = at - a + b, color = q, st = new Vector3(-1, 1, kind) };
        }

        /// Marks stay at the front of the list, so that smoke and shade lie over them.
        void Stick(Vector3 at, Vector3 q, float size)
        {
            var a = Vector3.Cross(Mathf.Abs(q.x) < 0.5f ? Vector3.right : Vector3.up, q).normalized;
            var b = Vector3.Cross(q, a);
            float t = Rnd() * Num.Tau, s = Mathf.Sin(t) * size, c = Mathf.Cos(t) * size;
            Four(mark, at + q * 0.015f, a * c + b * s, b * c - a * s, Mark, new Color(0, 0, Rnd(), 1));
            mark = (mark + 1) % Marks;
            marks = Mathf.Min(Marks, marks + 1);
        }

        /// A round spot that faces the eye.
        void Spot(int kind, Vector3 at, float size, float turn, Color c)
        {
            if (n >= Room) return;
            float s = Mathf.Sin(turn) * size, o = Mathf.Cos(turn) * size;
            round[n] = new Vector2(o, s);
            Four(n++, at, right * o + up * s, up * o - right * s, kind, c);
            spots = Mathf.Max(spots, n);
        }

        int spots;

        public void Dot(Vector3 at, float size, Color c) => Spot(Soft, at, size, 0, c);

        /// The light around an energy blade, behind it as seen from the eye. While it cuts, some of the light stays in the air.
        public void Glow(Vector3 foot, Vector3 tip, bool cuts, float wide = 1)
        {
            var back = ((foot + tip) / 2 - eye).normalized * (0.05f * wide);
            float beat = 0.9f + 0.1f * Mathf.Sin(Time.time * 31);
            for (int k = 0; k < 16; k++)
            {
                var at = Vector3.Lerp(foot, tip, k / 15f);
                Dot(at + back, 0.085f * wide * (1 - k * 0.018f), new Color(0.05f, 0.42f, 1, 0.42f * beat));
                if (cuts && k % 2 == 1) New(Soft, at, 0.05f * wide, new Color(0.2f, 0.6f, 1, 0.5f), 0.16f);
            }
        }

        /// The soft shade under somebody. Asked for every frame, before Update().
        public void Shade(Vector3 at, float size)
        {
            float y = valley.GroundBelow(at.x, at.y, at.z);
            if (n < Room) Four(n++, new Vector3(at.x, y + 0.03f, at.z), new Vector3(size, 0, 0), new Vector3(0, 0, size), Shaded, new Color(0, 0, 0, Mathf.Clamp(0.55f - (at.y - y) * 0.3f, 0, 0.55f)));
        }

        public void Update(float dt)
        {
            for (int k = 0; k < live;)
            {
                var b = bits[k];
                b.life -= dt;
                if (b.life <= 0)
                {
                    // Out of the list first, because a hit adds new ones
                    bits[k] = bits[--live];
                    bits[live] = b;
                    if (b.kind == Streak && b.tail > 0) Hit(b);
                    continue;
                }
                k++;
                b.at += b.v * dt;
                b.v.y -= b.pull * dt;
                if (b.kind == Streak)
                {
                    if (n >= Room) continue;
                    // Turns its wide side to the eye, and never gets thinner than a point of the screen
                    if (b.life > b.all) continue;
                    float fast = Mathf.Max(b.v.magnitude, 0.001f), tail = b.tail > 0 ? Mathf.Min(b.tail, fast * (b.all - b.life) + 0.2f) : b.tail == 0 ? 0.03f * fast : -b.tail;
                    Vector3 d = b.v / fast * tail, to = b.at - eye;
                    Four(n++, b.at - d / 2, Vector3.Cross(d, to).normalized * Mathf.Max(b.size, to.magnitude * 0.0012f), d / 2, Streak, b.color);
                }
                else if (b.kind == Blazes)
                {
                    // White hot at first, red at the end
                    b.size += b.grow * dt;
                    float hot = b.life / b.all;
                    Spot(Soft, b.at, b.size * 1.25f, b.turn, new Color(0.5f + 0.5f * hot, b.color.g * (0.2f + 1.1f * hot), 0.03f + 0.3f * hot * hot, Mathf.Min(1, hot * 2.2f) * 0.68f));
                    if (hot > 0.4f) Spot(Flames, b.at + up * (b.size * 0.3f), b.size * (0.8f + 0.5f * hot), Mathf.Sin(b.turn) * 0.7f, new Color(1, b.color.g * 0.7f, 0.05f, 0.5f * hot));
                }
                else if (b.kind == Star) Spot(Star, b.at, b.size, b.turn, b.color);
                else
                {
                    b.v *= 1 - Mathf.Min(1, dt * 2);
                    b.size += b.grow * dt;
                    Spot(Soft, b.at, b.size, b.turn, b.color.With(b.color.a * b.life / b.all));
                }
            }
            Send(mesh);
            shown2.enabled = two;
            if (two)
                for (int k = Marks; k < n; k++)
                {
                    var q = round[k];
                    if (q == Vector2.zero) continue;
                    var c = list[k * 4];
                    Four(k, (c.at + list[k * 4 + 2].at) / 2, right2 * q.x + up2 * q.y, up2 * q.x - right2 * q.y, (int)c.st.z, c.color);
                }
            if (two) Send(mesh2);
            for (int k = Marks; k < spots; k++) round[k] = Vector2.zero;
            two = false;
            spots = 0;
            n = Marks;
        }

        void Send(Mesh mesh)
        {
            const MeshUpdateFlags quiet = MeshUpdateFlags.DontRecalculateBounds | MeshUpdateFlags.DontValidateIndices | MeshUpdateFlags.DontNotifyMeshUsers;
            mesh.SetVertexBufferData(list, 0, 0, n * 4, 0, quiet);
            mesh.SetSubMesh(0, new SubMeshDescriptor(0, n * 6), quiet);
            mesh.bounds = new Bounds(new Vector3(valley.w, 0, valley.h), new Vector3(valley.w * 2 + 250, 300, valley.h * 2 + 250));
        }
    }
}
