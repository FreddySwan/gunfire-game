using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Gunfire
{
    /// Draws the map. For every cell it is known beforehand which squares of the map can be seen from it, so the rest is not drawn at all.
    public class Town
    {
        const float Near = 22;
        static readonly Color[] Colors = { Num.Hex(0xe6e1d0), Num.Hex(0xc8622a), Num.Hex(0x3f7fb4) };
        static readonly int ColorId = Shader.PropertyToID("_Color");

        readonly Valley valley;
        readonly Material soil;
        public readonly GameObject root;
        public readonly Material surface;
        public Transform surfaceRoot => root.transform;
        /// Triangles that the squares drawn right now hold, for tests.
        public int shown;
        readonly byte[] seen;
        readonly int row, step, nx, count;
        readonly float[] eyes;
        readonly Bounds[] box;
        /// Every square twice: with everything that stands there, and with rough copies for further away.
        readonly MeshRenderer[] parts;
        /// The ground and what lies around the map: always there.
        readonly List<MeshRenderer> fixtures = new();
        /// Something fell apart or was put back since the map was last drawn from above.
        public bool changed;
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
        /// For every prop that can break: the shapes that hold it, where its corners start in them, and the corners.
        readonly Dictionary<int, List<(Mesh mesh, int from, int[] ix)>> cuts = new();
        readonly List<Mesh> rubble = new();
        readonly Dictionary<int, MeshRenderer> heaps = new();
        /// Everything that has to be thrown away together with the map.
        static readonly List<Object> keep = new();

        public static Material Make(string shader) => new Material(Resources.Load<Shader>("Shaders/" + shader));

        static Texture2D noise;

        static T Keep<T>(T what) where T : Object { if (what) keep.Add(what); return what; }

        public Town(Pack p, Valley v, Texture2D picture)
        {
            valley = v;
            root = new GameObject("Town");
            var d = p.head;
            Light(p, d);
            surface = Keep(Make("Surface"));
            surface.SetFloat("_Snow", Pack.F(d["snow"]));
            row = Pack.I(d["row"]);
            step = Pack.I(d["step"]);
            nx = Pack.I(d["nx"]);
            eyes = Pack.L(d["eyes"]).ConvertAll(Pack.F).ToArray();
            seen = p.Bytes(d["seen"]);
            var squares = Pack.L(d["squares"]);
            count = squares.Count;
            on = new bool[count * 2];
            box = new Bounds[count];
            parts = new MeshRenderer[count * 2];
            tris = new int[count * 2];
            for (int k = 0; k < count; k++)
            {
                var q = Pack.D(squares[k]);
                if (q["box"] != null)
                {
                    var b = Pack.L(q["box"]).ConvertAll(Pack.F);
                    box[k].SetMinMax(new Vector3(b[0], b[1], b[2]), new Vector3(b[3], b[4], b[5]));
                }
                var all = Pack.L(q["cuts"]).ConvertAll(o => Pack.L(o).ConvertAll(Pack.I));
                for (int n = 0; n < 2; n++)
                {
                    var what = q[n == 0 ? "near" : "far"];
                    if (what == null) continue;
                    var m = Keep(p.Shape(what, null, all.Count > 0));
                    parts[k * 2 + n] = Add(m, surface);
                    parts[k * 2 + n].enabled = false;
                    tris[k * 2 + n] = Pack.I(Pack.D(what)["t"]);
                    int first = Pack.I(Pack.L(Pack.D(what)["ix"])[0]);
                    foreach (var c in all)
                    {
                        if (c[2 + n * 2] == 0) continue;
                        if (!cuts.TryGetValue(c[0], out var list)) cuts[c[0]] = list = new();
                        list.Add((m, c[1 + n * 2], p.Ints(first + c[1 + n * 2] * 4, c[2 + n * 2])));
                    }
                }
            }
            Panes();
            foreach (var q in Pack.L(d["rubble"])) rubble.Add(Keep(p.Shape(q)));
            var ground = Keep(Make("Ground"));
            var floors = Pack.L(d["floors"]).ConvertAll(Pack.V3);
            ground.SetFloat("_Wet", Pack.F(d["wet"]));
            ground.SetVector("_Base", floors[0]);
            ground.SetVector("_Dirt", floors[1]);
            ground.SetVector("_Slab", floors[2]);
            fixtures.Add(Add(Keep(p.Plain(d["earth"])), ground));
            soil = ground;
            Hills();
            foreach (var k in new[] { "outside", "rim", "ice" })
            {
                var m = Keep(p.Shape(d[k]));
                if (m) fixtures.Add(Add(m, surface));
            }

            var sun = Pack.D(d["sun"]);
            var sky = Keep(Make("Sky"));
            sky.SetTexture("_Sky", Keep(picture));
            sky.SetFloat("_Turn", Pack.F(sun["turn"]));
            sky.SetFloat("_Power", Pack.F(sun["sky"]));
            var dome = Keep(Ball(32, 16, 10));
            dome.bounds = new Bounds(Vector3.zero, Vector3.one * 4000);
            Add(dome, sky);

            var ammo = Keep(p.Shape(d["ammo"]));
            foreach (var at in v.ammoSpots)
            {
                var m = Add(ammo, surface);
                m.transform.position = new Vector3(at.x, v.FloorAt(at.x, at.y), at.y);
                boxes.Add(m);
            }
            up = new float[v.points.Count];
            Points(p, d);
        }

        public void Remove()
        {
            Object.Destroy(root);
            foreach (var q in keep) Object.Destroy(q);
            keep.Clear();
        }

        public MeshRenderer Add(Mesh mesh, Material mat, Transform to = null)
        {
            var o = new GameObject("Part");
            o.transform.SetParent(to ? to : root.transform, false);
            o.AddComponent<MeshFilter>().sharedMesh = mesh;
            var r = o.AddComponent<MeshRenderer>();
            Bare(r, mat);
            return r;
        }

        public static void Bare(MeshRenderer r, Material mat)
        {
            r.sharedMaterial = mat;
            r.shadowCastingMode = ShadowCastingMode.Off;
            r.receiveShadows = false;
            r.lightProbeUsage = LightProbeUsage.Off;
            r.reflectionProbeUsage = ReflectionProbeUsage.Off;
            r.motionVectorGenerationMode = MotionVectorGenerationMode.ForceNoMotion;
        }

        public static Mesh Ball(int around, int high, float r)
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
            return new Mesh { vertices = at.ToArray(), triangles = ix.ToArray(), normals = at.ConvertAll(q => q.normalized).ToArray(), bounds = new Bounds(Vector3.zero, Vector3.one * r * 2) };
        }

        /// Tells the shaders how high the ground lies.
        void Hills()
        {
            var y = valley.land ?? new float[1];
            int w = valley.land != null ? valley.wide : 1;
            var map = Keep(new Texture2D(w, y.Length / w, TextureFormat.RHalf, false, true) { wrapMode = TextureWrapMode.Clamp, filterMode = FilterMode.Bilinear });
            map.SetPixelData(System.Array.ConvertAll(y, Mathf.FloatToHalf), 0);
            map.Apply(false, true);
            Shader.SetGlobalTexture("_LandMap", map);
            Shader.SetGlobalVector("_Lands", new Vector4(1 / (Valley.Grid * w), 0.5f / w, 0, 0));
        }

        // --- Holes that explosions leave: the ground is not drawn there, and a bowl with a rim takes its place
        int digs;
        Texture2D whole;
        MeshRenderer bowls;
        /// How far from the middle its rings are, compared with where the hole ends.
        static readonly float[] Bowl = { 0, 0.22f, 0.42f, 0.6f, 0.76f, 0.9f, 1.02f, 1.14f, 1.3f, 1.52f };

        /// Looks whether there are other holes than before.
        void Dig()
        {
            if (digs == valley.digs) return;
            digs = valley.digs;
            changed = true;
            var all = valley.holes;
            if (all.Count == 0)
            {
                soil.DisableKeyword("DUG");
                if (bowls) bowls.enabled = false;
                return;
            }
            float wide = valley.w * Valley.Cell, deep = valley.h * Valley.Cell;
            if (!whole)
            {
                int size = wide > 200 ? 1024 : 512;
                whole = Keep(new Texture2D(size, size, TextureFormat.R8, false, true) { wrapMode = TextureWrapMode.Clamp, filterMode = FilterMode.Bilinear });
                bowls = Add(Keep(new Mesh { indexFormat = IndexFormat.UInt32 }), soil);
                soil.SetTexture("_HoleMap", whole);
            }
            soil.EnableKeyword("DUG");
            bowls.enabled = true;
            var px = whole.GetPixelData<byte>(0);
            int n = whole.width;
            for (int k = 0; k < px.Length; k++) px[k] = 255;
            float step = Mathf.Max(wide, deep) / n;
            foreach (var q in all)
            {
                float r = q.r * 1.02f, out_ = r + step * 3;
                for (int j = Mathf.Max(0, (int)((q.z - out_) / deep * n)); j <= Mathf.Min(n - 1, (int)((q.z + out_) / deep * n)); j++)
                    for (int i = Mathf.Max(0, (int)((q.x - out_) / wide * n)); i <= Mathf.Min(n - 1, (int)((q.x + out_) / wide * n)); i++)
                    {
                        float far = Num.Long((i + 0.5f) * wide / n - q.x, (j + 0.5f) * deep / n - q.z);
                        byte v = (byte)(255 * Mathf.Clamp01(0.5f + (far - r) / (step * 4)));
                        if (v < px[j * n + i]) px[j * n + i] = v;
                    }
            }
            whole.Apply(false);

            const int Round = 26;
            int rings = Bowl.Length, each = rings * Round;
            var at = new Vector3[all.Count * each];
            var nor = new Vector3[at.Length];
            var dug = new Vector2[at.Length];
            var ix = new List<int>();
            for (int h = 0; h < all.Count; h++)
            {
                var q = all[h];
                float High(float x, float z)
                {
                    float far = Num.Long(x - q.x, z - q.z) / q.r, a = Mathf.Atan2(z - q.z, x - q.x), lump = 0.7f + 0.3f * Mathf.Sin(a * 5 + q.id) * Mathf.Sin(a * 3 + q.id * 2.3f), rim = (far - 1.08f) / 0.17f;
                    return valley.Lift(x, z) + q.r * 0.07f * lump * Mathf.Exp(-rim * rim);
                }
                for (int k = 0; k < rings; k++)
                    for (int m = 0; m < Round; m++)
                    {
                        float a = m * Num.Tau / Round, jag = Bowl[k] > 1.1f ? 1 + 0.09f * Mathf.Sin(a * 7 + q.id) : 1, x = q.x + Mathf.Cos(a) * Bowl[k] * q.r * jag, z = q.z + Mathf.Sin(a) * Bowl[k] * q.r * jag;
                        int c = h * each + k * Round + m;
                        // The outermost ring dives below the ground, so that no edge shows
                        at[c] = new Vector3(x, High(x, z) + (Bowl[k] > 1.4f ? -0.05f : 0.015f), z);
                        nor[c] = new Vector3(High(x - 0.15f, z) - High(x + 0.15f, z), 0.3f, High(x, z - 0.15f) - High(x, z + 0.15f)).normalized;
                        // The bowl is made of what lies around it: broken up inside, and as dark as a hollow is
                        float in_ = Mathf.Clamp01(1 - Bowl[k] / 1.3f);
                        dug[c] = new Vector2(1, in_ * in_ * (3 - 2 * in_));
                        if (k == 0) continue;
                        int b = c - Round, next = m == Round - 1 ? 1 - Round : 1;
                        // The same way round as the ground, or nobody sees it
                        ix.AddRange(new[] { b, c, c + next, b, c + next, b + next });
                    }
            }
            var mesh = bowls.GetComponent<MeshFilter>().sharedMesh;
            mesh.Clear();
            mesh.vertices = at;
            mesh.normals = nor;
            mesh.uv = dug;
            mesh.SetTriangles(ix, 0);
            mesh.RecalculateBounds();
        }

        /// Tells all shaders about the sun, the haze and the map of shadows.
        static void Light(Pack p, Dictionary<string, object> d)
        {
            var g = Pack.D(d["ground"]);
            var sun = Pack.D(d["sun"]);
            var shade = new Texture2D(Pack.I(g["w"]), Pack.I(g["h"]), TextureFormat.RGBA32, false, true) { wrapMode = TextureWrapMode.Clamp, filterMode = FilterMode.Bilinear };
            shade.LoadRawTextureData(p.Bytes(g["data"]));
            shade.Apply(false, true);
            Keep(shade);
            Shader.SetGlobalTexture("_ShadeMap", shade);
            var haze = Pack.L(d["haze"]).ConvertAll(Pack.F);
            Shader.SetGlobalVector("_Wide", hazeWide = new Vector4(Pack.F(d["w"]) * Valley.Cell, Pack.F(d["h"]) * Valley.Cell, haze[0], haze[1] - haze[0]));
            goggles = 0;
            // The numbers in the shader were matched to the first map
            var skies = Pack.D(Pack.Read("Baked/skies"));
            Vector3 here = Pack.V3(skies[(string)d["photo"]]), first = Pack.V3(skies["fair"]);
            float strong = Pack.F(sun["sky"]) / 0.66f, dim = d.TryGetValue("dim", out var dark) ? Pack.F(dark) : 1;
            // Much of the light under any sky has bounced off the ground and the houses, so only a hint of the sky's own colour is left in it
            float Tint(float here, float first) => Mathf.Pow(here / first, 0.2f) * Mathf.Clamp(strong, 0.9f, 1.6f) * dim;
            Shader.SetGlobalVector("_SkyLight", new Vector4(Tint(here.x, first.x), Tint(here.y, first.y), Tint(here.z, first.z), Pack.F(d["snow"]) > 0 ? 1.9f : 1.2f));
            Shader.SetGlobalVector("_SunDir", Pack.V3(sun["dir"]));
            Shader.SetGlobalVector("_SunLight", Pack.V3(sun["color"]) * (Pack.F(sun["power"]) * 0.8f / Mathf.PI));
            Shader.SetGlobalVector("_HazeColor", hazeColor = Pack.V3(sun["fog"]));
            Noise();
        }

        static Vector4 hazeWide, hazeColor;
        static float goggles, sharp;

        /// Night vision: everything further away sinks into darkness. In smoke, for which it is made, one sees a long way.
        public void Night(bool on, bool smoke, float dt)
        {
            float was = goggles, seen = sharp;
            goggles = Mathf.MoveTowards(goggles, on ? 1 : 0, dt / 0.25f);
            sharp = Mathf.MoveTowards(sharp, smoke ? 1 : 0, dt / 0.4f);
            if (goggles == was && (goggles == 0 || sharp == seen)) return;
            var dark = new Vector4(hazeWide.x, hazeWide.y, Mathf.Lerp(3, 16, sharp), Mathf.Lerp(15, 38, sharp));
            Shader.SetGlobalVector("_Wide", goggles == 0 ? hazeWide : Vector4.Lerp(hazeWide, dark, Mathf.Sqrt(goggles)));
            Shader.SetGlobalVector("_HazeColor", Vector4.Lerp(hazeColor, new Vector4(0.004f, 0.02f, 0.008f, 0), goggles));
        }

        /// The menu needs the same picture of soft spots before any map is there.
        public static void Noise()
        {
            if (noise) return;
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
            var soft = noise = new Texture2D(256, 256, TextureFormat.RGBA32, true, true) { wrapMode = TextureWrapMode.Repeat };
            soft.SetPixels32(px);
            soft.Apply(true, true);
            Shader.SetGlobalTexture("_NoiseMap", soft);
        }

        /// A ring on the ground, a box of radios and a flag at every capture point.
        void Points(Pack p, Dictionary<string, object> d)
        {
            var beacon = Keep(p.Shape(d["beacon"]));
            var pole = Keep(new Mesh());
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
            var cloth = Keep(new Mesh());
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
            var steel = Keep(Make("Flag"));
            steel.SetColor(ColorId, Num.Hex(0x8f958f));
            foreach (var o in Pack.L(d["points"]))
            {
                var q = Pack.D(o);
                float x = Pack.F(q["x"]), z = Pack.F(q["z"]);
                var place = new Vector3(x, valley.FloorAt(x, z), z);
                var paint = Keep(Make("Ring"));
                rings.Add(paint);
                small.Add((Add(Keep(p.Plain(q["rim"])), paint), place, 75));
                var flag = new GameObject("Flag").transform;
                flag.SetParent(root.transform, false);
                flag.position = place;
                Add(pole, steel, flag);
                var radio = Add(beacon, surface, flag);
                radio.transform.localPosition = new Vector3(0, 0, 0.42f);
                radio.transform.localScale = Vector3.one * 0.9f;
                small.Add((radio, place, 40));
                var wave = Keep(Make("Flag"));
                wave.SetFloat("_Wave", 1);
                cloths.Add(wave);
                sheets.Add(Add(cloth, wave, flag).transform);
            }
        }

        /// Flags and rings are only there when somebody plays for them.
        public void Points(System.Func<int, bool> on)
        {
            for (int k = 0; k < sheets.Count; k++) sheets[k].parent.gameObject.SetActive(on(k));
            foreach (var (r, _, _) in small) if (rings.IndexOf(r.sharedMaterial) is >= 0 and var k) r.gameObject.SetActive(on(k));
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

        /// The windows of houses that people can go into are one shape of their own, because one sees through them.
        void Panes()
        {
            var at = new List<Vector3>();
            var side = new List<Vector3>();
            var uv = new List<Vector4>();
            var ix = new List<int>();
            var parts = new List<(int, int)>();
            for (int n = valley.plain; n < valley.props.Count; n++)
            {
                var q = valley.props[n];
                if (q.what != "glass") continue;
                bool wide = q.hi.x - q.lo.x > q.hi.z - q.lo.z;
                float w = wide ? q.hi.x - q.lo.x : q.hi.z - q.lo.z, h = q.top - q.foot;
                parts.Add((n, ix.Count));
                int a = at.Count;
                for (int k = 0; k < 4; k++)
                {
                    float x = (k & 1) * w, y = (k >> 1) * h;
                    at.Add(wide ? new Vector3(q.lo.x + x, q.foot + y, q.z) : new Vector3(q.x, q.foot + y, q.lo.z + x));
                    side.Add(wide ? Vector3.forward : Vector3.right);
                    uv.Add(new Vector4(x, y, w, h));
                }
                ix.AddRange(new[] { a, a + 1, a + 2, a + 2, a + 1, a + 3 });
            }
            if (ix.Count == 0) return;
            var m = Keep(new Mesh());
            m.SetVertices(at);
            m.SetNormals(side);
            m.SetUVs(0, uv);
            m.SetTriangles(ix, 0);
            m.RecalculateBounds();
            foreach (var (n, from) in parts) cuts[n] = new() { (m, from, ix.GetRange(from, 6).ToArray()) };
            Add(m, Keep(Make("Glass")));
        }

        /// Pieces of houses that are gone.
        readonly HashSet<int> holes = new();

        /// Takes a prop out of the squares, and leaves broken pieces where it stood.
        public void Break(int n, bool gone)
        {
            changed = true;
            if (cuts.TryGetValue(n, out var list))
                foreach (var (mesh, from, ix) in list)
                {
                    const MeshUpdateFlags quiet = MeshUpdateFlags.DontRecalculateBounds | MeshUpdateFlags.DontValidateIndices;
                    if (mesh.indexFormat == IndexFormat.UInt32) mesh.SetIndexBufferData(gone ? new int[ix.Length] : ix, 0, from, ix.Length, quiet);
                    else mesh.SetIndexBufferData(System.Array.ConvertAll(ix, q => gone ? (ushort)0 : (ushort)q), 0, from, ix.Length, quiet);
                }
            if (valley.props[n].block) { if (gone) holes.Add(n); else holes.Remove(n); return; }
            if (gone && !heaps.ContainsKey(n))
            {
                var p = valley.props[n];
                var m = heaps[n] = Add(rubble[p.what == "barrel" ? 1 : 0], surface);
                m.transform.SetPositionAndRotation(new Vector3(p.x, p.foot, p.z), Quaternion.Euler(0, n * 97, 0));
            }
            else if (!gone && heaps.Remove(n, out var old)) Object.Destroy(old.gameObject);
        }

        /// All that stands on the map, whether it is drawn right now or not. Nothing that moves.
        public void Everything(System.Action<Mesh, Material, Matrix4x4> take)
        {
            void Take(MeshRenderer r) { if (r) take(r.GetComponent<MeshFilter>().sharedMesh, r.sharedMaterial, r.transform.localToWorldMatrix); }
            for (int k = 0; k < count; k++) Take(parts[k * 2] ? parts[k * 2] : parts[k * 2 + 1]);
            foreach (var r in fixtures) Take(r);
            if (bowls && bowls.enabled) Take(bowls);
        }

        public void MendAll()
        {
            foreach (int n in new List<int>(heaps.Keys)) Break(n, false);
            foreach (int n in new List<int>(holes)) Break(n, false);
        }

        /// Which square of the map a place belongs to.
        int Square(float x, float z) => Mathf.Clamp((int)(z / Valley.Cell) / step, 0, count / nx - 1) * nx + Mathf.Clamp((int)(x / Valley.Cell) / step, 0, nx - 1);

        public bool InSight(float x, float z) => on[Square(x, z) * 2] || on[Square(x, z) * 2 + 1];

        /// The same for something tall that moves. The list only knows about walls and what stands still, so whatever it leaves out is
        /// looked for once more: at its foot, in its middle and at its top.
        public bool Sees(Vector3 from, Vector3 at, float tall)
        {
            if (InSight(at.x, at.z) || (at - from).sqrMagnitude < 100) return true;
            for (int k = 0; k < 3; k++) if (valley.CanSee(from, at + new Vector3(0, 0.2f + tall * k * 0.5f, 0))) return true;
            return false;
        }

        Vector3 also;
        float alsoR;

        /// Another place that somebody looks at as well, with everything around it. None with a room of 0.
        public void Also(Vector3 at, float room)
        {
            if (room == alsoR && (room == 0 || (at - also).sqrMagnitude < 4)) return;
            (also, alsoR) = (at, room);
            cell = -2;
        }

        /// Works out what can be seen from here. Only does something when the camera has moved a little.
        public void Look(Vector3 eye)
        {
            Dig();
            int c = valley.CellAt(eye.x, eye.z), b = 0;
            float over = eye.y - valley.Hill(eye.x, eye.z);
            while (b < eyes.Length && over > eyes[b] + 0.05f) b++;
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
                bool see = !known || (alsoR > 0 && box[k].SqrDistance(also) < alsoR * alsoR) || (seen[at + (k >> 3)] >> (k & 7) & 1) == 1, close = see && box[k].SqrDistance(eye) < Near * Near;
                Show(k * 2, close);
                Show(k * 2 + 1, see && !close);
            }
            foreach (var q in small) q.what.enabled = (q.at - eye).sqrMagnitude < q.far * q.far || (alsoR > 0 && (q.at - also).sqrMagnitude < alsoR * alsoR);
            for (int k = 0; k < boxes.Count; k++) Box(k);
            foreach (var q in heaps.Values) q.enabled = (q.transform.position - eye).sqrMagnitude < 2025 || (alsoR > 0 && (q.transform.position - also).sqrMagnitude < alsoR * alsoR);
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
