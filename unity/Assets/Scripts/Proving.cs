using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// The proving ground: a match against bots that never ends, in which the player puts fighters and vehicles on the map as they like.
    public partial class Match
    {
        /// Whether this match is one. Nothing is paid out for it.
        public bool test;
        /// Bots stand still, do not shoot, and return after they were knocked out.
        public bool still, quiet, back = true;
        /// The player takes no damage, and does not run out of ammunition and skills.
        public bool iron, endless;
        /// Where the next one is put down instead of the place they belong to: x, z and yaw.
        Vector3? put;

        /// Turns the match into one. Without `keep` it starts at once and with nobody but the player.
        public void Prove(bool keep)
        {
            test = true;
            // Maps without vehicles have not worked out any ways for them yet
            Lanes();
            if (keep) return;
            foreach (var f in fighters) if (f.human) f.ready = true; else Clear(f, true);
            left = 0;
        }

        /// Whether somebody cannot be hurt.
        bool Iron(Fighter f) => iron && f.human;
        bool Iron(Car c) { if (iron) foreach (int n in c.riders) if (n >= 0 && fighters[n].human) return true; return false; }

        /// Takes from a bot what it should not do, and sends those home that do not return.
        void Tame(Fighter f)
        {
            if (still) { f.keys = Keys.None; f.mx = f.mz = 0; }
            if (quiet) f.keys &= ~(Keys.Fire | Keys.Toss | Keys.Hold | Keys.Skill);
            if (f.alive || phase != Phase.Live) return;
            if (back) f.ready = true;
            else if (f.down > 3) Clear(f, true);
        }

        /// Every step: what the player has never runs out.
        void Prove()
        {
            left = Long;
            score[0] = score[1] = 0;
            foreach (var f in fighters)
            {
                f.points = Mathf.Max(f.points, 9999);
                if (!f.human || !f.alive) continue;
                if (iron)
                {
                    f.hp = f.kind.hp;
                    f.armor = Mathf.Max(f.armor, f.kind.armor);
                    f.burn = 0;
                    if (f.car != null) f.car.hp = f.car.make.hp;
                }
                if (!endless) continue;
                // The magazine is spent as always, only what is carried stays full
                foreach (var p in f.packs) p.spare = Mathf.Max(p.spare, p.Mag * Mathf.Max(1, p.w.spare));
                if (f.car != null && f.car.arms[f.seat] is Arm gun) gun.spare = Mathf.Max(gun.spare, gun.Mag * Mathf.Max(1, gun.w.spare));
                if (f.kind.Throws) for (int k = 0; k < 4; k++) f.nades[k] = Mathf.Max(f.nades[k], 2);
                f.charges = Mathf.Max(f.charges, f.kind.charges);
                f.cool = Mathf.Min(f.cool, 1);
            }
        }

        /// A free place in front of somebody, about `far` away, for something of this size. It looks back at them, or the same way as they do.
        Vector3 Ahead(Fighter f, float far, float room, bool faces)
        {
            for (int n = 0; n < 60; n++)
            {
                // Straight ahead first, then further to the sides and closer
                float a = f.yaw + (n % 2 == 0 ? 1 : -1) * ((n + 1) / 2 % 10) * 0.16f, d = far * (1 - n / 10 * 0.13f);
                var at = f.Place + Dir(a, 0) * d;
                if (!valley.Free(at.x, at.z, room) || Crowd(at.x, at.z) > 0 || cars.Exists(c => c.Alive && c.Gap(at.x, at.z) < room)) continue;
                if (!valley.CanSee(f.Place + Vector3.up * 1.6f, new Vector3(at.x, valley.FloorAt(at.x, at.z) + 1.6f, at.z))) continue;
                return new Vector3(at.x, at.z, faces ? f.yaw + Mathf.PI : f.yaw);
            }
            return new Vector3(f.x, f.z, f.yaw);
        }

        void Stand(Fighter f, Vector3 at)
        {
            (f.x, f.z, f.yaw) = (at.x, at.y, at.z);
            f.y = valley.FloorAt(f.x, f.z);
            f.aimYaw = f.wasYaw = f.yaw;
            f.was = f.Place;
            f.brain?.Wake(this, f);
        }

        /// Sends a bot of some class onto the map in front of the player. Nobody comes when the side is full.
        public Fighter Add(Fighter by, Kind kind, int squad)
        {
            if (phase != Phase.Live) return null;
            var f = fighters.Find(o => o.squad == squad && !o.human && o.gone) ?? fighters.Find(o => o.squad == squad && !o.human && !o.alive);
            if (f == null) return null;
            f.gone = false;
            f.points = 9999;
            f.nextKind = kind;
            f.nextArm = f.baseArm = Pick(kind.arms.Length);
            f.baseKind = kind.ride == null ? kind : rules.free[0];
            var at = kind.ride == null ? Ahead(by, 11, 0.6f, squad != by.squad) : Ahead(by, 26, 3, squad != by.squad);
            put = at;
            Spawn(f);
            put = null;
            if (kind.ride == null) Stand(f, at);
            f.safe = 0;
            return f;
        }

        /// Puts a vehicle in front of the player. `squad` says who sits in it, -1 for nobody.
        public Car Add(Fighter by, Make make, int squad)
        {
            if (phase != Phase.Live) return null;
            var owner = rules.classes.Find(k => k.ride == make.id);
            if (squad >= 0 && owner != null) return Add(by, owner, squad)?.car;
            var c = Build(new Valley.Bay { kind = System.Array.IndexOf(Make.All, make), side = squad >= 0 ? squad : by.squad, home = Ahead(by, squad >= 0 && squad != by.squad ? 26 : 13, 3, squad >= 0 && squad != by.squad) });
            c.put = true;
            Settle(c);
            for (int seat = 0; seat < c.riders.Length && squad >= 0; seat++)
            {
                // Somebody at the wheel and somebody at every gun
                if (seat > 0 && c.arms[seat] == null) continue;
                var f = Add(by, make.id == "mech" ? rules.classes.Find(k => k.heavy) : rules.free[0], squad);
                if (f == null) { if (seat == 0) return null; break; }
                if (seat == 0) { cars.Add(c); if (make.solo) c.own = f.id; }
                Sit(f, c, seat);
                f.yaw = f.aimYaw = f.wasYaw = c.yaw;
                f.was = f.Place;
            }
            if (squad < 0) cars.Add(c);
            return c;
        }

        /// The player goes on as another class, where they are.
        public void Become(Fighter f, Kind kind, int arm)
        {
            if (phase != Phase.Live) return;
            Free(f);
            f.points = 9999;
            f.nextKind = kind;
            f.nextArm = Mathf.Clamp(arm, 0, kind.arms.Length - 1);
            if (kind.ride == null) (f.baseKind, f.baseArm) = (kind, f.nextArm);
            else if (f.baseKind == null) f.baseKind = rules.free[0];
            if (kind.ride != null && f.alive) put = Ahead(f, 9, 3, false);
            if (f.alive) Kit(f); else Spawn(f);
            put = null;
        }

        /// The player sits down at the wheel of a new vehicle.
        public void Board(Fighter f, Make make)
        {
            if (phase != Phase.Live) return;
            if (!f.alive) Spawn(f);
            Free(f);
            if (rules.classes.Find(k => k.ride == make.id) is Kind owner) { Become(f, owner, 0); return; }
            var c = Add(f, make, -1);
            if (make.solo) c.own = f.id;
            Sit(f, c, 0);
            f.yaw = f.aimYaw = f.wasYaw = c.yaw;
            f.was = f.Place;
        }

        /// Any weapon in the place of the first one.
        public void Hand(Fighter f, Gun w)
        {
            if (!f.alive || f.car != null || f.flies != null || f.packs.Count == 0) return;
            var p = new Arm { w = w };
            Load(p);
            f.packs[0] = p;
            HoldArm(f, 0);
            Say(What.Swap, f.id);
        }

        /// Out of a vehicle or back from a drone.
        void Free(Fighter f)
        {
            if (f.car != null) Leave(f);
            if (f.flies != null) Recall(f);
        }

        /// Knocks somebody out, whatever protects them.
        public void Fell(Fighter f)
        {
            if (!f.alive || phase != Phase.Live) return;
            Free(f);
            f.safe = f.act = 0;
            f.chute = false;
            if (!f.ground) f.y = Mathf.Max(f.y, valley.FloorAt(f.x, f.z));
            bool was = iron;
            iron = false;
            Hurt(f, f, 99999, false, f.Place + Vector3.up, ByNade, f.Place);
            iron = was;
        }

        public void Heal(Fighter f)
        {
            if (!f.alive) return;
            f.hp = f.kind.hp;
            f.armor = f.kind.armor;
            if (f.car != null) f.car.hp = f.car.make.hp;
        }

        public void Remove(Car c)
        {
            foreach (int n in (int[])c.riders.Clone()) if (n >= 0) Leave(fighters[n]);
            cars.Remove(c);
        }

        /// Blows a vehicle up together with everybody in it.
        public void Wreck(Car c, Fighter by)
        {
            bool was = iron;
            iron = false;
            // Nobody hurts what belongs to their own side, so somebody of the other one has done it
            int crew = Crew(c);
            Wound(c, 99999, crew == by.squad ? fighters[(1 - crew) * Squad] : by, c.Mid, rules.missile);
            iron = was;
        }

        /// Everything that burns, stands around or flies is taken away, and what broke is whole again.
        public void Tidy()
        {
            zones.Clear();
            sentries.Clear();
            shells.Clear();
            cars.RemoveAll(c => !c.Alive);
            foreach (int n in new List<int>(mends.Keys)) { valley.Break(n, false); Say(What.Mend, 0, 0, n); }
            mends.Clear();
        }
    }
}
