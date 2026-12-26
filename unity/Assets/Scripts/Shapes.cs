using System.Collections.Generic;
using Unity.Collections;
using UnityEngine;
using UnityEngine.Rendering;

namespace Gunfire
{
    /// The part of a file that is drawn. The game server has no use for it.
    public partial class Pack
    {
        struct Corner { public Vector3 pos; public uint nor; public ushort u, v; public Vector2 look; }
        struct Joint { public Corner c; public float pull; }

        public static Pack Load(string name)
        {
            var file = Resources.Load<TextAsset>(name);
            var p = new Pack(file.bytes);
            Resources.UnloadAsset(file);
            return p;
        }

        /// Text that was baked, such as lists of maps or icons.
        public static object Read(string name) => new Json(Resources.Load<TextAsset>(name).text).Read();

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

        /// A shape that is only corners. The empty second set is for the ground, whose shader reads it: browsers fill a missing one with ones.
        public Mesh Plain(object what)
        {
            var d = D(what);
            var pos = Floats(d["pos"]);
            var all = new Vector3[pos.Length / 3];
            for (int i = 0; i < all.Length; i++) all[i] = new Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
            var m = new Mesh { vertices = all, uv = new Vector2[all.Length] };
            m.triangles = Ints(d["ix"]);
            // The world is mirrored, so they come out upside down
            m.RecalculateNormals();
            m.normals = System.Array.ConvertAll(m.normals, n => -n);
            m.RecalculateBounds();
            m.UploadMeshData(true);
            return m;
        }
    }
}
