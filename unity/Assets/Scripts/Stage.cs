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
            Shader.SetGlobalTexture("_LandMap", dark);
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
            var from = Read(to);
            var px = new Color32[from.Length];
            // Weapons are nearly black, and so are the panels they are shown on
            var up = new byte[256];
            for (int k = 0; k < 256; k++) up[k] = (byte)(255 * (0.32f + 0.68f * Mathf.Pow(k / 255f, 0.55f)));
            for (int k = 0; k < px.Length; k++) { var c = from[k]; px[k] = c.a > 0 ? new Color32(up[c.r], up[c.g], up[c.b], c.a) : c; }
            Gunfire.Flat.AddGuns(px, count);
            foreach (var m in used) Object.Destroy(m);
        }

        /// Draws the list into a picture and returns it with the upper line first. The picture is gone afterwards.
        Color32[] Read(RenderTexture to)
        {
            Graphics.ExecuteCommandBuffer(list);
            var read = new Texture2D(to.width, to.height, TextureFormat.RGBA32, false);
            var last = RenderTexture.active;
            RenderTexture.active = to;
            read.ReadPixels(new Rect(0, 0, to.width, to.height), 0, 0);
            RenderTexture.active = last;
            var from = read.GetPixels32();
            var px = new Color32[from.Length];
            for (int y = 0; y < to.height; y++) System.Array.Copy(from, (to.height - 1 - y) * to.width, px, y * to.width, to.width);
            for (int k = 0; k < px.Length; k++) if (px[k].a == 0) px[k] = new Color32(255, 255, 255, 0);
            Object.Destroy(read);
            to.Release();
            Object.Destroy(to);
            return px;
        }

        /// Places of the small pictures: four grenades, the sentry gun, then the faces of all classes for one side after the other.
        public const int SentryAt = 4, FacesAt = 5;

        /// The small pictures for the messages of a match.
        public void Thumbs()
        {
            int count = FacesAt + kit.arms.Count, down = (count + 7) / 8;
            const int across = Gunfire.Flat.Thumb * 8;
            var to = Sheet(across, Gunfire.Flat.Thumb * down);
            Begin(to, new Vector3(0, 0, 20), Flat(8, down, 1));
            var paint = Town.Make("Surface");
            var men = new List<Soldier>();
            Vector3 Place(int n) => new(n % 8 + 0.5f, -(n / 8) - 0.5f, 0);
            void Thing(int n, Vector3 eye, float size, params (string id, float up)[] parts)
            {
                var way = Quaternion.Inverse(Quaternion.LookRotation(eye));
                Bounds? room = null;
                foreach (var (id, up) in parts)
                    for (int c = 0; c < 8; c++)
                    {
                        // The shapes themselves are only kept by the graphics chip
                        var b = kit.things[id].bounds;
                        var q = way * (b.center + new Vector3(0, up, 0) + Vector3.Scale(b.extents, new Vector3(c % 2 * 2 - 1, c / 2 % 2 * 2 - 1, c / 4 * 2 - 1)));
                        if (room is Bounds r) { r.Encapsulate(q); room = r; } else room = new Bounds(q, Vector3.zero);
                    }
                var box = room.Value;
                float k = size / Mathf.Max(box.size.x, box.size.y);
                foreach (var (id, up) in parts) list.DrawMesh(kit.things[id], Matrix4x4.TRS(Place(n) - box.center * k, way, Vector3.one * k) * Matrix4x4.Translate(new Vector3(0, up, 0)), paint, 0, 0);
            }
            for (int k = 0; k < 4; k++) Thing(k, new Vector3(0.92f, 0.37f, -0.66f), 0.74f, ("nade" + k, 0));
            Thing(SentryAt, new Vector3(1.9f, 0.86f, -2.42f), 0.94f, ("sentrylegs", 0), ("sentryhead", Match.SentryEye - 0.05f), ("sentryguns", Match.SentryEye - 0.05f));
            for (int n = FacesAt; n < count; n++)
            {
                int k = n - FacesAt, each = kit.arms.Count / 2;
                var s = new Soldier(kit, Model(k % each, k / each), new int[3]);
                men.Add(s);
                s.Update(Vector3.zero, Mathf.PI + 0.33f, 0, 0, true, 1);
                const float size = 2.75f;
                var at = Place(n);
                s.root.transform.localScale = Vector3.one * size;
                s.root.transform.position = at - new Vector3(0, 1.63f * size, 0);
                s.mat.EnableKeyword("CARD");
                s.mat.SetVector("_Card", new Vector4(at.x - 0.5f, at.x + 0.5f, at.y - 0.5f, at.y + 0.5f));
                Add(s, false);
            }
            var px = Read(to);
            // Grenades are as dark as the panels behind them, faces are not
            for (int y = 0; y < Gunfire.Flat.Thumb; y++)
                for (int x = 0; x < Gunfire.Flat.Thumb * FacesAt; x++)
                {
                    int o = y * across + x;
                    byte Up(byte v) => (byte)(255 * Mathf.Min(1, 0.1f + Mathf.Pow(v / 255f, 0.68f) * 1.25f));
                    if (px[o].a > 0) px[o] = new Color32(Up(px[o].r), Up(px[o].g), Up(px[o].b), px[o].a);
                }
            Gunfire.Flat.AddThumbs(px, down);
            Object.Destroy(paint);
            foreach (var s in men) s.Remove();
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

        float spin;

        /// A vehicle in the paint of a side that slowly turns, with its blades going round.
        public void Vehicle(Flat on, Rect r, Make make, int side)
        {
            var what = $"car {make.id}";
            if (shown != what) { Fresh(what); paint = Town.Make("Surface"); t = 0; }
            float dt = Mathf.Min(0.1f, Time.unscaledDeltaTime);
            t += dt;
            spin += dt * 700;
            Room(r.width, r.height);
            // It comes a little closer while it is seen from its short side
            float wide = r.width / r.height, look = 2.1f + t * 0.25f + turn, reach = Mathf.Max((make.along * 1.12f + (make.flies ? 1.4f : 0)) * (make.flies ? 1 : 0.74f + 0.26f * Mathf.Abs(Mathf.Sin(look))), make.tall), middle = make.tall * 0.5f, far = Mathf.Max(reach / wide, make.tall * 0.72f + reach * 0.16f) * 1.1f / Mathf.Tan(27 * Mathf.Deg2Rad / 2) + make.wide;
            var eye = new Vector3(0, middle + far * 0.24f, far);
            Begin(big, eye, Matrix4x4.Perspective(27, wide, 0.3f, 90) * Matrix4x4.Rotate(Quaternion.Euler(Mathf.Atan(0.24f) * Mathf.Rad2Deg, 0, 0)));
            var way = Matrix4x4.Rotate(Quaternion.Euler(0, look * Mathf.Rad2Deg, 0));
            var m = kit.cars[make.id];
            void Part(string id, Vector3 at, Quaternion by) { if (m.parts.TryGetValue(id, out var q) || m.parts.TryGetValue(id + side, out q)) list.DrawMesh(q[0], way * Matrix4x4.TRS(at, by, Vector3.one), paint, 0, 0); }
            Part("body", Vector3.zero, Quaternion.identity);
            foreach (var w in m.wheels) Part("wheel", w, Quaternion.identity);
            bool truck = make.id == "battery";
            int seat = make.guns[0] != null || truck ? 0 : make.guns.Length > 1 && make.guns[1] != null ? 1 : -1;
            if (seat >= 0)
            {
                var p = make.pivot[seat];
                Part("turret", new Vector3(0, 0, -p.x), Quaternion.identity);
                Part("gun", new Vector3(0, p.y, -p.x), Quaternion.Euler(truck ? 48 : 0, 0, 0));
            }
            if (m.parts.ContainsKey("roof")) Part("roof", new Vector3(0, make.pivot[1].y, -make.pivot[1].x), Quaternion.identity);
            Part("rotor", new Vector3(0, 3.72f, -0.1f), Quaternion.Euler(0, spin, 0));
            Part("fan", new Vector3(-0.3f, 3.2f, 6.8f), Quaternion.Euler(spin * 1.7f, 0, 0));
            Part("legs", Vector3.zero, Quaternion.identity);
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
