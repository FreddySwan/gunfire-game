using System;
using System.Collections.Generic;
using System.Text;
using UnityEngine;

namespace Gunfire
{
    /// Text for the players, written without any detours because it happens thirty times a second.
    public class Note
    {
        public readonly StringBuilder s = new();
        static readonly double[] Tens = { 1, 10, 100, 1000, 10000 };

        /// A number with at most so many places after the point.
        public Note N(float v, int places = 2)
        {
            Comma();
            if (float.IsNaN(v) || float.IsInfinity(v)) v = 0;
            long k = (long)Math.Round(v * Tens[places]);
            if (k < 0) { s.Append('-'); k = -k; }
            long one = (long)Tens[places], rest = k % one;
            s.Append(k / one);
            if (rest == 0) return this;
            s.Append('.');
            for (one /= 10; rest > 0; one /= 10) { s.Append((char)('0' + rest / one)); rest %= one; }
            return this;
        }
        public Note N(int v) { Comma(); s.Append(v); return this; }
        public Note N(Vector3 v, int places = 2) => N(v.x, places).N(v.y, places).N(v.z, places);
        public Note B(bool v) { Comma(); s.Append(v ? "true" : "false"); return this; }
        public Note Open(char c) { Comma(); s.Append(c); return this; }
        public Note Shut(char c) { s.Append(c); return this; }
        public Note Key(string k) { Comma(); s.Append('"').Append(k).Append("\":"); return this; }
        void Comma() { if (s.Length > 0 && s[^1] is not ('[' or '{' or ':' or '\t')) s.Append(','); }
    }

    /// One match on the server. Bots and players follow the rules of `Match`. Players send their wishes for every step, and get back
    /// what `Link` reads in the game.
    public class Host : Match
    {
        /// Goes up whenever the messages or the rules change in a way that an older copy of the game would not understand.
        public const int Version = 10;
        /// How many steps can wait, and how far back a shot can reach for somebody with a slow connection.
        const int Backlog = 15;
        const float Rewind = 0.35f;

        struct Wish { public int seq; public float mx, mz, yaw, pitch, ay, ap; public Keys keys; public double rt; }

        class Seat1 { public readonly Queue<Wish> queue = new(); public int ack, last; public float credit; }

        /// Where everything was during the last steps, for shots of players who see it a moment late.
        class Past { public float t; public readonly Vector3[] men = new Vector3[Squad * 2]; public readonly Dictionary<int, (Vector3 at, float yaw)> cars = new(); public readonly Dictionary<int, Vector3> birds = new(); }

        readonly Seat1[] seats = new Seat1[Squad * 2];
        readonly List<Past> trail = new();
        readonly int brief;

        public Host(Valley v, Rules r, List<object> names, int level, Mode play = Mode.Battle) : base(v, r, names, 0, level, false, play)
        {
            // For trying out what costs something, and the end of a match
            int.TryParse(Environment.GetEnvironmentVariable("ARENA_TIME"), out brief);
            int.TryParse(Environment.GetEnvironmentVariable("ARENA_POINTS"), out int gift);
            for (int i = 0; i < seats.Length; i++) { seats[i] = new Seat1(); fighters[i].name = (string)names[i]; fighters[i].points = gift; }
        }

        // --- What players send ---

        public void Seat(int i, string name, bool human)
        {
            var f = fighters[i];
            if (human) Clear(f, false);
            f.name = name;
            seats[i] = new Seat1 { credit = 3 };
            if (f.human && !human) { f.mx = f.mz = 0; f.keys = Keys.None; f.brain.Wake(this, f); }
            f.human = human;
        }

        public void Want(int i, List<object> all)
        {
            var s = seats[i];
            foreach (var o in all)
            {
                var c = Pack.L(o);
                float F(int k, float most) { var v = c[k] is double d && !double.IsNaN(d) ? d : 0; return (float)Math.Clamp(v, -most, most); }
                int seq = (int)F(0, 1e9f);
                if (c[0] is double whole) seq = (int)Math.Clamp(whole, 0, 1e9);
                if (seq <= s.last) continue;
                s.last = seq;
                s.queue.Enqueue(new Wish { seq = seq, mx = F(1, 1), mz = F(2, 1), yaw = F(3, 1e4f), pitch = F(4, 1.5f), ay = F(5, 1e4f), ap = F(6, 1.5f), keys = (Keys)((int)F(7, 32767) & 32767), rt = c[8] is double t ? t : 0 });
                while (s.queue.Count > Backlog) s.queue.Dequeue();
            }
        }

        public void Class(int i, int n, int arm, bool other) { if (n >= 0 && n < rules.classes.Count) Choose(fighters[i], n, arm, other); }
        public void Come(int i, int at) => Deploy(fighters[i], at >= 0 && at < flags.Count ? at : -1);
        public void Call(int i, float x, float z, int bird)
        {
            var f = fighters[i];
            var at = new Vector3(Mathf.Clamp(x, 0, valley.w * Valley.Cell), 0, Mathf.Clamp(z, 0, valley.h * Valley.Cell));
            if (bird < 0) base.Call(f, at, bird < -1);
            else if (f.alive) Strike(f, at, CarOf(bird));
        }

        // --- Steps ---

        protected override bool Driven(Car c) => Rider(c, 0) is { human: true };

        /// One wish for every step on average, with a burst after a stall in the connection.
        protected override void Turn(Fighter f)
        {
            if (!f.human) { base.Turn(f); return; }
            var s = seats[f.id];
            s.credit = Mathf.Min(Backlog, s.credit + 1);
            while (s.queue.Count > 0 && s.credit >= 1)
            {
                s.credit--;
                var w = s.queue.Dequeue();
                s.ack = w.seq;
                if (!f.alive) continue;
                (f.mx, f.mz, f.yaw, f.pitch, f.aimYaw, f.aimPitch, f.keys) = (w.mx, w.mz, w.yaw, w.pitch, w.ay, w.ap, w.keys);
                if ((w.keys & Keys.Fire) != 0) Back(f, w.rt); else Apply(f);
                // Vehicles move with the wishes too, so that a driver's game can work out the same way
                if (phase == Phase.Live && f.alive && f.seat == 0 && f.car is { Alive: true } c) { Go(c); if (f.car != null) base.Seat(f); }
            }
        }

        /// Does what somebody wants while everybody else stands where they were on that player's screen.
        void Back(Fighter f, double rt)
        {
            float t = Mathf.Clamp((float)rt, time - Rewind, time);
            Past a = null, b = null;
            for (int k = trail.Count - 1; k > 0; k--) if (trail[k - 1].t <= t) { a = trail[k - 1]; b = trail[k]; break; }
            if (a == null) { Apply(f); return; }
            float on = Mathf.Clamp01((t - a.t) / Mathf.Max(1e-4f, b.t - a.t));
            var men = new List<(Fighter f, Vector3 now, Vector3 then)>();
            var hulls = new List<(Car c, Vector3 now, Vector3 then, float yaw)>();
            var birds = new List<(Drone d, Vector3 now)>();
            foreach (var o in fighters)
            {
                // Whoever has just come back was somewhere else a moment ago
                if (!o.alive || o.squad == f.squad || (b.men[o.id] - a.men[o.id]).sqrMagnitude > 9 || (o.Place - b.men[o.id]).sqrMagnitude > 200) continue;
                men.Add((o, o.Place, Vector3.Lerp(a.men[o.id], b.men[o.id], on)));
            }
            foreach (var c in cars)
                if (c != f.car && a.cars.TryGetValue(c.id, out var p) && b.cars.TryGetValue(c.id, out var q) && (q.at - p.at).sqrMagnitude < 9) hulls.Add((c, c.at, Vector3.Lerp(p.at, q.at, on), c.yaw));
            foreach (var d in drones)
                if (d != f.flies && a.birds.TryGetValue(d.id, out var p) && b.birds.TryGetValue(d.id, out var q)) { birds.Add((d, d.at)); d.at = Vector3.Lerp(p, q, on); }
            foreach (var (o, _, then) in men) (o.x, o.y, o.z) = (then.x, then.y, then.z);
            foreach (var (c, _, then, _) in hulls) { c.at = then; c.yaw = Num.Between(a.cars[c.id].yaw, b.cars[c.id].yaw, on); }
            Apply(f);
            // Whoever was moved by what happened, such as out of a wreck, stays there
            foreach (var (o, now, then) in men) if (o.x == then.x && o.z == then.z) (o.x, o.y, o.z) = (now.x, now.y, now.z);
            foreach (var (c, now, _, yaw) in hulls) { c.at = now; c.yaw = yaw; }
            foreach (var (d, now) in birds) d.at = now;
        }

        public override void Step()
        {
            base.Step();
            if (brief > 0 && phase == Phase.Live) left = Mathf.Min(left, brief);
            var p = trail.Count > 14 ? trail[0] : new Past();
            if (trail.Count > 14) trail.RemoveAt(0);
            p.t = time;
            foreach (var f in fighters) p.men[f.id] = f.Place;
            p.cars.Clear();
            foreach (var c in cars) p.cars[c.id] = (c.at, c.yaw);
            p.birds.Clear();
            foreach (var d in drones) p.birds[d.id] = d.at;
            trail.Add(p);
        }

        // --- What players get ---

        static int Bits(params bool[] all) { int n = 0; for (int k = 0; k < all.Length; k++) if (all[k]) n |= 1 << k; return n; }

        /// Which piece of the houses is told next.
        int piece;
        /// The same for holes in the ground.
        int hole;

        /// Four props as a digit: which of them are gone.
        char Missing(int from, int end)
        {
            int bits = 0;
            for (int n = from; n < Mathf.Min(from + 4, end); n++) if (valley.props[n].whole > 0 && valley.props[n].tough <= 0) bits |= 1 << (n - from);
            return "0123456789abcdef"[bits];
        }

        /// Everything that all players may know. The names and places are those of the classic game, see src/sim/protocol.ts, and what only this one has comes after them.
        public void Shared(Note o)
        {
            o.Open('{').Key("n").N(tick).Key("t").N(time, 3);
            o.Key("ph").Open('"');
            o.s.Append(phase == Phase.Ready ? "ready" : phase == Phase.Live ? "live" : "done").Append('"');
            o.Key("pt").N(Mathf.Max(0, left)).Key("sc").Open('[').N(score[0]).N(score[1]).Shut(']');
            o.Key("f").Open('[');
            foreach (var f in fighters)
            {
                o.Open('[').N(f.id).N(f.x).N(f.y).N(f.z).N(Hides(f) ? f.veer : f.yaw).N(f.pitch).N(Mathf.CeilToInt(f.hp)).N(Mathf.CeilToInt(f.armor));
                o.N(Bits(f.alive, f.ground, f.safe > 0, f.reload > 0, f.hand.gold, false, f.rush > 0, f.slow > 0, f.marked > 0, f.slide > 0, f.Sprint > 0.5f, f.blind > 0.5f, f.Guarded, f.dash > 0, f.crouch > 0.5f, f.vault > 0, f.lift && f.alive, f.Uses("cloak")));
                o.N(f.hand.w.num).N(f.kills).N(f.deaths).N(f.assists).N(Mathf.CeilToInt(f.hand.ammo * 10f / Mathf.Max(1, f.hand.Mag))).N(f.kind.num);
                // From here on only this game reads it
                o.N(f.car?.id ?? 0).N(f.seat).N(Bits(f.chute, f.hover, f.burn > 0, f.act > 0, f.kind.other != null && f.kind != rules.classes[f.kind.num], f.gone, f.arming, (f.nade & 1) != 0, (f.nade & 2) != 0)).N(f.points);
                if (f.lure > 0) o.N(f.lure);
                o.Shut(']');
            }
            o.Shut(']').Key("j").Open('[');
            foreach (var q in shells)
            {
                o.Open('[').N(q.id).N(q.at).N(q.kind).N(Bits(q.contact, q.drops, q.seek > 0 && !q.sticks, q.sticks)).N(q.by).N(q.w);
                if (q.takes > 0) o.N(q.takes).N(q.k, 3).N(q.to);
                o.Shut(']');
            }
            o.Shut(']').Key("z").Open('[');
            foreach (var z in zones) o.Open('[').N(z.id).N((int)z.kind).N(z.at).N(z.r).N(z.t).N(z.by).Shut(']');
            o.Shut(']').Key("c").Open('[');
            foreach (var c in crates) o.Open('[').N(c.id).N(c.x).N(c.z).N(c.y).Shut(']');
            o.Shut(']').Key("bx").Open('[');
            foreach (float t in boxes) o.N(t > 0 ? 0 : 1);
            o.Shut(']').Key("p").Open('[');
            foreach (var q in flags) o.Open('[').N(q.owner).N(q.lean).N(q.n[0]).N(q.n[1]).Shut(']');
            o.Shut(']').Key("rv").Open('[').N(reveal[0]).N(reveal[1]).Shut(']').Key("bk").Open('"');
            for (int k = 0; k < valley.plain; k += 4) o.s.Append(Missing(k, valley.plain));
            o.s.Append('"');
            if (Bombs) o.Key("bm").Open('[').N(attack).N(sites[0]).N(sites[1]).N((int)stage).N(carrier).N(bomb).N(worker).N(toil).Shut(']');
            if (Raids) o.Key("bo").Open('[').N(wave).N(rest).N(foes).N(lives).N(boss).N(camp).Shut(']');
            // Holes in the ground: the oldest that is left, the newest one, and the others in turn
            if (valley.holes.Count > 0)
            {
                o.Key("dg").Open('[').N(valley.holes[0].id);
                for (int k = 0; k < 2; k++) { var q = valley.holes[k == 0 ? valley.holes.Count - 1 : ++hole % valley.holes.Count]; o.N(q.id).N(q.x, 3).N(q.z, 3).N(q.r, 3); }
                o.Shut(']');
            }
            // Pieces of houses go round in small parts, for whoever came later or missed something
            if (valley.props.Count > valley.plain)
            {
                if (piece < valley.plain || piece >= valley.props.Count) piece = valley.plain;
                o.Key("w").Open('[').N(piece).Open('"');
                for (int k = piece; k < Mathf.Min(piece + 64, valley.props.Count); k += 4) o.s.Append(Missing(k, valley.props.Count));
                o.s.Append("\"]");
                piece += 64;
            }
            o.Key("tu").Open('[');
            foreach (var s in sentries) o.Open('[').N(s.id).N(s.by).N(s.at).N(s.yaw).N(Mathf.CeilToInt(s.hp)).Shut(']');
            o.Shut(']').Key("v").Open('[');
            foreach (var c in cars)
            {
                o.Open('[').N(c.id).N(c.kind).N(c.side).N(c.at).N(c.yaw, 3).N(c.v).N(c.turn).N(c.hp, 0).N(c.own).N(Bits(c.brakes, c.locked > 0, c.hunted > 0)).N(c.decoy).N(c.left).N(c.fly);
                for (int k = 0; k < c.riders.Length; k++)
                {
                    o.N(c.riders[k]);
                    if (c.arms[k] != null) o.N(c.arms[k].w.num).N(c.arms[k].ammo);
                    if (c.arms[k] != null || c.make.id == "battery") o.N(c.aim[k], 3).N(c.tilt[k], 3);
                }
                o.Shut(']');
            }
            o.Shut(']').Key("d").Open('[');
            foreach (var d in drones) o.Open('[').N(d.id).N(d.by).N(d.at).N(d.yaw).N(d.pitch).N(d.hp, 0).N(d.bombs).N(d.t, 1).N(d.load, 1).N(d.v).N(d.away, 1).N(d.ground ? 1 : 0).Shut(']');
            o.Shut(']').Key("rk").Open('[');
            foreach (float t in racks) o.N(t, 0);
            o.Shut(']').Shut('}');
        }

        /// What only one player may know, exact enough to go on from.
        public void Self(Note o, int i)
        {
            var f = fighters[i];
            o.Open('{').Key("ack").N(seats[i].ack);
            void N(string k, float v, int places = 3) => o.Key(k).N(v, places);
            N("x", f.x, 4); N("y", f.y, 4); N("z", f.z, 4); N("vx", f.vx); N("vy", f.vy); N("vz", f.vz);
            o.Key("ground").B(f.ground).Key("jumps").N(f.jumps).Key("held").B(f.held).Key("fl").B(f.floats);
            N("slide", f.slide); N("run", f.run); N("crouch", f.crouch); N("vault", f.vault); N("speed", SpeedOf(f), 4);
            o.Key("frozen").B(Frozen(f) || !f.alive);
            N("reload", f.reload, 2); N("blind", f.blind, 2);
            o.Key("nades").Open('['); foreach (int n in f.nades) o.N(n); o.Shut(']');
            o.Key("ch").N(f.charges);
            o.Key("pts").N(f.points).Key("cls").N(f.kind.num).Key("arm").N(f.arm).Key("next").N(f.nextKind.num).Key("narm").N(f.nextArm).Key("base").N(f.baseKind.num);
            o.Key("two").N(Bits(f.kind != rules.classes[f.kind.num], f.nextKind != rules.classes[f.nextKind.num]));
            N("auto", f.alive ? 0 : Mathf.Max(0, Auto - f.down), 2);
            o.Key("ready").B(f.ready);
            N("cool", f.cool); N("act", f.act, 2); N("dash", f.dash, 4); N("burn", f.burn, 2);
            o.Key("slot").N(f.slot).Key("slots").Open('[');
            foreach (var p in f.packs) o.Open('[').N(p.w.num).N(p.w.kind == Way.Melee ? -1 : p.ammo).N(p.spare).Shut(']');
            o.Shut(']').Key("lock").Open('[').N(f.locks).N(f.lockT).Shut(']');
            if (f.chute) o.Key("below").Open('[').N(f.below.x, 3).N(f.below.y, 3).Shut(']');
            if (f.car is Car c)
            {
                o.Key("car").Open('{').Key("id").N(c.id).Key("at").Open('[').N(c.at, 4).N(c.yaw, 4).N(c.v, 4).N(c.turn, 4).N(c.fly, 4).Shut(']');
                o.Key("aim").Open('[').N(c.aim[f.seat], 4).N(c.tilt[f.seat], 4).Shut(']');
                void Gun(string k, Arm p) { if (p != null) o.Key(k).Open('[').N(p.w.num).N(p.ammo).N(p.spare).Shut(']'); }
                Gun("gun", c.arms[f.seat]);
                if (f.seat == 0) Gun("more", c.more);
                if (c.make.id == "battery") o.Key("bird").N(c.bird);
                o.Shut('}');
            }
            if (f.flies is Drone d) o.Key("bird").Open('[').N(d.at, 4).N(d.v, 4).N(d.yaw, 4).N(d.next).Shut(']');
            if (cars.Count > 0)
            {
                // Enemies that the team has found: who, where, and how long ago
                o.Key("seen").Open('[');
                for (int n = (1 - f.squad) * Squad; n < (2 - f.squad) * Squad; n++) if (time - seenT[n] < Known && seenT[n] > 0) o.Open('[').N(n).N(seenAt[n], 1).N(time - seenT[n], 1).Shut(']');
                o.Shut(']');
            }
            o.Shut('}');
        }

        /// What happened during the step. Numbers at the end that are zero are left out.
        public void Told(Note o)
        {
            o.Open('[');
            var all = new float[17];
            foreach (var e in events)
            {
                // Cover that comes back is in the list of props already
                if (e.what is What.Mend or What.Swap) continue;
                int n = 0;
                void V(Vector3 v) { all[n++] = v.x; all[n++] = v.y; all[n++] = v.z; }
                all[n++] = (int)e.what; all[n++] = e.by; all[n++] = e.to; all[n++] = e.n; all[n++] = e.w; all[n++] = Bits(e.head, e.lucky, e.guard, e.late); all[n++] = e.d; all[n++] = e.soak;
                V(e.a); V(e.b); V(e.normal);
                while (n > 1 && all[n - 1] == 0 && e.who == null) n--;
                o.Open('[');
                for (int k = 0; k < n; k++) o.N(all[k]);
                if (e.who != null) foreach (int w in e.who) o.N(w);
                o.Shut(']');
            }
            o.Shut(']');
        }

        /// The few things that count for a player's record: knockouts, points taken, and the end.
        public void Counted(StringBuilder s)
        {
            foreach (var e in events)
                if (e.what == What.Ko) s.Append("ko,").Append(e.by).Append(',').Append(e.to).Append(';');
                else if (e.what == What.Take) s.Append("take,").Append(string.Join(',', e.who)).Append(';');
                else if (e.what == What.Done) s.Append("done,").Append(e.by).Append(';');
        }
    }
}
