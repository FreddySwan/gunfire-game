using System;
using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// The map as numbers: heights, fences, capture points and the ways between them. Collision, bullets and bots all read it.
    /// Follows src/sim/map.ts of the browser game. North is towards smaller z, as in the browser game.
    public class Valley
    {
        public const float Cell = 2, Wall = 4, Step = 0.35f, Fence = 1.05f, PointR = 8;
        public const int Far = 65535;

        public class Spot
        {
            public string name;
            public float x, z;
            public int cell;
            /// Floor inside the circle that can be reached straight from its middle, and floor a little further out to come back on.
            public readonly List<int> cells = new(), landing = new();
        }

        /// Where a vehicle belongs: which sort, whose it is or -1, then x, z and yaw.
        public class Bay { public int kind, side; public Vector3 home; }

        /// Something that stands on the map.
        public class Prop
        {
            public string what;
            public int cell;
            /// Height of its foot and top, what it withstands now and when whole, and the share of a bullet's force that is left behind it.
            public float x, z, foot, top, tough, whole, left;
        }

        /// A thing that somebody can turn into: how wide and high it is.
        public class Decoy { public string name; public float r, h; }
        /// One such thing that really stands on the map.
        public struct Item { public int kind; public Vector3 at; public float turn; }
        public readonly Decoy[] decoys = new Decoy[0];
        public readonly Item[] items = new Item[0];

        public readonly string id, name;
        public readonly int w, h;
        /// Snow lies on it.
        public readonly bool white;
        public readonly float[] heights, floors;
        /// West and north edge of every cell: 0 free, 1 rails, 2 a barrier.
        readonly byte[] edges, inside;
        /// Cells on even floor with nothing around that could be touched.
        public readonly byte[] easy;
        /// 1 is ice, 2 a bounce pad.
        public readonly byte[] kinds;
        public readonly List<Prop> props = new();
        /// Number of the prop in a cell, or -1.
        public readonly int[] propIn;
        public readonly Vector2[] crateSpots;
        public readonly List<Spot> points = new();
        /// By side: x, z and yaw of eight places.
        public readonly Vector3[][] spawns;
        public readonly Vector2[] ammoSpots, racks;
        public readonly Bay[] cars;
        readonly int[] routes;
        public readonly int[] goals;
        readonly int size;

        /// Height of the house in every cell, 0 where there is none. Only drones get up there.
        readonly float[] roofs;

        public float hitT;
        public Vector3 hitN;
        public Vector2 fenceAt;
        public float fenceTop, fenceD;
        public bool fenceX;

        public Valley(Pack p)
        {
            var d = p.head;
            w = Pack.I(d["w"]);
            h = Pack.I(d["h"]);
            size = w * h;
            heights = p.Floats(d["heights"]);
            roofs = new float[size];
            floors = p.Floats(d["floor"]);
            edges = p.Bytes(d["edges"]);
            inside = p.Bytes(d["inside"]);
            easy = p.Bytes(d["easy"]);
            kinds = p.Bytes(d["kinds"]);
            id = (string)d["id"];
            name = (string)d["name"];
            white = Pack.F(d["snow"]) > 0;
            propIn = new int[size];
            Array.Fill(propIn, -1);
            foreach (var o in Pack.L(d["props"]))
            {
                var q = Pack.L(o);
                var what = (string)q[0];
                int c = Pack.I(q[2]) * w + Pack.I(q[1]);
                propIn[c] = props.Count;
                props.Add(new Prop { what = what, cell = c, x = (Pack.F(q[1]) + 0.5f) * Cell, z = (Pack.F(q[2]) + 0.5f) * Cell, foot = Pack.F(q[3]), top = heights[c], tough = Pack.F(q[4]), whole = Pack.F(q[4]), left = what == "crate" ? 0.55f : what == "tall" ? 0.45f : 0 });
            }
            routes = p.Ints(d["routes"]);
            goals = Pack.L(d["goals"]).ConvertAll(Pack.I).ToArray();
            spawns = Pack.L(d["spawns"]).ConvertAll(s => Pack.L(s).ConvertAll(Pack.V3).ToArray()).ToArray();
            Vector2[] Places(string k) => Pack.L(d[k]).ConvertAll(q => new Vector2(Pack.F(Pack.L(q)[0]), Pack.F(Pack.L(q)[1]))).ToArray();
            ammoSpots = Places("ammoSpots");
            crateSpots = Places("crateSpots");
            racks = d.ContainsKey("racks") ? Places("racks") : new Vector2[0];
            cars = d.TryGetValue("cars", out var bays) ? Pack.L(bays).ConvertAll(o => { var q = Pack.L(o).ConvertAll(Pack.F); return new Bay { kind = (int)q[0], side = (int)q[4], home = new Vector3(q[1], q[2], q[3]) }; }).ToArray() : new Bay[0];
            if (d.TryGetValue("decoys", out var kindsOf)) decoys = Pack.L(kindsOf).ConvertAll(o => { var q = Pack.L(o); return new Decoy { name = (string)q[0], r = Pack.F(q[1]), h = Pack.F(q[2]) }; }).ToArray();
            if (d.TryGetValue("items", out var lie)) items = Pack.L(lie).ConvertAll(o => { var q = Pack.L(o).ConvertAll(Pack.F); return new Item { kind = (int)q[0], at = new Vector3(q[1], q[2], q[3]), turn = q[4] }; }).ToArray();
            foreach (var o in Pack.L(d["points"]))
            {
                var q = Pack.D(o);
                var s = new Spot { name = (string)q["name"], x = Pack.F(q["x"]), z = Pack.F(q["z"]), cell = Pack.I(q["cell"]) };
                int k = points.Count;
                foreach (var c in Pack.L(q["cells"]))
                {
                    var at = Center(Pack.I(c));
                    if (ClearWalk(s.x, s.z, at.x, at.y)) s.cells.Add(Pack.I(c));
                }
                for (int c = 0; c < size; c++)
                {
                    int far = routes[k * size + c];
                    if (far > 4 && far < 12 && heights[c] == floors[c]) s.landing.Add(c);
                }
                points.Add(s);
            }
        }

        /// Where a ray enters something round that stands upright.
        public static bool Drum(Vector3 at, float r, float high, Vector3 o, Vector3 d, out float t)
        {
            t = 0;
            float lx = at.x - o.x, lz = at.z - o.z, a = d.x * d.x + d.z * d.z, b = lx * d.x + lz * d.z, q = b * b - a * (lx * lx + lz * lz - r * r);
            if (a > 1e-6f)
            {
                if (q <= 0) return false;
                t = (b - Mathf.Sqrt(q)) / a;
                float y = o.y + d.y * t;
                if (t > 0 && y >= at.y && y <= at.y + high) return true;
            }
            if (d.y > -1e-4f || o.y < at.y + high) return false;
            t = (at.y + high - o.y) / d.y;
            return Num.Long(o.x + d.x * t - at.x, o.z + d.z * t - at.z) < r;
        }

        /// The first thing on a line that one can turn into, or -1. `hitT` is how far away it is.
        public int ItemOn(Vector3 o, Vector3 d, float far)
        {
            int best = -1;
            float low = Raycast(o, d, far) ? Mathf.Min(far, hitT + 1.2f) : far;
            for (int n = 0; n < items.Length; n++)
            {
                var q = decoys[items[n].kind];
                if (Drum(items[n].at, q.r + 0.12f, q.h + 0.1f, o, d, out float t) && t < low) { low = t; best = n; }
            }
            hitT = low;
            return best;
        }

        /// Takes a prop away, or puts it back.
        public void Break(int n, bool gone)
        {
            var o = props[n];
            heights[o.cell] = gone ? floors[o.cell] : o.top;
            o.tough = gone ? 0 : o.whole;
        }

        public void MendAll() { for (int n = 0; n < props.Count; n++) Break(n, false); }

        /// The breakable prop a ray runs into at distance t, or -1.
        public int PropHit(Vector3 a, Vector3 d, float t)
        {
            var q = a + d * (t + 0.01f);
            int c = CellAt(q.x, q.z), n = c >= 0 ? propIn[c] : -1;
            return n >= 0 && props[n].tough > 0 && q.y > props[n].foot ? n : -1;
        }

        /// How far a ray that enters a prop at t travels until it comes out again.
        public float Through(int n, Vector3 a, Vector3 d, float t)
        {
            var o = props[n];
            Vector3 low = new(o.x - 1, o.foot, o.z - 1), high = new(o.x + 1, o.top, o.z + 1);
            float end = float.PositiveInfinity;
            for (int k = 0; k < 3; k++) if (Mathf.Abs(d[k]) > 1e-9f) end = Mathf.Min(end, ((d[k] > 0 ? high[k] : low[k]) - a[k]) / d[k]);
            return Mathf.Max(t, end);
        }

        static int Floor(float v) => Mathf.FloorToInt(v);

        public int CellAt(float x, float z)
        {
            int i = Floor(x / Cell), j = Floor(z / Cell);
            return i < 0 || j < 0 || i >= w || j >= h ? -1 : j * w + i;
        }

        public Vector2 Center(int c) => new Vector2((c % w + 0.5f) * Cell, (c / w + 0.5f) * Cell);

        /// The fence on the west (0) or north (1) edge of a cell.
        public int Fenced(int c, int n) => edges[c * 2 + n];
        /// Where the houses are, as the rules list them.
        public void Cover(Dictionary<string, object> all)
        {
            if (!all.TryGetValue(id, out var list)) return;
            var q = Pack.L(list).ConvertAll(Pack.F);
            for (int k = 0; k + 4 < q.Count; k += 5)
                for (int j = (int)q[k + 1]; j < q[k + 1] + q[k + 3]; j++)
                    for (int i = (int)q[k]; i < q[k] + q[k + 2]; i++)
                        if (i >= 0 && j >= 0 && i < w && j < h) roofs[j * w + i] = Mathf.Max(roofs[j * w + i], q[k + 4]);
        }

        /// Top of whatever stands somewhere, with the roofs. Nothing gets past the edge of the map.
        public float TopAt(float x, float z) { int c = CellAt(x, z); return c < 0 ? 99 : Mathf.Max(heights[c], roofs[c]); }

        public float FloorAt(float x, float z) { int c = CellAt(x, z); return c < 0 ? 0 : floors[c]; }

        /// Whether somebody could stand there.
        public bool Free(float x, float z, float r)
        {
            for (int q = 0; q < 4; q++)
            {
                int c = CellAt((q & 1) != 0 ? x + r : x - r, (q & 2) != 0 ? z + r : z - r);
                if (c < 0 || heights[c] != floors[c]) return false;
            }
            return true;
        }

        /// Top of whatever is under somebody: a prop they stand on, or the floor.
        public float GroundBelow(float x, float y, float z)
        {
            int c = CellAt(x, z);
            return c < 0 ? 0 : heights[c] <= y + 0.3f ? heights[c] : floors[c];
        }

        /// The capture point whose circle covers a place, or -1.
        public int PointAt(float x, float z)
        {
            int c = CellAt(x, z);
            if (c < 0 || inside[c] == 0) return -1;
            var s = points[inside[c] - 1];
            return (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z) < PointR * PointR ? inside[c] - 1 : -1;
        }

        public int Distance(int goal, int c) => c >= 0 ? routes[goal * size + c] : Far;

        /// The closest fence within r.
        public bool FenceNear(float x, float z, float r)
        {
            int i0 = Mathf.Max(0, Floor((x - r) / Cell)), i1 = Mathf.Min(w - 1, Floor((x + r) / Cell) + 1);
            int j0 = Mathf.Max(0, Floor((z - r) / Cell)), j1 = Mathf.Min(h - 1, Floor((z + r) / Cell) + 1);
            float best = r;
            bool found = false;
            for (int j = j0; j <= j1; j++)
                for (int i = i0; i <= i1; i++)
                {
                    int c = j * w + i;
                    for (int n = 0; n < 2; n++)
                    {
                        if (edges[c * 2 + n] == 0) continue;
                        float px = n == 1 ? Mathf.Clamp(x, i * Cell, (i + 1) * Cell) : i * Cell, pz = n == 1 ? j * Cell : Mathf.Clamp(z, j * Cell, (j + 1) * Cell);
                        float d = Num.Long(px - x, pz - z);
                        if (d >= best) continue;
                        best = d;
                        found = true;
                        fenceAt = new Vector2(px, pz);
                        fenceTop = Mathf.Max(floors[c], floors[c - (n == 1 ? w : 1)]) + Fence;
                        fenceD = d;
                        fenceX = n == 1;
                    }
                }
            return found;
        }

        /// Marches a ray through the grid. True when something solid is within `far`; hitT and hitN say where.
        public bool Raycast(Vector3 o, Vector3 d, float far)
        {
            int i = Floor(o.x / Cell), j = Floor(o.z / Cell), si = d.x > 0 ? 1 : -1, sj = d.z > 0 ? 1 : -1, nx = 0, nz = 0;
            const float inf = float.PositiveInfinity;
            float tdx = d.x != 0 ? Mathf.Abs(Cell / d.x) : inf, tdz = d.z != 0 ? Mathf.Abs(Cell / d.z) : inf;
            float tx = d.x != 0 ? ((d.x > 0 ? (i + 1) * Cell : i * Cell) - o.x) / d.x : inf, tz = d.z != 0 ? ((d.z > 0 ? (j + 1) * Cell : j * Cell) - o.z) / d.z : inf, t0 = 0;
            for (int n = 0; n < 200; n++)
            {
                float t1 = Mathf.Min(Mathf.Min(tx, tz), far);
                bool here = i >= 0 && j >= 0 && i < w && j < h;
                int c = j * w + i;
                if (here)
                {
                    float top = heights[c];
                    if (o.y + d.y * t0 < top - 1e-6f)
                    {
                        hitT = t0;
                        hitN = new Vector3(nx, nx != 0 || nz != 0 ? 0 : 1, nz);
                        return true;
                    }
                    if (d.y < 0)
                    {
                        float tt = (top - o.y) / d.y;
                        if (tt >= t0 && tt <= t1) { hitT = tt; hitN = Vector3.up; return true; }
                    }
                }
                if (t1 >= far) return false;
                t0 = t1;
                bool across = tx < tz;
                if (here)
                {
                    // A barrier on the edge that the ray crosses now
                    int to = across ? c + si : c + sj * w, e = Mathf.Max(c, to) * 2 + (across ? 0 : 1);
                    if (to >= 0 && e < edges.Length && edges[e] == 2 && o.y + d.y * t0 < Mathf.Max(floors[c], floors[Mathf.Min(to, size - 1)]) + Fence)
                    {
                        hitT = t0;
                        hitN = across ? new Vector3(-si, 0, 0) : new Vector3(0, 0, -sj);
                        return true;
                    }
                }
                if (across) { i += si; tx += tdx; nx = -si; nz = 0; }
                else { j += sj; tz += tdz; nz = -sj; nx = 0; }
            }
            return false;
        }

        public bool CanSee(Vector3 a, Vector3 b)
        {
            var d = b - a;
            float far = Mathf.Max(d.magnitude, 0.001f);
            return !Raycast(a, d / far, far - 0.05f);
        }

        /// True when a body can walk straight between two points on the floor.
        public bool ClearWalk(float ax, float az, float bx, float bz, float r = 0.5f)
        {
            int n = Mathf.Max(1, Mathf.CeilToInt(Num.Long(bx - ax, bz - az) / 0.5f));
            float was = FloorAt(ax, az);
            for (int k = 1; k <= n; k++)
            {
                float x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
                int c = CellAt(x, z);
                if (c < 0) return false;
                if (easy[c] != 0) { was = floors[c]; continue; }
                for (int q = 0; q < 4; q++)
                {
                    int e = CellAt((q & 1) != 0 ? x + r : x - r, (q & 2) != 0 ? z + r : z - r);
                    if (e < 0 || heights[e] != floors[e] || floors[e] - was > Step) return false;
                }
                if (FenceNear(x, z, r * 0.9f)) return false;
                was = floors[c];
            }
            return true;
        }

        /// Next place to walk to on the way to a goal.
        public Vector2 NextStep(float x, float z, int goal)
        {
            int at = goal * size, c = CellAt(x, z);
            if (c < 0) return Center(goals[goal]);
            int Way(int k) => k switch { 0 => -1, 1 => 1, 2 => -w, 3 => w, 4 => -w - 1, 5 => -w + 1, 6 => w - 1, _ => w + 1 };
            if (routes[at + c] == Far)
            {
                // Standing on a crate or a ledge: step to the closest reachable neighbour
                int best = c, low = Far;
                for (int k = 0; k < 8; k++)
                {
                    int e = c + Way(k);
                    if (e >= 0 && e < size && routes[at + e] < low) { low = routes[at + e]; best = e; }
                }
                return Center(best);
            }
            var go = Center(c);
            for (int n = 0; n < 7; n++)
            {
                int left = routes[at + c];
                if (left <= 0) break;
                for (int k = 0; k < 4; k++)
                {
                    int e = c + Way(k);
                    if (e < 0 || e >= size) continue;
                    int a = Mathf.Max(c, e) * 2 + (k > 1 ? 1 : 0);
                    if (routes[at + e] == left - (edges[a] != 0 ? 4 : 1) && floors[e] - floors[c] <= Step) { c = e; break; }
                }
                var p = Center(c);
                if (n > 0 && !ClearWalk(x, z, p.x, p.y)) break;
                go = p;
            }
            return go;
        }
    }
}
