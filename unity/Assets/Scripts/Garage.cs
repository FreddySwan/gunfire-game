using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// Draws the vehicles and the racks with launchers: hulls that lean, wheels that turn, turrets, dust, smoke and wrecks.
    public class Garage
    {
        static readonly int WashId = Shader.PropertyToID("_Wash");
        /// So far away the rough shapes take over.
        const float Rough = 55;

        /// The shapes of one vehicle. Parts in the paint of a side end with its number.
        public class Model
        {
            public readonly List<Vector3> wheels;
            public readonly Dictionary<string, Mesh[]> parts = new();

            public Model(Dictionary<string, object> d, Pack p)
            {
                // Lists in the file say how far ahead something is, the world counts that backwards
                wheels = Pack.L(d["wheels"]).ConvertAll(Pack.V3).ConvertAll(q => new Vector3(q.x, q.y, -q.z));
                foreach (var (id, all) in Pack.D(d["parts"])) parts[id] = Pack.L(all).ConvertAll(q => p.Shape(q)).ToArray();
            }
        }

        class Piece { public MeshRenderer r; public MeshFilter f; public Mesh[] shapes; }

        class Shown
        {
            public GameObject root;
            public Transform hull, turret, gun, roof;
            public readonly List<Piece> all = new();
            public readonly List<Transform> wheels = new();
            public float spin, steer, lean, roll, dust, smoke, kick, kick2, gone, wasV;
            public int rough = -1;
            public bool dead;
        }

        readonly Town town;
        readonly Valley valley;
        readonly Effects effects;
        readonly Sounds sounds;
        readonly Material burnt;
        readonly Dictionary<string, Model> models;
        readonly List<Shown> shown = new();
        readonly List<(Piece at, Vector3 place)> racks = new();
        float t;

        public Garage(Town to, Valley v, Effects e, Sounds s, Dictionary<string, Model> all)
        {
            town = to;
            valley = v;
            effects = e;
            sounds = s;
            models = all;
            burnt = Town.Make("Surface");
            burnt.SetColor(WashId, new Color(0.34f, 0.3f, 0.27f));
            foreach (var p in v.racks)
            {
                var place = new Vector3(p.x, v.FloorAt(p.x, p.y), p.y);
                var q = Add(null, models["rack"], "body", null);
                q.r.transform.SetPositionAndRotation(place, Quaternion.Euler(0, p.x * 47, 0));
                racks.Add((q, place));
            }
        }

        public void Close() { Clean(); Object.Destroy(burnt); }
        public void Clean() { foreach (var q in shown) Object.Destroy(q.root); shown.Clear(); }

        Piece Add(Shown to, Model m, string part, Transform on)
        {
            var q = new Piece { shapes = m.parts[part] };
            q.r = town.Add(q.shapes[0], town.surface, on);
            q.f = q.r.GetComponent<MeshFilter>();
            to?.all.Add(q);
            return q;
        }

        Shown Make(Car c)
        {
            var m = models[c.make.id];
            var q = new Shown { root = new GameObject(c.make.name) };
            int paint = c.side >= 0 ? c.side : 2;
            Transform Joint(string name, Transform to, Vector3 at)
            {
                var o = new GameObject(name).transform;
                o.SetParent(to, false);
                o.localPosition = at;
                return o;
            }
            q.root.transform.SetParent(town.surfaceRoot, false);
            q.hull = Joint("Hull", q.root.transform, Vector3.zero);
            Add(q, m, "body" + paint, q.hull);
            foreach (var w in m.wheels) { var o = Joint("Wheel", q.root.transform, w); Add(q, m, "wheel", o); q.wheels.Add(o); }
            int seat = c.arms[0] != null ? 0 : c.arms.Length > 1 && c.arms[1] != null ? 1 : -1;
            if (seat >= 0)
            {
                var p = c.make.pivot[seat];
                q.turret = Joint("Turret", q.hull, new Vector3(0, 0, -p.x));
                Add(q, m, "turret" + paint, q.turret);
                q.gun = Joint("Gun", q.turret, new Vector3(0, p.y, 0));
                Add(q, m, m.parts.ContainsKey("gun") ? "gun" : "gun" + paint, q.gun);
            }
            if (m.parts.ContainsKey("roof")) { q.roof = Joint("Roof", q.hull, new Vector3(0, c.make.pivot[1].y, -c.make.pivot[1].x)); Add(q, m, "roof", q.roof); }
            return q;
        }

        /// The gun of a seat fired.
        public void Fired(int n, int seat, bool big) { if (n < 0 || n >= shown.Count) return; var q = shown[n]; if (seat == 0 || q.roof == null) q.kick = big ? 0.42f : 0.09f; else q.kick2 = 0.05f; if (big) q.lean += 0.035f; }

        /// `inside` is the vehicle whose sight the player looks through.
        public void Update(Match m, float k, float dt, Vector3 eye, Car mine, bool inside)
        {
            t += dt;
            while (shown.Count < m.cars.Count) shown.Add(Make(m.cars[shown.Count]));
            float loud = 0;
            Car noisy = null;
            for (int n = 0; n < m.cars.Count; n++)
            {
                var c = m.cars[n];
                var q = shown[n];
                bool dead = !c.Alive;
                if (dead != q.dead)
                {
                    q.dead = dead;
                    q.gone = 0;
                    q.kick = q.lean = 0;
                    foreach (var p in q.all) p.r.sharedMaterial = dead ? burnt : town.surface;
                }
                if (dead) q.gone += dt;
                var at = Vector3.Lerp(c.was, c.at, k);
                if ((c.at - c.was).sqrMagnitude > 25) at = c.at;
                float yaw = Num.Between(c.wasYaw, c.yaw, k), far = (at - eye).magnitude;
                bool see = q.gone < 14 && (c == mine || town.InSight(at.x, at.z)) && !(inside && c == mine);
                if (q.root.activeSelf != see) q.root.SetActive(see);
                // The loudest engine but one's own
                if (!dead && c.riders[0] >= 0 && c != mine) { float v = (0.35f + 0.65f * Mathf.Abs(c.v) / c.make.fast) * (c.make.tracks ? 1.5f : 1) / (1 + Mathf.Pow(far / 14, 1.6f)); if (v > loud) { loud = v; noisy = c; } }
                float pull = Mathf.Clamp((c.v - q.wasV) / Match.Tick, -20, 20);
                q.wasV = c.v;
                q.lean += (-pull * 0.003f - q.lean) * Num.Ease(5, dt);
                q.roll += (Mathf.Clamp(c.turn * c.v * (c.make.tracks ? 0.001f : 0.0042f), -0.09f, 0.09f) - q.roll) * Num.Ease(6, dt);
                if (!see) continue;
                int rough = far > Rough ? 1 : 0;
                if (rough != q.rough) { q.rough = rough; foreach (var p in q.all) p.f.sharedMesh = p.shapes[rough]; }
                float speed = Mathf.Abs(c.v), shake = dead ? 0 : speed * (c.make.tracks ? 0.0007f : 0.0005f);
                if (dead && q.gone > 11) at.y -= (q.gone - 11) * 0.9f;
                q.root.transform.SetPositionAndRotation(at, Quaternion.Euler(0, yaw * Mathf.Rad2Deg, 0));
                q.hull.localRotation = Quaternion.Euler((-q.lean + Mathf.Sin(t * 23 + n) * shake) * Mathf.Rad2Deg, 0, (q.roll + Mathf.Sin(t * 17 + n * 2) * shake) * Mathf.Rad2Deg);
                q.hull.localPosition = new Vector3(0, dead ? -0.12f : c.riders[0] >= 0 ? Mathf.Sin(t * 41 + n) * 0.004f : 0, 0);
                q.spin += c.v / 0.47f * dt;
                q.steer += (Mathf.Clamp(speed > 0.4f ? c.turn * 2.6f / Mathf.Max(3, speed) * Mathf.Sign(c.v) : 0, -0.5f, 0.5f) - q.steer) * Num.Ease(9, dt);
                for (int w = 0; w < q.wheels.Count; w++) q.wheels[w].localRotation = Quaternion.Euler(0, w < 2 ? q.steer * Mathf.Rad2Deg : 0, 0) * Quaternion.Euler(-q.spin * Mathf.Rad2Deg, 0, 0);
                q.kick *= Mathf.Exp(-6 * dt);
                q.kick2 *= Mathf.Exp(-14 * dt);
                void Point(int seat, Transform turn, Transform tilt, float back)
                {
                    float a = Num.Between(c.wasAim[seat], c.aim[seat], k) - yaw, b = dead ? -0.12f : Mathf.Lerp(c.wasTilt[seat], c.tilt[seat], k);
                    if (turn != tilt) turn.localRotation = Quaternion.Euler(0, a * Mathf.Rad2Deg, 0);
                    tilt.localRotation = Quaternion.Euler(b * Mathf.Rad2Deg, turn == tilt ? a * Mathf.Rad2Deg : 0, 0);
                    var rest = turn == tilt ? new Vector3(0, c.make.pivot[seat].y, -c.make.pivot[seat].x) : new Vector3(0, c.make.pivot[seat].y, 0);
                    tilt.localPosition = rest + tilt.localRotation * new Vector3(0, 0, back);
                }
                if (q.gun) Point(c.arms[0] != null ? 0 : 1, q.turret, q.gun, q.kick);
                if (q.roof) Point(1, q.roof, q.roof, q.kick2);
                // Dark below it, in the shape of the hull
                if (far < 90 && q.gone < 11) for (int e = -1; e < 2; e++) effects.Shade(new Vector3(at.x - Mathf.Sin(yaw) * e * c.make.along * 0.62f, at.y, at.z - Mathf.Cos(yaw) * e * c.make.along * 0.62f), c.make.wide * 1.55f);
                q.dust -= dt * speed;
                if (q.dust < 0 && far < 70 && speed > 3)
                {
                    q.dust = 1.5f;
                    var back = new Vector3(Mathf.Sin(yaw), 0, Mathf.Cos(yaw)) * (c.make.along * 0.85f * Mathf.Sign(c.v));
                    for (int e = -1; e < 2; e += 2) effects.Puff(at + back + new Vector3(Mathf.Cos(yaw), 0, -Mathf.Sin(yaw)) * (e * c.make.wide * 0.85f) + new Vector3(0, 0.25f, 0), new Vector3(Random.Range(-0.5f, 0.5f), 0.9f, Random.Range(-0.5f, 0.5f)), 0.35f + speed * 0.012f, 1.1f, new Color(0.62f, 0.55f, 0.42f, 0.34f), 1.7f);
                }
                q.smoke -= dt;
                float left = c.hp / c.make.hp;
                if (q.smoke < 0 && left < 0.45f && q.gone < 11)
                {
                    q.smoke = dead ? 0.09f : 0.07f + left * 0.3f;
                    effects.Puff(at + new Vector3(Random.Range(-0.5f, 0.5f), c.make.tall * 0.8f, Random.Range(-0.5f, 0.5f)), new Vector3(0.7f, dead ? 3.4f : 2.1f, 0.3f), dead ? 0.7f : 0.35f, dead ? 2.7f : 1.7f, new Color(0.1f, 0.095f, 0.09f, dead ? 0.6f : 0.42f), 1.3f);
                }
                if ((dead && q.gone < 11) || (left < 0.2f && !dead))
                    for (int e = 0; e < (dead ? 9 : 3); e++) { float a = e * 2.4f, tall = (dead ? 1.25f - q.gone * 0.08f : 0.45f) * (0.8f + 0.3f * Mathf.Sin(t * 11 + e * 2)); effects.Flame(at + new Vector3(Mathf.Cos(a) * c.make.wide * 0.6f, c.make.tall * 0.62f + tall * 0.6f, Mathf.Sin(a) * c.make.wide * 0.6f), tall, Mathf.Sin(t * 7 + e) * 0.15f, new Color(1, 0.36f, 0.06f, 0.9f)); }
            }
            foreach (var (q, place) in racks)
            {
                float far = (place - eye).sqrMagnitude;
                q.r.enabled = far < 120 * 120 && town.InSight(place.x, place.z);
                q.f.sharedMesh = q.shapes[far > 900 ? 1 : 0];
            }
            if (mine != null && mine.Alive && mine.riders[0] >= 0) { float gas = Mathf.Abs(mine.v) / mine.make.fast; sounds.Engine(0, 0.2f + 0.2f * gas, (mine.make.tracks ? 0.62f : 0.95f) + gas * (mine.make.tracks ? 0.5f : 0.9f), mine.make.tracks); }
            if (noisy != null) { float gas = Mathf.Abs(noisy.v) / noisy.make.fast; sounds.Engine(1, Mathf.Min(0.5f, loud * 0.6f), (noisy.make.tracks ? 0.62f : 0.95f) + gas * (noisy.make.tracks ? 0.5f : 0.9f), noisy.make.tracks); }
        }
    }
}
