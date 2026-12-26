using System.Collections.Generic;
using System.Diagnostics;
using UnityEngine;
using static Gunfire.Words;

namespace Gunfire
{
    using Tally = Dictionary<string, object>;

    /// One match on one map: runs it at an even pace, turns input into wishes of the player, and shows what came out.
    public partial class Game : IScreen
    {
        /// So many soldiers are drawn in every detail at the same time.
        const int Fine = 4;

        public readonly string map;
        public readonly Valley valley;
        public readonly Town town;
        public readonly Chart chart;
        public readonly Rules rules;
        public Match fight;
        /// The connection, when the match runs on the server.
        public readonly Net net;
        public Fighter me;
        /// Whoever the camera follows: the player, or a team-mate while they are out.
        public Fighter focus;
        public readonly Camera camera;
        /// The small picture of where one's own rockets land.
        public Above above;
        public readonly Controls controls;
        public readonly Meter meter;
        public readonly Deploy deploy;
        public readonly Strike strike;
        public readonly Tablet tablet;
        public readonly Bag bag;
        readonly Main app;
        readonly Sounds sounds;
        readonly Music music;
        public readonly Effects effects;
        readonly Gadgets gadgets;
        readonly Hands hands;
        public readonly Hud hud;
        readonly Menu menu;
        public float yaw, pitch;
        /// Enemy below the crosshair, or -1, and the point to go for.
        public int onFoe = -1, goal;
        /// The world is seen through the eyes of whoever is watched.
        public bool eyes;
        /// Enemies that the team sees right now.
        public readonly bool[] spotted = new bool[Match.Squad * 2];

        readonly Soldier.Kit kit;
        readonly List<Soldier> soldiers = new();
        readonly List<object> names;
        readonly Rig rig = new();
        readonly List<(float at, string step, Gun w)> later = new();
        /// Where and when empty cases reach the floor.
        readonly List<(float at, Vector3 on)> clinks = new();
        readonly bool demo;
        /// When somebody of the team last saw an enemy, in steps.
        readonly int[] seenAt = new int[Match.Squad * 2];
        readonly List<float> fars = new();
        /// Skins of the player: hat, face, suit, then one for each weapon.
        int[] gear = new int[0];
        float acc, yawTo, pitchTo, softYaw, softPitch, kickRest = 9, assist, foeT, foeFar, rush, shake, over, emptyT, clock, steps, stride;
        Vector2 kick, kickTo, nearOff, wasLook;
        int near = -1, plan;
        bool paused, ended, posing;
        Vector3 forward;
        /// Where the shot that is being shown starts, and how far its bullet has flown.
        Vector3 muzzle, origin;
        /// Where a bomb of the drone would fall.
        public Vector3 target;
        float flown;
        bool first, close;
        /// What the player did in a match against bots, for the reward: totals, then minutes, knockouts and points for each free class.
        int ko, outs, goals, mins, live, movedT;
        bool won;
        readonly int[][] byClass = new int[5][];
        /// What the match has brought.
        public Tally prize = new();

        /// How long the fire of everybody is still heard.
        readonly bool full;
        readonly float[] blaze = new float[Match.Squad * 2];

        /// Until when the pin of a grenade is not heard again.
        float pinT;

        static float Rnd(float a, float b) => Random.Range(a, b);

        /// With `play` bots play for everybody.
        public Game(Main main, string id, Pack p, Texture2D sky, Net online, bool play)
        {
            app = main;
            map = id;
            net = online;
            demo = play;
            camera = app.cam;
            kit = app.kit;
            // Rooms of the browser game know fewer classes
            full = online == null || online.Full;
            rules = full ? app.rules : app.server;
            controls = app.controls;
            meter = app.meter;
            sounds = app.sounds;
            music = app.music;
            bag = app.bag;
            names = Pack.L(p.head["names"]);
            valley = new Valley(p);
            town = new Town(p, valley, sky);
            chart = new Chart(town, valley);
            if (p.head.TryGetValue("lures", out var shapes)) foreach (var o in Pack.L(shapes)) lures.Add(p.Shape(o));
            p.Close();
            effects = new Effects(valley, town);
            gadgets = new Gadgets(town, valley, effects, kit);
            garage = new Garage(town, valley, effects, sounds, kit.cars);
            hands = new Hands(kit);
            sounds.ground = map is "peak" or "glacier" or "frost" or "yule" ? "snow" : map is "fair" or "dunes" ? "sand" : "";
            sounds.air = map switch { "peak" or "glacier" or "frost" or "yule" => "snow", "harbour" or "brine" => "sea", "bazaar" or "fair" => "town", _ => "wind" };
            controls.menu = () => Pause(!paused);
            controls.watch = n => { if (n == 0) controls.view(); else Watch(n); };
            controls.many = k => me.car != null || me.flies != null ? 0 : k == Key.Swap ? me.packs.Count : !me.kind.Throws || fight.hunt ? 0 : me.nades.Length;
            controls.has = (k, n) => k == Key.Swap || me.nades[n] > 0;
            controls.view = () => { Prefs.first = !Prefs.first; Prefs.Save(); rig.Reset(focus.y); };
            hud = new Hud(this, app.canvas);
            app.screen.Up();
            deploy = new Deploy(this, app.ui);
            strike = new Strike(this, app.ui);
            tablet = new Tablet(this, app.ui);
            menu = new Menu(this, app.ui);
            if (net != null) { net.started += Reseat; net.paid += Paid; }
            camera.cullingMask = ~(1 << Above.Own);
            above = new Above(this);
            music.yule = map == "yule";
            controls.Give(true);
            Start();
        }

        // --- The test mode ---

        /// Which of the speeds the match runs at.
        public int speed;
        public bool CanTest => net == null && !demo && !fight.test && fight.mode == Mode.Battle && fight.phase == Phase.Live;

        /// Makes a test of this match, with or without the bots that are in it.
        public void Test(bool keep)
        {
            app.testing = true;
            fight.Prove(keep);
            controls.testing = true;
            controls.bench = () => { menu.ToBench(); Pause(true); };
            controls.Place();
        }

        /// Somebody put the player into another place or vehicle, so the view turns with them.
        public void Turned()
        {
            if (!me.alive) return;
            Face(me.yaw);
            if (me.car != null) hullYaw = me.car.yaw;
            rig.Reset(me.y);
        }

        void Reseat()
        {
            // A new round on the same map
            if (Round != round) { net.fresh.Clear(); Restart(); }
            else (fight as Link)?.Seats();
        }

        void Start()
        {
            gadgets.Clean();
            garage.Clean();
            town.MendAll();
            gear = bag.Gear();
            round = Round;
            if (net != null)
            {
                fight = full ? new Front(valley, rules, net) : new Link(valley, rules, net);
                Cast();
                int kind = full ? Prefs.kind : rules.Fit(Prefs.kind, app.rules.classes[Prefs.kind].kin);
                fight.Choose(me, kind, kind == Prefs.kind ? Prefs.arm : 0, Prefs.pick);
            }
            else
            {
                // For trying things out: `spot=x,z,yaw` in the address
                if (Main.Word("spot") is { } place) { var q = System.Array.ConvertAll(place.Split(','), v => float.Parse(v, System.Globalization.CultureInfo.InvariantCulture)); for (int k = 0; k < Match.Squad; k++) valley.spawns[Prefs.side][k] = new Vector3(q[0] + k % 3 * 0.7f, q[1] + k / 3 * 0.7f, q[2]); }
                fight = new Match(valley, rules, names, 0, Prefs.level, false, app.testing ? Mode.Battle : Prefs.mode == 1 && valley.decoys.Length == 0 ? Mode.Battle : (Mode)Mathf.Clamp(Prefs.mode, 0, 3));
                if (Main.Word("dig") is { } pits) { var q = System.Array.ConvertAll(pits.Split(','), v => float.Parse(v, System.Globalization.CultureInfo.InvariantCulture)); for (int k = 0; k + 2 < q.Length; k += 3) valley.Dig(k, q[k], q[k + 1], q[k + 2]); }
                me = fight.fighters[Prefs.side * Match.Squad];
                me.human = !demo;
                me.name = Prefs.name != "" ? Prefs.name : T("You");
                if (Main.Word("rich") != null) me.points = 9999;
                if (me.human) fight.Choose(me, Prefs.kind, Prefs.arm, Prefs.pick);
                // `boss` in the address goes straight to the last wave of a raid
                if (Main.Word("boss") != null) fight.Last();
                Cast();
                if (app.testing) Test(false); else bag.Begin();
            }
            ko = outs = goals = mins = live = movedT = 0;
            won = false;
            for (int k = 0; k < 5; k++) byClass[k] = new int[3];
            prize = new Tally();
            MissionsAnew();
            ended = false;
            System.Array.Fill(seenAt, -99);
            Face(me.yaw);
            rig.Reset(me.y);
            over = 0;
            hud.Reset();
            Plain();
            meter.Clear();
        }

        /// Puts a figure on the map for everybody, in what they wear.
        void Cast()
        {
            foreach (var s in soldiers) s.Remove();
            soldiers.Clear();
            var link = fight as Link;
            if (link != null)
            {
                link.recast = false;
                me = link.fighters[link.you];
                gear = link.Wears(link.you);
            }
            focus = me;
            hud.Cast();
            foreach (var f in fight.fighters) soldiers.Add(new Soldier(kit, f, link != null ? link.Wears(f.id) : f == me ? gear : null));
        }

        void Face(float to)
        {
            yaw = yawTo = softYaw = to;
            pitch = pitchTo = softPitch = -0.05f;
            kick = kickTo = Vector2.zero;
        }

        public void Restart() { Start(); Pause(false); }

        public void Pause(bool on)
        {
            if (fight.phase == Phase.Done && !on && !ended) return;
            paused = on;
            controls.Give(!on && !deploy.open && !strike.open && !tablet.open);
            // Nothing is drawn anew while the match waits
            if (on) { hud.Hide(); sounds.Hush(); }
            if (on) menu.Open(T("Pause"), $"{T(valley.name)}. {(net?.room != null ? $"{T("Room code")}: {net.room["code"]}" : T("Play against bots"))}", false);
            else menu.open = false;
        }

        public bool Paused => paused;
        public void Away() { if (!paused && fight.phase != Phase.Done) Pause(true); }
        public void Quit() => app.Leave();

        /// Lets the match run on without a picture, for tests.
        public void Skip(float to)
        {
            me.ready = true;
            while (fight.time < to && fight.phase != Phase.Done) fight.Step();
            focus = me.alive ? me : Mate();
            rig.Reset(focus.y);
            Face(focus.yaw);
        }

        /// Stands above the first point and looks at the one furthest from it, for the photo of the map in the menus.
        public void Pose()
        {
            posing = true;
            hud.Hide();
        }

        void Posed()
        {
            var a = valley.points[0];
            var b = a;
            foreach (var q in valley.points) if (Num.Long(q.x - a.x, q.z - a.z) > Num.Long(b.x - a.x, b.z - a.z)) b = q;
            var d = new Vector3(b.x - a.x, 0, b.z - a.z).normalized;
            var side = new Vector3(-d.z, 0, d.x);
            var eye = new Vector3(a.x, 5.2f, a.z) - d * 3 + side * 5;
            var to = new Vector3(a.x, 2.2f, a.z) + d * 24 + side * 7 - eye;
            if (fight.cars.Count > 0) Column(out eye, out to);
            camera.fieldOfView = 62;
            eyes = false;
            onFoe = near = -1;
            var turn = See(eye, Mathf.Atan2(to.y, Num.Long(to.x, to.z)), Mathf.Atan2(-to.x, -to.z));
            forward = turn * Vector3.back;
            effects.Watch(eye, turn * Vector3.right, turn * Vector3.up);
            town.Look(eye);
        }

        /// Puts the camera somewhere. The world is laid out as in the browser game, where a camera looks towards smaller z.
        /// Its matrix is set by hand, so nothing has to be mirrored.
        Quaternion See(Vector3 at, float up, float round, float roll = 0)
        {
            var turn = Quaternion.Euler(up * Mathf.Rad2Deg, round * Mathf.Rad2Deg, roll);
            camera.transform.SetPositionAndRotation(at, turn);
            camera.worldToCameraMatrix = Matrix4x4.TRS(at, turn, Vector3.one).inverse;
            return turn;
        }

        static double Since(long t) => (Stopwatch.GetTimestamp() - t) * 1000.0 / Stopwatch.Frequency;

        /// `?slow` lets a match against bots run at a tenth of its speed, for looking at things that fly.
        readonly bool slow = Main.Word("slow") != null;

        public void Frame(float raw, bool resized)
        {
            if (slow && net == null && me.alive) raw *= 0.1f;
            if (fight.test && !paused) raw *= Bench.Speeds[speed];
            long began = Stopwatch.GetTimestamp();
            float dt = Mathf.Min(raw, 0.1f);
            if (resized) hud.Again();
            // Others do not wait for somebody who looks at the menu
            if (paused && net == null) { menu.Draw(); meter.Frame(raw, 0, 0, false); return; }
            clock += dt;
            for (int k = clinks.Count - 1; k >= 0; k--)
                if (clinks[k].at <= clock) { sounds.At("shell", clinks[k].on); clinks.RemoveAt(k); }
            for (int k = later.Count - 1; k >= 0; k--)
                if (later[k].at <= clock) { if (me.reload > 0 && me.hand.w == later[k].w) sounds.Reload(later[k].step, later[k].w); later.RemoveAt(k); }
            Look(dt);
            acc += dt;
            long sim = Stopwatch.GetTimestamp();
            int turns = 0;
            for (; acc >= Match.Tick && turns < 4; turns++) { acc -= Match.Tick; Step(); }
            if (turns == 4) acc = 0;
            double simMs = Since(sim);
            float between = Mathf.Clamp01(acc / Match.Tick);
            above.Update(dt);
            chart.Update(dt);
            Watch(between, dt);
            Draw(between, dt);
            sounds.Update();
            if (!posing) { hud.Update(dt); deploy.Update(); strike.Update(); tablet.Update(); }
            Opened();
            if (paused) menu.Draw();
            music.Turn(fight.phase == Phase.Done ? Mood.Menu : fight.phase == Phase.Ready ? Mood.Draw : fight.left < 60 || Mathf.Max(fight.score[0], fight.score[1]) > Match.Goal * 0.88f ? Mood.Hot : Mood.Live);
            if (fight.phase == Phase.Done)
            {
                over += dt;
                if (over > 2 && !ended)
                {
                    ended = paused = true;
                    controls.Give(false);
                    var (head, line) = Ending();
                    menu.Open(head, line, true);
                }
            }
            meter.Frame(raw, (float)Since(began), (float)simMs, fight.phase == Phase.Live);
        }

        /// The drone whose picture is on the screen.
        public Drone Flown => focus.alive ? focus.flies : null;
        /// Where the player looks from, for the map and for distances.
        public Vector3 Spot => Flown != null ? Flown.at : focus.Place;
        bool Unarmed => me.car != null && me.car.arms[me.seat] == null;
        /// How many classes have a face in the small pictures.
        public int Faces => kit.arms.Count / 2;

        /// From 0 to 1, how close the eye has come to the glass of a scope.
        public float scope;
        /// From 0 to 1, how far the camera has come from behind the shoulder to the sights.
        public float lean;
        /// How much closer things look. While a round goes into a rifle with a scope, nobody looks through it.
        public float Near => Zoomed && !((me.hand.w.scoped || me.hand.w.hunts) && me.reload > 0) ? me.hand.w.zoom : 1;
        /// How far away the thing under the crosshair is.
        public float Far => foeFar;
        public bool Zoomed => controls.zoom && me.alive && me.flies == null && me.hand.w.kind != Way.Melee && !me.arming && !Unarmed && !fight.Hides(me);

        /// Turns the view: input, help for thumbs, and the push of shots.
        void Look(float dt)
        {
            bool help = controls.touch && Prefs.help && me.alive && fight.phase == Phase.Live;
            assist += ((help && near >= 0 ? 1 : 0) - assist) * Num.Ease(9, dt);
            float speed = Prefs.sens * (Zoomed ? Prefs.scoped / Near : 1) * (1 - 0.4f * assist);
            var turn = controls.look * speed;
            controls.look = Vector2.zero;
            if (turn.sqrMagnitude > 1e-7f) calm = 0;
            yawTo -= turn.x;
            pitchTo -= turn.y;
            if (help && near >= 0 && (controls.move != Vector2.zero || Mathf.Abs(turn.x) > 0.0005f))
            {
                yawTo += nearOff.x * Num.Ease(3, dt) * assist;
                pitchTo += nearOff.y * Num.Ease(2, dt) * assist;
            }
            pitchTo = Mathf.Clamp(pitchTo, me.car != null ? me.car.make.flies ? -1.15f : -0.8f : -1.4f, me.car != null ? 0.75f : 1.4f);
            float far = Mathf.Min(1, Num.Long(yawTo - softYaw, pitchTo - softPitch) / 0.12f), k = Num.Ease(controls.touch ? 15 + 24 * far : 34 + 50 * far, dt);
            softYaw += (yawTo - softYaw) * k;
            softPitch += (pitchTo - softPitch) * k;
            kickRest += dt;
            kickTo *= Mathf.Exp(-dt * (kickRest > 0.14f ? 6.5f : 1.4f));
            kick += (kickTo - kick) * Num.Ease(26, dt);
            yaw = softYaw + kick.x;
            pitch = Mathf.Min(1.45f, softPitch + kick.y);
        }

        /// The next weapon that can be used, counted from 1, or 0.
        public int NextSlot()
        {
            for (int k = 1; k < me.packs.Count; k++)
            {
                int n = (me.slot + k) % me.packs.Count;
                if (me.packs[n].ammo + me.packs[n].spare > 0) return n + 1;
            }
            return 0;
        }

        /// One step of the match, with the wishes of the player.
        void Step()
        {
            if (me.human)
            {
                var arm = me.hand;
                // Whoever steers a drone stands still
                if (me.flies == null) { me.yaw = yaw; me.pitch = pitch; }
                else if (!me.flies.ground) { me.aimYaw = yaw; me.aimPitch = pitch; }
                controls.Flying = me.flies != null || (me.car?.make.flies ?? false) || (me.kind.skill.hover && !me.ground);
                me.mx = controls.move.x;
                me.mz = controls.move.y;
                // On a touch screen the weapon fires by itself once the crosshair has been on somebody for a moment
                foeT = Prefs.auto && controls.touch && onFoe >= 0 && foeFar < arm.w.reach * 0.8f && arm.ammo > 0 ? foeT + Match.Tick : 0;
                bool hold = controls[Key.Nade] && me.alive && me.flies == null && me.car == null && me.kind.Throws && !fight.hunt && me.nades[controls.kind] > 0;
                if (hold && !me.arming && me.toss <= 0) { Heard("pin"); void Heard(string s) { if (clock > pinT) sounds.Own(s, 0.7f); pinT = clock + 0.3f; } }
                bool fire = (controls[Key.Fire] || foeT > 0.13f) && !hold && !controls.toss && !me.Busy && !Unarmed && !(fight.hunt && (me.squad == 1 || fight.Frozen(me)));
                int slot = controls.slot == Controls.Next ? me.car != null ? 1 : NextSlot() : controls.slot;
                Keys If(bool on, Keys k) => on ? k : Keys.None;
                me.keys = If(fire, Keys.Fire) | If(hold, Keys.Hold) | If(controls[Key.Jump], Keys.Jump) | If(controls[Key.Reload], Keys.Reload) | If(controls.toss, Keys.Toss) | If(controls[Key.Slide], Keys.Slide)
                    | If(controls[Key.Crouch], Keys.Crouch) | If(controls[Key.Use], Keys.Use) | If(controls[Key.Skill], Keys.Skill) | If(Zoomed, Keys.Zoom) | If(controls.night && me.kind.ninja, Keys.Night) | (Keys)(controls.kind << Fighter.NadeBits) | (Keys)(slot << Fighter.SlotBits);
                // While the player looks at the strike map the brakes are on
                if (strike.open) me.keys = Keys.Jump;
                // Whoever holds the tablet has no hand for a weapon, but can walk on
                if (tablet.open) me.keys = Keys.None;
                controls.toss = false;
                controls.slot = 0;
                emptyT -= Match.Tick;
                if (fire && me.alive && me.flies == null && arm.ammo + arm.spare <= 0 && emptyT <= 0) { emptyT = 0.4f; sounds.Own("empty"); }
            }
            if (net == null && Main.Word("car") != null) Staged();
            if (net == null && Main.Word("boss") == "look") Face();
            fight.Step();
            if (fight is Link { recast: true }) Cast();
            foreach (var e in fight.events) Happened(e);
            if (net == null && !fight.test) Count();
            if (me.human) Moves();
            Bounces();
            if (fight.phase == Phase.Live && ++liveT % 1800 == 0) Did("min");
            plan++;
            if (net != null && net.broken && plan % 60 == 0) hud.Toast(T("Connection lost. Reconnecting"));
            if (plan % 6 == 0) Plan();
        }

        /// The closest point that is not ours, and who the team can see.
        void Plan()
        {
            if (fight.hunt) { System.Array.Clear(spotted, 0, spotted.Length); return; }
            int here = valley.CellAt(me.x, me.z), low = int.MaxValue;
            for (int k = 0; k < fight.flags.Count; k++)
            {
                int far = valley.Distance(k, here) + (fight.flags[k].owner == me.squad ? 400 : 0) - (k == goal ? 6 : 0);
                if (far < low) { low = far; goal = k; }
            }
            System.Array.Clear(spotted, 0, spotted.Length);
            foreach (var f in fight.fighters)
                if (f.squad != me.squad) spotted[f.id] |= f.marked > 0 || fight.reveal[me.squad] > 0;
                else if (f.alive && f.brain?.seen != null) spotted[f.brain.seen.id] = true;
            if (net != null) Scout();
            if (onFoe >= 0) spotted[onFoe] = true;
        }

        /// Bots tell what they see. For people it is worked out: from the player and one team-mate after the other.
        void Scout()
        {
            var mate = fight.fighters[me.squad * Match.Squad + plan / 6 % Match.Squad];
            foreach (var f in fight.fighters)
            {
                if (f.squad == me.squad || !f.alive || f.Inside) continue;
                if (seenAt[f.id] < fight.tick - 6 && (Sees(me, f) || Sees(mate, f))) seenAt[f.id] = fight.tick;
                if (fight.tick - seenAt[f.id] < 54) spotted[f.id] = true;
            }
        }

        public bool Sees(Fighter eye, Fighter f)
        {
            if (!eye.alive || f.Unseen(eye.x, eye.z)) return false;
            var to = new Vector3(f.x - eye.x, 0, f.z - eye.z);
            var at = new Vector3(f.x, f.y + 1.1f, f.z);
            return to.magnitude < 55 && Vector3.Dot(Match.Dir(eye.yaw, 0), to) > 0 && valley.CanSee(eye.EyeAt, at) && !fight.Veiled(eye, eye.EyeAt, at);
        }

        /// Counts what the player did, as the server does it in matches online.
        void Count()
        {
            var mine = byClass[Mathf.Min(4, me.kind.kin)];
            if (fight.phase == Phase.Live)
            {
                live++;
                if (me.mx != 0 || me.mz != 0) movedT++;
                if (live % 1800 == 0) { mins++; mine[0]++; }
            }
            foreach (var e in fight.events)
                if (e.what == What.Ko && e.by == me.id && e.to != me.id) { ko++; mine[1]++; }
                else if (e.what == What.Ko && e.to == me.id) outs++;
                else if (e.what == What.Take && System.Array.IndexOf(e.who, me.id) >= 0) { goals++; mine[2]++; }
                else if (e.what == What.Done) { won = e.by == me.squad; Settle(); }
        }

        async void Settle()
        {
            // Whoever only stood around has not earned anything
            if (mins == 0 || movedT < (fight.hunt ? 30 : 150 * mins)) return;
            var was = fight;
            var m = await bag.Finish(new Tally { ["ko"] = ko, ["out"] = outs, ["goals"] = goals, ["mins"] = mins, ["won"] = won, ["cls"] = byClass });
            if (was == fight) Paid(m);
        }

        /// The reward can come after the last screen has opened.
        void Paid(Tally m)
        {
            prize = m;
            if (m.TryGetValue("p", out var p) && p is Tally now) bag.p = now;
            if (m.TryGetValue("r", out var o) && o is Tally r && Pack.I(r["level"]) > Bag.LevelOf(Pack.I(r["from"]))) music.Sting("levelup");
        }

        static readonly string[] Loots = { "Field kit! +50 health", "Armor plates! +50 armor", "Your weapon turned golden!", "Your team can see everyone", "Adrenaline!", "Grenades! +1 of each kind", "Booby trap!", "The crate was empty." };
        static readonly Color[] Wood = { Num.Hex(0x94794a), Num.Hex(0x6f5a35), Num.Hex(0xb5986a), Num.Hex(0x4f5736) }, Metal = { Num.Hex(0x4f5736), Num.Hex(0x2b2e29), Num.Hex(0x8a8f86), Num.Hex(0xffb45c) },
            Bright = { Num.Hex(0xe9a92c), Num.Hex(0xd0682f), Num.Hex(0x4d8fc6), Num.Hex(0x8fd45a) };

        /// The last seconds before the player is sent back in.
        public void Tick() => sounds.Own("tick");

        void Happened(in Happening e)
        {
            // Not everything was done by somebody
            var by = e.by >= 0 && e.by < fight.fighters.Count ? fight.fighters[e.by] : null;
            var to = e.to >= 0 && e.to < fight.fighters.Count ? fight.fighters[e.to] : null;
            bool mine = by == me;
            var here = by != null ? new Vector3(by.x, by.y + 1, by.z) : e.a;
            void Heard(string name, float loud = 0.9f) { if (mine) sounds.Own(name, loud); else sounds.At(name, here, loud); }
            if (Hunted(e, by, to, here) || Staged(e, by)) return;
            switch (e.what)
            {
                case What.Board: case What.Leave: case What.Launcher: case What.Fixed: case What.Bump: case What.Wreck: Rolled(e, by, mine); break;
                case What.Shot: case What.Bonk: case What.Honk: Shot(e, by, mine); break;
                case What.Line: Line(e); break;
                case What.Hit: Hit(e, by, to); break;
                case What.Ko: Ko(e, by, to); break;
                case What.Skill: Skill(e, by, mine, here); break;
                case What.Sortie:
                    gadgets.Fly(e.a, e.d, e.n == 1);
                    sounds.At(e.n == 1 ? "cargo" : "jet", e.a + new Vector3(0, 6, 0), 1, 160);
                    if (by.squad == me.squad) hud.Toast(T(e.n == 1 ? "Supplies are on the way" : "Air strike is on the way"));
                    else if (e.n == 0 && me.alive && Num.Long(me.x - e.a.x, me.z - e.a.z) < 24) hud.Toast(T("Air strike! Get away from here"));
                    break;
                case What.Spawn:
                    if (!mine) break;
                    focus = me;
                    hud.Banner("");
                    hud.OutBy(null);
                    Face(me.yaw);
                    rig.Reset(me.y);
                    sounds.Own("deploy");
                    break;
                case What.Boom:
                    effects.Boom(e.a, e.d);
                    sounds.At("boom", e.a);
                    shake = Mathf.Max(shake, 1.2f - (camera.transform.position - e.a).magnitude / 14);
                    break;
                case What.Pop:
                    if (e.n == 2) effects.Sparkle(e.a);
                    sounds.At(e.n switch { 0 => "boom", 1 => "flour", 2 => "glitter", _ => "burn" }, e.a);
                    break;
                case What.Toss:
                    if (e.w == Match.BySticky) { if (by == focus) hands.toss.Go(); if (by != null) soldiers[by.id].toss.Go(); Heard("deploy"); break; }
                    if (e.w != Match.ByDrone && by != null) { if (by == focus) hands.toss.Go(); soldiers[by.id].toss.Go(); }
                    Heard("toss");
                    break;
                case What.Landed:
                    if (!mine) break;
                    Home();
                    hud.Toast(T("The drone is back"));
                    break;
                case What.Crash:
                    effects.Boom(e.a, 1.1f);
                    effects.Pieces(e.a, 14, 5, Metal);
                    sounds.At("scrap", e.a);
                    if (mine) { hud.Mark(Hud.Blow.Ko); hud.Toast(T("Drone shot down")); }
                    if (to != me || !me.alive) break;
                    Home();
                    shake = 1;
                    hud.Toast(T(e.by == Match.Lost ? "Connection to the drone lost" : "Your drone was shot down"));
                    break;
                case What.Sentry:
                    var from = gadgets.Fired(e.by, e.a);
                    effects.Flash(from, 0.22f);
                    effects.Bullet(from, e.b, Vector3.zero, "popper", true);
                    sounds.At(e.n == 1 ? "smounted" : "sentry", e.a);
                    if (e.n == 1 && me.flies?.id == e.by) shake = Mathf.Min(0.5f, shake + 0.12f);
                    break;
                case What.Clank:
                    Sparks(e.a, 6);
                    if (me.car != null && me.car.id == e.to) { if (e.d > 0) { shake = Mathf.Min(1, shake + 0.1f + e.d / 260); hud.From(by.Place, Mathf.Min(60, e.d), true); } sounds.Own("metal"); break; }
                    if (me.flies != null && me.flies.id == e.to) { shake = Mathf.Min(1, shake + 0.5f); sounds.Own("metal"); break; }
                    if (!mine) { sounds.At("metal", e.a); break; }
                    sounds.Own("metal");
                    hud.Mark(Hud.Blow.Metal, e.d);
                    int hit = e.to;
                    hud.Number(1000 + hit, e.d, Hud.Blow.Metal, e.a + new Vector3(0, 0.3f, 0), fight.cars.Find(q => q.id == hit) is Car car ? car.hp / car.make.hp : fight.drones.Find(q => q.id == hit) is Drone bird ? bird.hp / bird.Most : (fight.sentries.Find(q => q.id == hit)?.hp ?? 0) / 110, 0);
                    break;
                case What.Scrap:
                    effects.Boom(e.a, 1.6f);
                    effects.Pieces(e.a, 20, 4.5f, Metal);
                    sounds.At("scrap", e.a);
                    if (mine) { hud.Mark(Hud.Blow.Ko); hud.Toast(T("Sentry gun destroyed")); }
                    else if (to == me) hud.Toast(T("Your sentry gun was destroyed"));
                    break;
                case What.Break: Broken(e.n); break;
                case What.Gone: town.Break(e.n, true); break;
                case What.Mend: town.Break(e.n, false); break;
                case What.Crate:
                    effects.Pieces(e.a + new Vector3(0, 0.8f, 0), 24, 4, Bright);
                    Heard((Loot)e.n == Loot.Dud ? "dud" : (Loot)e.n == Loot.Spring ? "spring" : "crate");
                    if (mine) hud.Toast(T(Loots[e.n]));
                    break;
                case What.Points:
                    if (!mine) break;
                    hud.Gain(e.n);
                    if (fight.phase == Phase.Live) sounds.Own("coin", 0.5f);
                    break;
                case What.Chain: if (mine) hud.Banner(T(e.n == 2 ? "Double knockout!" : e.n == 3 ? "Triple knockout!" : "Unstoppable!"), T("Bonus points"), 1.6f); break;
                case What.Assist: if (mine) hud.Toast(T("You helped knock out {n}", ("n", to.name))); break;
                case What.Dazzled: if (mine) { hud.Mark(Hud.Blow.Plain); hud.Toast(T("{n} is dazzled", ("n", to.name))); } break;
                case What.Take:
                    bool ours = e.by == me.squad;
                    hud.Banner(T(ours ? "Point {s} taken" : "Point {s} lost", ("s", valley.points[e.n].name)), ours && System.Array.IndexOf(e.who, me.id) >= 0 ? T("Well done") : "", 1.8f);
                    sounds.Own(ours ? "plant" : "dud", 0.7f);
                    if (ours && System.Array.IndexOf(e.who, me.id) >= 0) Did("goal");
                    break;
                case What.Free: if (e.by != me.squad && !deploy.open) hud.Toast(T("They are taking point {s}", ("s", valley.points[e.n].name))); break;
                case What.Live:
                    hud.Banner(T("Go!"), T("Take and hold the points"), 2.2f);
                    sounds.Own("live");
                    music.Sting("go");
                    break;
                case What.Done:
                    music.Sting(e.by == me.squad ? "victory" : "defeat");
                    hud.Banner(T(e.by == me.squad ? "Victory!" : "Defeat"), T(e.late ? "Time ran out" : "Score reached"), 2.5f);
                    break;
                case What.Ammo: Heard("ammo"); if (mine) hud.Toast(T("Ammo refilled")); break;
                case What.Reload:
                    if (!mine) break;
                    var w = me.hand.w;
                    float time = w.reload * me.kind.load;
                    sounds.Reload("out", w);
                    later.Add((clock + time * 0.55f, "in", w));
                    later.Add((clock + time * 0.83f, "act", w));
                    break;
                case What.Slide: Heard("slide", 0.5f); break;
                case What.Jump: Heard("jump", 0.5f); break;
            }
        }

        /// Fire and dust behind somebody who fires a launcher from the shoulder.
        void Blast(Fighter who, Soldier s, bool own)
        {
            var d = Match.Dir(who.aimYaw, who.aimPitch);
            var back = who.EyeAt - d * 0.7f;
            if (!own) effects.Flash(back, 0.9f);
            // The player's own camera hangs right in it, so there it is thin and stays low
            bool mine = who == focus;
            for (int k = 0; k < (mine ? 5 : 10); k++) effects.Puff(back - d * (k * 0.12f) - new Vector3(0, mine ? 0.7f : 0, 0), -d * Rnd(3, 11) + new Vector3(Rnd(-1.2f, 1.2f), mine ? -1 : Rnd(0, 1), Rnd(-1.2f, 1.2f)), 0.22f, mine ? 0.45f : 0.9f, new Color(0.75f, 0.72f, 0.66f, mine ? 0.22f : 0.5f), mine ? 1.1f : 1.9f);
            if (who == focus) shake = Mathf.Max(shake, 0.25f);
        }

        void Sparks(Vector3 at, int n) { for (int k = 0; k < n; k++) effects.Spark(at, new Vector3(Rnd(-3, 3), Rnd(0.5f, 4), Rnd(-3, 3)), new Color(1, 0.8f, 0.4f), 0.25f); }

        void Shot(in Happening e, Fighter who, bool mine)
        {
            var s = soldiers[e.by];
            var w = e.what == What.Bonk ? who.hand.w : rules.guns[e.w];
            bool blade = w.kind == Way.Melee, own = eyes && who == focus;
            first = true;
            flown = 0;
            if (!e.late)
            {
                if (blade) s.Blow(); else s.Shot();
                if (own) { if (blade) hands.Blow(); else hands.Shot(w.kick); }
                if (blade && w.id == "wrench")
                {
                    var sound = s.Light ? "knife" : "spade";
                    if (mine) sounds.Own(sound); else sounds.At(sound, who.EyeAt);
                    // The whole body goes into it
                    if (mine) { kickTo += new Vector2(Rnd(-0.012f, 0.012f), s.Light ? -0.014f : -0.032f); kickRest = 0; }
                }
                else if (mine)
                {
                    sounds.ShotOwn(w);
                    float k = (controls.zoom ? 0.7f : 1) * (controls.touch ? 0.8f : 1) * (Num.Long(me.vx, me.vz) > 3 ? 1.2f : 1) * (1 - Mathf.Max(0.2f, w.crouch * 0.85f) * me.crouch);
                    kickTo.y = Mathf.Min(0.32f, kickTo.y + w.kick * k);
                    kickTo.x += Rnd(-1, 1) * w.sway * k;
                    kickRest = 0;
                }
                else sounds.Shot(w, new Vector3(who.x, who.y + 1.4f, who.z));
            }
            if (blade) return;
            if (w.hunts || w.id is "rocket" or "spike") Blast(who, s, own);
            muzzle = who.car != null ? who.car.make.aside > 0 && w.shell > 0 ? who.car.Pod : who.car.Muzzle(who.seat) : own ? hands.Muzzle : s.Muzzle;
            if (who.car != null && !(who.car.make.aside > 0 && w.shell > 0)) garage.Fired(who.car, who.seat, w.shell > 0);
            // Nobody sees shots that start and end out of sight
            close = town.InSight(muzzle.x, muzzle.z);
            if (close && (s.visible || own || who.car != null) && !e.late)
            {
                effects.Flash(muzzle, (own ? 0.16f : who.car != null ? w.shell > 0 ? 1.1f : 0.36f : 0.22f) + w.dmg * w.pellets * 0.0009f);
                if (w.shell > 0 && who.car != null) { shake = Mathf.Max(shake, who == focus ? who.car.make.id == "tank" ? 0.8f : 0.2f : 0); for (int k = 0; k < 7; k++) effects.Puff(muzzle, Match.Dir(who.aimYaw, 0) * Rnd(1, 7) + new Vector3(Rnd(-1, 1), Rnd(0, 1.5f), Rnd(-1, 1)), 0.3f, 1.1f, new Color(0.62f, 0.58f, 0.5f, 0.5f), 1.8f); }
                var shell = own ? hands.Shell : s.Shell;
                if (who == focus && who.car == null && !string.IsNullOrEmpty(shell))
                {
                    effects.Shell(own ? hands.Port : s.Port, camera.transform.right, shell == "shot");
                    clinks.Add((clock + 0.55f, new Vector3(who.x, who.y, who.z) + camera.transform.right));
                }
            }
            if (w.kind == Way.Flame) blaze[who.id] = 1.3f / w.rate;
            if (e.what == What.Honk) for (int k = 1; k < 5; k++) effects.Pieces(muzzle + e.b * (k * 1.6f), 4, 2.5f, Bright);
        }

        /// How far the head leans after a hit, in degrees.
        float lurch;

        /// The heart is heard when little health is left.
        public void Beat() => sounds.Own("heart", 0.8f);

        /// The eyes are back where the body is.
        void Home()
        {
            if (focus == me) rig.Reset(me.y);
            Face(me.yaw);
            controls.Clear();
        }

        /// One straight piece of a bullet's way. A piece that starts elsewhere belongs to a bullet that bounced or went through something.
        void Line(in Happening e)
        {
            var a = e.a;
            if (first) origin = a;
            if (first || (a - origin).sqrMagnitude < 1e-4f) { flown = 0; a = muzzle; }
            first = false;
            var w = rules.guns[e.w];
            if (close || town.InSight(e.b.x, e.b.z)) effects.Bullet(a, e.b, e.normal, w.id, w.dmg < 24, flown);
            flown += (e.b - a).magnitude;
            if (e.normal != Vector3.zero && (e.b - camera.transform.position).sqrMagnitude < 900) Ends(e);
            // Bullets of the other side that only just miss
            if (e.by < 0 || e.by >= fight.fighters.Count || fight.fighters[e.by].squad == focus.squad || clock < whizT) return;
            Vector3 ear = camera.transform.position, d = e.b - e.a;
            float k = Mathf.Clamp01(Vector3.Dot(ear - e.a, d) / Mathf.Max(0.01f, d.sqrMagnitude));
            if (k < 0.02f || k > 0.98f || (e.a + d * k - ear).magnitude > 2.4f) return;
            whizT = clock + 0.07f;
            sounds.At("whiz", e.a + d * k, 0.9f);
        }

        float whizT, endT;

        /// What a bullet hits is heard: soil, stone or wood, and some of them fly on.
        void Ends(in Happening e)
        {
            if (clock < endT) return;
            endT = clock + 0.03f;
            var d = (e.b - e.a).normalized;
            sounds.At(valley.PropHit(e.b - d * 0.3f, d, 0.3f) is >= 0 and var n && !valley.props[n].Firm ? "onwood" : e.normal.y > 0.5f ? "onsoil" : "onstone", e.b, 0.7f);
            if (Random.value < 0.14f && e.normal.y < 0.5f) sounds.At("ric", e.b, 0.7f);
        }

        Gun raised;
        bool stood = true, ducked, looked;
        float fell;

        readonly Dictionary<int, (float y, float v)> drops = new();

        /// Grenades are heard when they touch the ground.
        void Bounces()
        {
            if (fight.shells.Count == 0) { drops.Clear(); return; }
            foreach (var q in fight.shells)
            {
                if (q.contact) continue;
                bool known = drops.TryGetValue(q.id, out var o);
                float v = known ? q.at.y - o.y : 0;
                if (known && o.v < -0.04f && v > o.v * 0.3f) sounds.At("bounce", q.at, 0.9f);
                drops[q.id] = (q.at.y, v);
            }
        }

        /// Small noises of the player's own body and weapon.
        void Moves()
        {
            if (!me.alive || me.car != null || me.flies != null) { raised = null; stood = true; return; }
            if (me.hand.w != raised) { if (raised != null) sounds.Raise(me.hand.w); raised = me.hand.w; }
            if (Zoomed != looked) { looked = Zoomed; sounds.Own("aim", looked ? 0.9f : 0.5f); }
            bool low = me.crouch > 0.5f;
            if (low != ducked) { ducked = low; sounds.Own("duck", 0.8f); }
            if (me.ground && !stood && fell < -4) sounds.Own("land", Mathf.Min(1, -fell / 11));
            stood = me.ground;
            fell = me.vy;
        }

        void Hit(in Happening e, Fighter by, Fighter to)
        {
            var from = by != null ? new Vector3(by.x, by.y + 1.4f, by.z) : e.a;
            soldiers[e.to].Struck(e.head, from);
            bool soak = e.soak >= e.d * 0.6f;
            var kind = e.lucky ? "lucky" : e.head ? "head" : e.guard ? "guard" : soak ? "armor" : "hit";
            if (town.InSight(to.x, to.z))
            {
                effects.Struck(e.a, from);
                if (kind is "guard" or "armor") Sparks(e.a, 4);
            }
            if (by == me && to.squad != me.squad)
            {
                var blow = kind switch { "lucky" => Hud.Blow.Lucky, "head" => Hud.Blow.Head, "guard" => Hud.Blow.Guard, "armor" => Hud.Blow.Armor, _ => Hud.Blow.Plain };
                if (e.w != Match.BySentry) { hud.Mark(blow, e.d); sounds.Own(kind); }
                hud.Number(to.id, e.d, blow, new Vector3(to.x, to.y + 1.45f, to.z), to.hp / to.kind.hp, to.armor / Mathf.Max(100, to.kind.armor));
            }
            if (to != me) return;
            hud.Hurt(e.d - e.soak, e.soak, from);
            if (by != me) hud.From(from, e.d, soak);
            sounds.Own(e.guard ? "guard" : soak ? "armor" : "hurt", 1);
            if (!e.guard) sounds.Own("body", soak ? 0.5f : 0.9f);
            shake = Mathf.Min(1.2f, shake + 0.25f + e.d / 80);
            // The head is pushed away from the shot
            float way = Num.Turn(yaw, Mathf.Atan2(-(from.x - me.x), -(from.z - me.z))), hard = Mathf.Min(1, 0.35f + e.d / 60);
            lurch = Mathf.Clamp(lurch + Mathf.Sin(way) * hard * 5, -7, 7);
            if (me.car == null) { kickTo.y = Mathf.Min(0.32f, kickTo.y + 0.012f * hard); kickTo.x -= Mathf.Sin(way) * 0.014f * hard; kickRest = Mathf.Max(kickRest, 0.1f); }
        }

        void Ko(in Happening e, Fighter by, Fighter to)
        {
            hud.Feed(by, to, e.w, e.head, e.lucky);
            sounds.At("ko", new Vector3(to.x, to.y + 1, to.z));
            if (to == me)
            {
                deploy.by = by != null && by != me ? by.name : "";
                hud.Banner(T("Knocked out"), "", 2.2f);
                if (deploy.by != "") hud.OutBy(by, e.w);
                controls.Clear();
                focus = me;
            }
            else if (by == me)
            {
                hud.Mark(Hud.Blow.Ko);
                hud.Out(to.id);
                Did("ko");
                hud.Banner(T("Knockout!"), e.lucky ? T("Critical hit") : to.name, 1.1f);
                sounds.Own("kill");
            }
        }

        void Skill(in Happening e, Fighter who, bool mine, Vector3 here)
        {
            var id = rules.skills[e.n].id;
            var sound = id switch { "dash" or "blitz" or "jet" => "dash", "heal" => "heal", "ammo" or "plates" => "crate", "wall" => "burn", "scan" or "cloak" => "scan", "guard" or "siege" => "shield", "shroud" => "flour", _ => "deploy" };
            if (mine) sounds.Own(sound); else sounds.At(sound, here);
            if (id is "dash" or "blitz" && town.InSight(who.x, who.z))
                for (int k = 0; k < 6; k++)
                    effects.Puff(new Vector3(who.x + Rnd(-0.5f, 0.5f), who.y + 0.2f + k * 0.2f, who.z + Rnd(-0.5f, 0.5f)), new Vector3(-who.vx, 2, -who.vz) * 0.06f, 0.2f, 0.5f, new Color(0.5f, 0.47f, 0.4f, 0.4f));
            if (id == "drone" && who == focus) { rig.Reset(focus.y); if (mine) pitchTo = -0.85f; }
            if (id == "rover" && who == focus) { rig.Reset(focus.y); if (mine) pitchTo = -0.05f; }
            if (id == "shroud") for (int k = 0; k < 22; k++) { float a = k * 2.4f; effects.Puff(who.Place + new Vector3(0, 0.3f + k % 4 * 0.4f, 0), new Vector3(Mathf.Cos(a) * 6, k % 3 * 0.8f, Mathf.Sin(a) * 6), 0.5f, 0.8f, new Color(0.12f, 0.12f, 0.14f, 0.7f), 2.4f); }
            if (id != "scan") return;
            gadgets.Pulse(who.Place, who.squad == me.squad);
            if (mine) hud.Toast(T("Enemies shown: {n}", ("n", e.who?.Length ?? 0)));
            else if (e.who != null && System.Array.IndexOf(e.who, me.id) >= 0) hud.Toast(T("Enemy recon sees you"));
        }

        void Broken(int n)
        {
            town.Break(n, true);
            var q = valley.props[n];
            if (q.what == "barrel") return;
            if (q.block) { Crumble(q); return; }
            var at = new Vector3(q.x, q.foot + 0.7f, q.z);
            effects.Pieces(at, q.what == "tall" ? 34 : 24, 3.4f, Wood);
            for (int k = 0; k < 6; k++) effects.Puff(at + new Vector3(Mathf.Cos(k) * 0.6f, -0.3f, Mathf.Sin(k) * 0.6f), new Vector3(Mathf.Cos(k), 0.9f, Mathf.Sin(k)), 0.45f, 1, new Color(0.6f, 0.52f, 0.38f, 0.6f));
            sounds.At("smash", at);
        }

        /// When a piece of a house was last heard to break. A blast takes out many at once.
        readonly float[] fellT = new float[3];
        static readonly Color[] Shards = { new(0.85f, 0.95f, 1), new(0.6f, 0.75f, 0.8f), new(1, 1, 1) }, Bricks = { Num.Hex(0xb8ac98), Num.Hex(0x8d8474), Num.Hex(0x6e675b), Num.Hex(0xd6cdbb) };

        /// Glass, furniture or masonry that comes apart.
        void Crumble(Valley.Prop q)
        {
            Vector3 at = (q.lo + q.hi) / 2, size = q.hi - q.lo;
            int kind = q.what == "glass" ? 0 : q.what == "wood" ? 1 : 2;
            bool close = (at - camera.transform.position).sqrMagnitude < 3600;
            for (int k = 0; k < (close ? kind == 0 ? 4 : 5 : 2); k++)
            {
                var spot = q.lo + new Vector3(size.x * Random.value, size.y * Random.value, size.z * Random.value);
                effects.Pieces(spot, kind == 0 ? 7 : 6, kind == 0 ? 2.2f : 3.4f, kind == 0 ? Shards : kind == 1 ? Wood : Bricks);
                if (kind == 2) effects.Puff(spot, new Vector3(Rnd(-1, 1), Rnd(0, 0.8f), Rnd(-1, 1)), 0.5f, 1.3f, new Color(0.66f, 0.62f, 0.55f, 0.6f), 1.6f);
            }
            if (clock < fellT[kind]) return;
            fellT[kind] = clock + 0.12f;
            sounds.At(kind == 0 ? "glass" : kind == 1 ? "smash" : "crumble", at);
        }

        /// The next team-mate who is still standing.
        void Watch(int step)
        {
            if (me.alive || focus == me) return;
            for (int k = 1; k < Match.Squad; k++)
            {
                var f = fight.fighters[me.squad * Match.Squad + Num.Wrap(focus.id % Match.Squad + step * k, Match.Squad)];
                if (f == me || !f.alive) continue;
                focus = f;
                rig.Reset(f.y);
                sounds.Own("click");
                return;
            }
        }

        // --- Missions, as far as the player can tell during a match ---

        int liveKo, liveGoals, liveMins, liveT;
        readonly int[,] liveBy = new int[5, 3];
        readonly int[] told = new int[3];

        void MissionsAnew()
        {
            liveKo = liveGoals = liveMins = liveT = 0;
            System.Array.Clear(liveBy, 0, liveBy.Length);
            for (int k = 0; k < 3; k++) told[k] = bag.Done(k);
        }

        /// Counts a knockout, a point or a minute, and shows a note when a mission of the day came closer.
        void Did(string what)
        {
            int kin = Mathf.Min(4, me.kind.kin);
            if (what == "ko") { liveKo++; liveBy[kin, 1]++; } else if (what == "goal") { liveGoals++; liveBy[kin, 2]++; } else { liveMins++; liveBy[kin, 0]++; }
            if (bag.p == null || fight.test) return;
            var list = bag.Missions(bag.day);
            bool shown = false;
            for (int k = 0; k < 3; k++)
            {
                var q = list[k];
                int have = bag.Done(k), n = Mathf.Min(q.need, q.goal switch { "streak" => Mathf.Max(have, liveKo), "ko" => have + liveKo, "goals" => have + liveGoals, "mins" => have + liveMins, "class" => have + liveBy[Mathf.Clamp(q.cls, 0, 4), 0], _ => have });
                if (n > told[k])
                {
                    bool done = n >= q.need;
                    if (!shown || done) hud.Note(done ? "✓ " + T("Mission complete") : $"{n}/{q.need}", Vault.TextOf(q, rules), n / (float)q.need, done);
                    shown = true;
                    if (done) sounds.Own("coin");
                }
                told[k] = Mathf.Max(told[k], n);
            }
        }

        Fighter Mate()
        {
            var best = me;
            float low = float.PositiveInfinity;
            foreach (var f in fight.fighters)
            {
                if (f == me || !f.alive || f.squad != me.squad) continue;
                float d = Num.Long(f.x - me.x, f.z - me.z);
                if (d < low) { low = d; best = f; }
            }
            return best;
        }

        /// Puts the camera behind whoever is watched and finds out what the crosshair points at.
        void Watch(float k, float dt)
        {
            if (!me.alive && (!focus.alive || focus == me) && fight.phase == Phase.Live && me.down > Deploy.LookBack) { focus = Mate(); rig.Reset(focus.y); }
            var f = focus;
            var at = Vector3.Lerp(f.was, f.Place, k);
            if (Flown == null && f.car == null && (f != me || demo))
            {
                float e = Num.Ease(6, dt);
                yaw = yawTo = softYaw = Num.Between(softYaw, f.yaw, e);
                pitch = pitchTo = softPitch = Mathf.Lerp(softPitch, f.pitch, e);
            }
            bool zoomed = Zoomed && f == me;
            rig.Third(valley, at, f.Low, yaw, pitch, zoomed, dt);
            var bird = Flown;
            if (bird != null || Drives != null) scope = lean = 0;
            if (bird != null)
            {
                if (f != me || demo) { float e = Num.Ease(5, dt); yaw = yawTo = softYaw = Num.Between(softYaw, bird.yaw, e); pitch = pitchTo = softPitch = Mathf.Lerp(softPitch, bird.pitch, e); }
                Fly(bird, k, dt);
                return;
            }
            if (Drives != null) { Ride(Drives, k, dt); return; }
            float hurry = f.dash > 0 ? 3 : f.slide > 0 ? 1.3f : f.Sprint;
            rush += (hurry - rush) * Num.Ease(f.dash > 0 ? 26 : 9, dt);
            shake = Mathf.Max(0, shake - dt * 2.4f);
            camera.fieldOfView = Mathf.Lerp(camera.fieldOfView, 2 * Mathf.Rad2Deg * Mathf.Atan(Mathf.Tan((66 + 6 * rush) * Mathf.Deg2Rad / 2) / (zoomed ? Near : 1)), Num.Ease(16, dt));
            bool glass = zoomed && (me.hand.w.scoped || me.hand.w.hunts) && me.reload <= 0;
            scope = Mathf.MoveTowards(scope, glass ? 1 : 0, dt / (glass ? 0.2f : 0.12f));
            // Through sights one looks with the own eyes, also when the camera is behind the shoulder
            lean = f.alive ? Mathf.MoveTowards(lean, zoomed && (Prefs.sights || Prefs.first) ? 1 : 0, dt / 0.16f) : 0;
            float close = Mathf.SmoothStep(0, 1, lean);
            bool own = (Prefs.first && !fight.Hides(f)) || rig.back < 0.7f || scope > 0.5f;
            eyes = f.alive && (own || close > 0.7f);
            var place = rig.place;
            if (eyes)
            {
                float pace = Num.Long(f.vx, f.vz);
                stride += ((f.ground ? Mathf.Min(1, pace / 6) : 0) - stride) * Num.Ease(8, dt);
                steps += dt * (6 + pace * 0.75f);
                float c = stride * 0.016f, wave = Mathf.Sin(steps), side = Mathf.Cos(steps) * c * 0.6f;
                place = new Vector3(at.x + Mathf.Cos(yaw) * side, rig.y + Fighter.Eye - rig.low + (wave * wave - 0.5f) * c, at.z - Mathf.Sin(yaw) * side);
                if (!own) place = Vector3.Lerp(rig.place, place, close);
            }
            else if (close > 0) place = Vector3.Lerp(rig.place, new Vector3(at.x, rig.y + Fighter.Eye - rig.low, at.z), close);
            if (posing) { Posed(); return; }
            lurch *= Mathf.Exp(-6 * dt);
            var turn = See(place, pitch + Rnd(-1, 1) * shake * 0.012f, yaw + Rnd(-1, 1) * shake * 0.012f, lurch);
            forward = turn * Vector3.back;
            effects.Watch(place, turn * Vector3.right, turn * Vector3.up);
            sounds.Watch(place, turn * Vector3.right);
            town.Look(place);
            hands.hidden = scope > 0.5f || !eyes || fight.Hides(f);
            if (eyes || close > 0) hands.Update(f, f == me ? gear : System.Array.Empty<int>(), zoomed, new Vector2(Num.Turn(wasLook.x, yaw), pitch - wasLook.y), camera.fieldOfView, Matrix4x4.TRS(place, turn, Vector3.one), dt);
            wasLook = new Vector2(yaw, pitch);

            onFoe = near = -1;
            if (!me.alive || !me.human) return;
            var eye = new Vector3(at.x, at.y + 1.5f - me.Low, at.z);
            var d = Match.Dir(yaw, pitch);
            var from = eyes ? place : place + d * Mathf.Max(0, Vector3.Dot(eye - place, d));
            float far = valley.Raycast(from, d, 90) ? valley.hitT : 90, best = 0.12f;
            under = fight.Hides(me) ? valley.ItemOn(from, d, 17) : -1;
            if (under >= 0) far = valley.hitT;
            // Nobody is told whether a thing is only a thing
            for (int n = fight.hunt ? 99 : 0; n < Match.Squad * 2; n++)
            {
                var o = fight.fighters[n];
                if (o.squad == me.squad || !o.alive || o.Inside || o.Unseen(me.x, me.z)) continue;
                var there = Vector3.Lerp(o.was, o.Place, k);
                float low = o.Low;
                var to = there + new Vector3(0, 1 - low * 0.6f, 0) - from;
                float away = to.magnitude;
                if (away > 60 || to.x * d.x + to.z * d.z < 0 || fight.Veiled(focus, eye, there + new Vector3(0, 1, 0))) continue;
                var off = new Vector2(Num.Turn(yaw, Mathf.Atan2(-to.x, -to.z)), Mathf.Atan2(to.y, Num.Long(to.x, to.z)) - pitch);
                float gap = Num.Long(off.x, off.y * 0.7f);
                if (gap >= best + 0.5f / away || !valley.CanSee(eye, there + new Vector3(0, 1.1f, 0))) continue;
                best = gap;
                near = n;
                nearOff = off;
                float m = Vector3.Dot(to, d);
                var q = from + d * m - there;
                float r = Num.Long(q.x, q.z);
                if (m < far && ((q.y > 0 && q.y < Match.BodyTop - low && r < 0.5f) || Num.Long(r, q.y - Match.HeadY + low) < Match.HeadR)) { far = m; onFoe = n; }
            }
            foeFar = far;
            var aim = from + d * far - eye;
            bool ok = aim.magnitude > 0.8f;
            me.aimYaw = ok ? Mathf.Atan2(-aim.x, -aim.z) : yaw;
            me.aimPitch = ok ? Mathf.Atan2(aim.y, Num.Long(aim.x, aim.z)) : pitch;
        }

        /// Whether the picture is that of night vision.
        public bool Night => focus.alive && focus == me && me.Night;

        /// The picture of a drone: from behind and above it, or from its own camera.
        void Fly(Drone q, float k, float dt)
        {
            eyes = false;
            onFoe = near = -1;
            shake = Mathf.Max(0, shake - dt * 2.4f);
            rush = 0;
            camera.fieldOfView = Mathf.Lerp(camera.fieldOfView, 74, Num.Ease(10, dt));
            var at = Vector3.Lerp(q.was, q.at, k);
            Vector3 d = Match.Dir(yaw, pitch), place = q.ground ? at + new Vector3(0, Drone.Barrel + 0.16f, 0) : at + d * 0.12f - new Vector3(0, 0.06f, 0);
            if (!Prefs.first)
            {
                var back = q.ground ? -d * 2.6f + new Vector3(0, 1.05f, 0) : -d * 2.1f + new Vector3(0, 0.55f, 0);
                float far = back.magnitude;
                back /= far;
                if (valley.Raycast(at, back, far + 0.2f)) far = Mathf.Max(0.2f, valley.hitT - 0.2f);
                // Roofs are no part of the walls that shots meet
                while (far > 0.3f && valley.TopAt(at.x + back.x * far, at.z + back.z * far) > at.y + back.y * far - 0.15f) far -= 0.2f;
                place = at + back * far;
            }
            var turn = See(place, pitch + Rnd(-1, 1) * shake * 0.03f, yaw + Rnd(-1, 1) * shake * 0.03f);
            forward = turn * Vector3.back;
            effects.Watch(place, turn * Vector3.right, turn * Vector3.up);
            sounds.Watch(place, turn * Vector3.right);
            town.Look(place);
            wasLook = new Vector2(yaw, pitch);
            if (!q.ground || q != me.flies) return;
            // The gun aims at whatever is under the crosshair
            float ahead = Mathf.Max(0, Vector3.Dot(q.Muzzle - place, d)) + 0.4f, reach = valley.Raycast(place + d * ahead, d, 60) ? valley.hitT : 60;
            foreach (var o in fight.fighters)
            {
                if (o.squad == me.squad || !o.alive || o.Inside) continue;
                var to = Vector3.Lerp(o.was, o.Place, k) + new Vector3(0, 1 - o.Low * 0.6f, 0) - place - d * ahead;
                float m = Vector3.Dot(to, d);
                if (m > 0 && m < reach && (to - d * m).magnitude < 0.9f) { reach = m; onFoe = o.id; }
            }
            foeFar = reach;
            var aim = place + d * (ahead + reach) - (at + new Vector3(0, Drone.Barrel, 0));
            me.aimYaw = Mathf.Atan2(-aim.x, -aim.z);
            me.aimPitch = Mathf.Atan2(aim.y, Num.Long(aim.x, aim.z));
        }

        /// Until when everybody stays in the picture. Whoever steps behind a corner for a moment does not flicker.
        readonly float[] shows = new float[Match.Squad * 2];

        bool Shows(int n, Vector3 eye, Vector3 at)
        {
            if (town.Sees(eye, at, 1.8f)) shows[n] = clock + 0.25f;
            return shows[n] > clock;
        }

        void Draw(float k, float dt)
        {
            for (int n = 0; n < blaze.Length; n++)
            {
                if ((blaze[n] -= dt) <= 0) continue;
                var who = fight.fighters[n];
                sounds.Loop(1, new Vector3(who.x, who.y + 1.3f, who.z), 0.9f, 1, who == focus);
                bool own = eyes && who == focus;
                var from = own ? hands.Muzzle : soldiers[n].Muzzle;
                if (!who.alive || !(own || soldiers[n].visible || town.InSight(from.x, from.z))) continue;
                // Fire ends where a wall is
                var way = Match.Dir(who.aimYaw, who.aimPitch);
                float reach = who.hand.w.reach, far = valley.Raycast(from, way, reach) ? Mathf.Max(0.6f, valley.hitT) : reach;
                int many = Mathf.CeilToInt(Mathf.Min(0.1f, dt) * 40);
                for (int q = 0; q < many; q++) effects.Blaze(from + way * (Mathf.Min(0.1f, dt) * 19 * ((q + Rnd(0, 1)) / many - 1)), (way + new Vector3(Rnd(-1, 1), Rnd(-1, 1), Rnd(-1, 1)) * 0.06f).normalized, far, 0.9f);
                effects.Flash(from, 0.12f);
            }
            var c = camera.transform.position;
            float near = Near;
            // In a crowd only the closest ones are drawn in every detail
            fars.Clear();
            foreach (var s in soldiers) if (s.visible) fars.Add((s.root.transform.position - c).magnitude);
            fars.Sort();
            float fine = fars.Count > Fine ? fars[Fine] : float.PositiveInfinity;
            foreach (var s in soldiers)
            {
                var f = s.f;
                bool own = f == me && f.alive && me.human && me.flies == null;
                var at = Vector3.Lerp(f.was, f.Place, k);
                if ((at - f.was).sqrMagnitude > 9) at = f.Place;
                // They ride with the picture of the vehicle, which runs between two steps as well
                if (f.Exposed && Drives == f.car && f == focus && Sight(f.car)) at.y -= 50;
                var to = at - c;
                float far = to.magnitude;
                bool seen = f.Inside || fight.Hides(f) ? false : f == focus ? !eyes : (Vector3.Dot(to, forward) > -2 && Shows(f.id, c, at)) || above.Sees(at.x, at.z), cloak = f.Uses("cloak");
                float faint = !cloak ? 0 : f.squad == me.squad ? 0.55f : f.Unseen(focus.x, focus.z) ? 0.97f : 0.7f;
                s.Update(at, own ? yaw : Num.Between(f.wasYaw, f.yaw, k), own ? pitch : Mathf.Lerp(f.wasPitch, f.pitch, k), dt, seen, far < fine || f == focus ? far / near : float.PositiveInfinity, faint);
                if (s.visible && s.Glows && faint < 0.8f && far < 60) effects.Glow(s.Blade(Soldier.Foot), s.Blade(Soldier.Tip), s.Cuts);
                if (s.stepped)
                {
                    if (own) sounds.Own("step");
                    else if (far < 26.5f && !cloak && !f.kind.ninja) sounds.At("step", at);
                }
                if (f.alive && f.lift) sounds.Loop(1, at, f.hover ? 0.4f : 0.65f, f.hover ? 0.8f : 1.15f, f == focus);
                if (f.alive && f.flies != null) sounds.Loop(0, f.flies.at, (f == focus ? 0.28f : 0.8f) * (f.flies.ground ? 0.6f : 1), (f.flies.ground ? 0.42f : 1) + f.flies.v.magnitude * (f.flies.ground ? 0.045f : 0.018f), f == focus);
                if (f == focus && Flown is Drone own2) { float weak = own2.Weak(f.Place); if (weak > 0) sounds.Crackle(weak); }
                if (s.visible && f.car == null && far < 40 && faint < 0.8f) effects.Shade(at, f.alive ? 0.62f : 0.85f);
            }
            Guises(k);
            if (eyes && hands.Glows) effects.Glow(hands.On(Soldier.Foot), hands.On(Soldier.Tip), hands.Cuts, 0.75f);
            garage.Update(fight, k, dt, c, Drives, Drives != null && Sight(Drives));
            shake = Mathf.Max(shake, garage.Quake);
            Warn(dt);
            Bomb(k, dt);
            gadgets.Update(fight, k, dt, me.squad, eyes ? focus.id : -1, Prefs.first ? Flown : null, Night);
            town.Night(Night, fight.Smoked(focus), dt);
            if (Flown is Drone { ground: false } bird && bird.bombs > 0)
            {
                // Where a bomb would fall
                var q = new Match.Shell { at = bird.at - new Vector3(0, 0.3f, 0), v = new Vector3(bird.v.x * 0.6f, -2, bird.v.z * 0.6f), fuse = 5, contact = true, drops = true };
                for (int n = 0; n < 90; n++) { if (fight.Drift(q, Match.Tick) || valley.TopAt(q.at.x, q.at.z) > q.at.y) break; if (n % 3 == 1) effects.Dot(q.at, 0.05f, new Color(1, 0.75f, 0.3f, 0.6f)); }
                target = q.at;
            }
            if (me.arming && me.human)
            {
                // Where a grenade would fly
                var q = new Match.Shell();
                var nade = rules.nades[controls.kind];
                Match.TossFrom(me, q, nade.speed);
                for (int n = 0; n < 48; n++)
                {
                    if (fight.Drift(q, Match.Tick) && nade.splat) break;
                    if (n % 2 == 1) effects.Dot(q.at, 0.07f, new Color(1, 0.75f, 0.3f, 0.9f));
                }
            }
            foreach (var q in fight.shells) if (q.contact && !q.drops) sounds.Flies(q.at);
            town.Flags(fight.flags, dt);
            if (fight.tick % 10 == 0) town.Boxes(fight.boxes);
            effects.Update(dt);
        }

        public void Close()
        {
            if (net != null) { net.started -= Reseat; net.paid -= Paid; }
            foreach (var s in soldiers) s.Remove();
            hands.Close();
            sounds.air = "";
            sounds.Hush();
            controls.Flying = false;
            gadgets.Close();
            garage.Close();
            above.Close();
            effects.Close();
            hud.Remove();
            chart.Remove();
            town.Remove();
            controls.Give(false);
            controls.menu = controls.view = controls.bench = () => { };
            controls.testing = false;
            controls.many = _ => 0;
            controls.watch = _ => { };
        }
    }
}
