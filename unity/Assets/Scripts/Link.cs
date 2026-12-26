using System;
using System.Collections.Generic;
using UnityEngine;
using static Gunfire.Pack;

namespace Gunfire
{
    using Note = Dictionary<string, object>;

    /// A match that runs on the server. It looks like any other match from outside, but only guesses the player's own movement and shots
    /// at once. Everybody else is shown a moment late, between two updates, so that they walk evenly.
    public class Link : Match
    {
        /// What the server says about somebody in one number.
        [Flags] protected enum Is { Alive = 1, Ground = 2, Safe = 4, Loads = 8, Gold = 16, Rush = 64, Slow = 128, Marked = 256, Slides = 512, Sprints = 1024, Blind = 2048, Guards = 4096, Dashes = 8192, Crouches = 16384, Vaults = 32768, Lifts = 65536, Cloaks = 131072 }

        /// Seconds that everybody keeps walking when an update is late.
        const float Ahead = 0.1f;

        protected class Wish { public int seq; public float mx, mz, yaw, pitch, ay, ap; public Keys keys; public bool shot; }

        protected readonly Net net;
        public int you;
        /// Somebody took a seat, left it or changed clothes.
        public bool recast = true;
        readonly List<Note> snaps = new();
        protected Note now;
        /// The time that is shown right now, and when the player chose a class.
        protected double clock, chose = -9;
        double offset = double.NegativeInfinity;
        double late = 0.02;
        int seq;
        protected readonly List<Wish> sent = new();
        string broken = "";
        Dictionary<int, Vector3> flew = new(), flies = new();

        public Link(Valley v, Rules r, Net n) : base(v, r)
        {
            net = n;
            hunt = n.go != null && n.go.TryGetValue("hunt", out var seek) && seek is true;
            mode = n.go != null && n.go.TryGetValue("mode", out var play) ? (Mode)I(play) : hunt ? Mode.Hunt : Mode.Battle;
            for (int i = 0; i < Squad * 2; i++)
            {
                var c = r.classes[0];
                var f = new Fighter { id = i, squad = i < Squad ? 0 : 1, kind = c, nextKind = c, baseKind = c };
                f.hand = ArmOf(c.arms[0]);
                f.packs.Add(f.hand);
                fighters.Add(f);
            }
            Seats();
            Ready();
            // What happened while the map was loading is over
            foreach (var q in net.fresh) q.s["ev"] = new List<object>();
            Read();
            if (now == null) return;
            clock = (double)now["t"];
            Others();
            fighters[you].yaw = F(Row(now, you)[4]);
            foreach (var f in fighters) f.was = f.Place;
        }

        /// Whatever has to be there before the first update is read.
        protected virtual void Ready() { }

        protected static List<object> Row(Note s, int i) => L(L(s["f"])[i]);

        /// Who sits where. The server says it again whenever that changes.
        public void Seats()
        {
            if (net.go == null) return;
            you = I(net.go["you"]);
            var names = L(net.go["names"]);
            for (int i = 0; i < fighters.Count; i++) { fighters[i].name = (string)names[i]; fighters[i].human = i == you; }
            recast = true;
        }

        public int[] Wears(int i) => net.go != null && net.go.TryGetValue("gear", out var g) && g != null ? L(L(g)[i]).ConvertAll(q => q == null ? 0 : I(q)).ToArray() : new int[0];

        public override void Choose(Fighter f, int n, int a, bool other = false)
        {
            var c = rules.classes[n];
            if (c.price > f.points) return;
            f.nextKind = c;
            f.nextArm = Mathf.Clamp(a, 0, c.arms.Length - 1);
            chose = Net.Now;
            net.Say("class", ("i", n), ("arm", f.nextArm));
        }

        public override void Deploy(Fighter f, int at)
        {
            base.Deploy(f, at);
            net.Say("deploy", ("at", at));
        }

        public override void Step()
        {
            events.Clear();
            tick++;
            foreach (var f in fighters) { f.was = f.Place; f.wasYaw = f.yaw; f.wasPitch = f.pitch; }
            Read();
            if (now == null) return;
            // The clock runs evenly and is only nudged towards the server's
            double seen = clock, want = Net.Now + offset - Tick - Math.Clamp(late * 1.3 + 0.01, 0.02, 0.16);
            clock += Tick;
            clock = Math.Abs(want - clock) > 0.25 ? want : clock + (want - clock) * (1 - Math.Exp(-2.5 * Tick));
            Others();
            Own(seen);
        }

        // --- Updates from the server ---

        void Read()
        {
            if (net.fresh.Count == 0) return;
            foreach (var (at, s) in net.fresh)
            {
                double o = (double)s["t"] - at;
                offset = o > offset ? o : offset + (o - offset) * 0.03;
                // How late updates tend to be. Rises fast after a bad moment and falls slowly
                double slip = Math.Min(0.25, offset - o);
                late += (slip - late) * (slip > late ? 0.2 : 0.012);
                snaps.Add(s);
                if (snaps.Count > 30) snaps.RemoveAt(0);
                now = s;
                Props((string)s["bk"]);
                if (s.TryGetValue("w", out var pieces)) Pieces(L(pieces));
                Dug(s.TryGetValue("dg", out var pits) ? L(pits) : null);
                foreach (var e in L(s["ev"])) Heard(e);
            }
            net.fresh.Clear();
            World(now);
            Me(now);
        }

        protected static Vector3 At(List<object> q, int k) => new(F(q[k]), F(q[k + 1]), F(q[k + 2]));

        /// Everything that is not a fighter.
        protected virtual void World(Note s)
        {
            time = F(s["t"]);
            phase = (string)s["ph"] switch { "ready" => Phase.Ready, "live" => Phase.Live, _ => Phase.Done };
            left = F(s["pt"]);
            var both = L(s["sc"]);
            var see = L(s["rv"]);
            for (int k = 0; k < 2; k++) { score[k] = I(both[k]); reveal[k] = F(see[k]); }
            if (phase == Phase.Done && winner < 0) winner = score[0] > score[1] ? 0 : 1;
            var list = L(s["p"]);
            for (int k = 0; k < flags.Count; k++)
            {
                var p = L(list[k]);
                flags[k].owner = I(p[0]);
                flags[k].lean = F(p[1]);
                flags[k].n[0] = I(p[2]);
                flags[k].n[1] = I(p[3]);
            }
            list = L(s["bx"]);
            for (int k = 0; k < boxes.Length; k++) boxes[k] = list[k] is true || list[k] is double d && d != 0 ? 0 : 1;
            zones.Clear();
            clouds.Clear();
            foreach (var o in L(s["z"]))
            {
                var q = L(o);
                var z = new Zone { id = I(q[0]), kind = (Stuff)I(q[1]), at = At(q, 2), r = F(q[5]), t = F(q[6]), by = I(q[7]) };
                zones.Add(z);
                if (z.kind == Stuff.Flour && z.t > 0.8f) clouds.Add(new Vector4(z.at.x, z.at.y, z.at.z, z.r));
            }
            crates.Clear();
            foreach (var o in L(s["c"])) { var q = L(o); crates.Add(new Crate { id = I(q[0]), x = F(q[1]), z = F(q[2]), y = F(q[3]) }); }
            sentries.Clear();
            foreach (var o in L(s["tu"])) { var q = L(o); sentries.Add(new Sentry { id = I(q[0]), by = I(q[1]), at = At(q, 2), yaw = F(q[5]), hp = F(q[6]) }); }
        }

        static bool Standing(string mask, int n) => n >> 2 >= mask.Length || (Convert.ToInt32(mask[n >> 2].ToString(), 16) >> (n & 3) & 1) == 0;

        /// Holes in the ground: number of the oldest one that is left, then some of them with their place and size.
        void Dug(List<object> q)
        {
            if (q == null) { valley.Fill(int.MaxValue); return; }
            int first = I(q[0]);
            valley.Fill(first);
            for (int k = 1; k + 3 < q.Count; k += 4) if (I(q[k]) >= first && !valley.holes.Exists(o => o.id == I(q[k]))) valley.Dig(I(q[k]), F(q[k + 1]), F(q[k + 2]), F(q[k + 3]));
        }

        /// A part of the houses that people can go into, 64 pieces at a time: where it begins, and which of them are gone.
        void Pieces(List<object> q)
        {
            int from = I(q[0]);
            var mask = (string)q[1];
            for (int n = from; n < Mathf.Min(from + mask.Length * 4, valley.props.Count); n++)
            {
                bool up = Standing(mask, n - from);
                if (valley.props[n].whole <= 0 || up == valley.Stands(n)) continue;
                valley.Break(n, !up);
                Say(up ? What.Mend : What.Gone, 0, 0, n);
            }
        }

        /// Cover that broke or came back. Falling apart has an event of its own, which is missing for whoever joins later.
        void Props(string mask)
        {
            if (mask == broken) return;
            for (int n = 0; n < valley.plain; n++)
            {
                bool up = Standing(mask, n);
                if (up == Standing(broken, n)) continue;
                valley.Break(n, !up);
                Say(up ? What.Mend : What.Gone, 0, 0, n);
            }
            broken = mask;
        }

        protected Arm ArmOf(int w, Arm old = null) => old != null && old.w.num == w ? old : new Arm { w = rules.guns[w] };

        protected static void Marks(Fighter f, Is bits)
        {
            f.safe = (bits & Is.Safe) != 0 ? 1 : 0;
            f.rush = (bits & Is.Rush) != 0 ? 1 : 0;
            f.slow = (bits & Is.Slow) != 0 ? 1 : 0;
            f.marked = (bits & Is.Marked) != 0 ? 1 : 0;
        }

        /// What the server knows about the player: takes it over, then repeats the steps that it has not seen yet.
        protected virtual void Me(Note s)
        {
            var f = fighters[you];
            var m = D(s["me"]);
            var row = Row(s, you);
            float N(string k) => F(m[k]);
            var bits = (Is)I(row[8]);
            f.alive = (bits & Is.Alive) != 0;
            f.hp = F(row[6]);
            f.armor = F(row[7]);
            f.kills = I(row[10]);
            f.deaths = I(row[11]);
            f.assists = I(row[12]);
            Marks(f, bits);
            int two = m.TryGetValue("two", out var picks) ? I(picks) : 0;
            f.kind = KindOf(I(m["cls"]), (two & 1) != 0);
            f.arm = I(m["arm"]);
            f.points = I(m["pts"]);
            if (Net.Now - chose > 0.6) { f.nextKind = KindOf(I(m["next"]), (two & 2) != 0); f.nextArm = I(m["narm"]); }
            var nades = L(m["nades"]);
            for (int k = 0; k < 4; k++) f.nades[k] = I(nades[k]);
            f.blind = N("blind");
            f.act = N("act");
            f.down = f.alive ? 0 : Auto - N("auto");
            f.ready = (bool)m["ready"];
            f.reload = N("reload");
            var slots = L(m["slots"]);
            while (f.packs.Count > slots.Count) f.packs.RemoveAt(f.packs.Count - 1);
            for (int k = 0; k < slots.Count; k++)
            {
                var q = L(slots[k]);
                var a = ArmOf(I(q[0]), k < f.packs.Count ? f.packs[k] : null);
                a.ammo = a.w.kind == Way.Melee ? Mathf.Max(1, I(q[1])) : I(q[1]);
                a.spare = I(q[2]);
                a.gold = k == 0 && (bits & Is.Gold) != 0;
                if (k < f.packs.Count) f.packs[k] = a;
                else f.packs.Add(a);
            }
            int slot = I(m["slot"]);
            if (f.slot != slot) { f.fire = Mathf.Max(0.1f, f.packs[slot].w.draw - 0.1f); f.heat = 0; }
            f.slot = slot;
            f.hand = f.packs[slot];

            (f.x, f.y, f.z, f.vx, f.vy, f.vz) = (N("x"), N("y"), N("z"), N("vx"), N("vy"), N("vz"));
            f.ground = (bool)m["ground"];
            f.jumps = I(m["jumps"]);
            f.held = (bool)m["held"];
            (f.slide, f.run, f.crouch, f.vault, f.cool, f.dash) = (N("slide"), N("run"), N("crouch"), N("vault"), N("cool"), N("dash"));
            Mine(f, m, row);
            int ack = I(m["ack"]);
            sent.RemoveAll(c => c.seq <= ack);
            if (!f.alive) sent.Clear();
            var wish = (f.mx, f.mz, f.yaw, f.pitch, f.keys, f.aimYaw, f.aimPitch);
            foreach (var c in sent)
            {
                Repeat(f, c);
                if (c.shot && f.hand.w.kind != Way.Melee) f.hand.ammo = Mathf.Max(0, f.hand.ammo - 1);
            }
            (f.mx, f.mz, f.yaw, f.pitch, f.keys, f.aimYaw, f.aimPitch) = wish;
        }

        /// The class with a number, or its other form with another skill.
        protected Kind KindOf(int n, bool other) => other ? rules.classes[n].other ?? rules.classes[n] : rules.classes[n];

        /// More about the player that only some servers know.
        protected virtual void Mine(Fighter f, Note m, List<object> row) { }

        /// One step that the server will answer later.
        protected virtual void Repeat(Fighter f, Wish c) => Walk(f, c);

        protected void Walk(Fighter f, Wish c)
        {
            (f.mx, f.mz, f.yaw, f.pitch, f.keys) = (c.mx, c.mz, c.yaw, c.pitch, c.keys);
            var m = D(now["me"]);
            f.Move(valley, F(m["speed"]), (bool)m["frozen"], Tick);
        }

        /// Everybody else and everything that flies, at the time that is shown.
        void Others()
        {
            var a = snaps[^1];
            var b = a;
            for (int i = snaps.Count - 1; i > 0; i--)
                if ((double)snaps[i - 1]["t"] <= clock) { a = snaps[i - 1]; b = snaps[i]; break; }
            float gap = (float)((double)b["t"] - (double)a["t"]), raw = gap > 0 ? Mathf.Max(0, (float)(clock - (double)a["t"]) / gap) : 1, k = Mathf.Min(1, raw), on = gap > 0 ? Mathf.Min(raw, 1 + Ahead / gap) : 1;
            Rest(a, b, k);
            for (int i = 0; i < fighters.Count; i++) if (i != you) Other(fighters[i], Row(a, i), Row(b, i), k, on, gap);
            shells.Clear();
            foreach (var o in L(b["j"]))
            {
                var q = L(o);
                var s = new Shell { id = I(q[0]), kind = I(q[4]), at = At(q, 1), w = -1 };
                foreach (var r in L(a["j"]))
                {
                    if (I(L(r)[0]) != s.id) continue;
                    var from = At(L(r), 1);
                    if (gap > 0) s.v = (s.at - from) / gap;
                    s.at = Vector3.Lerp(from, s.at, k);
                }
                Flying(s, q);
                s.was = flew.TryGetValue(s.id, out var before) ? before : s.at;
                flies[s.id] = s.at;
                shells.Add(s);
            }
            (flew, flies) = (flies, flew);
            flies.Clear();
        }

        /// Everything else that moves, between two updates.
        protected virtual void Rest(Note a, Note b, float k) { }

        protected virtual void Flying(Shell s, List<object> q) { }

        /// Whether the server says itself when somebody jumps or slides.
        protected virtual bool Exact => false;

        protected virtual void Other(Fighter f, List<object> p, List<object> q, float k, float on, float gap)
        {
            var bits = (Is)I(q[8]);
            bool Has(Is what) => (bits & what) != 0;
            bool alive = Has(Is.Alive), ground = Has(Is.Ground);
            Vector3 a = At(p, 1), b = At(q, 1);
            var far = new Vector2(b.x - a.x, b.z - a.z);
            bool even = far.magnitude < 2;
            float go = alive && even ? on : k;
            f.x = a.x + far.x * go;
            f.y = a.y + (b.y - a.y) * k;
            f.z = a.z + far.y * go;
            f.yaw = Num.Between(F(p[4]), F(q[4]), k);
            f.pitch = Mathf.Lerp(F(p[5]), F(q[5]), k);
            f.vx = gap > 0 && even ? far.x / gap : 0;
            f.vz = gap > 0 && even ? far.y / gap : 0;
            f.hp = F(q[6]);
            f.armor = F(q[7]);
            if (!Exact && f.alive && alive && f.ground && !ground && b.y > a.y) Say(What.Jump, f.id);
            f.ground = ground;
            f.alive = alive;
            Marks(f, bits);
            f.blind = Has(Is.Blind) ? 1 : 0;
            f.lift = Has(Is.Lifts);
            f.dash = Has(Is.Dashes) ? 0.1f : 0;
            f.run = Has(Is.Sprints) ? 0.85f : 0;
            f.crouch = Mathf.MoveTowards(f.crouch, Has(Is.Crouches) ? 1 : 0, Tick / 0.16f);
            if (!Exact && Has(Is.Slides) && f.slide <= 0) Say(What.Slide, f.id);
            f.slide = Has(Is.Slides) ? 0.3f : 0;
            f.vault = !Has(Is.Vaults) ? 0 : f.vault > 0 ? Mathf.Max(0.02f, f.vault - Tick) : Fighter.Vault;
            f.kind = rules.classes[I(q[14])];
            f.hand = ArmOf(I(q[9]), f.hand);
            f.hand.gold = Has(Is.Gold);
            f.hand.ammo = Mathf.CeilToInt(F(q[13]) * f.hand.Mag / 10);
            f.reload = !Has(Is.Loads) ? 0 : f.reload > 0 ? Mathf.Max(0.02f, f.reload - Tick) : f.hand.w.reload * f.kind.load;
            f.act = Has(Is.Guards | Is.Cloaks) ? 1 : 0;
            f.kills = I(q[10]);
            f.deaths = I(q[11]);
            f.assists = I(q[12]);
        }

        /// Events come as they are. Some have been shown already, when the player pressed the button.
        protected virtual void Heard(object said)
        {
            var e = D(said);
            int N(string k, int or = 0) => e.TryGetValue(k, out var v) && v is double d ? (int)d : or;
            bool B(string k) => e.TryGetValue(k, out var v) && v is true;
            int[] Who(string k) => e.TryGetValue(k, out var v) && v is List<object> l ? l.ConvertAll(I).ToArray() : null;
            Vector3 Spot() => new(F(e["x"]), F(e["y"]), F(e["z"]));
            var what = (string)e["e"];
            int i = N("i", -1);
            bool mine = i == you;
            switch (what)
            {
                case "shot":
                    // The own shot was already seen and heard: only the bullets are new
                    events.Add(new Happening { what = What.Shot, by = i, w = N("w"), late = mine });
                    var p = L(e["p"]);
                    for (int n = 0; n + 5 < p.Count; n += 6)
                    {
                        Vector3 from = At(p, n), to = At(p, n + 3), d = (to - from).normalized;
                        var side = d != Vector3.zero && valley.Raycast(to - d * 0.1f, d, 0.2f) ? valley.hitN : Vector3.zero;
                        events.Add(new Happening { what = What.Line, by = i, w = N("w"), a = from, b = to, normal = side });
                    }
                    break;
                case "honk": if (!mine) events.Add(new Happening { what = What.Honk, by = i, w = N("w"), a = fighters[i].EyeAt, b = Dir(F(e["yaw"]), F(e["pitch"])) }); break;
                case "bonk": if (!mine) Say(What.Bonk, i); break;
                // The shells of launchers say it too, but those are heard as shots
                case "throw": if (!mine && e.ContainsKey("k")) Say(What.Toss, i, 0, N("k")); break;
                case "skill": if (!mine || !rules.skills[N("k")].dash) events.Add(new Happening { what = What.Skill, by = i, n = N("k"), who = Who("hit") }); break;
                case "hit": events.Add(new Happening { what = What.Hit, by = N("by"), to = N("to"), w = N("w"), d = F(e["d"]), soak = F(e["a"]), guard = B("g"), lucky = B("l"), head = B("h"), a = Spot() }); break;
                case "ko": events.Add(new Happening { what = What.Ko, by = N("by"), to = N("to"), w = N("w"), lucky = B("l"), head = B("h") }); break;
                case "boom": events.Add(new Happening { what = What.Boom, a = Spot(), d = F(e["r"]) }); break;
                case "pop": events.Add(new Happening { what = What.Pop, a = Spot(), n = N("k") }); break;
                case "clank": events.Add(new Happening { what = What.Clank, by = N("by"), to = i, d = F(e["d"]), a = Spot() }); break;
                case "scrap": events.Add(new Happening { what = What.Scrap, by = N("by"), to = N("of"), a = Spot() }); break;
                case "sentry": var q = L(e["p"]); events.Add(new Happening { what = What.Sentry, by = i, a = At(q, 0), b = At(q, 3) }); break;
                case "crate":
                    float x = F(e["x"]), z = F(e["z"]);
                    if (Enum.TryParse<Loot>((string)e["loot"], true, out var loot)) events.Add(new Happening { what = What.Crate, by = i, n = (int)loot, a = new Vector3(x, valley.FloorAt(x, z), z) });
                    break;
                case "take" or "free": events.Add(new Happening { what = what == "take" ? What.Take : What.Free, by = N("squad"), n = N("k"), who = Who("who") }); break;
                case "points":
                    if (!mine) fighters[i].points += N("n");
                    Say(What.Points, i, 0, N("n"));
                    break;
                case "spawn":
                    if (mine) { sent.Clear(); fighters[you].yaw = F(Row(now, you)[4]); }
                    Say(What.Spawn, i, 0, N("at", -1));
                    break;
                case "done":
                    winner = N("squad");
                    events.Add(new Happening { what = What.Done, by = winner, late = (string)e["reason"] == "Time ran out" });
                    break;
                case "break": if (valley.props[N("n")].block) valley.Break(N("n"), true); Say(What.Break, 0, 0, N("n")); break;
                case "dazzled": Say(What.Dazzled, N("by"), N("to")); break;
                case "assist": Say(What.Assist, i, N("to")); break;
                case "chain": Say(What.Chain, i, 0, N("n")); break;
                case "ammo": Say(What.Ammo, i); break;
                case "reload": Say(What.Reload, i); break;
                case "live": Say(What.Live); break;
            }
        }

        // --- The player ---

        static float Cut(float v, float step) => Mathf.Round(v / step) * step;

        /// One step at once. False when the hands have nothing to fire with.
        protected virtual bool Go(Fighter f, Wish c) { Repeat(f, c); return true; }

        /// Whether the server knows about grenades that are held back.
        protected virtual bool Arms => false;

        void Own(double seen)
        {
            var f = fighters[you];
            f.nade = (int)f.keys >> Fighter.NadeBits & 3;
            f.arming = f.alive && phase == Phase.Live && f.Has(Keys.Hold) && f.car == null && f.flies == null && f.vault <= 0 && !f.chute && f.nades[f.nade] > 0 && f.toss <= 0;
            // The classic server does not know this wish
            if (!Arms) f.keys &= ~Keys.Hold;
            var c = new Wish { seq = ++seq, mx = Cut(f.mx, 0.01f), mz = Cut(f.mz, 0.01f), yaw = Cut(f.yaw, 0.0001f), pitch = Cut(f.pitch, 0.0001f), ay = Cut(f.aimYaw, 0.0001f), ap = Cut(f.aimPitch, 0.0001f), keys = f.keys };
            net.Say("cmd", ("c", new[] { new Note { ["seq"] = c.seq, ["mx"] = c.mx, ["mz"] = c.mz, ["yaw"] = c.yaw, ["pitch"] = c.pitch, ["ay"] = c.ay, ["ap"] = c.ap, ["b"] = (int)c.keys, ["rt"] = seen } }));
            if (!f.alive) return;
            bool busy = f.vault > 0, up = f.ground;
            float dash = f.dash, slide = f.slide;
            bool hands = Go(f, c);
            sent.Add(c);
            if (sent.Count > 60) sent.RemoveAt(0);
            if (f.dash > dash) Say(What.Skill, you, 0, f.kind.skill.num);
            if (f.slide > 0 && slide <= 0) Say(What.Slide, you);
            if (up && !f.ground && (f.vy > 2 || f.vault > 0) && !f.lift && !f.chute) Say(What.Jump, you);
            f.fire = Mathf.Max(0, f.fire - Tick);
            f.toss = Mathf.Max(0, f.toss - Tick);
            if (Hides(f)) Veer(f);
            if (phase != Phase.Live || busy || !hands || Hides(f) || Hiding) return;
            var p = f.hand;
            var g = p.w;
            bool fire = f.Has(Keys.Fire) && !f.Busy;
            if (fire && f.fire <= 0 && f.reload <= 0 && p.ammo > 0)
            {
                // Own shots are seen and heard at once. The server decides what they hit
                f.fire = 1 / (g.rate * (g.ramp ? 0.7f + f.heat * 1.3f : 1));
                c.shot = true;
                if (g.kind != Way.Melee) p.ammo--;
                events.Add(new Happening { what = g.kind == Way.Melee ? What.Bonk : g.kind == Way.Honk ? What.Honk : What.Shot, by = you, w = g.num, a = f.EyeAt, b = Dir(f.aimYaw, f.aimPitch) });
            }
            f.heat = Mathf.Clamp01(f.heat + (fire && p.ammo > 0 && f.reload <= 0 ? Tick / 1.6f : -Tick * 1.5f));
            int kind = (int)f.keys >> Fighter.NadeBits & 3;
            if (f.car != null || !f.Has(Keys.Toss) || f.nades[kind] <= 0 || f.toss > 0) return;
            f.toss = 0.8f;
            Say(What.Toss, you, 0, kind);
        }
    }
}
