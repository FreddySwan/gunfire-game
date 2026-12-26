using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// What the match leaves in the world: sentry guns, crates, grenades in flight, smoke, fire, healing zones, shields and the recon pulse.
    /// Follows src/client/skills.ts and view.ts of the browser game.
    public class Gadgets
    {
        static readonly Color Own = Num.Hex(0x6fe08a), Foe = Num.Hex(0xff4a2e), Blue = Num.Hex(0x7fd0ff);
        static readonly int ColorId = Shader.PropertyToID("_Color"), StrongId = Shader.PropertyToID("_Strong"), ShadeId = Shader.PropertyToID("_Shade");

        /// Something in the world with its parts. `age` counts seconds since it came.
        class Thing
        {
            public GameObject root;
            public readonly List<Transform> parts = new();
            public readonly List<Material> paints = new();
            public Transform head, guns;
            public float yaw, age, kick, smoke, all;
            public bool here;
        }

        readonly Town town;
        readonly Valley valley;
        readonly Effects effects;
        readonly Soldier.Kit kit;
        readonly Dictionary<int, Thing> posts = new(), crates = new(), shells = new(), zones = new(), birds = new(), canopies = new();
        readonly List<int> gone = new();
        readonly MeshRenderer[] shields = new MeshRenderer[Match.Squad * 2];
        readonly Material[] glow = new Material[Match.Squad * 2];
        readonly float[] strong = new float[Match.Squad * 2];
        readonly MeshRenderer pulse;
        readonly Material pulsePaint, cloud, black, cloth;
        readonly Mesh ball, chute, tube, disc, rim;
        Color pulseColor;
        float pulseT = 9, t, puff;

        public Gadgets(Town to, Valley v, Effects e, Soldier.Kit k)
        {
            town = to;
            valley = v;
            effects = e;
            kit = k;
            kit.paint = town.surface;
            cloud = Town.Make("Cloud");
            black = Town.Make("Cloud");
            black.SetFloat(ShadeId, 0.2f);
            cloth = Town.Make("Flag");
            cloth.SetColor(ColorId, Num.Hex(0x5d6246));
            ball = Town.Ball(14, 8, 1);
            chute = Half(Town.Ball(14, 10, 0.95f));
            tube = Band(1, 0, 1, 1, 48);
            disc = Band(0, 0, 1, 0, 40);
            rim = Band(0.93f, 0, 1, 0, 40);
            for (int n = 0; n < shields.Length; n++)
            {
                shields[n] = town.Add(ball, glow[n] = Town.Make("Shield"));
                shields[n].transform.localScale = new Vector3(0.72f, 1.08f, 0.72f);
                shields[n].enabled = false;
            }
            pulse = town.Add(tube, pulsePaint = Town.Make("Ring"));
            pulse.enabled = false;
        }

        /// The upper half of a ball.
        static Mesh Half(Mesh m)
        {
            var at = m.vertices;
            var ix = new List<int>();
            var old = m.triangles;
            for (int k = 0; k < old.Length; k += 3)
                if (at[old[k]].y > -0.01f && at[old[k + 1]].y > -0.01f && at[old[k + 2]].y > -0.01f) ix.AddRange(new[] { old[k], old[k + 1], old[k + 2] });
            m.triangles = ix.ToArray();
            return m;
        }

        /// A band between two circles: a disc, a ring or a wall.
        static Mesh Band(float r0, float y0, float r1, float y1, int n)
        {
            var at = new List<Vector3>();
            var ix = new List<int>();
            for (int k = 0; k <= n; k++)
            {
                float a = k * Num.Tau / n, c = Mathf.Cos(a), s = Mathf.Sin(a);
                at.Add(new Vector3(c * r0, y0, s * r0));
                at.Add(new Vector3(c * r1, y1, s * r1));
                if (k == 0) continue;
                int i = k * 2;
                ix.AddRange(new[] { i - 2, i - 1, i, i, i - 1, i + 1 });
            }
            var m = new Mesh { vertices = at.ToArray(), triangles = ix.ToArray() };
            m.RecalculateBounds();
            return m;
        }

        public void Close()
        {
            Clean();
            foreach (var m in glow) Object.Destroy(m);
            foreach (var o in new Object[] { pulsePaint, cloud, black, cloth, ball, chute, tube, disc, rim }) Object.Destroy(o);
        }

        public void Pulse(Vector3 at, bool own)
        {
            pulse.transform.position = at;
            pulseT = 0;
            pulseColor = own ? Blue : Foe;
        }

        /// A sentry gun fired. Returns where its barrels end.
        public Vector3 Fired(int id, Vector3 from)
        {
            if (birds.TryGetValue(id, out var r) && r.head) { r.kick = 1; return r.root.activeSelf ? r.head.TransformPoint(new Vector3(0, 0.02f, -0.64f)) : from; }
            if (!posts.TryGetValue(id, out var p)) return from;
            p.kick = 1;
            return p.head.TransformPoint(new Vector3(Random.value < 0.5f ? 0.042f : -0.042f, 0.05f, -0.52f));
        }

        Thing New(Dictionary<int, Thing> have, int id, Vector3 at)
        {
            var q = new Thing { root = new GameObject("Thing") };
            q.root.transform.SetParent(pulse.transform.parent, false);
            q.root.transform.position = at;
            return have[id] = q;
        }

        Transform Part(Thing q, Mesh m, Material mat, Transform to = null)
        {
            var o = town.Add(m, mat, to ? to : q.root.transform).transform;
            q.parts.Add(o);
            return o;
        }

        Transform Painted(Thing q, Mesh m, Color c, Transform to = null)
        {
            var mat = Town.Make("Ring");
            mat.SetColor(ColorId, c);
            q.paints.Add(mat);
            return Part(q, m, mat, to);
        }

        /// Finds what belongs to something in the match, or makes it.
        bool Known(Dictionary<int, Thing> have, int id, Vector3 at, out Thing q)
        {
            bool old = have.TryGetValue(id, out q);
            if (!old) q = New(have, id, at);
            q.here = true;
            return old;
        }

        /// Takes away whatever is gone from the match.
        void Sweep(Dictionary<int, Thing> have)
        {
            gone.Clear();
            foreach (var (id, q) in have)
            {
                if (q.here) { q.here = false; continue; }
                gone.Add(id);
                Object.Destroy(q.root);
                foreach (var m in q.paints) Object.Destroy(m);
            }
            foreach (int id in gone) have.Remove(id);
        }

        /// `k` is how far the picture is between two steps of the match, `hidden` whoever's eyes the player looks through, `inside` the drone whose camera it is. Whoever sees through smoke has `clear` eyes.
        public void Update(Match m, float k, float dt, int squad, int hidden, Drone inside, bool clear)
        {
            t += dt;
            puff -= dt;
            Flights(dt);
            foreach (var s in m.sentries) Sentry(s, m.fighters[s.by].squad == squad, dt);
            foreach (var c in m.crates)
            {
                float floor = valley.FloorAt(c.x, c.z);
                if (!Known(crates, c.id, new Vector3(c.x, floor, c.z), out var q))
                {
                    Part(q, kit.things["supply"], town.surface);
                    Part(q, chute, cloth).localPosition = new Vector3(0, 1.55f, 0);
                }
                bool falls = c.y > 0;
                if (q.parts[1].gameObject.activeSelf != falls) q.parts[1].gameObject.SetActive(falls);
                q.root.transform.SetPositionAndRotation(new Vector3(c.x, floor + (falls ? c.y : 0.1f + Mathf.Sin(t * 2.5f + c.id) * 0.08f), c.z), Quaternion.Euler(0, (t * 0.9f + c.id) * Mathf.Rad2Deg, 0));
            }
            foreach (var s in m.shells)
            {
                if (!Known(shells, s.id, s.at, out var q)) Part(q, kit.things[Look(m, s)], town.surface);
                var at = Vector3.Lerp(s.was, s.at, k);
                q.root.transform.position = at;
                if (s.sticks)
                {
                    // Its light blinks faster and faster
                    q.age += dt;
                    if (Mathf.Sin(q.age * (6 + q.age * 9)) > 0) { effects.Dot(at + new Vector3(0, 0.09f, 0), 0.1f, new Color(1, 0.12f, 0.06f, 1)); effects.Dot(at + new Vector3(0, 0.09f, 0), 0.34f, new Color(1, 0.1f, 0.05f, 0.35f)); }
                    continue;
                }
                if (s.contact && !s.drops && s.v.sqrMagnitude > 625)
                {
                    // Shells are drawn along the third axis, with the tip towards its negative end
                    q.root.transform.rotation = Quaternion.LookRotation(-s.v);
                    var gun = s.w >= 0 && s.w < m.rules.guns.Count ? m.rules.guns[s.w].id : "";
                    // Rockets of the artillery and missiles are larger and leave a trail that stays. A motor burns at the end of all but the shells of cannons
                    bool big = s.takes > 0 || s.seek > 0 || gun is "javelin" or "flak", motor = gun != "cannon";
                    q.root.transform.localScale = Vector3.one * (gun == "javelin" ? 1.35f : big ? 1.2f : 1.1f);
                    var way = s.v.normalized;
                    var tail = at - way * (s.takes > 0 ? 1.2f : 0.55f);
                    if (puff <= 0)
                        for (int n = 0; n < (big && s.takes <= 0 ? 3 : 1); n++)
                            effects.Puff(tail - s.v * (n * 0.017f), way * -1.5f + new Vector3(0, 0.25f, 0), big ? 0.2f : motor ? 0.13f : 0.07f, big ? 1.4f : motor ? 0.6f : 0.25f, new Color(0.8f, 0.79f, 0.77f, 0.42f), 1);
                    if (motor)
                    {
                        for (int n = 1; n < 5; n++) effects.Dot(tail - way * (n * (big ? 0.17f : 0.11f)), (big ? 0.24f : 0.15f) * (1 - n * 0.17f), new Color(1, 0.5f - n * 0.05f, 0.14f, 0.75f - n * 0.13f));
                        effects.Dot(tail, big ? 0.3f : 0.2f, new Color(1, 0.66f, 0.25f, 1));
                        effects.Dot(tail, big ? 0.17f : 0.11f, new Color(1, 0.96f, 0.8f, 1));
                    }
                    else effects.Dot(tail, 0.2f, new Color(1, 0.5f, 0.2f, 0.7f));
                }
                else if (s.contact && !s.drops && s.v.sqrMagnitude > 1) q.root.transform.rotation = Quaternion.LookRotation(-s.v);
                else if (s.w == Match.ByPlane)
                {
                    // Heavy ones from a plane, with their nose the way they fall
                    q.root.transform.localScale = Vector3.one * 4;
                    q.root.transform.rotation = Quaternion.LookRotation(s.v) * Quaternion.Euler(-90, 0, 0);
                }
                else if (!s.drops) q.root.transform.Rotate(new Vector3(9, 0, 5) * (dt * Mathf.Rad2Deg));
            }
            foreach (var z in m.zones)
                if (z.kind == Match.Stuff.Flour) Smoke(z, clear, dt);
                else if (z.kind == Match.Stuff.Sauce) Fire(z);
                else if (z.kind == Match.Stuff.Ammo) Pack(z, "ammobox", Num.Hex(0xffc24a), 12);
                else if (z.kind == Match.Stuff.Plates) Pack(z, "platebox", Blue, 10);
                else Care(z, m.fighters[z.by].squad == squad);
            Sweep(posts);
            Sweep(crates);
            Sweep(shells);
            Sweep(zones);
            foreach (var q in m.drones) if (q.ground) Rover(q, m.fighters[q.by].squad == squad, q == inside, k, dt); else Bird(q, m.fighters[q.by].squad == squad, q == inside, k, dt);
            Sweep(birds);
            foreach (var f in m.fighters)
            {
                Shield(f, squad, f.id == hidden, dt, Vector3.Lerp(f.was, f.Place, k));
                if (!f.alive || f.id == hidden) continue;
                var at = Vector3.Lerp(f.was, f.Place, k);
                if (f.chute) Canopy(f, at);
                if (f.burn > 0)
                    for (int n = 0; n < 7; n++)
                    {
                        float a = n * 2.4f + f.id, tall = 0.38f + 0.12f * Mathf.Sin(t * 13 + n * 2.1f);
                        effects.Flame(at + new Vector3(Mathf.Cos(a) * 0.24f, 0.35f + n * 0.2f - f.Low * 0.5f, Mathf.Sin(a) * 0.24f), tall, Mathf.Sin(t * 9 + n) * 0.2f, new Color(1, 0.4f, 0.07f, 0.75f));
                    }
                if (!f.lift) continue;
                float s = Mathf.Sin(f.yaw), c = Mathf.Cos(f.yaw), wide = f.kind.skill.hover ? 0.285f : 0.15f, high = f.kind.skill.hover ? 1.08f : 0.95f, big = f.hover ? 0.6f : 1;
                for (int n = -1; n < 2; n += 2)
                {
                    var from = at + new Vector3(s * 0.28f + c * wide * n, high, c * 0.28f - s * wide * n);
                    // Two thin tongues that point down, a blue one inside
                    float tall = (0.34f + 0.07f * Mathf.Sin(t * 47 + n + f.id)) * big;
                    effects.Flame(from - new Vector3(0, tall * 0.8f, 0), tall, Mathf.PI, new Color(1, 0.45f, 0.1f, 0.95f));
                    effects.Flame(from - new Vector3(0, tall * 0.4f, 0), tall * 0.5f, Mathf.PI, new Color(0.35f, 0.6f, 1, 0.9f));
                    effects.Dot(from, 0.13f * big, new Color(1, 0.75f, 0.4f, 0.6f));
                    if (puff <= 0) effects.Puff(from - new Vector3(0, tall * 1.6f, 0), new Vector3(0, -3.5f * big, 0), 0.09f, 0.5f, new Color(0.6f, 0.58f, 0.55f, 0.3f), 0.8f);
                }
            }
            Sweep(canopies);
            if (puff <= 0) puff = 0.05f;
            pulseT += dt / 0.95f;
            pulse.enabled = pulseT < 1;
            if (pulseT >= 1) return;
            float r = Mathf.Max(0.1f, 30 * (1 - (1 - pulseT) * (1 - pulseT)));
            pulse.transform.localScale = new Vector3(r, 1.6f * (1 - pulseT * 0.5f), r);
            pulsePaint.SetColor(ColorId, pulseColor.With(0.4f * (1 - pulseT)));
        }

        /// A parachute over somebody who has jumped out.
        void Canopy(Fighter f, Vector3 at)
        {
            if (!Known(canopies, f.id, at, out var q))
            {
                Part(q, chute, cloth).localScale = new Vector3(2.4f, 1.5f, 2.4f);
                q.parts[0].localPosition = new Vector3(0, 4.2f, 0);
            }
            q.root.transform.SetPositionAndRotation(at, Quaternion.Euler(Mathf.Sin(t * 1.3f) * 4, f.id * 40, Mathf.Cos(t * 1.1f) * 4));
        }

        static float Smooth(float a, float b, float v) => Mathf.SmoothStep(0, 1, (v - a) / (b - a));

        void Sentry(Match.Sentry s, bool own, float dt)
        {
            if (!Known(posts, s.id, s.at, out var p))
            {
                Part(p, kit.things["sentrylegs"], town.surface);
                p.head = new GameObject("Head").transform;
                p.head.SetParent(p.root.transform, false);
                p.head.localPosition = new Vector3(0, Match.SentryEye - 0.05f, 0);
                Part(p, kit.things["sentryhead"], town.surface, p.head);
                p.guns = Part(p, kit.things["sentryguns"], town.surface, p.head);
                var bulb = Painted(p, ball, own ? Own : Foe, p.head);
                bulb.localScale = Vector3.one * 0.03f;
                bulb.localPosition = new Vector3(0, 0.175f, 0.06f);
                p.yaw = s.yaw;
            }
            p.age += dt;
            p.kick *= Mathf.Exp(-16 * dt);
            p.yaw = Num.Between(p.yaw, s.yaw, Num.Ease(14, dt));
            // Unfolds from the ground: the legs first, then the head
            float up = Smooth(0, 0.28f, p.age), open = Smooth(0.22f, 0.6f, p.age);
            p.root.transform.localScale = new Vector3(0.5f + 0.5f * up, 0.15f + 0.85f * up, 0.5f + 0.5f * up);
            p.head.localScale = Vector3.one * (0.25f + 0.75f * open);
            p.head.localRotation = Quaternion.Euler((0.7f * (1 - open) + p.kick * 0.03f) * Mathf.Rad2Deg, (p.yaw + (1 - open) * 3) * Mathf.Rad2Deg, 0);
            p.guns.localPosition = new Vector3(0, 0, 0.24f * (1 - open) + p.kick * 0.05f);
            p.smoke -= dt;
            if (s.hp >= 50 || p.smoke >= 0) return;
            p.smoke = 0.16f;
            effects.Puff(s.at + new Vector3(0, 0.95f, 0), new Vector3(0.1f, 0.9f, 0.1f), 0.12f, 0.8f, new Color(0.25f, 0.23f, 0.21f, 0.6f));
        }

        /// What a shell looks like, by the weapon that fired it.
        static string Look(Match m, Match.Shell s)
        {
            if (s.sticks) return "sticky";
            if (s.drops) return "bomb";
            if (!s.contact) return "nade" + s.kind;
            // The classic server does not say which weapon it was
            var g = s.w >= 0 && s.w < m.rules.guns.Count ? m.rules.guns[s.w] : s.by < m.fighters.Count && m.fighters[s.by].hand?.w.kind == Way.Lob ? m.fighters[s.by].hand.w : null;
            return g?.id switch { "javelin" => "missile", "salvo" => "heavyrocket", "flak" => "interceptor", "cannon" => "slug", "rocket" or "pods" or "spike" => "rocket", "flare" => "ember", null => "nade" + s.kind, _ => "pellet" };
        }

        /// A few solid balls that grow and shrink, with soft edges around them. Clear eyes only see a thin haze and its edge.
        void Smoke(Match.Zone z, bool clear, float dt)
        {
            bool dark = z.r > 4.3f;
            var at = new Vector3(z.at.x, valley.FloorAt(z.at.x, z.at.z, z.at.y), z.at.z);
            if (!Known(zones, z.id, at, out var g))
                for (int n = 0; n < 11; n++)
                {
                    float a = n * 2.4f, far = Mathf.Sqrt(n / 11f) * z.r * 0.66f;
                    Part(g, ball, dark ? black : cloud).localPosition = new Vector3(Mathf.Cos(a) * far, 0.6f + n % 3 * 0.8f, Mathf.Sin(a) * far);
                }
            g.age += dt;
            if (g.root.activeSelf == clear) g.root.SetActive(!clear);
            float open = Mathf.Min(1, g.age / 0.5f + 0.1f) * Mathf.Min(1, z.t / 0.8f);
            open *= 2 - open;
            for (int n = 0; n < g.parts.Count; n++) g.parts[n].localScale = Vector3.one * Mathf.Max(0.01f, z.r * (0.44f + n % 4 * 0.045f) * open * (1 + Mathf.Sin(t * 1.1f + n * 1.7f) * 0.05f));
            for (int n = 0; n < 9; n++)
            {
                float a = n * 0.698f + t * 0.12f;
                effects.Dot(at + new Vector3(Mathf.Cos(a) * z.r * open, 0.7f + n % 3 * 0.9f, Mathf.Sin(a) * z.r * open), z.r * 0.42f * open, (dark ? new Color(0.13f, 0.13f, 0.15f, 1) : new Color(0.72f, 0.73f, 0.72f, 1)).With((clear ? 0.2f : 0.5f) * open));
            }
        }

        void Fire(Match.Zone z)
        {
            if (!Known(zones, z.id, z.at + new Vector3(0, 0.035f, 0), out var m)) { Painted(m, disc, new Color(0.03f, 0.02f, 0.015f, 0.75f)); m.all = z.t; }
            float open = Mathf.Min(1, (m.all - z.t) / 0.35f + 0.05f) * Mathf.Min(1, z.t / 0.8f);
            m.root.transform.localScale = new Vector3(z.r * open, 1, z.r * open);
            for (int n = 0; n < 18; n++)
            {
                float a = n * 2.4f, far = Mathf.Sqrt((n + 0.5f) / 18) * z.r * 0.88f, tall = (0.55f + n % 5 * 0.12f) * open * (0.8f + 0.3f * Mathf.Sin(t * 11 + n * 2.1f));
                effects.Flame(z.at + new Vector3(Mathf.Cos(a) * far, tall * 0.85f, Mathf.Sin(a) * far), tall, Mathf.Sin(t * 7 + n) * 0.14f, new Color(1, 0.34f + 0.1f * (n % 3), 0.06f, 0.9f));
            }
            if (puff <= 0 && Random.value < 0.5f) effects.Puff(z.at + new Vector3(Random.value - 0.5f, 0.9f, Random.value - 0.5f) * z.r, new Vector3(0, 1.4f, 0), 0.4f, 1.3f, new Color(0.2f, 0.19f, 0.18f, 0.4f), 0.8f);
        }

        /// A circle on the ground, a medical kit in the middle and crosses that rise.
        void Care(Match.Zone z, bool own)
        {
            var color = own ? Own : Foe;
            var at = z.at + new Vector3(0, 0.03f, 0);
            if (!Known(zones, z.id, at, out var g))
            {
                Painted(g, disc, color.With(0.16f)).localPosition = new Vector3(0, 0.004f, 0);
                Painted(g, rim, color.With(0.85f)).localPosition = new Vector3(0, 0.008f, 0);
                Painted(g, rim, color.With(0.6f)).localPosition = new Vector3(0, 0.012f, 0);
                Part(g, kit.things["medkit"], town.surface);
            }
            float k = Smooth(0, 0.35f, 8 - z.t) * Smooth(0, 0.4f, z.t), beat = Num.Mod(t * 0.7f, 1);
            for (int n = 0; n < 3; n++)
            {
                float r = Mathf.Max(0.01f, z.r * k * (n == 2 ? beat : 1));
                g.parts[n].localScale = new Vector3(r, 1, r);
            }
            g.parts[3].localScale = Vector3.one * Mathf.Max(0.01f, k * 1.1f);
            for (int n = 0; n < 9; n++)
            {
                float q = Num.Mod(t * 0.45f + n * 0.37f, 1), a = n * 2.4f, far = z.r * (0.25f + 0.65f * Num.Mod(n * 0.37f, 1));
                effects.Cross(at + new Vector3(Mathf.Cos(a) * far, 0.2f + q * 1.9f, Mathf.Sin(a) * far), 0.09f * k * Mathf.Sin(q * Mathf.PI), color.With(0.85f));
            }
        }

        /// A box in a circle, with signs that rise from it.
        void Pack(Match.Zone z, string box, Color color, float all)
        {
            var at = z.at + new Vector3(0, 0.03f, 0);
            if (!Known(zones, z.id, at, out var g))
            {
                Painted(g, disc, color.With(0.1f)).localPosition = new Vector3(0, 0.004f, 0);
                Painted(g, rim, color.With(0.75f)).localPosition = new Vector3(0, 0.008f, 0);
                Painted(g, rim, color.With(0.45f)).localPosition = new Vector3(0, 0.012f, 0);
                Part(g, kit.things[box], town.surface).localRotation = Quaternion.Euler(0, z.id * 77, 0);
            }
            float k = Smooth(0, 0.35f, all - z.t) * Smooth(0, 0.4f, z.t), beat = Num.Mod(t * 0.55f, 1);
            for (int n = 0; n < 3; n++)
            {
                float r = Mathf.Max(0.01f, z.r * k * (n == 2 ? beat : 1));
                g.parts[n].localScale = new Vector3(r, 1, r);
            }
            g.parts[3].localScale = Vector3.one * Mathf.Max(0.01f, k * 1.15f);
            for (int n = 0; n < 5; n++)
            {
                float q = Num.Mod(t * 0.5f + n * 0.37f, 1), a = n * 2.4f;
                effects.Dot(at + new Vector3(Mathf.Cos(a) * 0.45f, 0.5f + q * 1.3f, Mathf.Sin(a) * 0.45f), 0.06f * k * Mathf.Sin(q * Mathf.PI), color.With(0.9f));
            }
        }

        /// A quadcopter. It leans into the way it flies, and a lamp shows whose it is.
        void Bird(Drone q, bool own, bool inside, float k, float dt)
        {
            var at = Vector3.Lerp(q.was, q.at, k);
            if (!Known(birds, q.id, at, out var g))
            {
                Part(g, kit.things["drone"], town.surface);
                for (int n = 0; n < 4; n++) Part(g, kit.things["rotor"], town.surface).localPosition = new Vector3(n % 2 * 0.48f - 0.24f, 0.066f, n / 2 * 0.48f - 0.24f);
                for (int n = 0; n < 4; n++) { var o = Painted(g, disc, new Color(0.75f, 0.78f, 0.8f, 0.16f)); o.localPosition = new Vector3(n % 2 * 0.48f - 0.24f, 0.07f, n / 2 * 0.48f - 0.24f); o.localScale = new Vector3(0.14f, 1, 0.14f); }
                var bulb = Painted(g, ball, own ? Own : Foe);
                bulb.localScale = Vector3.one * 0.022f;
                bulb.localPosition = new Vector3(0, 0.02f, 0.13f);
            }
            if (g.root.activeSelf == inside) g.root.SetActive(!inside);
            float s = Mathf.Sin(q.yaw), c = Mathf.Cos(q.yaw), ahead = -q.v.x * s - q.v.z * c, right = q.v.x * c - q.v.z * s;
            var lean = Quaternion.Euler(-ahead * 2.2f + Mathf.Sin(t * 7 + q.id) * 1.2f, Num.Between(q.wasYaw, q.yaw, k) * Mathf.Rad2Deg, -right * 2.2f + Mathf.Cos(t * 6 + q.id) * 1.2f);
            g.root.transform.SetPositionAndRotation(at, Quaternion.Slerp(g.root.transform.rotation, lean, g.age > 0 ? Num.Ease(12, dt) : 1));
            g.age += dt;
            g.root.transform.localScale = Vector3.one * (1.15f * Mathf.Min(1, 0.3f + g.age * 3));
            for (int n = 0; n < 4; n++) g.parts[1 + n].localRotation = Quaternion.Euler(0, (n % 3 == 0 ? 1 : -1) * t * 2900 + n * 40, 0);
            effects.Dot(at - new Vector3(0, 0.02f, 0), 0.1f, (own ? Own : Foe).With(0.35f + 0.35f * Mathf.Max(0, Mathf.Sin(t * 8))));
            g.smoke -= dt;
            if (q.hp >= Drone.Full * 0.5f || g.smoke > 0) return;
            g.smoke = 0.09f;
            effects.Puff(at, new Vector3(0.1f, 0.8f, 0.1f), 0.1f, 0.7f, new Color(0.25f, 0.23f, 0.21f, 0.6f));
        }

        /// The one on the ground. Its tracks turn the way it drives, its gun where the pilot looks, and a ring shows how far it heals.
        void Rover(Drone q, bool own, bool inside, float k, float dt)
        {
            var at = Vector3.Lerp(q.was, q.at, k) - new Vector3(0, Drone.Rise, 0);
            var ink = own ? Own : Foe;
            float yaw = Num.Between(q.wasYaw, q.yaw, k);
            if (!Known(birds, q.id, at, out var g))
            {
                Part(g, kit.things["rover"], town.surface);
                g.head = new GameObject("Head").transform;
                g.head.SetParent(g.root.transform, false);
                g.head.localPosition = new Vector3(0, 0.44f, -0.06f);
                Part(g, kit.things["rovergun"], town.surface, g.head);
                var bulb = Painted(g, ball, ink);
                bulb.localScale = Vector3.one * 0.03f;
                bulb.localPosition = new Vector3(0, 0.44f, 0.24f);
                Painted(g, disc, ink.With(0.07f)).localPosition = new Vector3(0, 0.03f, 0);
                Painted(g, rim, ink.With(0.55f)).localPosition = new Vector3(0, 0.035f, 0);
                g.yaw = yaw;
            }
            g.age += dt;
            g.kick *= Mathf.Exp(-18 * dt);
            float fast = Num.Long(q.v.x, q.v.z);
            if (fast > 0.6f)
            {
                // It drives backwards as well as ahead
                float off = Num.Turn(g.yaw, Mathf.Atan2(-q.v.x, -q.v.z));
                if (Mathf.Abs(off) > Mathf.PI / 2) off -= Mathf.Sign(off) * Mathf.PI;
                g.yaw += off * Num.Ease(8, dt);
            }
            g.root.transform.SetPositionAndRotation(at, Quaternion.Euler(Mathf.Sin(t * 31) * 0.12f * fast, g.yaw * Mathf.Rad2Deg, Mathf.Cos(t * 27) * 0.1f * fast));
            g.root.transform.localScale = Vector3.one * Mathf.Min(1, 0.3f + g.age * 3);
            g.head.rotation = Quaternion.Euler(q.pitch * Mathf.Rad2Deg, yaw * Mathf.Rad2Deg, 0);
            g.head.localPosition = new Vector3(0, 0.44f, -0.06f) + g.head.localRotation * new Vector3(0, 0, g.kick * 0.04f);
            for (int n = 0; n < 2; n++) g.parts[n].gameObject.SetActive(!inside);
            float wide = Drone.Aura * Mathf.Min(1, g.age * 2);
            g.parts[3].localScale = g.parts[4].localScale = new Vector3(wide, 1, wide);
            for (int n = 0; n < 7; n++)
            {
                float r = Num.Mod(t * 0.45f + n * 0.37f, 1), a = n * 2.4f, far = Drone.Aura * (0.3f + 0.6f * Num.Mod(n * 0.37f, 1));
                effects.Cross(at + new Vector3(Mathf.Cos(a) * far, 0.2f + r * 1.6f, Mathf.Sin(a) * far), 0.08f * Mathf.Sin(r * Mathf.PI), ink.With(0.8f));
            }
            g.smoke -= dt;
            if (g.smoke > 0 || (fast < 2 && q.hp >= q.Most * 0.5f)) return;
            g.smoke = 0.12f;
            if (q.hp < q.Most * 0.5f) effects.Puff(at + new Vector3(0, 0.45f, 0), new Vector3(0.1f, 0.8f, 0.1f), 0.12f, 0.7f, new Color(0.25f, 0.23f, 0.21f, 0.6f));
            else effects.Puff(at + new Vector3(0, 0.06f, 0), new Vector3(0, 0.35f, 0), 0.12f, 0.5f, new Color(0.62f, 0.57f, 0.48f, 0.22f), 1.5f);
        }

        class Flight { public Transform root; public readonly List<Transform> props = new(); public Vector3 at; public float yaw, t, over, fast; public bool goods; }
        readonly List<Flight> flights = new();

        /// A plane crosses the sky above a place: it is over it when its bombs or crates come down.
        public void Fly(Vector3 at, float yaw, bool goods)
        {
            var o = town.Add(kit.things[goods ? "carrier" : "jet"], town.surface);
            var q = new Flight { root = o.transform, at = at + new Vector3(0, goods ? 30 : 36, 0), yaw = yaw, goods = goods, fast = goods ? 38 : 85, over = goods ? Match.Carriers : Match.Bombers - 1.2f };
            if (goods)
                foreach (float x in new[] { -6.8f, -3.3f, 3.3f, 6.8f })
                {
                    var p = town.Add(kit.things["rotor"], town.surface, q.root).transform;
                    p.localPosition = new Vector3(x, 1.25f, 3.7f);
                    p.localScale = Vector3.one * 10;
                    q.props.Add(p);
                }
            flights.Add(q);
        }

        void Flights(float dt)
        {
            for (int k = flights.Count - 1; k >= 0; k--)
            {
                var q = flights[k];
                q.t += dt;
                float along = (q.t - q.over) * q.fast;
                if (along > 420) { Object.Destroy(q.root.gameObject); flights.RemoveAt(k); continue; }
                var d = Match.Dir(q.yaw, 0);
                // It pulls up once it has let go
                float up = Mathf.Max(0, along - 20);
                var at = q.at + d * along + new Vector3(0, up * up * (q.goods ? 0.0002f : 0.0009f), 0);
                q.root.SetPositionAndRotation(at, Quaternion.Euler(up > 0 ? Mathf.Min(q.goods ? 4 : 24, up * 0.12f) : 0, q.yaw * Mathf.Rad2Deg, q.goods ? 0 : Mathf.Sin(q.t * 1.3f) * 3));
                foreach (var p in q.props) p.localRotation = Quaternion.Euler(90, 0, 0) * Quaternion.Euler(0, t * 1700, 0);
                if (!q.goods)
                    for (int n = -1; n < 2; n += 2)
                        effects.Puff(at - d * 5 + new Vector3(-d.z, 0, d.x) * (n * 4.6f), Vector3.zero, 0.22f, 0.9f, new Color(0.92f, 0.93f, 0.95f, 0.4f), 0.6f);
            }
        }

        void Shield(Fighter f, int squad, bool hidden, float dt, Vector3 at)
        {
            bool veil = f.Uses("cloak"), on = f.Guarded || veil, ours = f.squad == squad;
            strong[f.id] += ((on ? 1 : 0) - strong[f.id]) * Num.Ease(on ? 12 : 7, dt);
            float k = strong[f.id];
            bool show = k > 0.02f && !hidden && town.InSight(at.x, at.z);
            if (shields[f.id].enabled != show) shields[f.id].enabled = show;
            if (!show) return;
            shields[f.id].transform.position = at + new Vector3(0, 0.98f, 0);
            glow[f.id].SetFloat(StrongId, k * (veil ? ours ? 0.45f : 0.1f : 1));
            glow[f.id].SetColor(ColorId, veil ? Num.Hex(0xcfe6e0) : ours ? Blue : Num.Hex(0xff9a5c));
        }

        public void Clean()
        {
            foreach (var q in flights) Object.Destroy(q.root.gameObject);
            flights.Clear();
            foreach (var have in new[] { posts, crates, shells, zones, birds, canopies }) { foreach (var q in have.Values) q.here = false; Sweep(have); }
            System.Array.Clear(strong, 0, strong.Length);
            pulseT = 9;
        }
    }
}
