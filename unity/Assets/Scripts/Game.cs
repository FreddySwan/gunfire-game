using System.Collections.Generic;
using System.Diagnostics;
using UnityEngine;

namespace Gunfire
{
    /// Ties everything together: runs the match at an even pace, turns input into wishes of the player, and shows what came out.
    public class Game
    {
        public readonly Valley valley;
        public readonly Town town;
        public Match fight;
        public Fighter me;
        /// Whoever the camera follows: the player, or a team-mate while they are out.
        public Fighter focus;
        public readonly Camera camera;
        public readonly Controls controls;
        public readonly Sounds sounds;
        readonly Effects effects;
        public readonly Meter meter;
        readonly Hud hud;
        readonly Menu menu;
        public float sens = 1, yaw, pitch;
        /// Enemy below the crosshair, or -1, the point to go for, and where the player wants to come back.
        public int onFoe = -1, goal, returnAt = -1;
        /// Enemies that the team sees right now.
        public readonly bool[] spotted = new bool[Match.Squad * 2];

        readonly Soldier.Kit kit;
        readonly List<Soldier> soldiers = new();
        readonly List<object> guns, names;
        readonly MeshRenderer[] frags = new MeshRenderer[4];
        readonly Rig rig = new();
        readonly List<(float at, string name)> later = new();
        readonly bool demo;
        float acc, yawTo, pitchTo, softYaw, softPitch, kickRest = 9, assist, foeT, foeFar, rush, shake, over, emptyT, clock;
        Vector2 kick, kickTo, nearOff;
        int near = -1;
        bool paused;
        Vector3 forward;

        static float Rnd(float a, float b) => Random.Range(a, b);

        /// With `demo` bots play for everybody.
        public Game(Canvas canvas, Camera cam, bool demo, bool touch)
        {
            this.demo = demo;
            camera = cam;
            var p = new Pack("Baked/valley");
            names = Pack.L(p.head["names"]);
            valley = new Valley(p);
            town = new Town(p, valley);
            var frag = p.Shape(p.head["frag"]);
            p.Close();
            var q = new Pack("Baked/men");
            kit = new Soldier.Kit(q);
            guns = Pack.L(q.head["weapons"]);
            q.Close();
            effects = new Effects(valley, town);
            for (int k = 0; k < frags.Length; k++) { frags[k] = town.Add(frag, town.surface); frags[k].enabled = false; }
            sounds = new Sounds();
            controls = new Controls(touch) { menu = () => Pause(!paused) };
            meter = new Meter(Application.isMobilePlatform && Application.platform != RuntimePlatform.WebGLPlayer);
            hud = new Hud(this, canvas);
            menu = new Menu(this, canvas);
            Start();
        }

        void Start()
        {
            foreach (var s in soldiers) s.Remove();
            soldiers.Clear();
            fight = new Match(valley, guns, names);
            me = fight.fighters[0];
            me.human = !demo;
            me.name = "Ти";
            focus = me;
            foreach (var f in fight.fighters) soldiers.Add(new Soldier(kit, f));
            Face(me.yaw);
            rig.Reset(me.y);
            over = 0;
            hud.Reset();
            meter.Clear();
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
            if (fight.phase == Phase.Done && !on) return;
            paused = on;
            controls.Clear();
            controls.active = !on;
            if (on) { Cursor.lockState = CursorLockMode.None; menu.Open("Пауза", "Пробна гра на Unity: одна мапа, один клас, боти", false); }
            else menu.Close();
        }

        public bool Paused => paused;

        /// Lets the match run on without a picture, for tests.
        public void Skip(float to)
        {
            while (fight.time < to && fight.phase != Phase.Done) { fight.Step(); }
            focus = me.alive ? me : Mate();
            rig.Reset(focus.y);
            Face(focus.yaw);
        }

        static double Since(long t) => (Stopwatch.GetTimestamp() - t) * 1000.0 / Stopwatch.Frequency;

        public void Frame(float raw, bool resized)
        {
            long began = Stopwatch.GetTimestamp();
            float dt = Mathf.Min(raw, 0.1f);
            if (resized) { controls.Place(); hud.Again(); }
            controls.Update();
            if (paused) { menu.Update(controls.taps, resized); meter.Frame(raw, 0, 0, false); return; }
            if (!me.alive)
                foreach (var t in controls.taps)
                    foreach (var p in hud.places) if (p.box.Contains(t)) { returnAt = p.at; sounds.Own("click"); }
            clock += dt;
            for (int k = later.Count - 1; k >= 0; k--)
                if (later[k].at <= clock) { if (me.reload > 0) sounds.Own(later[k].name); later.RemoveAt(k); }
            Look(dt);
            acc += dt;
            long sim = Stopwatch.GetTimestamp();
            int turns = 0;
            for (; acc >= Match.Tick && turns < 4; turns++) { acc -= Match.Tick; Step(); }
            if (turns == 4) acc = 0;
            double simMs = Since(sim);
            float between = Mathf.Clamp01(acc / Match.Tick);
            Watch(between, dt);
            Draw(between, dt);
            hud.Update(dt);
            if (fight.phase == Phase.Done)
            {
                over += dt;
                if (over > 2)
                {
                    paused = true;
                    controls.Clear();
                    controls.active = false;
                    Cursor.lockState = CursorLockMode.None;
                    menu.Open(fight.winner == me.squad ? "Перемога!" : "Поразка", $"Рахунок {fight.score[0]} : {fight.score[1]}. Нокаутів: {me.kills}, програв сутичок: {me.deaths}", true);
                }
            }
            meter.Frame(raw, (float)Since(began), (float)simMs, fight.phase == Phase.Live);
        }

        /// Turns the view: input, help for thumbs, and the push of shots.
        void Look(float dt)
        {
            bool help = controls.touch && me.alive && fight.phase == Phase.Live;
            assist += ((help && near >= 0 ? 1 : 0) - assist) * Num.Ease(9, dt);
            float speed = sens / (controls.zoom ? fight.GunOf(me).zoom : 1) * (1 - 0.4f * assist);
            var turn = controls.look * speed;
            controls.look = Vector2.zero;
            yawTo -= turn.x;
            pitchTo -= turn.y;
            if (help && near >= 0 && (controls.move != Vector2.zero || Mathf.Abs(turn.x) > 0.0005f))
            {
                yawTo += nearOff.x * Num.Ease(3, dt) * assist;
                pitchTo += nearOff.y * Num.Ease(2, dt) * assist;
            }
            pitchTo = Mathf.Clamp(pitchTo, -1.4f, 1.4f);
            float far = Mathf.Min(1, Num.Long(yawTo - softYaw, pitchTo - softPitch) / 0.12f), k = Num.Ease(controls.touch ? 15 + 24 * far : 34 + 50 * far, dt);
            softYaw += (yawTo - softYaw) * k;
            softPitch += (pitchTo - softPitch) * k;
            kickRest += dt;
            kickTo *= Mathf.Exp(-dt * (kickRest > 0.14f ? 6.5f : 1.4f));
            kick += (kickTo - kick) * Num.Ease(26, dt);
            yaw = softYaw + kick.x;
            pitch = Mathf.Min(1.45f, softPitch + kick.y);
        }

        /// One step of the match, with the wishes of the player.
        void Step()
        {
            if (me.human)
            {
                me.yaw = yaw;
                me.pitch = pitch;
                me.mx = controls.move.x;
                me.mz = controls.move.y;
                // On a touch screen the weapon fires by itself once the crosshair has been on somebody for a moment
                foeT = controls.touch && onFoe >= 0 && foeFar < fight.GunOf(me).reach * 0.8f && me.ammo[me.slot] > 0 ? foeT + Match.Tick : 0;
                bool fire = controls[Key.Fire] || foeT > 0.13f;
                Keys If(bool on, Keys k) => on ? k : Keys.None;
                me.keys = If(fire, Keys.Fire) | If(controls[Key.Jump], Keys.Jump) | If(controls[Key.Reload], Keys.Reload) | If(controls.toss, Keys.Toss) | If(controls[Key.Slide], Keys.Slide)
                    | If(controls[Key.Crouch], Keys.Crouch) | If(controls[Key.Skill], Keys.Skill) | If(controls.zoom, Keys.Zoom) | If(controls.swap, Keys.Swap);
                controls.toss = controls.swap = false;
                emptyT -= Match.Tick;
                if (fire && me.alive && me.ammo[me.slot] + me.spare[me.slot] <= 0 && emptyT <= 0) { emptyT = 0.4f; sounds.Own("empty"); }
                if (!me.alive && fight.phase == Phase.Live) fight.Deploy(me, fight.CanSpawn(me.squad, returnAt) ? returnAt : -1);
            }
            fight.Step();
            foreach (var e in fight.events) Happened(e);
            if (fight.tick % 6 == 0) Plan();
        }

        /// The closest point that is not ours, and who the team can see.
        void Plan()
        {
            int here = valley.CellAt(me.x, me.z), low = int.MaxValue;
            for (int k = 0; k < fight.flags.Count; k++)
            {
                int far = valley.Distance(k, here) + (fight.flags[k].owner == me.squad ? 400 : 0) - (k == goal ? 6 : 0);
                if (far < low) { low = far; goal = k; }
            }
            System.Array.Clear(spotted, 0, spotted.Length);
            foreach (var f in fight.fighters) if (f.squad == me.squad && f.alive && f.brain.seen != null) spotted[f.brain.seen.id] = true;
            if (onFoe >= 0) spotted[onFoe] = true;
        }

        void Happened(in Happening e)
        {
            var by = fight.fighters[e.by];
            var to = fight.fighters[e.to];
            switch (e.what)
            {
                case What.Shot:
                    var s = soldiers[e.by];
                    s.Shot();
                    if (by == me)
                    {
                        sounds.Own(e.n == 0 ? "s16" : "s14");
                        var g = fight.guns[e.n];
                        float k = (controls.zoom ? 0.7f : 1) * (controls.touch ? 0.8f : 1) * (Num.Long(me.vx, me.vz) > 3 ? 1.2f : 1) * (1 - 0.2f * me.crouch);
                        kickTo.y = Mathf.Min(0.32f, kickTo.y + g.kick * k);
                        kickTo.x += Rnd(-1, 1) * g.sway * k;
                        kickRest = 0;
                    }
                    else sounds.Shot(e.n, e.a);
                    var from = s.Muzzle();
                    // Nobody sees shots that start and end out of sight
                    bool close = town.InSight(from.x, from.z);
                    if (close && s.visible) effects.Flash(from, e.n == 0 ? 0.3f : 0.22f);
                    if (close || town.InSight(e.b.x, e.b.z)) effects.Bullet(from, e.b, e.normal, e.n == 0);
                    break;
                case What.Hit:
                    var source = new Vector3(by.x, by.y + 1.4f, by.z);
                    soldiers[e.to].Struck(e.head, source);
                    if (town.InSight(to.x, to.z)) effects.Struck(e.a, source);
                    if (by == me && to != me)
                    {
                        hud.Mark(e.head, false);
                        hud.Number(new Vector3(to.x, to.y + 1.5f, to.z), e.d, e.head);
                        sounds.Own(e.head ? "head" : "hit");
                    }
                    if (to == me) { hud.Hurt(e.d, source); sounds.Own("hurt"); shake = Mathf.Min(1, shake + 0.12f + e.d / 130); }
                    break;
                case What.Ko:
                    hud.Feed(by, to, e.n, e.head);
                    sounds.At("ko", new Vector3(to.x, to.y + 1, to.z));
                    if (to == me)
                    {
                        hud.Banner("Нокаут", by == me ? "" : "Тебе вибив " + by.name, 2.2f);
                        controls.Clear();
                        returnAt = me.brain.Landing(fight, me);
                        focus = Mate();
                    }
                    else if (by == me) { hud.Mark(e.head, true); hud.Banner("Вибито!", to.name, 1.1f); sounds.Own("kill"); }
                    break;
                case What.Spawn:
                    if (by == me) { focus = me; Face(me.yaw); rig.Reset(me.y); }
                    break;
                case What.Boom:
                    effects.Boom(e.a);
                    sounds.At("boom", e.a);
                    shake = Mathf.Max(shake, 1.2f - (camera.transform.position - e.a).magnitude / 14);
                    break;
                case What.Take:
                    bool ours = e.by == me.squad;
                    hud.Banner(ours ? $"Точка {Hud.Letters[e.n]} ваша" : $"Точку {Hud.Letters[e.n]} втрачено");
                    sounds.Own(ours ? "ammo" : "lose", 0.6f);
                    break;
                case What.Free:
                    if (e.by != me.squad) hud.Toast("Вороги захоплюють точку " + Hud.Letters[e.n]);
                    break;
                case What.Live: hud.Banner("Вперед!", "Захоплюйте й утримуйте точки", 2.2f); sounds.Own("live"); break;
                case What.Done:
                    sounds.Own(e.by == me.squad ? "win" : "lose");
                    hud.Banner(e.by == me.squad ? "Перемога!" : "Поразка", "", 2.5f);
                    break;
                case What.Ammo:
                    if (by == me) { hud.Toast("Набої поповнено"); sounds.Own("ammo"); }
                    break;
                case What.Reload:
                    if (by != me) break;
                    string n = me.slot == 1 ? "0" : "1";
                    float time = fight.GunOf(me).reload;
                    sounds.Own("out" + n);
                    later.Add((clock + time * 0.55f, "in" + n));
                    later.Add((clock + time * 0.83f, "act" + n));
                    break;
                case What.Dash: Moved("dash", by); break;
                case What.Slide: Moved("slide", by); break;
                case What.Jump: Moved("jump", by); break;
                case What.Toss: Moved("toss", by); break;
            }
        }

        void Moved(string name, Fighter f)
        {
            if (f == me) sounds.Own(name);
            else sounds.At(name, new Vector3(f.x, f.y + 1, f.z));
            if (name != "dash" || !town.InSight(f.x, f.z)) return;
            for (int k = 0; k < 5; k++)
                effects.Puff(new Vector3(f.x + Rnd(-0.5f, 0.5f), f.y + 0.2f + k * 0.2f, f.z + Rnd(-0.5f, 0.5f)), new Vector3(-f.vx, 2, -f.vz) * 0.06f, 0.2f, 0.5f, new Color(0.5f, 0.47f, 0.4f, 0.4f));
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
            if (!me.alive && (!focus.alive || focus == me) && fight.phase == Phase.Live && me.down > 1.2f) { focus = Mate(); rig.Reset(focus.y); }
            var f = focus;
            var at = Vector3.Lerp(f.was, f.Place, k);
            if (f != me || demo)
            {
                float e = Num.Ease(6, dt);
                yaw = yawTo = softYaw = Num.Between(softYaw, f.yaw, e);
                pitch = pitchTo = softPitch = Mathf.Lerp(softPitch, f.pitch, e);
            }
            bool zoomed = controls.zoom && f == me && me.alive;
            rig.Third(valley, at, f.Low, yaw, pitch, zoomed, dt);
            float hurry = f.dash > 0 ? 3 : f.slide > 0 ? 1.3f : f.Sprint;
            rush += (hurry - rush) * Num.Ease(f.dash > 0 ? 26 : 9, dt);
            shake = Mathf.Max(0, shake - dt * 2.4f);
            camera.fieldOfView = Mathf.Lerp(camera.fieldOfView, (66 + 6 * rush) / (zoomed ? fight.GunOf(me).zoom : 1), Num.Ease(18, dt));
            // The world is laid out as in the browser game, where a camera looks towards smaller z. Its matrix is set by hand, so nothing has to be mirrored.
            var turn = Quaternion.Euler((pitch + Rnd(-1, 1) * shake * 0.012f) * Mathf.Rad2Deg, (yaw + Rnd(-1, 1) * shake * 0.012f) * Mathf.Rad2Deg, 0);
            camera.transform.SetPositionAndRotation(rig.place, turn);
            camera.worldToCameraMatrix = Matrix4x4.TRS(rig.place, turn, Vector3.one).inverse;
            forward = turn * Vector3.back;
            effects.Watch(rig.place, turn * Vector3.right, turn * Vector3.up);
            sounds.Watch(rig.place, turn * Vector3.right);
            town.Look(rig.place);

            onFoe = near = -1;
            if (!me.alive || !me.human) return;
            var eye = new Vector3(at.x, at.y + 1.5f - me.Low, at.z);
            var d = Match.Dir(yaw, pitch);
            var from = rig.place + d * Mathf.Max(0, Vector3.Dot(eye - rig.place, d));
            float far = valley.Raycast(from, d, 90) ? valley.hitT : 90, best = 0.12f;
            for (int n = Match.Squad; n < Match.Squad * 2; n++)
            {
                var o = fight.fighters[n];
                if (!o.alive) continue;
                var there = Vector3.Lerp(o.was, o.Place, k);
                float low = o.Low;
                var to = there + new Vector3(0, 1 - low * 0.6f, 0) - from;
                float away = to.magnitude;
                if (away > 60 || to.x * d.x + to.z * d.z < 0) continue;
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

        void Draw(float k, float dt)
        {
            var c = rig.place;
            foreach (var s in soldiers)
            {
                var f = s.f;
                bool own = f == me && f.alive && me.human;
                var at = Vector3.Lerp(f.was, f.Place, k);
                if ((at - f.was).sqrMagnitude > 9) at = f.Place;
                var to = at - c;
                float far = to.magnitude;
                bool seen = f == focus ? rig.back >= 0.7f : Vector3.Dot(to, forward) > -2 && town.InSight(at.x, at.z);
                s.Update(at, own ? yaw : Num.Between(f.wasYaw, f.yaw, k), own ? pitch : Mathf.Lerp(f.wasPitch, f.pitch, k), dt, seen, controls.zoom ? far / fight.GunOf(me).zoom : far);
                if (s.stepped)
                {
                    if (own) sounds.Own("step");
                    else if (far < 26.5f) sounds.At("step", at, 1.6f);
                }
                if (s.visible && far < 40) effects.Shade(at, f.alive ? 0.62f : 0.85f);
            }
            for (int n = 0; n < frags.Length; n++)
            {
                bool on = frags[n].enabled = n < fight.frags.Count;
                if (!on) continue;
                frags[n].transform.position = Vector3.Lerp(fight.frags[n].was, fight.frags[n].at, k);
                frags[n].transform.Rotate(dt * 9 * Mathf.Rad2Deg, 0, 0);
            }
            if (controls[Key.Frag] && me.alive && me.frags > 0)
            {
                // Where a grenade would fly
                var q = new Match.Frag();
                Match.TossFrom(me, q);
                for (int n = 0; n < 44; n++)
                {
                    fight.Drift(q, Match.Tick);
                    if (n % 2 == 1) effects.Dot(q.at, 0.07f, new Color(1, 0.75f, 0.3f, 0.9f));
                }
            }
            town.Flags(fight.flags, dt);
            if (fight.tick % 10 == 0) town.Boxes(fight.boxes);
            effects.Update(dt);
        }

        public void Close() => effects.Close();
    }
}
