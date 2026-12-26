using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// Draws the vehicles and the racks with launchers: hulls that lean, wheels that turn, turrets, dust, smoke and wrecks.
    public class Garage
    {
        static readonly int WashId = Shader.PropertyToID("_Wash");
        /// So far away the rough shapes take over.
        const float Rough = 55, Near = 26;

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
            public int id;
            public Vector3 up = Vector3.up;
            public Transform hull, turret, gun, roof, rotor, fan, legs, barrels;
            public Walker walker;
            public readonly List<Piece> all = new();
            public readonly List<Transform> wheels = new();
            public float turn, whirl, spin, steer, lean, roll, dust, smoke, kick, kick2, gone, wasV, until;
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
        readonly List<(Piece[] all, Vector3 place)> racks = new();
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
                // The stand, and every launcher that lies on it
                var parts = new Piece[1 + Match.Tubes];
                for (int k = 0; k < parts.Length; k++)
                {
                    parts[k] = Add(null, models["rack"], k == 0 ? "body" : "tube" + (k - 1), null);
                    parts[k].r.transform.SetPositionAndRotation(place, Quaternion.Euler(0, p.x * 47, 0));
                }
                racks.Add((parts, place));
            }
        }

        public void Close() { Clean(); Object.Destroy(burnt); }
        public void Clean() { foreach (var q in shown) Object.Destroy(q.root); shown.Clear(); }

        Piece Add(Shown to, Model m, string part, Transform on)
        {
            var q = new Piece { shapes = m.parts.TryGetValue(part, out var all) ? all : m.parts[part[..^1]] };
            q.r = town.Add(q.shapes[0], town.surface, on);
            q.f = q.r.GetComponent<MeshFilter>();
            to?.all.Add(q);
            return q;
        }

        Shown Make(Car c)
        {
            var m = models[c.make.id];
            var q = new Shown { id = c.id, root = new GameObject(c.make.name) };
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
            int seat = c.arms[0] != null || c.make.id == "battery" ? 0 : c.arms.Length > 1 && c.arms[1] != null ? 1 : -1;
            if (seat >= 0)
            {
                var p = c.make.pivot[seat];
                q.turret = Joint("Turret", q.hull, new Vector3(0, 0, -p.x));
                Add(q, m, "turret" + paint, q.turret);
                q.gun = Joint("Gun", q.turret, new Vector3(0, p.y, 0));
                Add(q, m, m.parts.ContainsKey("gun") ? "gun" : "gun" + paint, q.gun);
            }
            if (m.parts.ContainsKey("barrels")) { q.barrels = Joint("Barrels", q.gun, new Vector3(c.make.aside, -0.05f, 0)); Add(q, m, "barrels", q.barrels); }
            if (m.parts.ContainsKey("thigh")) q.walker = new Walker(q.root.transform, q.hull, (part, on) => Add(q, m, part, on));
            if (m.parts.ContainsKey("roof")) { q.roof = Joint("Roof", q.hull, new Vector3(0, c.make.pivot[1].y, -c.make.pivot[1].x)); Add(q, m, "roof", q.roof); }
            // Blades of a helicopter, and what the artillery stands on while it fires
            if (m.parts.ContainsKey("rotor")) { q.rotor = Joint("Rotor", q.hull, new Vector3(0, 3.72f, -0.1f)); Add(q, m, "rotor", q.rotor); q.fan = Joint("Fan", q.hull, new Vector3(-0.3f, 3.2f, 6.8f)); Add(q, m, "fan", q.fan); }
            if (m.parts.ContainsKey("legs" + paint)) { q.legs = Joint("Legs", q.root.transform, Vector3.zero); Add(q, m, "legs" + paint, q.legs); }
            return q;
        }

        /// The gun of a seat fired.
        public void Fired(Car c, int seat, bool big) { var q = shown.Find(o => o.id == c.id); if (q == null) return; big &= c.make.guns[seat] == "cannon"; if (seat == 0 || q.roof == null) q.kick = big ? 0.42f : q.barrels ? 0.04f : 0.09f; else q.kick2 = 0.05f; if (big) q.lean += 0.035f; }

        /// How hard the ground shakes under the eye since the last look.
        public float Quake { get { float k = quake; quake = 0; return k; } }
        float quake;

        /// A heavy foot comes down: dust, a thud, and a shake for whoever is close.
        void Stomp(Vector3 at, float far)
        {
            sounds.At("stomp", at, 0.9f, 22);
            if (far > 70) return;
            quake = Mathf.Max(quake, 0.42f * (1 - far / 30));
            for (int k = 0; k < 9; k++) { float a = k * 0.7f; effects.Puff(at + new Vector3(Mathf.Cos(a) * 0.5f, 0.12f, Mathf.Sin(a) * 0.5f), new Vector3(Mathf.Cos(a) * 2.4f, 0.5f, Mathf.Sin(a) * 2.4f), 0.3f, 0.9f, new Color(0.62f, 0.55f, 0.42f, 0.36f), 1.9f); }
        }

        /// Flares that fall behind a helicopter, and dust below one that hangs low.
        void Wash(Car c, Vector3 at, Shown q, float dt)
        {
            if (c.decoy > 0 && c.make.flies)
                for (int e = 0; e < 10; e++) { float a = (c.decoy * 0.9f + e * 0.25f) % 2.5f, side = e % 2 * 2 - 1; var p = at + new Vector3(Mathf.Cos(c.yaw), 0, -Mathf.Sin(c.yaw)) * (side * (1.5f + a * 5)) + new Vector3(0, 1.4f - a * a * 1.7f, 0); effects.Flash(p, 0.7f); if (e < 3) effects.Puff(p, Vector3.zero, 0.2f, 0.9f, new Color(0.85f, 0.85f, 0.85f, 0.35f), 1.2f); }
            q.dust -= dt;
            float floor = valley.FloorAt(at.x, at.z);
            if (q.dust > 0 || at.y - floor > 9 || q.turn < 12) return;
            q.dust = 0.07f;
            float r = Random.value * Num.Tau;
            effects.Puff(new Vector3(at.x + Mathf.Cos(r) * 3, floor + 0.3f, at.z + Mathf.Sin(r) * 3), new Vector3(Mathf.Cos(r) * 7, 0.7f, Mathf.Sin(r) * 7), 0.4f, 0.9f, new Color(0.66f, 0.6f, 0.5f, 0.3f), 2);
        }

        /// `inside` is the vehicle whose sight the player looks through.
        public void Update(Match m, float k, float dt, Vector3 eye, Car mine, bool inside)
        {
            t += dt;
            // Some come and go during a match
            for (int n = 0; n < shown.Count; n++) if (n >= m.cars.Count || m.cars[n].id != shown[n].id) { if (m.cars.Exists(c => c.id == shown[n].id)) continue; Object.Destroy(shown[n].root); shown.RemoveAt(n--); }
            for (int n = 0; n < m.cars.Count; n++)
            {
                int at = shown.FindIndex(q => q.id == m.cars[n].id);
                if (at < 0) shown.Insert(n, Make(m.cars[n]));
                else if (at != n) { var q = shown[at]; shown.RemoveAt(at); shown.Insert(n, q); }
            }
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
                if (town.Sees(eye, at, c.make.tall)) q.until = t + 0.4f;
                bool see = q.gone < 14 && (c == mine || c.make.flies || (q.until > t)) && !(inside && c == mine);
                if (q.root.activeSelf != see) q.root.SetActive(see);
                // The loudest engine but one's own
                if (!dead && c.riders[0] >= 0 && c != mine) { float v = (0.35f + 0.65f * Mathf.Abs(c.v) / c.make.fast) * (c.make.flies ? 2.2f : c.make.tracks ? 1.5f : 1) / (1 + Mathf.Pow(far / (c.make.flies ? 24 : 14), 1.6f)); if (v > loud) { loud = v; noisy = c; } }
                float pull = Mathf.Clamp((c.v - q.wasV) / Match.Tick, -20, 20);
                q.wasV = c.v;
                if (c.make.flies)
                {
                    // Leans into the way it flies
                    float sy = Mathf.Sin(c.yaw), cy = Mathf.Cos(c.yaw), right = c.fly.x * cy - c.fly.z * sy;
                    q.lean += (dead ? 0.35f : (c.v * 0.011f - pull * 0.002f)) * Num.Ease(2.5f, dt) - q.lean * Num.Ease(2.5f, dt);
                    q.roll += (Mathf.Clamp(-right * 0.017f + c.turn * 0.06f, -0.4f, 0.4f) - q.roll) * Num.Ease(3, dt);
                    q.turn = Mathf.MoveTowards(q.turn, !dead && c.riders[0] >= 0 ? 24 : dead && c.fly != Vector3.zero ? 9 : 0, dt * 9);
                }
                else q.lean += (-pull * 0.003f - q.lean) * Num.Ease(5, dt);
                if (!c.make.flies) q.roll += (Mathf.Clamp(c.turn * c.v * (c.make.tracks ? 0.001f : 0.0042f), -0.09f, 0.09f) - q.roll) * Num.Ease(6, dt);
                if (!see) continue;
                int rough = far > Rough ? 2 : far > Near ? 1 : 0;
                if (rough != q.rough) { q.rough = rough; foreach (var p in q.all) p.f.sharedMesh = p.shapes[rough]; }
                float speed = Mathf.Abs(c.v), shake = dead ? 0 : speed * (c.make.tracks ? 0.0007f : 0.0005f);
                if (dead && q.gone > 11) at.y -= (q.gone - 11) * 0.9f;
                // Lies on the ground as it is below its four corners
                var up = Vector3.up;
                if (q.walker == null && at.y < valley.FloorAt(at.x, at.z) + 0.5f)
                {
                    float fx = Mathf.Sin(yaw) * c.make.along * 0.7f, fz = Mathf.Cos(yaw) * c.make.along * 0.7f, wx = Mathf.Cos(yaw) * c.make.wide * 0.8f, wz = -Mathf.Sin(yaw) * c.make.wide * 0.8f;
                    float High(float x, float z) => valley.Lift(at.x + x, at.z + z);
                    up = Vector3.Cross(new Vector3(2 * fx, High(fx, fz) - High(-fx, -fz), 2 * fz), new Vector3(2 * wx, High(wx, wz) - High(-wx, -wz), 2 * wz)).normalized;
                }
                q.up = Vector3.Lerp(q.up, up, Num.Ease(9, dt));
                q.root.transform.SetPositionAndRotation(at, Quaternion.FromToRotation(Vector3.up, q.up) * Quaternion.Euler(0, yaw * Mathf.Rad2Deg, 0));
                q.hull.localRotation = Quaternion.Euler((-q.lean + Mathf.Sin(t * 23 + n) * shake) * Mathf.Rad2Deg, 0, (q.roll + Mathf.Sin(t * 17 + n * 2) * shake) * Mathf.Rad2Deg);
                q.hull.localPosition = new Vector3(0, dead ? -0.12f : c.riders[0] >= 0 ? Mathf.Sin(t * 41 + n) * 0.004f : 0, 0);
                if (q.walker != null)
                {
                    q.hull.localRotation = Quaternion.identity;
                    if (q.walker.Update(valley, at, yaw, dead ? Vector3.zero : c.Speed, dead, dt) is { } step) Stomp(step, far);
                    q.whirl = dead ? 0 : Mathf.MoveTowards(q.whirl, q.kick > 0.012f ? 1500 : 0, dt * 1400);
                    q.barrels.Rotate(0, 0, q.whirl * dt);
                }
                q.spin += c.v / (c.make.id == "battery" ? 0.55f : 0.47f) * dt;
                if (q.rotor) { q.rotor.Rotate(0, q.turn * dt * Mathf.Rad2Deg, 0); q.fan.Rotate(q.turn * 1.7f * dt * Mathf.Rad2Deg, 0, 0); if (far < 70 && !dead) Wash(c, at, q, dt); }
                if (q.legs && q.legs.gameObject.activeSelf != (!dead && c.tilt[0] > 0.3f)) q.legs.gameObject.SetActive(!dead && c.tilt[0] > 0.3f);
                q.steer += (Mathf.Clamp(speed > 0.4f ? c.turn * 2.6f / Mathf.Max(3, speed) * Mathf.Sign(c.v) : 0, -0.5f, 0.5f) - q.steer) * Num.Ease(9, dt);
                for (int w = 0; w < q.wheels.Count; w++) q.wheels[w].localRotation = Quaternion.Euler(0, w < 2 ? q.steer * Mathf.Rad2Deg : w < 4 && q.legs ? q.steer * 0.7f * Mathf.Rad2Deg : 0, 0) * Quaternion.Euler(-q.spin * Mathf.Rad2Deg, 0, 0);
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
                if (q.gun) Point(c.arms[0] != null || q.legs ? 0 : 1, q.turret, q.gun, q.kick);
                if (q.roof) Point(1, q.roof, q.roof, q.kick2);
                // Dark below it, in the shape of the hull
                if (far < 90 && q.gone < 11) for (int e = -1; e < 2; e++) effects.Shade(new Vector3(at.x - Mathf.Sin(yaw) * e * c.make.along * 0.62f, c.make.flies ? Mathf.Min(at.y, valley.FloorAt(at.x, at.z)) : at.y, at.z - Mathf.Cos(yaw) * e * c.make.along * 0.62f), c.make.wide * 1.55f);
                q.dust -= dt * speed;
                if (q.dust < 0 && far < 70 && speed > 3 && !c.make.flies)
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
            for (int n = 0; n < racks.Count; n++)
            {
                var (all, place) = racks[n];
                float far = (place - eye).sqrMagnitude;
                bool see = far < 120 * 120 && town.Sees(eye, place, 1.2f);
                int left = m.OnRack(n);
                for (int e = 0; e < all.Length; e++)
                {
                    var q = all[e];
                    // The upper ones go first
                    q.r.enabled = see && e <= left;
                    if (q.r.enabled) q.f.sharedMesh = q.shapes[far > 2500 ? 2 : far > 300 ? 1 : 0];
                }
            }
            if (mine != null && mine.Alive && mine.riders[0] >= 0) { float gas = Mathf.Abs(mine.v) / mine.make.fast; if (mine.make.flies) sounds.Blades(0, 0.42f, gas); else sounds.Engine(0, 0.2f + 0.2f * gas, (mine.make.tracks ? 0.62f : 0.95f) + gas * (mine.make.tracks ? 0.5f : 0.9f), mine.make.tracks); }
            if (noisy != null) { float gas = Mathf.Abs(noisy.v) / noisy.make.fast; if (noisy.make.flies) sounds.Blades(1, Mathf.Min(0.6f, loud * 0.6f), gas); else sounds.Engine(1, Mathf.Min(0.5f, loud * 0.6f), (noisy.make.tracks ? 0.62f : 0.95f) + gas * (noisy.make.tracks ? 0.5f : 0.9f), noisy.make.tracks); }
        }
    }
}
