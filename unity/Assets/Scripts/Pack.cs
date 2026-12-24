using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Text;
using Unity.Collections;
using UnityEngine;
using UnityEngine.Rendering;

namespace Gunfire
{
    /// Reads the files that unity/tools/bake.ts writes: a table of contents, then plain numbers.
    public class Pack
    {
        struct Corner { public Vector3 pos; public uint nor; public ushort u, v; public Vector2 look; }
        struct Joint { public Corner c; public float pull; }

        public Dictionary<string, object> head;
        byte[] raw;
        readonly int from;

        public static Pack Load(string name)
        {
            var file = Resources.Load<TextAsset>(name);
            var p = new Pack(file.bytes);
            Resources.UnloadAsset(file);
            return p;
        }

        /// Text that was baked, such as lists of maps or icons.
        public static object Read(string name) => new Json(Resources.Load<TextAsset>(name).text).Read();

        public Pack(byte[] packed)
        {
            // The last four bytes of a gzip file say how long it is unpacked
            // The page of the browser version has unpacked the file already
            if (packed[0] != 0x1f || packed[1] != 0x8b) raw = packed;
            else raw = new byte[BitConverter.ToInt32(packed, packed.Length - 4)];
            if (raw != packed) using (var s = new GZipStream(new MemoryStream(packed), CompressionMode.Decompress))
                for (int at = 0, n; at < raw.Length && (n = s.Read(raw, at, raw.Length - at)) > 0; at += n) { }
            int size = BitConverter.ToInt32(raw, 0);
            head = (Dictionary<string, object>)new Json(Encoding.UTF8.GetString(raw, 4, size)).Read();
            from = 4 + size;
        }

        public static float F(object v) => (float)(double)v;
        public static int I(object v) => (int)(double)v;
        public static List<object> L(object v) => (List<object>)v;
        public static Dictionary<string, object> D(object v) => (Dictionary<string, object>)v;
        public static Vector3 V3(object v) { var q = L(v); return new Vector3(F(q[0]), F(q[1]), F(q[2])); }

        public byte[] Bytes(object at)
        {
            var q = L(at);
            var b = new byte[I(q[1])];
            Buffer.BlockCopy(raw, from + I(q[0]), b, 0, b.Length);
            return b;
        }

        public float[] Floats(object at)
        {
            var q = L(at);
            var b = new float[I(q[1]) / 4];
            Buffer.BlockCopy(raw, from + I(q[0]), b, 0, b.Length * 4);
            return b;
        }

        public int[] Ints(object at) { var q = L(at); return Ints(I(q[0]), I(q[1]) / 4); }

        /// Numbers from the middle of a list that starts at `first`.
        public int[] Ints(int first, int count)
        {
            var b = new int[count];
            Buffer.BlockCopy(raw, from + first, b, 0, count * 4);
            return b;
        }

        static uint Small(float x, float y, float z) =>
            (uint)(byte)(sbyte)Mathf.RoundToInt(x * 127) | (uint)(byte)(sbyte)Mathf.RoundToInt(y * 127) << 8 | (uint)(byte)(sbyte)Mathf.RoundToInt(z * 127) << 16;

        /// A shape with everything the shaders need, or null where nothing was drawn.
        public Mesh Shape(object what, Bounds? bounds = null, bool open = false)
        {
            if (what == null) return null;
            var d = D(what);
            float[] pos = Floats(d["pos"]), nor = Floats(d["nor"]), uv = Floats(d["uv"]), look = Floats(d["look"]);
            float[] pull = d.TryGetValue("pull", out var p) ? Floats(p) : null;
            int n = pos.Length / 3;
            var m = new Mesh();
            var parts = new List<VertexAttributeDescriptor> {
                new(VertexAttribute.Position, VertexAttributeFormat.Float32, 3), new(VertexAttribute.Normal, VertexAttributeFormat.SNorm8, 4),
                new(VertexAttribute.TexCoord0, VertexAttributeFormat.Float16, 2), new(VertexAttribute.TexCoord1, VertexAttributeFormat.Float32, 2) };
            if (pull != null) parts.Add(new(VertexAttribute.TexCoord2, VertexAttributeFormat.Float32, 1));
            m.SetVertexBufferParams(n, parts.ToArray());
            Corner At(int i) => new Corner {
                pos = new Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), nor = Small(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]),
                u = Mathf.FloatToHalf(uv[i * 2]), v = Mathf.FloatToHalf(uv[i * 2 + 1]), look = new Vector2(look[i * 2], look[i * 2 + 1]) };
            const MeshUpdateFlags quiet = MeshUpdateFlags.DontRecalculateBounds | MeshUpdateFlags.DontValidateIndices;
            if (pull == null)
            {
                using var a = new NativeArray<Corner>(n, Allocator.Temp, NativeArrayOptions.UninitializedMemory);
                var w = a;
                for (int i = 0; i < n; i++) w[i] = At(i);
                m.SetVertexBufferData(a, 0, 0, n, 0, quiet);
            }
            else
            {
                using var a = new NativeArray<Joint>(n, Allocator.Temp, NativeArrayOptions.UninitializedMemory);
                var w = a;
                for (int i = 0; i < n; i++) w[i] = new Joint { c = At(i), pull = pull[i] };
                m.SetVertexBufferData(a, 0, 0, n, 0, quiet);
            }
            Corners(m, Ints(d["ix"]), n, d.TryGetValue("bare", out var bare) ? I(bare) : 0);
            if (bounds != null) m.bounds = bounds.Value;
            else
            {
                var b = L(d["box"]);
                var box = new Bounds();
                box.SetMinMax(new Vector3(F(b[0]), F(b[1]), F(b[2])), new Vector3(F(b[3]), F(b[4]), F(b[5])));
                m.bounds = box;
            }
            // An open shape can still be changed
            m.UploadMeshData(!open);
            return m;
        }

        /// With `bare` the head is a part of its own at the end, which can be left out.
        static void Corners(Mesh m, int[] ix, int n, int bare = 0)
        {
            const MeshUpdateFlags quiet = MeshUpdateFlags.DontRecalculateBounds | MeshUpdateFlags.DontValidateIndices;
            if (n < 65536)
            {
                var s = new ushort[ix.Length];
                for (int i = 0; i < ix.Length; i++) s[i] = (ushort)ix[i];
                m.SetIndexBufferParams(ix.Length, IndexFormat.UInt16);
                m.SetIndexBufferData(s, 0, 0, s.Length, quiet);
            }
            else
            {
                m.SetIndexBufferParams(ix.Length, IndexFormat.UInt32);
                m.SetIndexBufferData(ix, 0, 0, ix.Length, quiet);
            }
            m.subMeshCount = bare > 0 ? 2 : 1;
            m.SetSubMesh(0, new SubMeshDescriptor(0, bare > 0 ? bare : ix.Length), quiet);
            if (bare > 0) m.SetSubMesh(1, new SubMeshDescriptor(bare, ix.Length - bare), quiet);
        }

        /// A shape that is only corners.
        public Mesh Plain(object what)
        {
            var d = D(what);
            var pos = Floats(d["pos"]);
            var all = new Vector3[pos.Length / 3];
            for (int i = 0; i < all.Length; i++) all[i] = new Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
            var m = new Mesh { vertices = all };
            m.triangles = Ints(d["ix"]);
            m.RecalculateBounds();
            m.UploadMeshData(true);
            return m;
        }

        /// Gives the memory back once everything has been taken out.
        public void Close() { raw = null; head = null; }
    }

    /// Reads JSON into dictionaries, lists, doubles, strings and booleans.
    public class Json
    {
        /// Numbers, words, lists and dictionaries as text.
        public static string Write(object v)
        {
            var b = new StringBuilder();
            Write(b, v);
            return b.ToString();
        }

        static void Write(StringBuilder b, object v)
        {
            switch (v)
            {
                case null: b.Append("null"); break;
                case bool on: b.Append(on ? "true" : "false"); break;
                case float f: b.Append(((double)f).ToString("0.####", CultureInfo.InvariantCulture)); break;
                case double d: b.Append(d.ToString("0.####", CultureInfo.InvariantCulture)); break;
                case string text:
                    b.Append('"');
                    foreach (char c in text) if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < ' ') b.Append("\\u").Append(((int)c).ToString("x4")); else b.Append(c);
                    b.Append('"');
                    break;
                case System.Collections.IDictionary all:
                    b.Append('{');
                    bool first = true;
                    foreach (System.Collections.DictionaryEntry q in all) { if (!first) b.Append(','); first = false; Write(b, (string)q.Key); b.Append(':'); Write(b, q.Value); }
                    b.Append('}');
                    break;
                case System.Collections.IEnumerable list:
                    b.Append('[');
                    first = true;
                    foreach (var q in list) { if (!first) b.Append(','); first = false; Write(b, q); }
                    b.Append(']');
                    break;
                default: b.Append(v); break;
            }
        }

        readonly string s;
        int i;
        public Json(string text) { s = text; }

        void Skip() { while (i < s.Length && s[i] <= ' ') i++; }

        public object Read()
        {
            Skip();
            char c = s[i];
            if (c == '{')
            {
                var d = new Dictionary<string, object>();
                i++;
                for (Skip(); s[i] != '}'; Skip())
                {
                    if (s[i] == ',') { i++; Skip(); }
                    var k = Text();
                    Skip();
                    i++;
                    d[k] = Read();
                }
                i++;
                return d;
            }
            if (c == '[')
            {
                var l = new List<object>();
                i++;
                for (Skip(); s[i] != ']'; Skip())
                {
                    if (s[i] == ',') i++;
                    l.Add(Read());
                }
                i++;
                return l;
            }
            if (c == '"') return Text();
            if (c == 't') { i += 4; return true; }
            if (c == 'f') { i += 5; return false; }
            if (c == 'n') { i += 4; return null; }
            int a = i;
            while (i < s.Length && "+-.0123456789eE".IndexOf(s[i]) >= 0) i++;
            return double.Parse(s.Substring(a, i - a), CultureInfo.InvariantCulture);
        }

        string Text()
        {
            var b = new StringBuilder();
            for (i++; s[i] != '"'; i++)
            {
                if (s[i] != '\\') { b.Append(s[i]); continue; }
                i++;
                if (s[i] == 'u') { b.Append((char)Convert.ToInt32(s.Substring(i + 1, 4), 16)); i += 4; }
                else b.Append(s[i] == 'n' ? '\n' : s[i] == 't' ? '\t' : s[i]);
            }
            i++;
            return b.ToString();
        }
    }

    public static class Num
    {
        public const float Tau = Mathf.PI * 2;
        public static float Turn(float from, float to) { float d = (to - from) % Tau; return 2 * d % Tau - d; }
        public static float Between(float a, float b, float k) => a + Turn(a, b) * k;
        public static float Ease(float rate, float dt) => 1 - Mathf.Exp(-rate * dt);
        public static int Wrap(int a, int b) => (a % b + b) % b;
        public static float Mod(float a, float b) { float r = a % b; return r < 0 ? r + b : r; }
        public static float Long(float x, float z) => Mathf.Sqrt(x * x + z * z);
        public static Color Hex(int v, float a = 1) => new Color((v >> 16 & 255) / 255f, (v >> 8 & 255) / 255f, (v & 255) / 255f, a);
        public static Color With(this Color c, float a) => new Color(c.r, c.g, c.b, a);
        public static Color Light(this Color c, float k) => new Color(c.r + (1 - c.r) * k, c.g + (1 - c.g) * k, c.b + (1 - c.b) * k, c.a);
    }
}
