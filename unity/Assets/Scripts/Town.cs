using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// Draws the map. For every cell it is known beforehand which squares of the map can be seen from it, so the rest is not drawn at all.
    public class Town
    {
        const float Near = 22;
        static readonly Color[] Colors = { Num.Hex(0xe6e1d0), Num.Hex(0xc8622a), Num.Hex(0x3f7fb4) };
        static readonly int ColorId = Shader.PropertyToID("_Color");

        readonly Valley valley;
        readonly Transform root;
        public readonly Material surface;
        /// Triangles that the squares drawn right now hold, for tests.
        public int shown;
        readonly byte[] seen;
        readonly int row, step, nx, count;
        readonly float[] eyes;
        readonly Bounds[] box;
        readonly MeshRenderer[] parts;
        readonly int[] tris;
        readonly bool[] on;
        int cell = -2, band = -1;
        Vector3 looked = Vector3.positiveInfinity;
        readonly List<MeshRenderer> boxes = new();
        readonly List<(Renderer what, Vector3 at, float far)> small = new();
        readonly List<Material> rings = new(), cloths = new();
        readonly List<Transform> sheets = new();
        readonly float[] up;
        float[] empty;

        public static Material Make(string shader) => new Material(Resources.Load<Shader>("Shaders/" + shader));

        public Town(Pack p, Valley v)
        {
            valley = v;
            root = new GameObject("Town").transform;
            var d = p.head;
            Light(p, d);
            surface = Make("Surface");
            row = Pack.I(d["row"]);
            step = Pack.I(d["step"]);
            nx = Pack.I(d["nx"]);
            eyes = Pack.L(d["eyes"]).ConvertAll(Pack.F).ToArray();
            seen = p.Bytes(d["seen"]);
            var squares = Pack.L(d["squares"]);
            count = squares.Count;
            on = new bool[count * 3];
            box = new Bounds[count];
            parts = new MeshRenderer[count * 3];
            tris = new int[count * 3];
            for (int k = 0; k < count; k++)
            {
                var q = Pack.D(squares[k]);
                if (q["box"] != null)
                {
                    var b = Pack.L(q["box"]).ConvertAll(Pack.F);
                    box[k].SetMinMax(new Vector3(b[0], b[1], b[2]), new Vector3(b[3], b[4], b[5]));
                }
                for (int n = 0; n < 3; n++)
                {
                    var what = q[n == 0 ? "walls" : n == 1 ? "near" : "far"];
                    if (what == null) continue;
                    parts[k * 3 + n] = Add(p.Shape(what), surface);
                    parts[k * 3 + n].enabled = false;
                    tris[k * 3 + n] = Pack.I(Pack.D(what)["t"]);
                }
            }
            var ground = Make("Ground");
            var floors = Pack.L(d["floors"]).ConvertAll(Pack.V3);
            ground.SetFloat("_Wet", Pack.F(d["wet"]));
            ground.SetVector("_Base", floors[0]);
            ground.SetVector("_Dirt", floors[1]);
            ground.SetVector("_Slab", floors[2]);
            Add(p.Plain(d["earth"]), ground);
            Add(p.Shape(d["outside"]), surface);
            Add(p.Shape(d["rim"]), surface);

            var sun = Pack.D(d["sun"]);
            var sky = Make("Sky");
            sky.SetTexture("_Sky", Resources.Load<Texture2D>("Baked/sky"));
            sky.SetFloat("_Turn", Pack.F(sun["turn"]));
            sky.SetFloat("_Power", Pack.F(sun["sky"]));
            Add(Ball(32, 16, 10), sky);

            var ammo = p.Shape(d["ammo"]);
            foreach (var at in v.ammoSpots)
            {
                var m = Add(ammo, surface);
                m.transform.position = new Vector3(at.x, v.FloorAt(at.x, at.y), at.y);
                boxes.Add(m);
            }
            up = new float[v.points.Count];
            Points(p, d);
        }

        public MeshRenderer Add(Mesh mesh, Material mat, Transform to = null)
        {
            var o = new GameObject("Part");
            o.transform.SetParent(to ? to : root, false);
            o.AddComponent<MeshFilter>().sharedMesh = mesh;
            var r = o.AddComponent<MeshRenderer>();
            Bare(r, mat);
            return r;
        }

        public static void Bare(MeshRenderer r, Material mat)
        {
            r.sharedMaterial = mat;
            r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            r.receiveShadows = false;
            r.lightProbeUsage = UnityEngine.Rendering.LightProbeUsage.Off;
            r.reflectionProbeUsage = UnityEngine.Rendering.ReflectionProbeUsage.Off;
            r.motionVectorGenerationMode = MotionVectorGenerationMode.ForceNoMotion;
        }

        static Mesh Ball(int around, int high, float r)
        {
            var at = new List<Vector3>();
            var ix = new List<int>();
            for (int j = 0; j <= high; j++)
                for (int i = 0; i <= around; i++)
                {
                    float a = i * Num.Tau / around, b = Mathf.PI * j / high;
                    at.Add(new Vector3(Mathf.Cos(a) * Mathf.Sin(b), Mathf.Cos(b), Mathf.Sin(a) * Mathf.Sin(b)) * r);
                    if (i == around || j == high) continue;
                    int k = j * (around + 1) + i;
                    ix.AddRange(new[] { k, k + 1, k + around + 1, k + 1, k + around + 2, k + around + 1 });
                }
            return new Mesh { vertices = at.ToArray(), triangles = ix.ToArray(), bounds = new Bounds(Vector3.zero, Vector3.one * 4000) };
        }

        /// Tells all shaders about the sun, the haze and the map of shadows.
        static void Light(Pack p, Dictionary<string, object> d)
        {
            var g = Pack.D(d["ground"]);
            var sun = Pack.D(d["sun"]);
            var shade = new Texture2D(Pack.I(g["w"]), Pack.I(g["h"]), TextureFormat.RGBA32, false, true) { wrapMode = TextureWrapMode.Clamp, filterMode = FilterMode.Bilinear };
            shade.LoadRawTextureData(p.Bytes(g["data"]));
            shade.Apply(false, true);
            Shader.SetGlobalTexture("_ShadeMap", shade);
            Shader.SetGlobalTexture("_Pictures", Resources.Load<Texture2DArray>("Baked/surfaces"));
            Shader.SetGlobalVector("_SunDir", Pack.V3(sun["dir"]));
            Shader.SetGlobalVector("_SunLight", Pack.V3(sun["color"]) * (Pack.F(sun["power"]) * 0.8f / Mathf.PI));
            Shader.SetGlobalVector("_HazeColor", Pack.V3(sun["fog"]));
            // Soft spots, eight points of the picture for each of them
            var rng = new System.Random(7);
            var dots = new byte[32 * 32 * 2];
            rng.NextBytes(dots);
            var px = new Color32[256 * 256];
            for (int y = 0; y < 256; y++)
                for (int x = 0; x < 256; x++)
                {
                    int i = x / 8, j = y / 8;
                    float u = Mathf.SmoothStep(0, 1, x % 8 / 8f), w = Mathf.SmoothStep(0, 1, y % 8 / 8f);
                    byte At(int k)
                    {
                        float a = Mathf.Lerp(dots[(j * 32 + i) * 2 + k], dots[(j * 32 + (i + 1) % 32) * 2 + k], u);
                        float b = Mathf.Lerp(dots[((j + 1) % 32 * 32 + i) * 2 + k], dots[((j + 1) % 32 * 32 + (i + 1) % 32) * 2 + k], u);
                        return (byte)Mathf.Lerp(a, b, w);
                    }
                    px[y * 256 + x] = new Color32(At(0), At(1), 0, 255);
                }
            var soft = new Texture2D(256, 256, TextureFormat.RGBA32, true, true) { wrapMode = TextureWrapMode.Repeat };
            soft.SetPixels32(px);
            soft.Apply(true, true);
            Shader.SetGlobalTexture("_NoiseMap", soft);
        }

        /// A ring on the ground, a box of radios and a flag at every capture point.
        void Points(Pack p, Dictionary<string, object> d)
        {
            var beacon = p.Shape(d["beacon"]);
            var pole = new Mesh();
            {
                var at = new Vector3[14];
                var nor = new Vector3[14];
                var ix = new List<int>();
                for (int i = 0; i <= 6; i++)
                {
                    float a = i * Num.Tau / 6;
                    var n = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
                    at[i * 2] = n * 0.065f;
                    at[i * 2 + 1] = n * 0.045f + Vector3.up * 6.7f;
                    nor[i * 2] = nor[i * 2 + 1] = n;
                    if (i < 6) ix.AddRange(new[] { i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3 });
                }
                pole.vertices = at;
                pole.normals = nor;
                pole.triangles = ix.ToArray();
            }
            var cloth = new Mesh();
            {
                var at = new Vector3[18];
                var nor = new Vector3[18];
                var ix = new List<int>();
                for (int i = 0; i <= 8; i++)
                {
                    at[i * 2] = new Vector3(i * 2.1f / 8, -0.65f, 0);
                    at[i * 2 + 1] = new Vector3(i * 2.1f / 8, 0.65f, 0);
                    nor[i * 2] = nor[i * 2 + 1] = Vector3.forward;
                    if (i < 8) ix.AddRange(new[] { i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3 });
                }
                cloth.vertices = at;
                cloth.normals = nor;
                cloth.triangles = ix.ToArray();
                cloth.bounds = new Bounds(new Vector3(1.05f, 0, 0), new Vector3(2.2f, 1.6f, 1));
            }
            var steel = Make("Flag");
            steel.SetColor(ColorId, Num.Hex(0x8f958f));
            foreach (var o in Pack.L(d["points"]))
            {
                var q = Pack.D(o);
                float x = Pack.F(q["x"]), z = Pack.F(q["z"]);
                var place = new Vector3(x, valley.FloorAt(x, z), z);
                var paint = Make("Ring");
                rings.Add(paint);
                small.Add((Add(p.Plain(q["rim"]), paint), place, 75));
                var flag = new GameObject("Flag").transform;
                flag.SetParent(root, false);
                flag.position = place;
                Add(pole, steel, flag);
                var radio = Add(beacon, surface, flag);
                radio.transform.localPosition = new Vector3(0, 0, 0.42f);
                radio.transform.localScale = Vector3.one * 0.9f;
                small.Add((radio, place, 40));
                var wave = Make("Flag");
                wave.SetFloat("_Wave", 1);
                cloths.Add(wave);
                sheets.Add(Add(cloth, wave, flag).transform);
            }
        }

        /// Shows who holds the points.
        public void Flags(List<Match.Flag> flags, float dt)
        {
            for (int k = 0; k < flags.Count; k++)
            {
                var q = flags[k];
                up[k] += (Mathf.Abs(q.lean) - up[k]) * Num.Ease(6, dt);
                sheets[k].localPosition = new Vector3(0, 2.6f + 3.15f * up[k], 0);
                cloths[k].SetColor(ColorId, Colors[q.lean < 0 ? 1 : q.lean > 0 ? 2 : 0]);
                bool fought = q.n[0] > 0 && q.n[1] > 0;
                rings[k].SetColor(ColorId, Colors[q.owner + 1].With(fought ? 0.45f + 0.4f * Mathf.Sin(Time.time * 9) : 0.75f));
            }
        }

        public void Boxes(float[] left) { empty = left; for (int k = 0; k < boxes.Count; k++) Box(k); }

        void Box(int k) => boxes[k].enabled = (empty == null || empty[k] <= 0) && (boxes[k].transform.position - looked).sqrMagnitude < 3600;

        /// Which square of the map a place belongs to.
        int Square(float x, float z) => Mathf.Clamp((int)(z / Valley.Cell) / step, 0, count / nx - 1) * nx + Mathf.Clamp((int)(x / Valley.Cell) / step, 0, nx - 1);

        public bool InSight(float x, float z) => on[Square(x, z) * 3];

        /// Works out what can be seen from here. Only does something when the camera has moved a little.
        public void Look(Vector3 eye)
        {
            int c = valley.CellAt(eye.x, eye.z), b = 0;
            while (b < eyes.Length && eye.y > eyes[b] + 0.05f) b++;
            if (c == cell && b == band && (eye - looked).sqrMagnitude < 2) return;
            cell = c;
            band = b;
            looked = eye;
            // Inside a wall or high up nothing is known, so everything counts
            bool known = c >= 0 && b < eyes.Length && valley.heights[c] != Valley.Wall;
            int at = known ? (b * valley.w * valley.h + c) * row : 0;
            shown = 0;
            for (int k = 0; k < count; k++)
            {
                bool see = !known || (seen[at + (k >> 3)] >> (k & 7) & 1) == 1, close = see && box[k].SqrDistance(eye) < Near * Near;
                Show(k * 3, see);
                Show(k * 3 + 1, close);
                Show(k * 3 + 2, see && !close);
            }
            foreach (var q in small) q.what.enabled = (q.at - eye).sqrMagnitude < q.far * q.far;
            for (int k = 0; k < boxes.Count; k++) Box(k);
        }

        void Show(int n, bool yes)
        {
            if (yes) shown += tris[n];
            if (on[n] == yes) return;
            on[n] = yes;
            if (parts[n]) parts[n].enabled = yes;
        }
    }
}
