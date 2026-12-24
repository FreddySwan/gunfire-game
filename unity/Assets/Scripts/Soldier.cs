using System;
using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// Draws one fighter: chooses the rows of the picture with all movements, the rest happens in Man.shader.
    public class Soldier
    {
        const float Fade = 0.16f;
        /// From this far on a rougher figure is drawn.
        const float Rough = 7;
        static readonly int PoseId = Shader.PropertyToID("_Pose"), LeanId = Shader.PropertyToID("_Lean");

        enum Do { None, Idle, Sit, Air, Slide, Vault, Sprint, Load, Fall0, Fall1, Fall2, Run, Creep = Run + 8 }
        internal struct Clip { public int at, n; public float hip; }

        /// What all soldiers share.
        public class Kit
        {
            readonly Clip[][] clips;
            public readonly float run, back, creep, sprint;
            public readonly List<Mesh[]>[] bodies = { new(), new() };
            public readonly List<Mesh[]> guns = new();
            public readonly List<Vector3> muzzles = new();
            public readonly Material mat;

            static string Name(int k) => k >= (int)Do.Creep ? "creep" + (k - (int)Do.Creep) : k >= (int)Do.Run ? "run" + (k - (int)Do.Run) : ((Do)k).ToString().ToLowerInvariant();

            public Kit(Pack p)
            {
                var d = p.head;
                clips = Pack.L(d["clips"]).ConvertAll(o =>
                {
                    var t = Pack.D(o);
                    var all = new Clip[(int)Do.Creep + 8];
                    for (int k = 1; k < all.Length; k++)
                        if (t.TryGetValue(Name(k), out var q)) all[k] = new Clip { at = Pack.I(Pack.D(q)["at"]), n = Pack.I(Pack.D(q)["n"]), hip = Pack.F(Pack.L(Pack.D(q)["hip"])[1]) };
                        else throw new Exception("No movement " + Name(k));
                    return all;
                }).ToArray();
                var r = Pack.D(d["reach"]);
                (run, back, creep, sprint) = (Pack.F(r["run"]), Pack.F(r["back"]), Pack.F(r["creep"]), Pack.F(r["sprint"]));
                var raw = p.Bytes(d["poses"]);
                int wide = Pack.I(d["bones"]) * 3;
                var poses = new Texture2D(wide, Pack.I(d["rows"]), TextureFormat.RGBAHalf, false, true) { wrapMode = TextureWrapMode.Clamp, filterMode = FilterMode.Bilinear };
                poses.LoadRawTextureData(raw);
                poses.Apply(false, true);
                mat = Town.Make("Man");
                mat.SetTexture("_Poses", poses);
                // Movements reach further than the figure at rest
                var room = new Bounds(new Vector3(0, 1.1f, 0), new Vector3(3.2f, 2.6f, 3.2f));
                Mesh[] Lods(object o) => Pack.L(o).ConvertAll(m => p.Shape(m, room)).ToArray();
                foreach (var o in Pack.L(d["men"])) bodies[Pack.I(Pack.D(o)["role"])].Add(Lods(Pack.D(o)["lods"]));
                foreach (var o in Pack.L(d["guns"]))
                {
                    var g = Pack.D(o);
                    int k = guns.Count, at = clips[k][(int)Do.Idle].at * wide * 8 + 22 * 3 * 8;
                    guns.Add(Lods(g["lods"]));
                    // Where the barrel ends when somebody stands and aims
                    var tip = new Vector4(0, 0.06f, Pack.F(g["muzzle"]) * 1.06f, 1);
                    var to = Vector3.zero;
                    float Half(int i) => Mathf.HalfToFloat(BitConverter.ToUInt16(raw, i));
                    for (int a = 0; a < 3; a++) to[a] = Vector4.Dot(new Vector4(Half(at + a * 8), Half(at + a * 8 + 2), Half(at + a * 8 + 4), Half(at + a * 8 + 6)), tip);
                    muzzles.Add(to);
                }
            }

            internal ref readonly Clip At(int gun, int what) => ref clips[gun][what];
        }

        readonly Kit kit;
        public readonly Fighter f;
        readonly GameObject root;
        readonly MeshRenderer body, gun;
        readonly MeshFilter bodyShape, gunShape;
        readonly Material mat;
        readonly Mesh[] lods;
        int clip, slot = -1, lod = -1;
        float row, old, mix, phase, gone, kick, flash, load, air, walked;
        Do fall = Do.Fall0;
        bool dead;
        Vector2 speed;
        public bool stepped, visible = true;
        Vector3 place;
        float turn;

        public Soldier(Kit k, Fighter who)
        {
            kit = k;
            f = who;
            lods = kit.bodies[f.squad][f.id % kit.bodies[f.squad].Count];
            mat = new Material(kit.mat);
            mat.SetFloat("_Print", 40 + f.squad);
            root = new GameObject("Soldier");
            (body, bodyShape) = Part();
            (gun, gunShape) = Part();
        }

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

        public void Shot() => kick = 0.05f;

        public void Struck(bool head, Vector3 from)
        {
            flash = 0.5f;
            if (f.alive || dead) return;
            float way = Num.Turn(f.yaw, Mathf.Atan2(-(from.x - f.x), -(from.z - f.z)));
            fall = head ? Do.Fall2 : Mathf.Abs(way) > Mathf.PI / 2 ? Do.Fall0 : Do.Fall1;
        }

        /// Where shots leave the weapon.
        public Vector3 Muzzle()
        {
            var p = kit.muzzles[f.slot];
            float s = Mathf.Sin(f.pitch), c = Mathf.Cos(f.pitch), y = p.y - 1.3f;
            p = new Vector3(p.x, 1.3f + y * c - p.z * s - f.Low * 0.9f, y * s + p.z * c);
            s = Mathf.Sin(turn);
            c = Mathf.Cos(turn);
            return place + new Vector3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
        }

        /// Hidden soldiers only keep count.
        public void Update(Vector3 at, float yaw, float pitch, float dt, bool seen, float far)
        {
            place = at;
            turn = yaw;
            stepped = false;
            kick = Mathf.Max(0, kick - dt * 0.5f);
            flash = Mathf.Max(0, flash - dt * 3);
            mix = Mathf.Max(0, mix - dt / Fade);
            float pace = Num.Long(f.vx, f.vz);
            if (f.alive && f.ground && f.slide <= 0 && pace > 1)
            {
                walked += pace * dt;
                if (walked > 1.6f) { walked = 0; stepped = true; }
            }
            dead = !f.alive;
            gone = dead ? gone + dt : 0;
            if (f.reload > 0) load = 1 - f.reload / (f.slot == 0 ? 1.425f : 0.9f);
            visible = seen && gone < 6;
            body.enabled = visible;
            // The weapon slips away instead of hanging in the air
            gun.enabled = visible && gone < 0.25f;
            if (!visible) { mix = 0; return; }
            root.transform.SetPositionAndRotation(at, Quaternion.Euler(0, yaw * Mathf.Rad2Deg, 0));

            speed = Vector2.Lerp(speed, new Vector2(f.vx, f.vz), Num.Ease(14, dt));
            pace = speed.magnitude;
            air = f.ground ? 0 : air + dt;
            int go = (int)Do.Idle;
            float way = 0;
            if (dead) go = (int)fall;
            else if (f.vault > 0) go = (int)Do.Vault;
            else if (f.slide > 0) go = (int)Do.Slide;
            else if (air > 0.09f) go = (int)Do.Air;
            else if (pace > 0.7f)
            {
                float a = Num.Mod(-Num.Turn(yaw, Mathf.Atan2(-speed.x, -speed.y)), Num.Tau);
                int d = Mathf.RoundToInt(a / Num.Tau * 8) % 8;
                // Between two directions the last one stays, so that nobody flickers
                if (clip >= (int)Do.Run)
                {
                    int was = (clip - (int)Do.Run) % 8;
                    if (was != d && Mathf.Abs(Num.Turn(was * Num.Tau / 8, a)) < Num.Tau / 16 + 0.12f) d = was;
                }
                if (f.crouch > 0.5f) { go = (int)Do.Creep + d; way = kit.creep; }
                else if (f.Sprint > 0.5f && d == 0) { go = (int)Do.Sprint; way = kit.sprint; }
                else { go = (int)Do.Run + d; way = d > 2 && d < 6 ? kit.back : kit.run; }
            }
            else if (f.crouch > 0.5f) go = (int)Do.Sit;

            var c = kit.At(f.slot, go);
            if (go != clip)
            {
                old = row;
                mix = clip != 0 && !(dead && gone > 0.5f) ? 1 : 0;
                // Running on in another direction keeps the legs in step
                if (way <= 0) phase = 0;
                clip = go;
            }
            float k = 0;
            if (dead) k = Mathf.Min(1, gone / 1.5f);
            else if (go == (int)Do.Vault) k = 1 - f.vault / Fighter.Vault;
            else if (way > 0) k = phase = Num.Mod(phase + pace * dt / way, 1);
            else if (go == (int)Do.Idle || go == (int)Do.Sit) k = phase = Num.Mod(phase + dt / 3.4f, 1);
            row = c.at + k * (c.n - 1);

            float loading = -1, hips = 0;
            if (f.alive && f.reload > 0 && go != (int)Do.Vault)
            {
                var l = kit.At(f.slot, (int)Do.Load);
                loading = l.at + Mathf.Clamp01(load) * (l.n - 1);
                hips = c.hip - l.hip;
            }
            else if (f.alive && (go == (int)Do.Sit || go == (int)Do.Slide || go >= (int)Do.Creep)) hips = Mathf.Min(0, c.hip - 0.95f);
            mat.SetVector(PoseId, new Vector4(row, old, mix * mix * (3 - 2 * mix), loading));
            mat.SetVector(LeanId, new Vector4(f.alive ? pitch : 0, kick, hips, flash));
            int rough = far > Rough ? 1 : 0;
            if (rough == lod && f.slot == slot) return;
            lod = rough;
            slot = f.slot;
            bodyShape.sharedMesh = lods[lod];
            gunShape.sharedMesh = kit.guns[slot][lod];
        }
    }
}
