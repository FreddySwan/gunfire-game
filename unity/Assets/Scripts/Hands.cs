using UnityEngine;

namespace Gunfire
{
    /// The own arms and weapon in first person. The figure from Soldier is used again: its hands already hold the weapon,
    /// so the whole of it is moved until the weapon lies where the eyes expect it.
    public class Hands
    {
        const float Fov = 66;
        static readonly int PoseId = Shader.PropertyToID("_Pose"), LeanId = Shader.PropertyToID("_Lean"), GripId = Shader.PropertyToID("_Grip"), RestA = Shader.PropertyToID("_RestA"), RestB = Shader.PropertyToID("_RestB"), RestC = Shader.PropertyToID("_RestC");

        readonly Soldier.Kit kit;
        readonly Material mat;
        Soldier.Shape shape;
        Gun gun;
        bool gold;
        int kind = -1;
        Matrix4x4 place = Matrix4x4.identity;
        float drawn = 1, kick, twist, swing = 9, steps, stride, breath, rush;
        Vector2 turned;
        /// From 0 to 1, how far the sights have come up.
        public float aimed;

        public Hands(Soldier.Kit k)
        {
            kit = k;
            mat = new Material(k.mat);
            mat.EnableKeyword("HANDS");
            mat.renderQueue = 1900;
        }

        public void Close() => Object.Destroy(mat);

        public void Shot(float push) { kick = Mathf.Min(1.4f, kick + 0.45f + push * 14); twist = Random.Range(-1f, 1f); }
        bool second;
        public void Blow() { swing = 0; second = !second; }
        /// A grenade that is held back or thrown.
        public readonly Soldier.Toss toss = new();

        public Vector3 Muzzle => shape != null ? place.MultiplyPoint3x4(new Vector3(0, shape.bore, shape.tip)) : Vector3.zero;
        public Vector3 On(Vector3 at) => place.MultiplyPoint3x4(at);
        public bool Glows => shape != null && shape.id == "blade" && !hidden;
        public bool Cuts => swing is > 0.06f and < 0.32f;
        public Vector3 Port => shape != null ? place.MultiplyPoint3x4(shape.port) : Vector3.zero;
        public string Shell => shape != null ? shape.shell : "";

        /// Behind the glass of a scope neither the weapon nor the hands are seen.
        public bool hidden;

        /// How far a blow with something heavy has come in one of its parts.
        float Part(float from, float to) => Mathf.SmoothStep(0, 1, (swing - from) / (to - from));

        /// Blows of shovels, axes and knives: back, through with all the weight, a moment where it ends, and home again.
        float deep;
        void Hew(ref Vector3 at, ref Quaternion way)
        {
            bool light = shape.id is "knife" or "talon";
            float all = light ? 0.4f : 0.56f;
            deep = 0;
            if (swing >= all) return;
            float ready = Part(0, light ? 0.05f : 0.08f), go = Part(light ? 0.04f : 0.07f, light ? 0.13f : 0.19f), home = 1 - Part(light ? 0.2f : 0.3f, all);
            // What it hits shakes it for a moment
            float jolt = go >= 1 ? Mathf.Sin((swing - 0.13f) * 70) * Mathf.Exp(-(swing - 0.13f) * 22) : 0;
            Vector3 off, turn;
            if (light && !second)
            {
                // A stab: the elbow goes back, then the whole arm out into the middle
                off = Vector3.Lerp(new Vector3(0.07f, 0.03f, 0.17f), new Vector3(-0.15f, 0.1f, -0.36f), go);
                turn = Vector3.Lerp(new Vector3(-0.35f, 0.12f, 0.25f), new Vector3(-0.72f, 0.1f, -0.5f), go);
            }
            else if (light)
            {
                // A cut from the outside to the left
                off = Vector3.Lerp(new Vector3(0.13f, 0.09f, 0.02f), new Vector3(-0.34f, 0.02f, -0.1f), go) + new Vector3(0, 0.02f, -0.17f) * Mathf.Sin(go * Mathf.PI);
                turn = Vector3.Lerp(new Vector3(-0.15f, -0.6f, -0.7f), new Vector3(-0.6f, 0.95f, 0.9f), go);
            }
            else if (!second)
            {
                // Down from over the shoulder
                off = Vector3.Lerp(new Vector3(0.03f, 0.17f, 0.12f), new Vector3(-0.17f, -0.1f, -0.2f), go) + new Vector3(0, 0.04f, -0.14f) * Mathf.Sin(go * Mathf.PI);
                turn = Vector3.Lerp(new Vector3(0.55f, -0.1f, -0.25f), new Vector3(-1.25f, 0.3f, 0.35f), go);
            }
            else
            {
                // Flat from the left, with the edge ahead
                off = Vector3.Lerp(new Vector3(-0.36f, 0.05f, 0.05f), new Vector3(0.12f, 0, -0.08f), go) + new Vector3(0, 0, -0.22f) * Mathf.Sin(go * Mathf.PI);
                turn = Vector3.Lerp(new Vector3(-0.35f, 0.75f, 1.25f), new Vector3(-0.55f, -0.75f, -1.2f), go);
            }
            off += new Vector3(0, jolt * 0.018f, jolt * 0.012f);
            turn.x += jolt * 0.09f;
            deep = ready * home;
            at += off * deep;
            way = Quaternion.Euler(turn * (Mathf.Rad2Deg * deep)) * way;
        }

        /// `turn` is how far the view moved in this frame, `eye` the camera's own matrix.
        public void Update(Fighter f, int[] gear, bool zoomed, Vector2 turn, float fov, Matrix4x4 eye, float dt)
        {
            var arm = f.hand;
            if (arm.w != gun || arm.gold != gold)
            {
                gun = arm.w;
                gold = arm.gold;
                int skin = 3 + gun.num < gear.Length ? gear[3 + gun.num] : 0, n = kit.ShapeOf(gun.num, skin, f.kind);
                shape = kit.guns[n];
                kit.DyeGun(mat, n, skin, gold);
                kit.DyeSuit(mat, f.squad, gear.Length > 2 ? gear[2] : 0);
                drawn = 0;
                swing = 9;
            }
            if (kind != f.kind.num) kit.Dress(mat, kind = f.kind.num);
            // What is heavy takes longer to come up, and lags behind the view
            float heavy = gun.family switch { "lmg" or "launcher" => 1.7f, "sniper" => 1.4f, "smg" or "pistol" or "melee" => 0.65f, _ => 1 };
            drawn = Mathf.Min(1, drawn + dt / Mathf.Clamp(gun.draw * 0.9f, 0.18f, 0.9f));
            swing += dt;
            toss.Update(f, dt);
            breath += dt;
            kick *= Mathf.Exp(-11 * dt);
            float pace = Num.Long(f.vx, f.vz);
            stride += ((f.ground ? Mathf.Min(1, pace / 6) : 0) - stride) * Num.Ease(8, dt);
            steps += dt * (6 + pace * 0.75f);
            rush += ((f.ground && f.reload <= 0 && !zoomed ? f.Sprint : 0) - rush) * Num.Ease(9, dt);
            turned += (turn / Mathf.Max(dt, 0.004f) * 0.12f * heavy - turned) * Num.Ease(10 / heavy, dt);
            turned = Vector2.ClampMagnitude(turned, heavy);
            aimed += ((zoomed && f.reload <= 0 ? 1 : 0) - aimed) * Num.Ease(13 / heavy, dt);
            float a = aimed, calm = 1 - a * 0.85f, away = 1 - Mathf.SmoothStep(0, 1, drawn), step = 0.012f * calm * stride * (1 + rush) * (0.6f + 0.4f * heavy), off = toss.Out, wave = Mathf.Sin(steps);
            var at = new Vector3(0.185f * (1 - a), -0.19f * (1 - a) - shape.sight * a, Mathf.Lerp(-0.43f, -shape.far - shape.mount, a));
            at += new Vector3(Mathf.Cos(steps) * step - turned.x * 0.03f * calm,
                -wave * wave * step + turned.y * 0.02f * calm + Mathf.Sin(breath * 1.9f) * 0.003f * calm - away * 0.34f - rush * 0.05f - off * 0.06f,
                kick * (0.055f - 0.035f * a) + rush * 0.03f);
            var way = Quaternion.Euler(new Vector3(kick * 0.07f * calm - away * 0.7f - rush * 0.12f + turned.y * 0.04f * calm + off * 0.06f,
                0.05f * (1 - a) + rush * 0.42f - turned.x * 0.05f * calm + twist * kick * 0.02f,
                turned.x * -0.06f * calm + rush * 0.12f - twist * kick * 0.03f * calm) * Mathf.Rad2Deg);

            var (at0, way0) = (at, way);
            float row = shape.row;
            bool throws = toss.Row(shape, true, out float over);
            if (throws) at += new Vector3(0.05f, 0, 0) * off;
            else if (Soldier.Over(shape, f, swing, second, out over, true) && f.reload > 0)
            {
                // The hands come to the middle, where one can see what they do
                float part = f.reload / (gun.reload * f.kind.load);
                at += new Vector3(-0.07f, -0.02f, -0.06f) * (Mathf.SmoothStep(0, 1, (1 - part) / 0.15f) * Mathf.SmoothStep(0, 1, part / 0.12f));
            }
            else if (shape.melee && shape.id != "blade")
            {
                over = -1;
                Hew(ref at, ref way);
            }
            else if (shape.way != null)
            {
                over = -1;
                if (swing < 0.42f)
                {
                    // Out to one side first, then through to the other, and back
                    float cut = Mathf.SmoothStep(0, 1, (swing - 0.05f) / 0.15f), ready = Mathf.SmoothStep(0, 1, swing / 0.06f), rest = 1 - Mathf.SmoothStep(0, 1, (swing - 0.24f) / 0.18f), side = second ? 1 : -1;
                    float across = Mathf.Lerp(-0.6f, 1.15f, cut) * (second ? -0.85f : 1);
                    at += new Vector3(-0.1f + side * 0.2f * Mathf.Lerp(-0.6f, 1, cut), 0.03f - 0.09f * cut, -0.08f * Mathf.Sin(cut * Mathf.PI)) * (ready * rest);
                    way = Quaternion.Euler(new Vector3(-0.32f * Mathf.Sin(cut * Mathf.PI * 0.8f), 0, across) * (Mathf.Rad2Deg * ready * rest)) * way;
                }
            }
            mat.SetVector(PoseId, new Vector4(row, row, 0, over));
            mat.SetVector(LeanId, Vector4.zero);
            // The world zooms in while aiming. The weapon only comes a little closer, always by the same
            float k = (1 + 0.6f * a) * Mathf.Tan(fov * Mathf.Deg2Rad / 2) / Mathf.Tan(Fov * Mathf.Deg2Rad / 2);
            var body = eye * Matrix4x4.Scale(new Vector3(k, k, 1)) * Matrix4x4.TRS(at, way, Vector3.one) * shape.own.inverse;
            place = body * shape.own;
            // In a blow only the hands follow the weapon all the way
            bool blow = shape.melee && !throws && swing < 0.6f;
            Vector4 grip = shape.own.GetColumn(3);
            grip.w = blow ? 1 : 0;
            mat.SetVector(GripId, grip);
            if (blow)
            {
                // The shoulders sink out of the picture, so nobody looks into an open sleeve
                var rest = eye * Matrix4x4.Scale(new Vector3(k, k, 1)) * Matrix4x4.TRS(at0 + (shape.id == "blade" ? Vector3.zero : new Vector3(0.08f, -0.24f, 0.06f) * deep), way0, Vector3.one) * shape.own.inverse;
                mat.SetVector(RestA, rest.GetRow(0));
                mat.SetVector(RestB, rest.GetRow(1));
                mat.SetVector(RestC, rest.GetRow(2));
            }
            if (hidden) return;
            if (throws && toss.Holds) Graphics.RenderMesh(new RenderParams(kit.paint) { worldBounds = new Bounds(eye.GetColumn(3), Vector3.one * 8) }, kit.things["nade" + f.nade], 0, Matrix4x4.TRS(body.MultiplyPoint3x4(shape.Palm(over)), eye.rotation, Vector3.one * 0.62f));
            var how = new RenderParams(mat) { worldBounds = new Bounds(eye.GetColumn(3), Vector3.one * 8) };
            Graphics.RenderMesh(how, kit.arms[f.squad * kit.arms.Count / 2 + f.kind.num], 0, body);
            Graphics.RenderMesh(how, shape.lods[0], 0, body);
        }
    }
}
