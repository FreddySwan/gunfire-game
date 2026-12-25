using System;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;

namespace Gunfire
{
    /// Bots play a whole match without a picture, and every rule that may never be broken is looked at after each step.
    public static class Trial
    {
        /// How many things went wrong.
        public static int Play(string id, Match m, Action<string> say, Action<Happening> each = null)
        {
            var v = m.valley;
            var n = new Dictionary<What, int>();
            var kinds = new Dictionary<int, int>();
            var spots = new Dictionary<int, Vector2>();
            int bad = 0, stuck = 0;
            var t = System.Diagnostics.Stopwatch.StartNew();
            while (m.phase != Phase.Done && m.tick < 30 * 700)
            {
                m.Step();
                foreach (var e in m.events)
                {
                    each?.Invoke(e);
                    n[e.what] = n.GetValueOrDefault(e.what) + 1;
                    if (e.what == What.Ko) kinds[e.w] = kinds.GetValueOrDefault(e.w) + 1;
                }
                foreach (var f in m.fighters)
                {
                    int c = v.CellAt(f.x, f.z);
                    // Whoever rises over an edge may be up to one step below it for a moment, as in the browser game
                    if (float.IsNaN(f.x) || f.car?.make.flies != true && !f.chute && (c < 0 || v.heights[c] == Valley.Wall || (f.car == null && f.y < v.FloorAt(f.x, f.z) - (f.ground ? 0.12f : Valley.Step)) || f.hp > f.kind.hp + 0.01f))
                        if (++bad < 4) say($"wrong place or health: {f.kind.id} {f.Place} hp {f.hp} vault {f.vault} floor {v.FloorAt(f.x, f.z):0.00} ground {f.ground} car {f.car?.make.id}");
                    // Nobody who is on the way somewhere may stand still for long
                    if (m.tick % 300 != 0) continue;
                    var at = new Vector2(f.x, f.z);
                    if (spots.TryGetValue(f.id, out var was) && f.alive && f.brain.moving && f.flies == null && f.car == null && !f.Uses("siege") && v.PointAt(f.x, f.z) < 0 && (at - was).magnitude < 0.8f) stuck++;
                    spots[f.id] = at;
                }
            }
            say($"{id}: {m.score[0]} to {m.score[1]} after {m.time:0} s, step {t.Elapsed.TotalMilliseconds * 1000 / m.tick:0} us, stuck {stuck}, {string.Join(" ", n.Select(e => e.Key + " " + e.Value))}, knocked out with {string.Join(" ", kinds.Select(e => e.Key + ":" + e.Value))}");
            if (m.phase != Phase.Done || n.GetValueOrDefault(What.Ko) < 40 || n.GetValueOrDefault(What.Take) < 5 || stuck > 6 || kinds.Count < 15) bad++;
            return bad;
        }
    }
}
