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
            public float x, z, foot, top, tough, whole, left, high;
            /// Corners of a piece of a house: a wall, a step, a window or furniture. The others fill their cell.
            public bool block;
            public Vector3 lo, hi;
            /// Withstands bullets, and gives way to explosions only.
            public bool Firm => block && what is not ("glass" or "wood");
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
        /// How many of them are no pieces of houses. Those come after the others.
        public readonly int plain;
        /// The pieces in every cell of a house that people can go into, and null elsewhere. For whoever drives, flies or looks for a way it is a wall like any other.
        public readonly int[][] home;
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
                props.Add(new Prop { what = what, cell = c, x = (Pack.F(q[1]) + 0.5f) * Cell, z = (Pack.F(q[2]) + 0.5f) * Cell, foot = Pack.F(q[3]), top = heights[c], high = heights[c], tough = Pack.F(q[4]), whole = Pack.F(q[4]), left = what == "crate" ? 0.55f : what == "tall" ? 0.45f : 0 });
            }
            plain = props.Count;
            home = new int[size][];
            if (d.TryGetValue("blocks", out var blocks))
            {
                var all = new Dictionary<int, List<int>>();
                foreach (var o in Pack.L(d["dens"]))
                {
                    var q = Pack.L(o).ConvertAll(Pack.I);
                    for (int j = q[1]; j < q[1] + q[3]; j++) for (int i = q[0]; i < q[0] + q[2]; i++) all[j * w + i] = new();
                }
                foreach (var o in Pack.L(blocks))
                {
                    var q = Pack.L(o);
                    Vector3 lo = new(Pack.F(q[1]), Pack.F(q[2]), Pack.F(q[3])), hi = new(Pack.F(q[4]), Pack.F(q[5]), Pack.F(q[6]));
                    var what = (string)q[0];
                    for (int j = Floor((lo.z + 0.001f) / Cell); j <= Floor((hi.z - 0.001f) / Cell); j++)
                        for (int i = Floor((lo.x + 0.001f) / Cell); i <= Floor((hi.x - 0.001f) / Cell); i++)
                            if (all.TryGetValue(j * w + i, out var list)) list.Add(props.Count);
                    props.Add(new Prop { block = true, what = what, cell = CellAt((lo.x + hi.x) / 2, (lo.z + hi.z) / 2), lo = lo, hi = hi, x = (lo.x + hi.x) / 2, z = (lo.z + hi.z) / 2, foot = lo.y, top = hi.y, tough = Pack.F(q[7]), whole = Pack.F(q[7]), left = what == "glass" ? 1 : what == "wood" ? 0.5f : 0 });
                }
                foreach (var q in all) home[q.Key] = q.Value.ToArray();
            }
            if (d.TryGetValue("land", out var hills) && hills != null)
            {
                land = p.Floats(Pack.D(hills)["y"]);
                wide = Pack.I(Pack.D(hills)["w"]);
                foreach (var q in props) { float up = Lift(q.x, q.z); if (!q.block) { q.foot += up; q.top += up; } }
            }
            dug = new bool[size];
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

        // --- Hills and holes. Everything else counts from the ground up, as if it were flat
        /// Metres between two places whose height is known.
        public const float Grid = 4;
        /// How high the ground lies, in rows of `wide`. Null where it is flat.
        public readonly float[] land;
        public readonly int wide;
        /// Holes that explosions left, oldest first, and the cells they reach.
        public class Hole { public int id; public float x, z, r, deep; }
        public readonly List<Hole> holes = new();
        readonly bool[] dug;
        public const int Holes = 24;
        /// Goes up whenever a hole comes or goes.
        public int digs;

        /// Height of the ground, without what was built on it.
        public float Hill(float x, float z)
        {
            if (land == null) return 0;
            x = Mathf.Clamp(x / Grid, 0, wide - 1.001f);
            z = Mathf.Clamp(z / Grid, 0, land.Length / wide - 1.001f);
            int i = (int)x, j = (int)z, n = j * wide + i;
            x -= i;
            z -= j;
            // Two triangles, the same ones that are drawn
            return x > z ? land[n] + (land[n + 1] - land[n]) * x + (land[n + wide + 1] - land[n + 1]) * z : land[n] + (land[n + wide + 1] - land[n + wide]) * x + (land[n + wide] - land[n]) * z;
        }

        /// The same with the holes in it.
        public float Lift(float x, float z)
        {
            float y = Hill(x, z), deep = 0;
            if (holes.Count == 0) return y;
            int c = CellAt(x, z);
            if (c < 0 || !dug[c]) return y;
            foreach (var q in holes)
            {
                float k = 1 - ((x - q.x) * (x - q.x) + (z - q.z) * (z - q.z)) / (q.r * q.r);
                if (k > 0) deep = Mathf.Max(deep, q.deep * k * k);
            }
            return y - deep;
        }

        /// How large a hole can get somewhere: it stays away from houses, walls and raised floors. 0 when there is no room.
        public float Room(float x, float z, float r)
        {
            int at = CellAt(x, z);
            if (at < 0) return 0;
            int n = Mathf.CeilToInt(r / Cell);
            for (int j = at / w - n; j <= at / w + n; j++)
                for (int i = at % w - n; i <= at % w + n; i++)
                {
                    int c = i < 0 || j < 0 || i >= w || j >= h ? -1 : j * w + i;
                    if (c >= 0 && home[c] == null && floors[c] == 0 && kinds[c] != 1 && kinds[c] != 2 && (heights[c] == 0 || (propIn[c] >= 0 && props[propIn[c]].tough > 0)) && edges[c * 2] == 0 && edges[c * 2 + 1] == 0) continue;
                    float dx = Mathf.Clamp(x, i * Cell, (i + 1) * Cell) - x, dz = Mathf.Clamp(z, j * Cell, (j + 1) * Cell) - z;
                    r = Mathf.Min(r, Num.Long(dx, dz) - 0.3f);
                }
            foreach (var q in holes) if (Num.Long(q.x - x, q.z - z) < q.r * 0.5f && q.r >= r * 0.9f) return 0;
            return r < 1.1f ? 0 : r;
        }

        public void Dig(int id, float x, float z, float r)
        {
            holes.Add(new Hole { id = id, x = x, z = z, r = r, deep = 0.3f * r });
            holes.Sort((a, b) => a.id - b.id);
            if (holes.Count > Holes) holes.RemoveAt(0);
            Reach();
        }

        /// Fills up all holes that came before a number.
        public void Fill(int before) { if (holes.RemoveAll(q => q.id < before) > 0) Reach(); }

        void Reach()
        {
            digs++;
            Array.Clear(dug, 0, size);
            foreach (var q in holes)
                for (int j = Mathf.Max(0, Floor((q.z - q.r) / Cell)); j <= Mathf.Min(h - 1, Floor((q.z + q.r) / Cell)); j++)
                    for (int i = Mathf.Max(0, Floor((q.x - q.r) / Cell)); i <= Mathf.Min(w - 1, Floor((q.x + q.r) / Cell)); i++) dug[j * w + i] = true;
        }

        /// Which way the ground faces.
        public Vector3 Slope(float x, float z) => new Vector3(Lift(x - 0.2f, z) - Lift(x + 0.2f, z), 0.4f, Lift(x, z - 0.2f) - Lift(x, z + 0.2f)).normalized;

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
            if (!o.block) heights[o.cell] = gone ? floors[o.cell] : o.high;
            o.tough = gone ? 0 : o.whole;
        }

        public void MendAll() { Fill(int.MaxValue); for (int n = 0; n < props.Count; n++) Break(n, false); }

        /// Whether a piece of a house is there. Corners and the roof always are.
        public bool Stands(int n) => props[n].whole <= 0 || props[n].tough > 0;

        /// Pieces of houses that an explosion breaks, in `list`: windows and furniture further away than walls and floors, and whatever these held.
        public void Shatter(Vector3 at, float r, List<int> list)
        {
            list.Clear();
            float firm = r < 2.5f ? 0 : Mathf.Clamp(r * 0.34f, 1, 2.2f);
            int i0 = Floor((at.x - r) / Cell), i1 = Floor((at.x + r) / Cell), j0 = Floor((at.z - r) / Cell), j1 = Floor((at.z + r) / Cell);
            for (int j = Mathf.Max(0, j0); j <= Mathf.Min(h - 1, j1); j++)
                for (int i = Mathf.Max(0, i0); i <= Mathf.Min(w - 1, i1); i++)
                {
                    if (home[j * w + i] is not { } all) continue;
                    foreach (int n in all)
                    {
                        var q = props[n];
                        if (q.tough <= 0 || list.Contains(n)) continue;
                        var near = new Vector3(Mathf.Clamp(at.x, q.lo.x, q.hi.x), Mathf.Clamp(at.y, q.lo.y, q.hi.y), Mathf.Clamp(at.z, q.lo.z, q.hi.z));
                        if ((near - at).magnitude < (q.what == "glass" ? r : q.what == "wood" ? r * 0.45f : firm)) list.Add(n);
                    }
                }
            for (int k = 0; k < list.Count; k++) Loose(list[k], list);
        }

        /// Adds what cannot stay where it is without a piece: glass in a wall, and what stood on a floor or on other furniture.
        public void Loose(int n, List<int> list)
        {
            var q = props[n];
            if (home[q.cell] == null || q.what == "glass") return;
            for (int c = 0; c < 9; c++)
            {
                int e = q.cell + (c % 3 - 1) + (c / 3 - 1) * w;
                if (e < 0 || e >= size || home[e] is not { } all) continue;
                foreach (int m in all)
                {
                    var o = props[m];
                    if (o.tough <= 0 || o.Firm || list.Contains(m)) continue;
                    bool falls = o.what == "glass"
                        ? q.what == "wall" && o.lo.x < q.hi.x + 0.03f && o.hi.x > q.lo.x - 0.03f && o.lo.y < q.hi.y + 0.03f && o.hi.y > q.lo.y - 0.03f && o.lo.z < q.hi.z + 0.03f && o.hi.z > q.lo.z - 0.03f
                        : Mathf.Abs(o.lo.y - q.hi.y) < 0.02f && o.x > q.lo.x && o.x < q.hi.x && o.z > q.lo.z && o.z < q.hi.z;
                    if (falls) list.Add(m);
                }
            }
        }

        /// Where a ray enters a box, or a negative number. From inside nothing is in the way.
        static float Enter(Vector3 lo, Vector3 hi, Vector3 o, Vector3 d, out int side)
        {
            float a = 0, b = float.PositiveInfinity;
            side = -1;
            for (int k = 0; k < 3; k++)
            {
                if (Mathf.Abs(d[k]) < 1e-9f) { if (o[k] <= lo[k] || o[k] >= hi[k]) return -1; continue; }
                float t0 = (lo[k] - o[k]) / d[k], t1 = (hi[k] - o[k]) / d[k];
                if (t0 > t1) (t0, t1) = (t1, t0);
                if (t0 > a) { a = t0; side = k; }
                b = Mathf.Min(b, t1);
                if (a >= b) return -1;
            }
            return side < 0 ? -1 : a;
        }

        /// The first piece of a house in one cell that a ray meets before `far`.
        bool Room(int[] all, Vector3 o, Vector3 d, float far, bool panes)
        {
            float best = far;
            int way = -1;
            foreach (int n in all)
            {
                var q = props[n];
                if ((q.whole > 0 && q.tough <= 0) || (!panes && q.what == "glass")) continue;
                float t = Enter(q.lo, q.hi, o, d, out int side);
                if (t < 0 || t >= best) continue;
                best = t;
                way = side;
            }
            if (way < 0) return false;
            hitT = best;
            hitN = Vector3.zero;
            hitN[way] = d[way] > 0 ? -1 : 1;
            return true;
        }

        /// The breakable prop a ray runs into at distance t, or -1.
        public int PropHit(Vector3 a, Vector3 d, float t)
        {
            var q = a + d * (t + 0.01f);
            int c = CellAt(q.x, q.z), n = c >= 0 ? propIn[c] : -1;
            if (c >= 0 && home[c] is { } all)
            {
                foreach (int k in all)
                {
                    var o = props[k];
                    if (o.tough > 0 && q.x > o.lo.x - 0.005f && q.x < o.hi.x + 0.005f && q.y > o.lo.y - 0.005f && q.y < o.hi.y + 0.005f && q.z > o.lo.z - 0.005f && q.z < o.hi.z + 0.005f) return k;
                }
                return -1;
            }
            return n >= 0 && props[n].tough > 0 && q.y > props[n].foot ? n : -1;
        }

        /// How far a ray that enters a prop at t travels until it comes out again.
        public float Through(int n, Vector3 a, Vector3 d, float t)
        {
            var o = props[n];
            Vector3 low = o.block ? o.lo : new(o.x - 1, o.foot, o.z - 1), high = o.block ? o.hi : new(o.x + 1, o.top, o.z + 1);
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
        public float TopAt(float x, float z) { int c = CellAt(x, z); return c < 0 ? 99 : Mathf.Max(heights[c], roofs[c]) + Lift(x, z); }

        public float FloorAt(float x, float z) { int c = CellAt(x, z); return c < 0 ? 0 : floors[c] + Lift(x, z); }

        /// The same for whoever may be upstairs: the highest floor, step or roof that is not above them.
        public float FloorAt(float x, float z, float y)
        {
            int c = CellAt(x, z);
            return c < 0 ? 0 : home[c] == null ? floors[c] + Lift(x, z) : Shelf(c, x, z, y, false);
        }

        float Shelf(int c, float x, float z, float y, bool things)
        {
            float top = floors[c] + Hill(x, z);
            foreach (int n in home[c])
            {
                var q = props[n];
                if (Stands(n) && (things || q.what is "floor" or "stair" or "roof") && q.hi.y <= y + 0.35f && q.hi.y > top && x > q.lo.x && x < q.hi.x && z > q.lo.z && z < q.hi.z) top = q.hi.y;
            }
            return top;
        }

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
            if (c < 0) return 0;
            if (home[c] != null) return Shelf(c, x, z, y, true);
            float up = Lift(x, z);
            return (heights[c] + up <= y + 0.3f ? heights[c] : floors[c]) + up;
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

        /// Marches a ray through the grid. True when something solid is within `far`; hitT and hitN say where. Without `panes` it goes through windows.
        public bool Raycast(Vector3 o, Vector3 d, float far, bool panes = true)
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
                    var room = home[c];
                    if (room != null && Room(room, o, d, t1 + 1e-4f, panes)) return hitT < far;
                    float top = room != null ? floors[c] : heights[c];
                    if (land != null || dug[c])
                    {
                        // Compared with the ground below it, which is not even
                        float High(float t) => o.y + d.y * t - Lift(o.x + d.x * t, o.z + d.z * t) - top;
                        float a = t0, b = t1, low = High(a);
                        if (low < -0.02f)
                        {
                            hitT = t0;
                            hitN = (nx != 0 || nz != 0) && top > 0 ? new Vector3(nx, 0, nz) : Vector3.up;
                            return true;
                        }
                        bool down = High(b) < 0;
                        if (!down && dug[c]) for (int k = 1; k < 4 && !down; k++) { b = t0 + (t1 - t0) * k / 4; down = High(b) < 0; }
                        if (down)
                        {
                            for (int k = 0; k < 9; k++) { float m = (a + b) / 2; if (High(m) < 0) b = m; else a = m; }
                            hitT = a;
                            hitN = Slope(o.x + d.x * a, o.z + d.z * a);
                            return true;
                        }
                    }
                    else if (o.y + d.y * t0 < top - 1e-6f)
                    {
                        hitT = t0;
                        hitN = new Vector3(nx, nx != 0 || nz != 0 ? 0 : 1, nz);
                        return true;
                    }
                    if (d.y < 0 && land == null && !dug[c])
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
            return !Raycast(a, d / far, far - 0.05f, false);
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
