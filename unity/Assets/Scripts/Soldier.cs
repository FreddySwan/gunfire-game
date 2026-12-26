using System;
using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// Draws one fighter: chooses the rows of the picture with all movements, the rest happens in Man.hlsl.
    public class Soldier
    {
        const float Fade = 0.16f;
        /// From this far on a rougher figure and weapon are drawn.
        const float Rough = 7;
        static readonly int PoseId = Shader.PropertyToID("_Pose"), LeanId = Shader.PropertyToID("_Lean"), FaintId = Shader.PropertyToID("_Faint");
        static readonly Color[] Sides = { Num.Hex(0x957048), Num.Hex(0x485a6b) };
        static readonly Color[] Gold = { Num.Hex(0xf7cd78), Num.Hex(0x4a4136), Num.Hex(0xf7cd78) };

        public enum Do { None, Idle, Sit, Air, Slide, Vault, Sprint, Fall0, Fall1, Fall2, Load, Swing, Swing2, Own, LoadOwn, Toss, TossOwn, Run, Creep = Run + 8 }
        public struct Clip { public int at, n; public float hip; }

        /// A weapon, or the shape that a skin gives to the melee weapon.
        public class Shape
        {
            public string id, shell = "";
            /// For the player's own hands, for others close by, and for further away.
            public Mesh[] lods;
            public bool melee;
            public Color[] dye;
            /// Height of the barrel and of the sights, and where the barrel ends. The grip is the middle.
            public float bore, sight, tip;
            /// Where the sight sits along the weapon, and how far in front of the eye it is held.
            public float mount, far;
            public Vector3 port;
            public Clip[] clips;
            /// Where the weapon is when somebody stands and aims.
            public Matrix4x4 hold;
            /// The same for one's own eyes, and the row of the movement that they see.
            public Matrix4x4 own;
            public int row, from;
            /// Where a glowing blade is in every row of all movements.
            public Matrix4x4[] way;

            public Vector3 Held(float row, Vector3 at)
            {
                int k = Mathf.Clamp((int)row - from, 0, way.Length - 1);
                return Vector3.Lerp(way[k].MultiplyPoint3x4(at), way[Mathf.Min(k + 1, way.Length - 1)].MultiplyPoint3x4(at), row - (int)row);
            }
            /// How much room the weapon takes as it was made, along its own axes.
            public Bounds room;
            public bool Has(Do what) => clips[(int)what].n > 0;
            /// Where the left hand holds a grenade in every row of both throws.
            public Vector3[] palms;
            public Vector3 Palm(float row)
            {
                int own = clips[(int)Do.TossOwn].at, n = clips[(int)Do.Toss].n, k = (int)row >= own && (int)row < own + n ? (int)row - own + n : (int)row - clips[(int)Do.Toss].at;
                k = Mathf.Clamp(k, 0, palms.Length - 2);
                return Vector3.Lerp(palms[k], palms[k + 1], row - (int)row);
            }
        }

        /// What all soldiers share.
        public class Kit
        {
            public readonly float run, back, creep, sprint;
            public readonly List<Mesh[]>[] bodies = { new(), new() };
            /// For every class of the first side, then of the second.
            public readonly List<Mesh> arms = new();
            /// Which picture each class has in the stack of people.
            readonly List<int> cast;
            /// Heads and hats for whoever wears something special there.
            public readonly Dictionary<string, Mesh> faces = new(), hats = new(), things = new();
            public readonly Dictionary<string, Garage.Model> cars = new();
            public readonly List<Shape> guns = new();
            readonly Dictionary<string, int> shapes = new();
            public readonly List<Item> items;
            /// All surfaces in one stack. It is held here, because what only shaders know of counts as unused between two matches.
            readonly Texture2DArray pictures = Resources.Load<Texture2DArray>("Baked/surfaces");
            readonly Texture2DArray people = Resources.Load<Texture2DArray>("Baked/people");
            readonly List<string> patterns;
            public readonly Material mat;
            /// For things without joints.
            public Material paint;
            /// The part of a throw at which the arm waits, and the one at which the grenade is gone.
            public static float wound = 0.36f, away = 0.56f;

            static string Name(int k) => k >= (int)Do.Creep ? "creep" + (k - (int)Do.Creep) : k >= (int)Do.Run ? "run" + (k - (int)Do.Run) : ((Do)k).ToString().ToLowerInvariant();

            public Kit(Pack p)
            {
                var d = p.head;
                Clip[] Moves(object o)
                {
                    var t = Pack.D(o);
                    var all = new Clip[(int)Do.Creep + 8];
                    // Blades have no magazine, and nothing else is swung
                    for (int k = 1; k < all.Length; k++)
                        if (t.TryGetValue(Name(k), out var q)) all[k] = new Clip { at = Pack.I(Pack.D(q)["at"]), n = Pack.I(Pack.D(q)["n"]), hip = Pack.F(Pack.L(Pack.D(q)["hip"])[1]) };
                    return all;
                }
                var clips = Pack.L(d["clips"]).ConvertAll(Moves);
                var stab = Moves(d["stab"]);
                var r = Pack.D(d["reach"]);
                (run, back, creep, sprint) = (Pack.F(r["run"]), Pack.F(r["back"]), Pack.F(r["creep"]), Pack.F(r["sprint"]));
                Shader.SetGlobalTexture("_Pictures", pictures);
                Shader.SetGlobalTexture("_People", people);
                cast = Pack.L(d["cast"]).ConvertAll(Pack.I);
                items = Item.Read(d["items"]);
                patterns = Pack.L(d["patterns"]).ConvertAll(q => (string)q);
                (wound, away) = (Pack.F(d["wound"]), Pack.F(d["away"]));
                int left = Pack.I(d["left"]);
                var palm = Pack.V3(d["palm"]);
                var raw = p.Bytes(d["poses"]);
                int wide = Pack.I(d["bones"]) * 3, columns = Pack.I(d["columns"]), rows = Pack.I(d["rows"]);
                var poses = new Texture2D(wide * columns, rows, TextureFormat.RGBAHalf, false, true) { wrapMode = TextureWrapMode.Clamp, filterMode = FilterMode.Bilinear };
                poses.LoadRawTextureData(raw);
                poses.Apply(false, true);
                mat = Town.Make("Man");
                mat.SetTexture("_Poses", poses);
                mat.SetVector("_Sheet", new Vector4(columns, rows, 0, 0));
                // Movements reach further than the figure at rest
                var room = new Bounds(new Vector3(0, 1.1f, 0), new Vector3(3.2f, 2.6f, 3.2f));
                Mesh One(object m) => p.Shape(m, room);
                foreach (var o in Pack.L(d["men"])) bodies[Pack.I(Pack.D(o)["role"])].Add(Pack.L(Pack.D(o)["lods"]).ConvertAll(One).ToArray());
                foreach (var o in Pack.L(d["arms"])) arms.Add(One(o));
                foreach (var (id, o) in Pack.D(d["faces"])) faces[id] = One(o);
                foreach (var (id, o) in Pack.D(d["hats"])) hats[id] = One(o);
                foreach (var o in Pack.L(d["cars"])) cars[(string)Pack.D(o)["id"]] = new Garage.Model(Pack.D(o), p);
                foreach (var (id, o) in Pack.D(d["things"])) things[id] = p.Shape(o);
                int melee = Pack.L(d["guns"]).FindIndex(o => (string)Pack.D(o)["id"] == "blade");
                int shovel = Pack.L(d["guns"]).FindIndex(o => (string)Pack.D(o)["id"] == "wrench");
                foreach (var o in Pack.L(d["guns"]))
                {
                    var g = Pack.D(o);
                    int k = guns.Count;
                    var s = new Shape {
                        id = (string)g["id"], lods = Pack.L(g["lods"]).ConvertAll(One).ToArray(), melee = (bool)g["melee"], bore = Pack.F(g["bore"]) * 1.06f, sight = Pack.F(g["sight"]) * 1.06f, tip = Pack.F(g["muzzle"]) * 1.06f,
                        mount = Pack.F(Pack.D(g["aim"])["at"]) * 1.06f, far = Pack.F(Pack.D(g["aim"])["far"]),
                        dye = g["dye"] == null ? null : Pack.L(g["dye"]).ConvertAll(Item.Hex).ToArray(), clips = k < clips.Count ? clips[k] : (string)g["id"] == "axe" ? clips[shovel] : stab, hold = Matrix4x4.identity };
                    var box = Pack.L(Pack.D(Pack.L(g["lods"])[0])["box"]).ConvertAll(Pack.F);
                    s.room.SetMinMax(new Vector3(box[0], box[1], box[2]), new Vector3(box[3], box[4], box[5]));
                    if (g.TryGetValue("shell", out var q) && q != null) s.shell = (string)q;
                    if (g.TryGetValue("port", out q) && q != null) s.port = Pack.V3(q) * 1.06f;
                    // The joint of the weapon in the first row of a movement
                    Matrix4x4 Held(int row, int joint = 22)
                    {
                        int at = (row % rows * columns + row / rows) * wide * 8 + joint * 3 * 8;
                        var m = Matrix4x4.identity;
                        for (int a = 0; a < 3; a++) for (int b = 0; b < 4; b++) m[a, b] = Mathf.HalfToFloat(BitConverter.ToUInt16(raw, at + a * 8 + b * 2));
                        return m;
                    }
                    s.hold = s.own = Held(s.row = s.clips[(int)Do.Idle].at);
                    // Some weapons are held in another way for the eyes of their owner
                    if (s.Has(Do.Own)) s.own = Held(s.row = s.clips[(int)Do.Own].at);
                    s.palms = new Vector3[s.clips[(int)Do.Toss].n * 2];
                    for (int n = 0; n < s.palms.Length; n++) s.palms[n] = Held(n * 2 < s.palms.Length ? s.clips[(int)Do.Toss].at + n : s.clips[(int)Do.TossOwn].at + n - s.palms.Length / 2, left).MultiplyPoint3x4(palm);
                    if (s.Has(Do.Swing2))
                    {
                        int end = 0;
                        s.from = int.MaxValue;
                        foreach (var c in s.clips) if (c.n > 0) { s.from = Mathf.Min(s.from, c.at); end = Mathf.Max(end, c.at + c.n); }
                        s.way = new Matrix4x4[end - s.from];
                        for (int n = 0; n < s.way.Length; n++) s.way[n] = Held(s.from + n);
                    }
                    guns.Add(s);
                    shapes[s.id] = k;
                }
                shapes["machete"] = melee;
            }

            /// The shape that somebody's skin gives to a weapon. Skins are numbers + 1, as in the messages of the server.
            public int ShapeOf(int gun, int skin) => skin > 0 && items[skin - 1].shape != null ? shapes[items[skin - 1].shape] : gun;

            /// The same for somebody of a class: a Commander has a knife instead of the shovel.
            public int ShapeOf(int gun, int skin, Kind kind) => kind.chief && guns[gun].id == "wrench" && (skin <= 0 || items[skin - 1].shape == null) ? shapes["knife"] : ShapeOf(gun, skin);

            /// Colours of a weapon: gold, a skin, its own two colours, or as the model was made.
            public void DyeGun(Material m, int shape, int skin, bool gold)
            {
                var paint = skin > 0 ? items[skin - 1].paint : null;
                Color[] c = null;
                int kind = 0;
                float size = 1;
                var own = guns[shape].dye;
                if (gold) c = Gold;
                else if (paint != null) { c = paint.colors; kind = patterns.IndexOf(paint.pattern); size = paint.size; }
                else if (own != null) c = new[] { own[0], own[1], own[0] };
                m.SetFloat("_Gold", gold ? 1 : 0);
                m.SetFloat("_GunKind", c != null ? kind : -1);
                if (c == null) return;
                m.SetFloat("_GunSize", 1 / size);
                m.SetVector("_GunA", c[0].linear);
                m.SetVector("_GunB", c[1].linear);
                m.SetVector("_GunC", c[2].linear);
            }

            /// Everybody of a class has the same face and clothes.
            public void Dress(Material m, int kind) => m.SetFloat("_Person", cast[kind]);

            public void DyeSuit(Material m, int side, int skin)
            {
                m.SetFloat("_Print", 55 + side);
                var paint = skin > 0 ? items[skin - 1].paint : null;
                m.SetFloat("_SuitKind", paint != null ? patterns.IndexOf(paint.pattern) : -1);
                if (paint == null) return;
                m.SetFloat("_SuitSize", 0.62f / paint.size);
                m.SetVector("_SuitA", Sides[side].linear);
                m.SetVector("_SuitB", paint.colors[1].linear);
                m.SetVector("_SuitC", paint.colors[2].linear);
            }
        }

        /// The movement of a throw, from 0 to 1: the arm goes back, waits there while somebody aims, and then comes forward.
        public class Toss
        {
            float k;
            bool gone;
            public void Go() { gone = true; k = Mathf.Max(k, Kit.wound + 0.06f); }
            public void Update(Fighter f, float dt)
            {
                if (!f.alive || f.vault > 0) { k = 0; gone = false; }
                else if (gone) { k += dt / 0.95f; if (k >= 1) { k = 0; gone = false; } }
                else k = Mathf.MoveTowards(k, f.arming ? Kit.wound : 0, dt * (f.arming ? 1.5f : 2));
            }
            /// The grenade has not left the hand yet.
            public bool Holds => k > 0.1f && k < Kit.away;
            /// How far the weapon is out of the way.
            public float Out => Mathf.SmoothStep(0, 1, k / 0.25f) * Mathf.SmoothStep(0, 1, (1 - k) / 0.25f);
            public bool Row(Shape s, bool own, out float row)
            {
                var c = s.clips[(int)(own ? Do.TossOwn : Do.Toss)];
                row = c.at + k * (c.n - 1);
                return k > 0;
            }
        }

        public readonly Toss toss = new();
        GameObject nade;
        int nadeKind = -1;

        readonly Kit kit;
        public readonly Fighter f;
        /// Numbers of skins + 1, as in the messages of the server: hat, face, suit, then one for each weapon.
        public readonly int[] gear;
        public readonly GameObject root;
        readonly MeshRenderer body, gun;
        readonly MeshFilter bodyShape, gunShape;
        /// Head and hat apart, only for whoever wears a special one.
        readonly List<MeshRenderer> head = new();
        public readonly Material mat;
        Shape shape;
        Arm held;
        Gun heldGun;
        bool heldGold;
        int clip, lod = -1, kind = -1;
        float row, old, mix, phase, gone, kick, flash, swing = 9, air, walked, veil, high, climb, flip = 9;
        /// Which of two blows comes next.
        bool second;
        Do fall = Do.Fall0;
        bool dead;
        Vector2 speed;
        /// `stepped` is true when a foot has just come down.
        public bool stepped, visible = true;
        Vector3 place;
        float turn;

        public Soldier(Kit k, Fighter who, int[] wears = null)
        {
            kit = k;
            f = who;
            gear = wears ?? new int[0];
            mat = new Material(kit.mat);
            kit.DyeSuit(mat, f.squad, Skin(2));
            root = new GameObject("Soldier");
            (body, bodyShape) = Part();
            (gun, gunShape) = Part();
            if (Skin(0) == 0 && Skin(1) == 0) return;
            for (int n = 0; n < 2; n++)
            {
                int worn = Skin(1 - n);
                var (r, s) = Part();
                s.sharedMesh = (n == 0 ? kit.faces : kit.hats)[$"{f.squad}-{(worn > 0 ? kit.items[worn - 1].model : 0)}"];
                head.Add(r);
            }
        }

        int Skin(int slot) => slot < gear.Length ? gear[slot] : 0;

        (MeshRenderer, MeshFilter) Part()
        {
            var o = new GameObject("Part");
            o.transform.SetParent(root.transform, false);
            var s = o.AddComponent<MeshFilter>();
            var r = o.AddComponent<MeshRenderer>();
            Town.Bare(r, mat);
            return (r, s);
        }

        public void Remove() { UnityEngine.Object.Destroy(root); UnityEngine.Object.Destroy(mat); }

        public MeshRenderer Weapon => gun;
        /// Whether a knife is in the hand rather than something heavy.
        public bool Light => shape?.id is "knife" or "talon";
        public void Shot() => kick = 0.05f;
        public void Blow() { swing = 0; second = !second; }

        public void Struck(bool hitHead, Vector3 from)
        {
            flash = 0.5f;
            if (f.alive || dead) return;
            float way = Num.Turn(f.yaw, Mathf.Atan2(-(from.x - f.x), -(from.z - f.z)));
            fall = hitHead ? Do.Fall2 : Mathf.Abs(way) > Mathf.PI / 2 ? Do.Fall0 : Do.Fall1;
        }

        /// A place on the weapon, in the world.
        public Vector3 OnGun(Vector3 at)
        {
            var p = shape != null ? shape.hold.MultiplyPoint3x4(at) : new Vector3(0, 1.4f, -0.6f);
            float s = Mathf.Sin(f.pitch), c = Mathf.Cos(f.pitch), y = p.y - 1.3f;
            p = new Vector3(p.x, 1.3f + y * c - p.z * s - f.Low * 0.9f, y * s + p.z * c);
            s = Mathf.Sin(turn);
            c = Mathf.Cos(turn);
            return place + new Vector3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
        }

        /// The foot and the tip of the glowing edge of the energy blade, on the weapon.
        public static readonly Vector3 Foot = new(0, 0.054f, -0.135f), Tip = new(0, 0.553f, -0.768f);
        /// Whether a glowing blade is in the hands, and whether it is cutting.
        public bool Glows => shape != null && shape.id == "blade" && f.alive;
        Vector4 pose;

        /// The same place on a blade that moves with the body.
        public Vector3 Blade(Vector3 at)
        {
            var p = pose.w >= 0 ? shape.Held(pose.w, at) : Vector3.Lerp(shape.Held(pose.x, at), shape.Held(pose.y, at), pose.z);
            float s = Mathf.Sin(f.pitch), c = Mathf.Cos(f.pitch), y = p.y - 1.3f;
            return root.transform.TransformPoint(new Vector3(p.x, 1.3f + y * c - p.z * s, y * s + p.z * c));
        }

        public bool Cuts => swing is > 0.06f and < 0.32f;

        /// Where shots leave the weapon, and where empty cases do.
        public Vector3 Muzzle => shape != null ? OnGun(new Vector3(0, shape.bore, shape.tip)) : OnGun(Vector3.zero);
        public Vector3 Port => shape != null ? OnGun(shape.port) : Muzzle;
        public string Shell => shape != null ? shape.shell : "";

        void Take(Arm arm)
        {
            if (arm == held && arm.w == heldGun && arm.gold == heldGold) return;
            held = arm;
            if (arm.w == heldGun && arm.gold == heldGold) return;
            heldGun = arm.w;
            heldGold = arm.gold;
            int skin = Skin(3 + arm.w.num), n = kit.ShapeOf(arm.w.num, skin, f.kind);
            shape = kit.guns[n];
            kit.DyeGun(mat, n, skin, arm.gold);
            clip = 0;
            lod = -1;
        }

        /// Hidden soldiers only keep count. `faint` is how hard it is to make somebody out.
        public void Update(Vector3 at, float yaw, float pitch, float dt, bool seen, float far, float faint = 0)
        {
            place = at;
            turn = yaw;
            stepped = false;
            kick = Mathf.Max(0, kick - dt * 0.5f);
            flash = Mathf.Max(0, flash - dt * 3);
            mix = Mathf.Max(0, mix - dt / Fade);
            swing += dt;
            toss.Update(f, dt);
            float was = veil;
            veil += (faint - veil) * Num.Ease(8, dt);
            if (veil < 0.004f) veil = 0;
            float pace = Num.Long(f.vx, f.vz);
            if (f.car != null) pace = 0;
            if (f.alive && f.ground && f.slide <= 0 && pace > 1)
            {
                walked += pace * dt;
                if (walked > 1.6f) { walked = 0; stepped = true; }
            }
            dead = !f.alive;
            gone = dead ? gone + dt : 0;
            bool show = seen && gone < 6 && f.hand != null && !f.gone;
            if (show != visible || gone > 0 || lod < 0)
            {
                body.enabled = show;
                // The weapon slips away instead of hanging in the air
                gun.enabled = show && gone < 0.25f;
                foreach (var r in head) r.enabled = show && lod <= 0;
                visible = show;
            }
            // Whoever holds the gun of a vehicle has nothing else in the hands
            bool bare = f.car != null;
            if (show && gun.enabled == bare && gone <= 0) gun.enabled = !bare;
            if (f.hand != null) Take(f.hand);
            if (!visible) { mix = 0; Carry(false, 0); return; }
            // An Infiltrator turns over in the air with every jump that starts there
            float rise = dt > 0 ? (at.y - high) / dt : 0;
            if (f.kind.ninja && f.alive && !f.ground && air > 0.12f && rise > 3.5f && climb < rise - 2.5f && flip > 0.5f) flip = 0;
            high = at.y;
            climb = rise;
            flip += dt;
            var way0 = Quaternion.Euler(0, yaw * Mathf.Rad2Deg, 0);
            if (flip < 0.5f && f.alive) way0 *= Quaternion.Euler(-360 * Mathf.SmoothStep(0, 1, flip / 0.5f), 0, 0);
            root.transform.SetPositionAndRotation(flip < 0.5f ? at + new Vector3(0, 0.95f, 0) - way0 * new Vector3(0, 0.95f, 0) : at, way0);

            speed = f.car != null ? Vector2.zero : Vector2.Lerp(speed, new Vector2(f.vx, f.vz), Num.Ease(14, dt));
            pace = speed.magnitude;
            air = f.ground ? 0 : air + dt;
            var go = Do.Idle;
            float way = 0;
            if (dead) go = fall;
            else if (f.vault > 0) go = Do.Vault;
            else if (f.slide > 0) go = Do.Slide;
            else if (air > 0.09f) go = Do.Air;
            else if (pace > 0.7f)
            {
                float a = Num.Mod(-Num.Turn(yaw, Mathf.Atan2(-speed.x, -speed.y)), Num.Tau);
                int d = Mathf.RoundToInt(a / Num.Tau * 8) % 8;
                // Between two directions the last one stays, so that nobody flickers
                if (clip >= (int)Do.Run)
                {
                    int last = (clip - (int)Do.Run) % 8;
                    if (last != d && Mathf.Abs(Num.Turn(last * Num.Tau / 8, a)) < Num.Tau / 16 + 0.12f) d = last;
                }
                if (f.crouch > 0.5f) { go = Do.Creep + d; way = kit.creep; }
                else if (f.Sprint > 0.5f && d == 0) { go = Do.Sprint; way = kit.sprint; }
                else { go = Do.Run + d; way = d > 2 && d < 6 ? kit.back : kit.run; }
            }
            else if (f.crouch > 0.5f) go = Do.Sit;

            var c = shape.clips[(int)go];
            if ((int)go != clip)
            {
                old = row;
                mix = clip != 0 && !(dead && gone > 0.5f) ? 1 : 0;
                // Running on in another direction keeps the legs in step
                if (way <= 0) phase = 0;
                clip = (int)go;
            }
            float k = 0;
            if (dead) k = Mathf.Min(1, gone / 1.5f);
            else if (go == Do.Vault) k = 1 - f.vault / Fighter.Vault;
            else if (way > 0) k = phase = Num.Mod(phase + pace * dt / way, 1);
            else if (go is Do.Idle or Do.Sit) k = phase = Num.Mod(phase + dt / 3.4f, 1);
            row = c.at + k * (c.n - 1);

            // Loading and blows move the upper body alone
            float over = -1, hips = 0;
            bool throws = f.alive && go != Do.Vault && toss.Row(shape, false, out over);
            if (throws) hips = c.hip - shape.clips[(int)Do.Toss].hip;
            else if (f.alive && go != Do.Vault && Over(shape, f, swing, second, out over)) hips = c.hip - shape.clips[(int)(f.reload > 0 && shape.Has(Do.Load) ? Do.Load : Blow(shape, second))].hip;
            else if (f.alive && (go is Do.Sit or Do.Slide || go >= Do.Creep)) hips = Mathf.Min(0, c.hip - 0.95f);
            float part = mix * mix * (3 - 2 * mix);
            mat.SetVector(PoseId, pose = new Vector4(row, old, part, over));
            mat.SetVector(LeanId, new Vector4(f.alive ? pitch : 0, kick, hips, flash));
            Carry(throws && toss.Holds && far < 40 && veil < 0.5f, over);
            if (veil > 0 != was > 0) { if (veil > 0) mat.EnableKeyword("FAINT"); else mat.DisableKeyword("FAINT"); }
            if (veil > 0) mat.SetFloat(FaintId, f.alive ? veil : 0);
            int rough = far > Rough ? 1 : 0;
            if (rough == lod && f.kind.num == kind) return;
            lod = rough;
            kind = f.kind.num;
            kit.Dress(mat, kind);
            // Every class is one shape with all it wears. Whoever has a hat or a face of their own loses the head of the class.
            bool own = lod == 0 && head.Count > 0;
            bodyShape.sharedMesh = kit.bodies[f.squad][kind][lod];
            body.sharedMaterials = own ? new[] { mat } : new[] { mat, mat };
            foreach (var r in head) r.enabled = own;
            gunShape.sharedMesh = shape.lods[1 + lod];
        }

        /// Shows the grenade in the left hand.
        void Carry(bool on, float row)
        {
            if (nade == null)
            {
                if (!on) return;
                (nade = new GameObject("Grenade")).transform.SetParent(root.transform, false);
                nade.transform.localScale = Vector3.one * 0.62f;
                nade.AddComponent<MeshFilter>();
                Town.Bare(nade.AddComponent<MeshRenderer>(), kit.paint);
            }
            if (nade.activeSelf != on) nade.SetActive(on);
            if (!on) return;
            if (nadeKind != f.nade) nade.GetComponent<MeshFilter>().sharedMesh = kit.things["nade" + (nadeKind = f.nade)];
            var p = shape.Palm(row);
            float s = Mathf.Sin(f.pitch), c = Mathf.Cos(f.pitch), y = p.y - 1.3f;
            nade.transform.localPosition = new Vector3(p.x, 1.3f + y * c - p.z * s - f.Low * 0.9f, y * s + p.z * c);
        }

        static Do Blow(Shape s, bool second) => second && s.Has(Do.Swing2) ? Do.Swing2 : Do.Swing;

        /// The row of loading or of a blow, when one of them goes on. Some weapons have two blows by turns.
        public static bool Over(Shape s, Fighter f, float swing, bool second, out float row, bool own = false)
        {
            row = -1;
            Clip c;
            float part;
            if (f.reload > 0 && s.Has(Do.Load)) { c = s.clips[(int)(own && s.Has(Do.LoadOwn) ? Do.LoadOwn : Do.Load)]; part = 1 - f.reload / (f.hand.w.reload * f.kind.load); }
            else if (swing < 0.5f && s.Has(Do.Swing)) { c = s.clips[(int)Blow(s, second)]; part = swing / 0.5f; }
            else return false;
            row = c.at + Mathf.Clamp01(part) * (c.n - 1);
            return true;
        }
    }
}
