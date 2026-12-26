using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// The Commander: helps everybody close by, and calls planes that drop bombs or crates on a place of the map.
    public partial class Match
    {
        /// What a knockout was made with, when it was a bomb from a plane.
        public const int ByPlane = 95;
        /// How far the Commander helps, what it does for the damage of the others, and the health they get back every second.
        public const float Around2 = 13, Stirred = 1.15f, Tends = 4;
        /// Seconds until the plane is over the place, and the pause after each order.
        public const float Bombers = 4.2f, Carriers = 3.2f, BombPause = 45, CratePause = 35;
        const int Bombs6 = 7;
        const float Apart = 4.2f;
        static readonly Loot[] Sent = { Loot.Heal, Loot.Armor, Loot.Golden, Loot.Rush, Loot.Armor, Loot.Heal, Loot.Reveal };

        class Sortie { public int by, done; public bool crates; public Vector3 at; public float yaw, t; }
        readonly List<Sortie> sorties = new();

        /// Whether a side has somebody who leads it, other than `who`.
        public bool Led(int squad, Fighter who = null)
        {
            foreach (var o in fighters) if (o != who && o.squad == squad && o.alive && !o.gone && o.kind.chief) return true;
            return false;
        }

        /// Whether the Commander of the own side is close.
        public bool Near(Fighter f)
        {
            if (f.kind.chief || hunt) return false;
            foreach (var o in fighters) if (o.squad == f.squad && o.kind.chief && o.alive && (o.Place - f.Place).sqrMagnitude < Around2 * Around2) return true;
            return false;
        }

        void Lead()
        {
            foreach (var f in fighters)
                if (f.alive && f.hp < f.kind.hp && f.hurt > 0.6f && Near(f)) f.hp = Mathf.Min(f.kind.hp, f.hp + Tends * Tick);
        }

        public bool CanCall(Fighter f, Vector3 at) => f.alive && f.kind.chief && f.car == null && f.cool <= 0 && phase == Phase.Live && valley.CellAt(at.x, at.z) >= 0;

        /// Sends a plane to a place, along the line from the Commander.
        public virtual bool Call(Fighter f, Vector3 at, bool goods)
        {
            if (!CanCall(f, at)) return false;
            float dx = at.x - f.x, dz = at.z - f.z;
            var s = new Sortie { by = f.id, crates = goods, at = new Vector3(at.x, valley.FloorAt(at.x, at.z), at.z), yaw = Num.Long(dx, dz) > 3 ? Mathf.Atan2(-dx, -dz) : f.yaw, t = goods ? Carriers : Bombers };
            sorties.Add(s);
            f.cool = goods ? CratePause : BombPause;
            events.Add(new Happening { what = What.Sortie, by = f.id, n = goods ? 1 : 0, a = s.at, d = s.yaw });
            return true;
        }

        void Planes()
        {
            for (int k = sorties.Count - 1; k >= 0; k--)
            {
                var s = sorties[k];
                s.t -= Tick;
                var d = Dir(s.yaw, 0);
                if (s.crates)
                {
                    if (s.t > 0) continue;
                    sorties.RemoveAt(k);
                    for (int n = -1; n < 2; n++) Parcel(s.at + d * (n * 4.5f), 20 + n * 2);
                    continue;
                }
                // Each bomb is let go early enough to come down at its own place in the row
                const float High = 34, Fast = 15;
                float falls = Mathf.Sqrt(2 * High / 16);
                while (s.done < Bombs6 && s.t - falls + s.done * 0.17f <= 0)
                {
                    float side = (Rnd() - 0.5f) * 2.4f;
                    var to = s.at + d * ((s.done - (Bombs6 - 1) / 2f) * Apart) + new Vector3(-d.z, 0, d.x) * side;
                    var from = to - d * (Fast * falls) + new Vector3(0, High, 0);
                    shells.Add(new Shell { id = ++next, by = s.by, at = from, was = from, v = d * Fast, fuse = 6, dmg = 130, blast = 5.6f, contact = true, drops = true, hard = 160, heavy = 130, w = ByPlane });
                    s.done++;
                }
                if (s.done >= Bombs6) sorties.RemoveAt(k);
            }
        }

        /// A crate on a parachute, on the closest ground without a roof.
        void Parcel(Vector3 at, float high)
        {
            for (int n = 0; n < 60; n++)
            {
                float a = n * 2.4f, r = Mathf.Sqrt(n) * 1.1f, x = at.x + Mathf.Cos(a) * r, z = at.z + Mathf.Sin(a) * r;
                int c = valley.CellAt(x, z);
                if (c < 0 || valley.heights[c] != valley.floors[c] || valley.TopAt(x, z) > valley.FloorAt(x, z) + 0.6f || crates.Exists(o => Num.Long(o.x - x, o.z - z) < 1.5f)) continue;
                crates.Add(new Crate { id = ++next, x = x, z = z, y = high, sent = true });
                return;
            }
        }

        /// The best place for bombs: where the most enemies are known to be, not too close. Zero when there is none.
        public Vector3 Worth(Fighter f, out float most)
        {
            most = 0;
            var best = Vector3.zero;
            for (int n = (1 - f.squad) * Squad; n < (2 - f.squad) * Squad; n++)
            {
                var o = fighters[n];
                if (!o.alive || !Spotted(o) || (o.car?.Up ?? false) || Num.Long(seenAt[n].x - f.x, seenAt[n].z - f.z) < 16) continue;
                float sum = o.car != null ? 2 : 0;
                for (int k = (1 - f.squad) * Squad; k < (2 - f.squad) * Squad; k++) if (fighters[k].alive && Spotted(fighters[k]) && Num.Long(seenAt[k].x - seenAt[n].x, seenAt[k].z - seenAt[n].z) < 9) sum++;
                if (sum <= most) continue;
                most = sum;
                best = seenAt[n];
            }
            return best;
        }
    }

    public partial class Brain
    {
        /// Bots call bombs on groups and vehicles, and crates when somebody around them needs help.
        void Order(Match m, Fighter f)
        {
            if (!f.kind.chief || f.cool > 0 || (m.tick + f.id) % 40 != 0) return;
            var at = m.Worth(f, out float most);
            if (most >= 2) { m.Call(f, at, false); return; }
            int weak = 0;
            foreach (var o in m.fighters) if (o.alive && o.squad == f.squad && o.hp < o.kind.hp * 0.6f && (o.Place - f.Place).sqrMagnitude < 400) weak++;
            if (weak >= 2 || m.Rnd() < 0.04f) m.Call(f, f.Place, true);
        }
    }
}
