using UnityEngine;
using static Gunfire.Flat;
using static Gunfire.Words;

namespace Gunfire
{
    /// What the player sees and hears in a vehicle, and of vehicles.
    public partial class Game
    {
        Garage garage;
        /// Seconds since the player last turned the view, the turn of the hull that the view has followed, and how far the camera is behind.
        float calm, hullYaw, chase = 8, warnT, toneT;
        /// Where the barrel points, on the screen it is a small ring.
        public Vector3 barrel;

        /// Seconds until rockets of the artillery come down here.
        public float incoming = 99;

        public Car Drives => focus.alive ? focus.car : null;
        /// Whether the player looks through the sight of a gun.
        bool Sight(Car c) => c.arms[focus.seat] != null && (Zoomed || Prefs.first);

        /// What the button for vehicles does here: 0 nothing, 1 get in, 2 get out, 3 take a launcher, 4 the bomb of the round, 5 stick a bomb on.
        public int CanUse(out Car car)
        {
            car = null;
            if (fight.AtBomb(me) > 0) return 4;
            if (!me.alive || fight.phase != Phase.Live || me.flies != null) return 0;
            if (me.car != null) return 2;
            car = fight.CarNear(me);
            return car != null ? 1 : fight.RackNear(me) >= 0 ? 3 : fight.CanStick(me, out _, out _) ? 5 : 0;
        }

        /// The picture from behind a vehicle, or through a sight.
        void Ride(Car c, float k, float dt)
        {
            eyes = false;
            onFoe = near = -1;
            rush = 0;
            shake = Mathf.Max(0, shake - dt * 2.4f);
            bool mine = focus == me && me.human, sight = Sight(c), gun = c.arms[focus.seat] != null;
            float hull = Num.Between(c.wasYaw, c.yaw, k), turned = Num.Turn(hullYaw, hull);
            hullYaw = hull;
            if (!mine)
            {
                float e = Num.Ease(5, dt), to = gun ? focus.yaw : c.yaw;
                yaw = yawTo = softYaw = Num.Between(softYaw, to, e);
                pitch = pitchTo = softPitch = Mathf.Lerp(softPitch, gun ? focus.pitch : -0.12f, e);
            }
            else if (!gun)
            {
                // Without a gun the view hangs on the vehicle, and comes back behind it when left alone
                yawTo += turned;
                softYaw += turned;
                calm += dt;
                if (calm > 1.1f && Mathf.Abs(c.v) > 2)
                {
                    float e = Num.Ease(2.2f, dt), off = Num.Turn(yawTo, hull) * e;
                    yawTo += off;
                    pitchTo += (-0.14f - pitchTo) * e;
                }
                yaw = softYaw + kick.x;
            }
            float zoom = mine && Zoomed ? me.hand.w.zoom : 1;
            camera.fieldOfView = Mathf.Lerp(camera.fieldOfView, 2 * Mathf.Rad2Deg * Mathf.Atan(Mathf.Tan((sight ? 62 : 68 + 8 * Mathf.Abs(c.v) / 19) * Mathf.Deg2Rad / 2) / zoom), Num.Ease(14, dt));
            var at = Vector3.Lerp(c.was, c.at, k);
            var d = Match.Dir(yaw, pitch);
            Vector3 place;
            if (sight)
            {
                var p = c.make.pivot[focus.seat];
                place = at + new Vector3(-Mathf.Sin(hull) * p.x, p.y + 0.42f, -Mathf.Cos(hull) * p.x) + d * 0.7f;
            }
            else
            {
                float far = c.make.along * 1.45f + (c.make.solo ? 5.2f : 3.4f), high = c.make.tall + (c.make.solo ? 2.4f : 0.75f);
                var from = at + new Vector3(0, high, 0);
                var back = -d;
                float free = valley.Raycast(from, back, far + 0.3f) ? Mathf.Max(1, valley.hitT - 0.3f) : far;
                chase = free < chase ? free : Mathf.Min(free, chase + dt * 7);
                place = from + back * chase;
                place.y = Mathf.Max(valley.FloorAt(place.x, place.z) + 0.4f, place.y);
            }
            float rattle = shake + (sight ? 0 : Mathf.Abs(c.v) * 0.0012f * (c.make.tracks ? 1.4f : 1));
            var turn = See(place, pitch + Rnd(-1, 1) * rattle * 0.02f, yaw + Rnd(-1, 1) * rattle * 0.02f);
            forward = turn * Vector3.back;
            effects.Watch(place, turn * Vector3.right, turn * Vector3.up);
            sounds.Watch(place, turn * Vector3.right);
            town.Look(place);
            wasLook = new Vector2(yaw, pitch);
            if (!mine || !gun)
            {
                if (mine) { me.aimYaw = yaw; me.aimPitch = 0; }
                return;
            }
            // The gun is aimed at whatever the middle of the picture shows
            var pivot = c.Pivot(me.seat);
            float reach = valley.Raycast(place, d, 150) ? valley.hitT : 150;
            foreach (var o in fight.cars) if (o != c && o.Alive && o.Hit(place, d) is >= 0 and var t && t < reach) reach = t;
            float least = Vector3.Dot(pivot - place, d) + 3;
            for (int n = (1 - me.squad) * Match.Squad; n < (2 - me.squad) * Match.Squad; n++)
            {
                var o = fight.fighters[n];
                if (!o.alive || o.Inside || o.Unseen(me.x, me.z)) continue;
                var to = Vector3.Lerp(o.was, o.Place, k) + new Vector3(0, 1 - o.Low * 0.6f, 0) - place;
                float m = Vector3.Dot(to, d);
                if (m > least && m < reach && (to - d * m).magnitude < 0.6f) { reach = m; onFoe = n; }
            }
            foeFar = reach;
            var aim = place + d * Mathf.Max(least, reach) - pivot;
            me.aimYaw = Mathf.Atan2(-aim.x, -aim.z);
            me.aimPitch = Mathf.Atan2(aim.y, Num.Long(aim.x, aim.z));
            if (me.hand.w.shell > 0) { float fly = aim.magnitude / me.hand.w.shell; me.aimPitch += 2 * fly * fly / Mathf.Max(1, aim.magnitude); }
            var line = Match.Dir(c.aim[me.seat], c.tilt[me.seat]);
            float end = valley.Raycast(pivot, line, 150) ? valley.hitT : 150;
            foreach (var o in fight.cars) if (o != c && o.Alive && o.Hit(pivot, line) is >= 0 and var t && t < end) end = t;
            barrel = pivot + line * end;
        }

        /// The picture of a map with vehicles: over a tank and a Hummer on their way out.
        void Column(out Vector3 eye, out Vector3 to)
        {
            var tank = fight.cars.Find(q => q.kind == 3) ?? fight.Place(3, 0);
            var bird = fight.cars.Find(q => q.make.flies) ?? fight.Place(4, 0);
            var other = fight.cars.Find(q => q.kind == 1);
            tank.hp = tank.make.hp;
            tank.at = tank.was = new Vector3(tank.home.x, tank.at.y, tank.home.y);
            var d = Match.Dir(tank.yaw, 0);
            var side = new Vector3(-d.z, 0, d.x);
            other.at = other.was = tank.at + d * 11 - side * 5.5f;
            other.yaw = other.wasYaw = tank.yaw + 0.25f;
            bird.at = bird.was = tank.at + d * 24 + side * 9 + new Vector3(0, 9, 0);
            bird.fly = d * 12;
            bird.yaw = bird.wasYaw = tank.yaw + 0.35f;
            bird.riders[0] = 0;
            eye = tank.at - d * 7.5f - side * 5 + new Vector3(0, 3.7f, 0);
            to = d * 20 + side * 3.4f - new Vector3(0, 3.6f, 0);
        }

        bool staged;
        /// For looking at the boss: `?mode=3&boss=look` puts the player in front of it once.
        void Face()
        {
            if (staged || fight.boss < 0 || fight.fighters[fight.boss].car is not Car c) return;
            staged = true;
            float yaw = c.yaw + Mathf.PI;
            for (int n = 0; n < 40; n++)
            {
                float a = c.yaw + n * 0.4f, far = 17 - n % 3 * 3;
                var at = c.at + Match.Dir(a, 0) * far;
                if (!valley.Free(at.x, at.z, 1) || !valley.CanSee(at + Vector3.up * 1.7f, c.Mid)) continue;
                (me.x, me.y, me.z) = (at.x, valley.FloorAt(at.x, at.z), at.z);
                yaw = a + Mathf.PI;
                break;
            }
            me.hp = 99999;
            me.safe = 999;
            me.was = me.Place;
            Face(yaw);
        }

        /// For looking at vehicles in a browser: `?car=3&seat=1` starts in one, and `?car=foe` puts an enemy tank in front of a launcher.
        void Staged()
        {
            if (staged || !me.alive || fight.phase != Phase.Live || fight.cars.Count == 0) return;
            staged = true;
            if (int.TryParse(Main.Word("car"), out int kind))
            {
                var c = Make.All[kind].bought ? fight.Place(kind, me.squad) : fight.cars.Find(q => q.kind == kind && (q.side == me.squad || q.side < 0) && fight.Crew(q) < 0);
                int.TryParse(Main.Word("seat"), out int seat);
                if (c != null) fight.Sit(me, c, Mathf.Min(seat, c.riders.Length - 1));
                return;
            }
            var tank = fight.Place(3, 1 - me.squad);
            var d = Match.Dir(me.yaw, 0);
            for (float far = Main.Word("car") == "wreck" ? 16 : 40; far > 12; far -= 2)
            {
                var at = me.Place + d * far;
                if (!valley.Free(at.x, at.z, 3)) continue;
                tank.at = tank.was = at;
                break;
            }
            if (Main.Word("car") == "wreck") { fight.Wound(tank, 9999, me, tank.at, rules.missile); return; }
            fight.Sit(fight.fighters[(1 - me.squad) * Match.Squad], tank, 0);
            fight.Lend(me);
        }

        /// What happened to vehicles.
        void Rolled(in Happening e, Fighter by, bool mine)
        {
            int id = e.to;
            var c = fight.cars.Find(q => q.id == id);
            switch (e.what)
            {
                case What.Board:
                    if (c == null) break;
                    if (!mine) { sounds.At("swap", c.at); break; }
                    bool gun = c.arms[e.n] != null;
                    sounds.Own("deploy", 0.6f);
                    hullYaw = c.yaw;
                    if (!gun || e.n == 0) { yawTo = softYaw = yaw = c.yaw; pitchTo = softPitch = pitch = -0.14f; }
                    controls.zoom = false;
                    chase = 4;
                    calm = 0;
                    hud.Toast(c.make.id == "battery" ? T("Stand still and open the strike map") : c.make.flies ? T("You fly") : T(e.n == 0 ? "You drive" : gun ? "You are at the gun" : "You ride along"));
                    break;
                case What.Leave:
                    if (!mine || !me.alive) break;
                    if (c != null && c.make.bought && e.w == 1) hud.Toast(T("You go on as {n}", ("n", T(me.kind.name))));
                    sounds.Own("deploy", 0.5f);
                    controls.zoom = false;
                    if (focus == me) rig.Reset(me.y);
                    break;
                case What.Launcher:
                    if (mine) { sounds.Own("ammo"); hud.Toast(T(e.n < 0 ? "You have a missile launcher against the boss" : "Launcher taken. Hold a vehicle in the sight until it locks on")); }
                    break;
                case What.Fixed:
                    if (c == null) break;
                    if (mine) { sounds.Own("in0", 0.4f); hud.Fixed(c); }
                    Sparks(new Vector3(by.x, by.y + 1, by.z) + (c.at - by.Place).normalized, 3);
                    break;
                case What.Bump:
                    sounds.At("smash", e.a, Mathf.Min(0.8f, e.d * 0.05f));
                    if (c != null && Drives == c) shake = Mathf.Max(shake, Mathf.Min(1, e.d * 0.07f));
                    break;
                case What.Wreck:
                    effects.Boom(e.a + new Vector3(0, 1, 0), 6);
                    effects.Pieces(e.a + new Vector3(0, 1.2f, 0), 40, 8, Metal);
                    sounds.At("boom", e.a, 1);
                    sounds.At("scrap", e.a, 1);
                    shake = Mathf.Max(shake, 1.4f - (camera.transform.position - e.a).magnitude / 25);
                    if (mine) { hud.Mark(Hud.Blow.Ko); hud.Toast(T("{n} destroyed", ("n", T(Make.All[e.n].name)))); }
                    break;
            }
        }

        /// A warning while somebody aims a missile at the vehicle of the player.
        void Warn(float dt)
        {
            warnT -= dt;
            // The missile hums while it looks, and holds the tone once it has something
            if (me.alive && me.car == null && me.hand.w.hunts && me.lockT > 0) { toneT -= dt; if (toneT <= 0) { toneT = me.lockT >= 1 ? 0.09f : 0.34f - 0.2f * me.lockT; sounds.Own("tick", me.lockT >= 1 ? 0.8f : 0.5f); } } else toneT = 0;
            incoming = me.alive && fight.cars.Count > 0 ? fight.Incoming(me) : 99;
            if (incoming < 9 && warnT <= 0) { warnT = Mathf.Clamp(incoming * 0.22f, 0.12f, 0.6f); sounds.Own("tick", 0.9f); }
            var c = me.alive ? me.car : null;
            if (c == null || warnT > 0 || (c.locked <= 0 && c.hunted <= 0)) return;
            warnT = c.hunted > 0 ? 0.16f : 0.5f;
            sounds.Own("tick", 0.8f);
        }
    }

    public partial class Hud
    {
        float fixT;
        Car fixes;
        public void Fixed(Car c) { fixes = c; fixT = 0.9f; }

        /// A bar with the state of a vehicle.
        void Hull(Flat on, Rect at, Car c)
        {
            float k = c.hp / c.make.hp;
            on.Plate(at, Color.black.With(0.45f), at.height / 2);
            Bar(on, at, k, k < 0.3f ? Num.Hex(0xff8a6e) : Num.Hex(0xffd37a), k < 0.3f ? Num.Hex(0xc23a24) : Num.Hex(0xe39a2c), at.height / 2);
        }

        /// The vehicle, who sits where, and its gun. Takes the place of the weapons.
        void Cabin(Flat on, Car c)
        {
            bool touch = game.controls.touch;
            var me = game.me;
            var gun = c.arms[me.seat];
            float wide = touch ? 214 : 300, high = touch ? 64 : 78, x = touch ? w / 2 - wide / 2 : r - wide, y = b - high;
            on.Plate(new Rect(x, y, wide, high), G1, 4);
            on.Sign(c.make.id, new(x + 26, y + high * 0.36f), touch ? 36 : 42, Amber);
            on.Tight(Rubik, new(x + 52, y + (touch ? 20 : 23)), T(c.make.name), touch ? 13 : 15, gun != null ? wide - 130 : wide - 62, Paper);
            if (gun != null)
            {
                bool few = gun.ammo <= gun.Mag * 0.25f && gun.Mag > 1;
                on.Line(Russo, new(x + wide - 10, y + (touch ? 17 : 20)), me.reload > 0 ? me.reload.ToString("0.0", System.Globalization.CultureInfo.InvariantCulture) : gun.ammo.ToString(), touch ? 24 : 28, me.reload > 0 ? Amber : few ? Low : Paper, Side.Right);
            }
            if (c.make.id == "battery")
            {
                bool ready = me.cool <= 0 && c.left <= 0;
                on.Line(Russo, new(x + wide - 10, y + (touch ? 17 : 20)), c.left > 0 ? c.left.ToString() : ready ? T("Ready") : Mathf.CeilToInt(me.cool).ToString(), ready ? 18 : touch ? 24 : 28, ready ? Num.Hex(0xb9ffd0) : Amber, Side.Right);
            }
            // The other gun, with what is left in it
            if (c.more != null) on.Tight(Rubik, new(x + 52, y + high * 0.58f), $"{T(gun.w.name)} · {T(c.more.w.name)} {c.more.ammo}", 11, wide - 62, Paper.With(0.8f));
            // A chair for everybody, filled for whoever sits in it
            for (int k = 0; k < c.riders.Length && !c.make.solo; k++)
            {
                var at = new Vector2(x + 58 + k * 21, y + high * 0.52f);
                bool own = k == me.seat, taken = c.riders[k] >= 0;
                on.Circle(at, 8, taken ? own ? Amber : Num.Hex(0xb9ffd0) : Color.white.With(0.1f), taken ? default : Color.white.With(0.5f), 1.5f);
                if (c.arms[k] != null || k == 0) on.Sign(k == 0 ? "wheel" : "fire", at, 13, taken ? Ink : Color.white.With(0.7f));
            }
            Hull(on, new Rect(x + 10, y + high - 17, wide - 58, 9), c);
            on.Line(Russo, new(x + wide - 10, y + high - 12), Mathf.CeilToInt(c.hp).ToString(), 15, c.hp < c.make.hp * 0.3f ? Low : Paper, Side.Right);
            if (touch) return;
            var keys = c.make.flies ? T("W A S D fly, Space up, C down, X other gun, F flares, E jump out") : c.make.id == "battery" ? T("F or a click opens the strike map, E gets out") : c.make.bought && me.seat == 0 ? T("W A S D drive, F smoke, X changes the seat, E gets out") : me.seat == 0 ? T("W A S D drive, Space brakes, X changes the seat, E gets out") : T("X changes the seat, E gets out");
            on.Line(Rubik, new(r, y - 12), keys, 13, Paper, Side.Right);
        }

        /// What can be done here, in a line below the middle.
        void Offer(Flat on)
        {
            fixT -= 0.05f;
            if (fixT > 0 && fixes != null)
            {
                float wide = 190, x = w / 2 - wide / 2, y = h * 0.66f;
                on.Plate(new Rect(x - 10, y - 24, wide + 20, 42), G1, 4);
                on.Line(Rubik, new(w / 2, y - 11), T("Repairing"), 14, Paper, Side.Middle);
                Hull(on, new Rect(x, y + 2, wide, 9), fixes);
            }
            int what = game.CanUse(out var car);
            if (what is not (1 or 3 or 5)) return;
            var text = what == 5 ? T("Stick a bomb on") : what == 3 ? T("Take the missile launcher") : $"{T("Get in")}: {T(car.make.name)}";
            if (!game.controls.touch) text = "E  " + text;
            float all = Wide(Rubik, text, 17) + 34, top = h * 0.6f;
            on.Plate(new Rect(w / 2 - all / 2, top - 17, all, 34), G1, 4);
            on.Line(Rubik, new(w / 2, top), text, 17, Amber, Side.Middle);
        }

        /// Vehicles and racks on the small map.
        void Garages(Flat on, System.Func<float, float, Vector2> at, float s)
        {
            var m = game.fight;
            for (int n = 0; n < m.racks.Length; n++) if (m.OnRack(n) > 0) on.Sign("missile", at(game.valley.racks[n].x, game.valley.racks[n].y), 14 * s, Num.Hex(0x33402a));
            foreach (var c in m.cars)
            {
                if (!c.Alive || c == game.Drives) continue;
                int crew = m.Crew(c);
                bool foe = crew == 1 - game.me.squad, known = !foe || c.hurt < 3;
                foreach (int n in c.riders) if (n >= 0 && foe && (game.spotted[n] || m.Spotted(m.fighters[n]))) known = true;
                if (!known) continue;
                var p = at(c.at.x, c.at.z);
                on.Circle(p, 11 * s, crew < 0 ? Num.Hex(0xf3ead2) : foe ? Num.Hex(0xff3b1f) : Num.Hex(0x4fd17a), Ink, 1.5f);
                on.Sign(c.make.id, p, 19 * s, Ink);
            }
        }

        static readonly Color Lit = Num.Hex(0xa9ffb4);

        /// The square around a vehicle in the sight of a launcher. It closes while the missile learns what it looks at.
        void Gate(Flat on, Vector2 p, float s, float k, float far, Car c)
        {
            bool set = k >= 1;
            var ink = set ? Num.Hex(0xff5038) : Lit;
            if (k <= 0) { on.Frame(new Rect(p.x - s, p.y - s, s * 2, s * 2), ink.With(0.75f)); }
            else
            {
                float t = set ? 4 : 3, l = s * (0.25f + 0.55f * k);
                foreach (var q in Corners)
                {
                    var o = p + q * s;
                    on.Box(q.x > 0 ? o.x - l : o.x, o.y - t / 2, l, t, ink);
                    on.Box(o.x - t / 2, q.y > 0 ? o.y - l : o.y, t, l, ink);
                }
                if (set && now % 0.3f < 0.2f) { on.Box(p.x - s * 1.5f, p.y - 1, s * 0.42f, 2, ink); on.Box(p.x + s * 1.08f, p.y - 1, s * 0.42f, 2, ink); on.Box(p.x - 1, p.y - s * 1.5f, 2, s * 0.42f, ink); on.Box(p.x - 1, p.y + s * 1.08f, 2, s * 0.42f, ink); }
            }
            on.Line(Russo, new(p.x, p.y + s + 13), $"{T(c.make.name)}  {Mathf.RoundToInt(far)} {T("m")}", 13, ink, Side.Middle, false);
            on.Box(p.x - 26, p.y - s - 12, 52, 5, Num.Hex(0x061008, 0.8f));
            on.Box(p.x - 25, p.y - s - 11, 50 * Mathf.Clamp01(c.hp / c.make.hp), 3, ink);
        }

        /// The eye at the box on the left of the launcher: a green picture in a rubber frame, with the tube beside it and lights for what the missile does.
        void Seeker(Flat on)
        {
            if (game.scope < 0.5f) { on.Box(0, 0, w, h, Color.black.With(game.scope * 2)); return; }
            var me = game.me;
            float k = Mathf.Clamp01(game.scope * 2 - 1), high = h * 0.4f, wide = Mathf.Min(high * 1.42f, w * 0.44f);
            Vector2 mid = new(w / 2, h / 2), tl = mid - new Vector2(wide, high), br = mid + new Vector2(wide, high);
            // A little green over everything, darker towards the edge, and the lines of the screen
            on.Box(tl.x, tl.y, wide * 2, high * 2, Num.Hex(0x2f9a4c, 0.3f));
            for (float y = tl.y; y < br.y; y += 4) on.Box(tl.x, y, wide * 2, 1.2f, Num.Hex(0x031006, 0.22f));
            float roll = tl.y + now * 55 % (high * 2);
            on.Box(tl.x, roll, wide * 2, Mathf.Min(26, br.y - roll), Num.Hex(0xb8ffc4, 0.045f));
            Color dark = Num.Hex(0x020a04, 0.85f), none = Num.Hex(0x020a04, 0);
            Vector2 tr = new(br.x, tl.y), bl = new(tl.x, br.y), d1 = new(wide * 0.3f, high * 0.3f), d2 = new(-d1.x, d1.y);
            on.Quad(tl, tl + d1, tr + d2, tr, dark, none);
            on.Quad(bl, bl - d2, br - d1, br, dark, none);
            on.Quad(tl, tl + d1, bl - d2, bl, dark, none);
            on.Quad(tr, tr + d2, br - d1, br, dark, none);
            // Rubber and housing around the picture. The tube lies on the right, because the sight sits on its left
            Color rubber = Num.Hex(0x0b0c0b), box = Num.Hex(0x1b1e19);
            on.Box(0, 0, w, tl.y, box); on.Box(0, br.y, w, h - br.y, box); on.Box(0, tl.y, tl.x, high * 2, box); on.Box(br.x, tl.y, w - br.x, high * 2, box);
            for (int n = 0; n < 4; n++) on.Frame(new Rect(tl.x - 5 - n * 5, tl.y - 5 - n * 5, wide * 2 + 10 + n * 10, high * 2 + 10 + n * 10), n % 2 == 0 ? rubber : Num.Hex(0x2a2e27), 5);
            float tube = br.x + (w - br.x) * 0.42f;
            for (int n = 0; n < 14; n++) { float a = n / 13f, lit = Mathf.Sin(a * Mathf.PI * 0.8f + 0.25f); on.Box(tube + (w - tube) * a, 0, (w - tube) / 13f + 1, h, Color.Lerp(Num.Hex(0x14180f), Num.Hex(0x59643f), lit * 0.85f)); }
            on.Box(tube, h * 0.2f, w - tube, 16, Num.Hex(0xc9a51c, 0.75f)); on.Box(tube, h * 0.2f + 22, w - tube, 7, Num.Hex(0x0c0d0a, 0.8f)); on.Box(tube, h * 0.78f, w - tube, 30, Num.Hex(0x0c0d0a, 0.65f));
            // The cross, with a gap for the target
            foreach (int n in Ways) { on.Box(mid.x + n * (n < 0 ? wide * 0.92f : 46), mid.y - 0.8f, n < 0 ? wide * 0.92f - 46 : wide * 0.92f - 46, 1.6f, Lit.With(0.7f)); on.Box(mid.x - 0.8f, mid.y + n * (n < 0 ? high * 0.86f : 40), 1.6f, high * 0.86f - 40, Lit.With(0.7f)); }
            for (int n = -4; n < 5; n++) if (n != 0) { on.Box(mid.x + n * wide * 0.2f - 0.7f, mid.y - 5, 1.4f, 10, Lit.With(0.7f)); on.Box(mid.x - 5, mid.y + n * high * 0.19f - 0.7f, 10, 1.4f, Lit.With(0.7f)); }
            on.Circle(mid, 2.2f, Lit, default);
            // Lights above the picture, and what goes on below it
            bool set = me.lockT >= 1, seek = me.lockT > 0;
            (string, bool, Color)[] lights = { ("DAY", true, Lit), ("NFOV", true, Lit), ("SEEK", seek && !set, Amber), ("LOCK", set, Num.Hex(0xff5038)), ("TOP", set, Lit), ("MSL", me.hand.ammo > 0, me.hand.ammo > 0 ? Lit : Amber) };
            float each = wide * 2 / lights.Length;
            for (int n = 0; n < lights.Length; n++)
            {
                var (name, lit, c) = lights[n];
                var at = new Vector2(tl.x + each * (n + 0.5f), tl.y + 15);
                on.Line(Russo, at, name, 12, lit ? c : Lit.With(0.25f), Side.Middle, false);
            }
            on.Line(Russo, new(tl.x + 14, br.y - 15), $"{me.hand.w.zoom:0.#}×".Replace(',', '.'), 13, Lit, Side.Left, false);
            if (game.Far < 89) on.Line(Russo, new(br.x - 14, br.y - 15), $"{Mathf.RoundToInt(game.Far)} {T("m")}", 13, Lit, Side.Right, false);
            if (seek && !set) { on.Frame(new Rect(mid.x - 80, br.y - 40, 160, 8), Lit.With(0.8f)); on.Box(mid.x - 78, br.y - 38, 156 * me.lockT, 4, Amber); }
            on.Line(Rubik, new(mid.x, br.y - 16), T(set ? "Locked on. Fire!" : seek ? "Locking on" : "No vehicle in the sight"), 15, set ? Num.Hex(0xff6a4e) : Lit, Side.Middle, false);
            if (k < 1) on.Box(0, 0, w, h, Color.black.With(1 - k));
        }
        static readonly int[] Ways = { -1, 1 };

        /// Frames around vehicles with enemies in sight, the lock of a launcher, and the ring that shows where a slow barrel points.
        void Armour(Flat on, Vector2 mid)
        {
            var m = game.fight;
            var me = game.me;
            if (m.cars.Count == 0 || !me.alive) return;
            bool seeker = me.car == null && me.hand.w.hunts && game.scope > 0.5f;
            if (game.incoming < 9 && now % 0.4f < 0.28f) on.Line(Russo, new(w / 2, h * 0.3f), T(me.car != null ? "Artillery! Drive away" : "Artillery! Take cover"), 24, Num.Hex(0xff5a3c), Side.Middle);
            var eye = game.camera.transform.position;
            // On foot only the sight of a launcher finds vehicles
            if (me.car == null && !seeker) { if (me.hand.w.hunts) on.Line(Rubik, mid + new Vector2(0, 62), T("Aim to look for vehicles"), 15, Paper, Side.Middle); return; }
            foreach (var c in m.cars)
            {
                if (!c.Alive || m.Crew(c) != 1 - me.squad) continue;
                float far = (c.Mid - eye).magnitude;
                bool lockOn = me.locks == c.id && me.lockT > 0;
                if (far > Match.LockFar || !Project(c.Mid, out var p) || !m.valley.CanSee(eye, c.Mid + new Vector3(0, 0.7f, 0))) continue;
                float s = Mathf.Clamp(1700 / far / Mathf.Max(0.4f, game.camera.fieldOfView / 66), 12, 90) * (lockOn ? 1.6f - 0.6f * me.lockT : 1);
                if (seeker) { Gate(on, p, s, lockOn ? me.lockT : 0, far, c); continue; }
                var ink = (lockOn ? me.lockT >= 1 ? Num.Hex(0xff3b1f) : Amber : Num.Hex(0xff5a3c)).With(lockOn ? 1 : 0.7f);
                foreach (var q in Corners)
                {
                    var o = p + q * s;
                    float l = 5 + s * 0.2f, t = lockOn ? 3 : 2;
                    on.Box(q.x > 0 ? o.x - l : o.x, o.y - t / 2, l, t, ink);
                    on.Box(o.x - t / 2, q.y > 0 ? o.y - l : o.y, t, l, ink);
                }
                if (c.hurt > 6 && !lockOn) continue;
                on.Box(p.x - 26, p.y - s - 12, 52, 5, Num.Hex(0x14160f, 0.72f));
                on.Box(p.x - 25, p.y - s - 11, 50 * Mathf.Clamp01(c.hp / c.make.hp), 3, Num.Hex(0xffb45c));
            }
            var own = me.car;
            if (own == null) return;
            if ((own.locked > 0 || own.hunted > 0) && now % 0.4f < 0.26f) on.Line(Russo, new(w / 2, h * 0.24f), T(own.hunted > 0 ? "Missile incoming!" : "They are locking on to you"), 24, Num.Hex(0xff5a3c), Side.Middle);
            if (own.arms[me.seat] == null || !Project(game.barrel, out var at)) return;
            // The shot goes where the ring is, not where the eyes are
            if ((at - mid).magnitude < 3) at = mid;
            on.Arc(at, 12, 0, Tau, 32, Color.black.With(0.4f), 4);
            on.Arc(at, 12, 0, Tau, 32, (at - mid).magnitude < 14 ? Num.Hex(0xb9ffd0) : Amber, 2);
        }
    }
}
