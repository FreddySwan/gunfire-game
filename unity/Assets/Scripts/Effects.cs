using System.Runtime.InteropServices;
using Unity.Collections;
using UnityEngine;
using UnityEngine.Rendering;

namespace Gunfire
{
    /// Bullets in flight, flashes, smoke, dust and marks. Everything lies in one list that is drawn with one call.
    public class Effects
    {
        const int Most = 220, Marks = 70, Room = Marks + Most + 40;
        const int Soft = 0, Star = 1, Streak = 2, Shaded = 3, Mark = 4;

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
        NativeArray<Corner> list = new(Room * 4, Allocator.Persistent);
        Vector3 right, up, eye;

        static float Rnd() => Random.value;
        static float Rnd(float a, float b) => Random.Range(a, b);

        public Effects(Valley v, Town town)
        {
            valley = v;
            for (int k = 0; k < Most; k++) bits[k] = new Bit();
            mesh.MarkDynamic();
            mesh.SetVertexBufferParams(Room * 4, new VertexAttributeDescriptor(VertexAttribute.Position), new VertexAttributeDescriptor(VertexAttribute.Color, VertexAttributeFormat.UNorm8, 4), new VertexAttributeDescriptor(VertexAttribute.TexCoord0));
            var ix = new ushort[Room * 6];
            for (int k = 0; k < Room; k++)
                for (int q = 0; q < 6; q++) ix[k * 6 + q] = (ushort)(k * 4 + (q == 0 || q == 3 ? 0 : q == 1 ? 1 : q == 5 ? 3 : 2));
            mesh.SetIndexBufferParams(ix.Length, IndexFormat.UInt16);
            mesh.SetIndexBufferData(ix, 0, 0, ix.Length);
            mesh.subMeshCount = 1;
            town.Add(mesh, Town.Make("Fx"));
            n = Marks;
        }

        public void Close() => list.Dispose();

        public void Watch(Vector3 at, Vector3 r, Vector3 u) { eye = at; right = r; up = u; }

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

        public void Flash(Vector3 at, float size) => New(Star, at, size * Rnd(0.8f, 1.2f), new Color(1, 0.55f, 0.2f), 0.05f);

        public void Bullet(Vector3 from, Vector3 to, Vector3 normal, bool rifle)
        {
            var d = to - from;
            float far = d.magnitude;
            if (far < 0.5f) return;
            var b = New(Streak, from, 0.022f, new Color(1, 0.82f, 0.45f), 0);
            b.v = d / far * (rifle ? 165 : 150);
            b.life = b.all = far / b.v.magnitude;
            b.tail = rifle ? 4 : 2.2f;
            b.end = to;
            b.normal = normal;
        }

        void Spark(Vector3 at, Vector3 v, Color color, float life)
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

        public void Boom(Vector3 at)
        {
            New(Star, at, 3.4f, new Color(1, 0.5f, 0.15f), 0.12f);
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
            Four(n++, at, right * o + up * s, up * o - right * s, kind, c);
        }

        public void Dot(Vector3 at, float size, Color c) => Spot(Soft, at, size, 0, c);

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
                    float fast = b.v.magnitude, tail = b.tail > 0 ? Mathf.Min(b.tail, fast * (b.all - b.life) + 0.2f) : 0.03f * fast;
                    Vector3 d = b.v / fast * tail, to = b.at - eye;
                    Four(n++, b.at - d / 2, Vector3.Cross(d, to).normalized * Mathf.Max(b.size, to.magnitude * 0.0012f), d / 2, Streak, b.color);
                }
                else if (b.kind == Star) Spot(Star, b.at, b.size, b.turn, b.color);
                else
                {
                    b.v *= 1 - Mathf.Min(1, dt * 2);
                    b.size += b.grow * dt;
                    Spot(Soft, b.at, b.size, b.turn, b.color.With(b.color.a * b.life / b.all));
                }
            }
            const MeshUpdateFlags quiet = MeshUpdateFlags.DontRecalculateBounds | MeshUpdateFlags.DontValidateIndices | MeshUpdateFlags.DontNotifyMeshUsers;
            mesh.SetVertexBufferData(list, 0, 0, n * 4, 0, quiet);
            mesh.SetSubMesh(0, new SubMeshDescriptor(0, n * 6), quiet);
            mesh.bounds = new Bounds(new Vector3(122, 0, 122), new Vector3(500, 300, 500));
            n = Marks;
        }
    }
}
