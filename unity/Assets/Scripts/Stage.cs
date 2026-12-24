using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Gunfire
{
    /// Draws figures and weapons into pictures for the menus: small ones of everything once, and a large one that turns.
    public class Stage
    {
        public const int Wide = 192, High = 120, Row = 10;

        readonly Soldier.Kit kit;
        readonly Rules rules;
        readonly CommandBuffer list = new() { name = "Stage" };
        RenderTexture skins, big;
        Texture2D dark;
        // What the large picture shows
        Soldier man;
        Fighter who;
        Material paint;
        int shape = -1;
        string shown = "";
        /// How far the player has turned it.
        public float turn;
        float t;

        public Stage(Soldier.Kit k, Rules r) { kit = k; rules = r; }

        /// Light of a studio: warm from the left, no haze, no shadows. A match sets its own again.
        public void Light()
        {
            if (!dark) { dark = new Texture2D(4, 4, TextureFormat.RGBA32, false, true); dark.SetPixels32(new Color32[16]); dark.Apply(); }
            Shader.SetGlobalTexture("_ShadeMap", dark);
            Shader.SetGlobalVector("_Wide", new Vector4(1, 1, 500, 5000));
            Shader.SetGlobalVector("_SunDir", new Vector3(0.45f, 0.62f, 0.64f).normalized);
            Shader.SetGlobalVector("_SunLight", new Vector3(1.9f, 1.6f, 1.25f));
            Shader.SetGlobalVector("_SkyLight", new Vector4(1.2f, 1.15f, 1.1f, 1.3f));
            Town.Noise();
        }

        void Begin(RenderTexture to, Vector3 eye, Matrix4x4 lens)
        {
            Light();
            list.Clear();
            list.SetRenderTarget(to);
            list.ClearRenderTarget(true, true, Color.clear);
            list.SetViewProjectionMatrices(Matrix4x4.Translate(-eye), lens);
            list.SetGlobalVector("_WorldSpaceCameraPos", eye);
        }

        void Add(Soldier s, bool armed)
        {
            foreach (var r in s.root.GetComponentsInChildren<MeshRenderer>())
            {
                var m = r.GetComponent<MeshFilter>().sharedMesh;
                if (r.enabled && m && (armed || r != s.Weapon)) for (int k = 0; k < r.sharedMaterials.Length && k < m.subMeshCount; k++) list.DrawMesh(m, r.transform.localToWorldMatrix, s.mat, k, 0);
            }
        }

        Material Gun(int n, int skin)
        {
            var m = new Material(kit.mat);
            kit.DyeGun(m, n, skin, false);
            float at = kit.guns[n].clips[(int)Soldier.Do.Idle].at;
            m.SetVector("_Pose", new Vector4(at, at, 0, -1));
            m.SetVector("_Lean", Vector4.zero);
            return m;
        }

        /// A weapon with its middle at `place`, the barrel to the left, as large as fits.
        void Add(int n, Material m, Vector3 place, Quaternion way, float wide, float high)
        {
            var s = kit.guns[n];
            var box = s.room;
            float size = Mathf.Min(wide / Mathf.Max(0.1f, box.size.z), high / Mathf.Max(0.1f, box.size.y));
            var turned = Matrix4x4.TRS(Vector3.zero, way, Vector3.one * size);
            list.DrawMesh(s.lods[0], Matrix4x4.Translate(place - turned.MultiplyPoint3x4(box.center)) * turned * s.hold.inverse, m, 0, 0);
        }

        static RenderTexture Sheet(int w, int h) => new(w, h, 24, RenderTextureFormat.ARGB32) { antiAliasing = 4, useMipMap = false, filterMode = FilterMode.Bilinear };

        static Matrix4x4 Flat(int across, int down, float step) => Matrix4x4.Ortho(0, across * step, -down, 0, 0.1f, 60);

        /// Every weapon as it was made, for the sheet of icons.
        public void Guns()
        {
            int count = rules.guns.Count, down = (count + 3) / 4;
            const int w = Gunfire.Flat.GunWide, h = Gunfire.Flat.GunHigh;
            var to = Sheet(w * 4, h * down);
            Begin(to, new Vector3(0, 0, 20), Flat(4, down, 2));
            var used = new List<Material>();
            for (int n = 0; n < count; n++)
            {
                var m = Gun(n, 0);
                used.Add(m);
                Add(n, m, new Vector3((n % 4 + 0.5f) * 2, -(n / 4) - 0.5f, 0), Quaternion.Euler(0, 90, 0), 1.86f, 0.92f);
            }
            Graphics.ExecuteCommandBuffer(list);
            var read = new Texture2D(to.width, to.height, TextureFormat.RGBA32, false);
            var last = RenderTexture.active;
            RenderTexture.active = to;
            read.ReadPixels(new Rect(0, 0, to.width, to.height), 0, 0);
            RenderTexture.active = last;
            var from = read.GetPixels32();
            var px = new Color32[from.Length];
            // Weapons are nearly black, and so are the panels they are shown on
            var up = new byte[256];
            for (int k = 0; k < 256; k++) up[k] = (byte)(255 * Mathf.Min(1, 0.32f + Mathf.Pow(k / 255f, 0.7f) * 1.3f));
            for (int y = 0; y < to.height; y++)
                for (int x = 0; x < to.width; x++)
                {
                    var c = from[(to.height - 1 - y) * to.width + x];
                    px[y * to.width + x] = c.a > 0 ? new Color32(up[c.r], up[c.g], up[c.b], c.a) : new Color32(255, 255, 255, 0);
                }
            Gunfire.Flat.AddGuns(px, count);
            Object.Destroy(read);
            to.Release();
            Object.Destroy(to);
            foreach (var m in used) Object.Destroy(m);
        }

        Fighter Model(int kind, int side)
        {
            var f = new Fighter { id = kind, squad = side, kind = rules.classes[kind] };
            f.hand = new Arm { w = rules.guns[f.kind.arms[0]] };
            return f;
        }

        /// Pictures of all skins, drawn when somebody looks at them for the first time.
        public Texture Skins()
        {
            if (skins && skins.IsCreated()) return skins;
            var items = kit.items;
            int down = (items.Count + Row - 1) / Row;
            const float step = Wide / (float)High;
            if (!skins) skins = Sheet(Wide * Row, High * down);
            Begin(skins, new Vector3(0, 0, 20), Flat(Row, down, step));
            var used = new List<Material>();
            var men = new List<Soldier>();
            foreach (var q in items)
            {
                var place = new Vector3((q.num % Row + 0.5f) * step, -(q.num / Row) - 0.5f, 0);
                if (q.kind == "gun")
                {
                    int n = kit.ShapeOf(q.gun, q.num + 1);
                    var m = Gun(n, q.num + 1);
                    used.Add(m);
                    Add(n, m, place, Quaternion.Euler(0, 90, 0), step - 0.14f, 0.92f);
                    continue;
                }
                // Somebody who wears it, close enough to see it
                var gear = new int[3];
                gear[System.Array.IndexOf(Bag.Kinds, q.kind)] = q.num + 1;
                var s = new Soldier(kit, Model(0, 0), gear);
                men.Add(s);
                s.Update(Vector3.zero, Mathf.PI + 0.35f, 0, 0, true, 1);
                float size = q.kind == "suit" ? 1 : 2.3f;
                s.root.transform.localScale = Vector3.one * size;
                s.root.transform.position = place - new Vector3(0, (q.kind == "suit" ? 1.12f : 1.62f) * size, 0);
                s.mat.EnableKeyword("CARD");
                s.mat.SetVector("_Card", new Vector4(place.x - step / 2, place.x + step / 2, place.y - 0.5f, place.y + 0.5f));
                Add(s, false);
            }
            Graphics.ExecuteCommandBuffer(list);
            foreach (var m in used) Object.Destroy(m);
            foreach (var s in men) s.Remove();
            return skins;
        }

        /// The part of the picture with all skins that shows one of them.
        public Rect Skin(int n)
        {
            float down = (kit.items.Count + Row - 1) / Row;
            return new Rect(n % Row / (float)Row, 1 - (n / Row + 1) / down, 1f / Row, 1 / down);
        }

        // --- The large picture ---

        void Fresh(string what)
        {
            shown = what;
            turn = 0;
            man?.Remove();
            man = null;
            if (paint) Object.Destroy(paint);
            paint = null;
            shape = -1;
        }

        public void Close() => Fresh("");

        void Room(float w, float h)
        {
            int px = Mathf.Clamp(Mathf.RoundToInt(w * Gunfire.Flat.Scale), 16, 2048), py = Mathf.Clamp(Mathf.RoundToInt(h * Gunfire.Flat.Scale), 16, 2048);
            if (big && big.width == px && big.height == py) return;
            if (big) { big.Release(); Object.Destroy(big); }
            big = Sheet(px, py);
        }

        /// A fighter who breathes and slowly turns. `low` and `high` are the heights that are in the picture, in metres.
        public void Fighter(Flat on, Rect r, int kind, int arm, int side, int[] gear, float low = -0.12f, float high = 2.02f)
        {
            var what = $"man {kind} {arm} {side} {string.Join(",", gear)}";
            if (shown != what)
            {
                float kept = turn;
                Fresh(what);
                turn = kept;
                who = Model(kind, side);
                who.hand.w = rules.guns[who.kind.arms[Mathf.Clamp(arm, 0, who.kind.arms.Length - 1)]];
                man = new Soldier(kit, who, gear);
            }
            float dt = Mathf.Min(0.1f, Time.unscaledDeltaTime);
            t += dt;
            man.Update(Vector3.zero, 2.75f + Mathf.Sin(t * 0.4f) * 0.16f + turn, 0, dt, true, 3);
            Room(r.width, r.height);
            const float fov = 27;
            float far = (high - low) / 2 / Mathf.Tan(fov * Mathf.Deg2Rad / 2);
            Begin(big, new Vector3(0, (low + high) / 2, far), Matrix4x4.Perspective(fov, r.width / r.height, 0.3f, 60));
            // A look at the head from close by has no room for a weapon
            Add(man, low < 0);
            Graphics.ExecuteCommandBuffer(list);
            on.Picture(big, r, new Rect(0, 0, 1, 1), Color.white);
        }

        /// One weapon that turns around, in its own colours or in those of a skin.
        public void Weapon(Flat on, Rect r, int gun, int skin)
        {
            var what = $"gun {gun} {skin}";
            if (shown != what)
            {
                Fresh(what);
                shape = kit.ShapeOf(gun, skin);
                paint = Gun(shape, skin);
                t = 0;
            }
            t += Mathf.Min(0.1f, Time.unscaledDeltaTime);
            Room(r.width, r.height);
            float wide = r.width / r.height;
            Begin(big, new Vector3(0, 0, 4), Matrix4x4.Perspective(27, wide, 0.3f, 60));
            Add(shape, paint, Vector3.zero, Quaternion.Euler(12, 0, 0) * Quaternion.Euler(0, 90 + (t * 0.6f + turn) * Mathf.Rad2Deg, 0), Mathf.Min(1.55f * wide, 2.9f), 1.35f);
            Graphics.ExecuteCommandBuffer(list);
            on.Picture(big, r, new Rect(0, 0, 1, 1), Color.white);
        }
    }
}
