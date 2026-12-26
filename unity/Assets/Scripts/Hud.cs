using System.Collections.Generic;
using UnityEngine;
using static Gunfire.Flat;
using static Gunfire.Words;

namespace Gunfire
{
    using Chip = Controls.Chip;

    /// Everything flat during a fight. Places, sizes and colours are those of src/client/hud.css and hud.ts of the browser game, in the points of a page.
    /// Only the buttons for thumbs lie elsewhere, see Layout. The crosshair and signs are drawn for every picture, messages, score and map twenty
    /// times a second, health and weapons ten times.
    public partial class Hud
    {
        static readonly Color G1 = Num.Hex(0x141811, 0.72f), G2 = Num.Hex(0x141811, 0.5f), Ink = Num.Hex(0x1b1e1f), Paper = Num.Hex(0xece6d3), Amber = Num.Hex(0xe9a92c), Btn = Num.Hex(0x56613d), Bad = Num.Hex(0xff6a4d),
            Low = Num.Hex(0xff8a70), Ice = Num.Hex(0x8fd8ff), Line2 = Num.Hex(0xfff6de, 0.55f);
        static readonly Color[] Held = { Num.Hex(0x5d6055), Num.Hex(0xb8561f), Num.Hex(0x2f6f9f) }, Leans = { Num.Hex(0xe6e1d0), Num.Hex(0xff9a5c), Num.Hex(0x8cc8f5) }, Mapped = { Num.Hex(0xe6e1d0), Num.Hex(0xd0682f), Num.Hex(0x4d8fc6) },
            Runs = { Num.Hex(0xd0682f), Num.Hex(0x4d8fc6) }, Inks = { Num.Hex(0xf2b78c), Num.Hex(0xa5cfec) }, Heads = { Num.Hex(0xbb622c), Num.Hex(0x3f6f94) };
        static readonly Vector2[] Corners = { new(1, 1), new(-1, 1), new(1, -1), new(-1, -1) };
        const float Quarter = Mathf.PI / 2, Tau = Num.Tau;

        /// What a hit did, from weakest to strongest. A stronger mark is not covered by a weaker one that comes right after it.
        public enum Blow { Metal, Guard, Armor, Plain, Head, Lucky, Ko }
        static readonly Color[] Marks = { Num.Hex(0xaeb4ac), Num.Hex(0x7fd0ff), Num.Hex(0xa9d4ff), Color.white, Num.Hex(0xff9d3c), Amber, Num.Hex(0xff4a2e) },
            Cards = { Num.Hex(0xc9cec5), Num.Hex(0x7fd0ff), Num.Hex(0xb9dcff), Color.white, Num.Hex(0xff9d3c), Amber, Num.Hex(0xff5a3c) };
        /// Seconds a number stays beside a target after the last hit. Hits within that time add up.
        const float Stay = 1.25f;

        class Card { public int id, sum; public float t, hp, ghost, armor, pop; public Blow kind; public Vector3 at; public bool gone; }
        class Hit { public Vector3 from; public float t, wide; public bool armor; }

        readonly Game game;
        readonly Flat glass, panels, messages, top;
        bool looked, hinted;
        float toastFor = 2.4f;
        readonly Texture2D plan;
        /// By place in the match.
        readonly Person[] people = new Person[Match.Squad * 2];
        readonly float[] run = new float[2];
        float wait, turn, now, lag = 100, right = 34, bannerT, toastT, gainT, gainAt, markT, markFor, markSize, hurt, beat, gap = 10, killedT, noteT, fullT, delay, w, h, l, r, b;
        int moved, gained, killedW, killedHp;
        string banner = "", sub = "", toast = "", note = "", noteText = "";
        float noteK;
        bool noteDone, full = true, tight, narrow, middle;
        Blow mark;
        Fighter killer;
        readonly List<(Fighter by, Fighter to, int w, bool head, bool lucky, float at)> feed = new();
        readonly List<Card> cards = new();
        readonly List<Hit> hits = new();
        readonly List<Vector2> taken = new();
        Matrix4x4 view;

        public Hud(Game g, Canvas canvas)
        {
            game = g;
            glass = new Flat(canvas, "Glass");
            panels = new Flat(canvas, "Panels");
            messages = new Flat(canvas, "Messages");
            top = new Flat(canvas, "Hud");
            plan = Plan(g.valley);
        }

        /// The map from above, large enough to follow somebody around on. The menus keep a smaller one, one point for each square.
        static Texture2D Plan(Valley v)
        {
            const int s = 8;
            var tiny = new Color32[v.w * v.h];
            var px = new Color32[tiny.Length * s * s];
            void Fill(int x, int y, int w, int h, Color32 c)
            {
                // The first line of a texture is its lowest
                for (int j = Mathf.Max(0, y); j < Mathf.Min(v.h * s, y + h); j++) for (int i = Mathf.Max(0, x); i < Mathf.Min(v.w * s, x + w); i++) px[(v.h * s - 1 - j) * v.w * s + i] = c;
            }
            for (int c = 0; c < tiny.Length; c++)
            {
                bool wall = v.heights[c] == Valley.Wall;
                Color32 q = v.heights[c] != v.floors[c] ? Num.Hex(0x7b8068) : v.floors[c] > 0 ? (v.floors[c] > 1 ? Num.Hex(0xded6bb) : Num.Hex(0xa89a74)) : v.kinds[c] == 1 ? Num.Hex(0x9bdcf2) : v.kinds[c] == 2 ? Amber : v.kinds[c] == 3 ? Num.Hex(0x96938a) : v.kinds[c] == 4 ? Num.Hex(v.white ? 0xb9b6ac : 0xa8956a) : Num.Hex(v.white ? 0xdfe4e6 : 0xc3b892);
                tiny[c] = wall ? Num.Hex(0x474d49) : q;
                Fill(c % v.w * s, c / v.w * s, s, s, wall ? new Color32(32, 37, 27, 0) : q);
            }
            for (int c = 0; c < tiny.Length; c++)
                for (int n = 0; n < 2; n++)
                    if (v.Fenced(c, n) != 0) Fill(c % v.w * s - (n == 0 ? 1 : 0), c / v.w * s - (n == 1 ? 1 : 0), n == 1 ? s : 2, n == 1 ? 2 : s, Num.Hex(0x6b5f45));
            SetMap(v.w, v.h, tiny);
            var t = new Texture2D(v.w * s, v.h * s, TextureFormat.RGBA32, true) { wrapMode = TextureWrapMode.Clamp, anisoLevel = 0 };
            t.SetPixels32(px);
            t.Apply(true, true);
            return t;
        }

        public void Hide() => panels.Visible = messages.Visible = top.Visible = false;
        public void Remove() { panels.Remove(); messages.Remove(); top.Remove(); Object.Destroy(plan); }

        /// Everybody's badge and level for this match.
        public void Cast()
        {
            var all = game.fight.fighters;
            var told = game.net?.go != null && game.net.go.TryGetValue("people", out var o) ? o as List<object> : null;
            for (int k = 0; k < people.Length && k < all.Count; k++)
            {
                if (told != null && k < told.Count && told[k] is Dictionary<string, object> p) people[k] = Person.Of(p.GetValueOrDefault("badge"), Pack.I(p.GetValueOrDefault("level", 0.0)));
                else if (all[k] == game.me && game.me.human) people[k] = Person.Of(game.bag.p?.GetValueOrDefault("badge"), game.bag.p != null ? Bag.LevelOf(game.bag.N("xp")) : 0);
                else people[k] = Person.Bot(all[k].name);
            }
        }

        public void Banner(string text, string more = "", float time = 2.5f) { banner = text; sub = more; bannerT = text != "" ? time : 0; turn = 0; }
        public void Toast(string text) { toast = text; toastT = toastFor = 2.4f; }
        /// Points for something the player did.
        public void Gain(int n) { gained = gainT > 0 ? gained + n : n; gainT = 1.6f; gainAt = now; }
        public void Feed(Fighter by, Fighter to, int w, bool head, bool lucky) { feed.Add((by, to, w, head, lucky, now)); if (feed.Count > 4) feed.RemoveAt(0); }
        /// The player was hit: red comes in from the edges, spots land on the side it came from, and the numbers fly off the health.
        public void Hurt(float d, float soaked, Vector3 from)
        {
            hurt = Mathf.Min(1, hurt + 0.4f + d / 45);
            struck = 1;
            void Lose(float n, bool armor)
            {
                if (n < 0.5f) return;
                var q = losses.Find(o => o.armor == armor && o.t < 0.35f);
                if (q == null) losses.Add(q = new Loss { armor = armor });
                q.sum += n;
                q.pop = 0.16f;
            }
            Lose(d, false);
            Lose(soaked, true);
            if (d < 1) return;
            float way = -Quarter - Num.Turn(game.yaw, Mathf.Atan2(-(from.x - game.me.x), -(from.z - game.me.z)));
            for (int k = Mathf.Min(5, 2 + (int)(d / 16)); k > 0 && spots.Count < 16; k--)
                spots.Add(new Spot { way = way + Random.Range(-0.6f, 0.6f), far = Random.Range(0.86f, 1.05f), size = Random.Range(14f, 30f) + d * 0.35f, turn = Random.Range(0, Tau), t = Random.Range(1.6f, 2.4f) });
        }
        class Loss { public float sum, t, pop; public bool armor; }
        class Spot { public float way, far, size, turn, t; }
        readonly List<Loss> losses = new();
        readonly List<Spot> spots = new();
        /// Falls from 1 to 0 right after a hit.
        float struck;
        /// Who knocked the player out, with what, and how much health they had left. Nobody hides it.
        public void OutBy(Fighter by, int w = 0) { killer = by; killedW = w; killedHp = by == null ? 0 : Mathf.Max(0, Mathf.CeilToInt(by.hp)); killedT = by == null ? 0 : 4.5f; }
        /// A mission came closer: how far it is, and what it asks for.
        public void Note(string count, string text, float k, bool done) { note = count; noteText = text; noteK = k; noteDone = done; noteT = 2.6f; }

        /// Remembers where a hit came from. An arc around the crosshair points there for a moment.
        public void From(Vector3 at, float d, bool soaked)
        {
            var q = hits.Find(o => Num.Long(o.from.x - at.x, o.from.z - at.z) < 2);
            if (q == null) hits.Add(q = new Hit());
            (q.from, q.armor, q.wide, q.t) = (at, soaked, Mathf.Min(40, 16 + d * 0.5f) * Mathf.Deg2Rad, 1.1f + Mathf.Min(0.9f, d / 50));
        }

        /// Four ticks around the crosshair. They open wider the more a hit did.
        public void Mark(Blow kind, float d = 20)
        {
            float hold = markFor - markT;
            if (markT > 0 && kind < mark && hold < (mark == Blow.Ko ? 0.5f : mark >= Blow.Head ? 0.22f : 0.1f)) return;
            mark = kind;
            markSize = kind == Blow.Ko ? 1.5f : 0.85f + Mathf.Min(0.55f, d / 110);
            markT = markFor = kind == Blow.Ko ? 0.55f : kind is Blow.Head or Blow.Lucky ? 0.4f : 0.32f;
        }

        /// A number beside a target. `left` and `armor` are what remains, from 0 to 1.
        public void Number(int id, float d, Blow kind, Vector3 at, float left, float armor)
        {
            var c = cards.Find(q => q.id == id);
            if (c == null) cards.Add(c = new Card { id = id, ghost = 1 });
            c.sum += Mathf.RoundToInt(d);
            (c.t, c.pop, c.kind, c.at, c.hp, c.armor, c.gone) = (Stay, 0.17f, kind, at, Mathf.Clamp01(left), Mathf.Clamp01(armor), false);
        }

        public void Out(int id)
        {
            var c = cards.Find(q => q.id == id);
            if (c == null) return;
            (c.t, c.gone, c.kind, c.hp, c.armor) = (0.8f, true, Blow.Ko, 0, 0);
        }

        public void Reset()
        {
            feed.Clear();
            cards.Clear();
            hits.Clear();
            losses.Clear();
            spots.Clear();
            killer = null;
            bannerT = toastT = gainT = hurt = markT = killedT = noteT = 0;
            Cast();
        }

        /// Draws the panels again at once, after the window has changed.
        public void Again() => wait = turn = 0;

        public void Update(float dt)
        {
            now += dt;
            bannerT -= dt;
            toastT -= dt;
            gainT -= dt;
            markT -= dt;
            killedT -= dt;
            noteT -= dt;
            fullT -= dt;
            hurt = Mathf.Max(0, hurt - dt * 1.7f);
            struck = Mathf.Max(0, struck - dt * 5);
            foreach (var q in losses) { q.t += dt; q.pop -= dt; }
            losses.RemoveAll(q => q.t > 1.2f);
            foreach (var q in spots) q.t -= dt;
            spots.RemoveAll(q => q.t <= 0);
            float real = game.me.hp;
            lag = real >= lag ? real : Mathf.Max(real, lag - dt * 55);
            if (game.net != null && game.net.ping > 0) delay = delay > 0 ? delay + (game.net.ping - delay) * Num.Ease(0.8f, dt) : game.net.ping;
            feed.RemoveAll(q => q.at + 5.5f <= now);
            foreach (var q in cards) { q.t -= dt; q.pop -= dt; q.ghost = Mathf.Max(q.hp, q.ghost - dt * 2.4f); }
            cards.RemoveAll(q => q.t <= 0);
            foreach (var q in hits) q.t -= dt;
            hits.RemoveAll(q => q.t <= 0);
            if (moved != Moved) { moved = Moved; Again(); }
            // The screens for choosing a class and for the pause lie over all of this
            bool shown = !game.deploy.open && !game.Paused;
            if (panels.Visible != shown) { glass.Visible = panels.Visible = messages.Visible = top.Visible = shown; Again(); }
            if (!shown) return;
            if (!hinted && !game.Hunt && game.controls.touch && Alive && game.fight.phase == Phase.Live && toastT <= 0)
            {
                // Told in the first matches only
                hinted = true;
                int told = PlayerPrefs.GetInt("hinted", 0);
                if (told < 3) { PlayerPrefs.SetInt("hinted", told + 1); Toast(T("Hold the weapon or grenade button to choose another one")); toastT = toastFor = 5; }
            }
            Points();
            Measure();
            if (game.scope > 0 || looked) { looked = game.scope > 0; if (looked) { if (game.me.hand.w.hunts) Seeker(glass); else Scope(glass); } glass.Show(); }
            wait -= dt;
            if (wait <= 0) { wait = 0.1f; Panels(panels); panels.Show(); }
            turn -= dt;
            if (turn <= 0) { turn = 0.05f; Messages(messages); messages.Show(); }
            Top(top, dt);
            top.Show();
            Units();
        }

        /// The edges, and which of the rules for small screens hold.
        void Measure()
        {
            w = Size.x;
            h = Size.y;
            l = Mathf.Max(12, Aside);
            r = w - l;
            b = h - Mathf.Max(12, Below);
            tight = h <= 430 && w > h;
            narrow = w <= 760;
            middle = w >= 761 && w <= 900;
        }

        const float U = 8;
        bool Alive => game.me.alive;
        bool Watching => !Alive && game.fight.phase == Phase.Live && game.focus != game.me;
        /// The place of a side or of nobody in the lists of colours.
        public static Color Of(int owner) => Held[owner + 1];

        string Cause(int w) => w >= Match.ByCar && w < Match.ByCar + Make.All.Length ? T(Make.All[w - Match.ByCar].name) : w == Match.ByDrone ? T("Drone") : w == Match.ByRover ? T("Ground drone") : w == Match.BySticky ? T("Sticky bomb") : w == Match.ByPlane ? T("Air strike") : w == Match.BySentry ? T("Sentry gun") : w >= Match.ByNade ? T(game.rules.nades[w - Match.ByNade].name) : w >= 0 ? T(game.rules.guns[w].name) : "";

        /// The picture of a weapon, a grenade or the sentry gun.
        static void Tool(Flat on, int w, Rect at)
        {
            if (w >= Match.ByCar && w < Match.ByCar + Make.All.Length) on.Sign(Make.All[w - Match.ByCar].id, at.center, at.height * 1.3f, Color.white);
            else if (w == Match.BySticky) on.Sign("sticky", at.center, at.height * 1.15f, Color.white);
            else if (w == Match.ByPlane) on.Sign("plane", at.center, at.height * 1.25f, Color.white);
            else if (w == Match.ByRover) on.Sign("rover", at.center, at.height * 1.15f, Color.white);
            else if (w == Match.ByDrone) on.Sign("drone", at.center, at.height * 1.15f, Color.white);
            else if (w == Match.BySentry) on.Small(Stage.SentryAt, at.center, at.height, Color.white);
            else if (w >= Match.ByNade) on.Small(w - Match.ByNade, at.center, at.height, Color.white);
            else on.Gun(w, at, Color.white);
        }

        /// The badge of somebody, with their level on it if there is room.
        void Badge(Flat on, Fighter f, Vector2 at, float s, bool level = false, float a = 1)
        {
            var p = people[f.id];
            var c = Person.Colors[p.color];
            var box = new Rect(at.x - s / 2, at.y - s / 2, s, s);
            float line = s * 0.055f + 1;
            on.Plate(box, p.Frame.With(a), s * 0.3f);
            var inner = new Rect(box.x + line, box.y + line, s - line * 2, s - line * 2);
            on.Plate(inner, c.With(a), s * 0.3f - line * 0.6f);
            if (p.icon == 0) on.Small(Stage.FacesAt + f.squad * game.Faces + f.kind.num, at, inner.width, Color.white.With(a));
            else on.Sign("badge_" + Person.Icons[p.icon], at, s * 0.62f, (p.color == 2 ? Ink : Paper).With(a));
            if (!level || p.level <= 0) return;
            float size = Mathf.Max(10, s * 0.27f), high = size * 1.45f, wide = Mathf.Max(s * 0.42f, Wide(Rubik, p.level.ToString(), size) + s * 0.14f), rim = Mathf.Max(1, s * 0.03f);
            var tag = new Rect(box.xMax + s * 0.09f - wide, box.yMax + s * 0.09f - high, wide, high);
            on.Plate(new Rect(tag.x - rim, tag.y - rim, wide + rim * 2, high + rim * 2), p.Frame.With(a), s * 0.14f);
            on.Plate(tag, Ink.With(a), s * 0.14f);
            on.Line(Rubik, tag.center, p.level.ToString(), size, Color.white.With(a), Side.Middle, false);
        }

        /// A bar whose filled part has round corners too.
        static void Bar(Flat on, Rect at, float k, Color top, Color low, float round)
        {
            float wide = at.width * Mathf.Clamp01(k);
            if (wide <= 0.5f) return;
            on.Fade(new Rect(at.x + Mathf.Min(1.5f, round / 3), at.y, Mathf.Max(0.5f, wide - Mathf.Min(1.5f, round / 3)), at.height), top, low);
        }

        // --- Ten times a second ---

        void Panels(Flat on)
        {
            var me = game.me;
            var c = game.controls;
            c.chips.Clear();
            bool watching = Watching;
            if (!watching)
            {
                Life(on);
                if (me.flies != null) Flight(on, me.flies); else if (me.car != null) Cabin(on, me.car); else if (!game.fight.Hides(me)) Weapon(on);
                if (c.touch) Buttons(on);
                else if (me.car == null || me.car.own == me.id) Skill(on);
            }
            // The two buttons in the corner
            foreach (var key in new[] { Key.View, Key.Menu })
            {
                var at = c.buttons[key].at;
                on.Plate(new Rect(at.x - 21, at.y - 21, 42, 42), G1, 4);
                if (key == Key.Menu) on.Sign("list", at, 26, Color.white);
                else on.Line(Rubik, at, T(Prefs.first ? "3rd" : "1st"), 14, Color.white, Side.Middle);
            }
            // How it runs
            var text = "";
            if (Prefs.rate)
            {
                var m = game.meter;
                text = $"{T("{n} fps", ("n", m.fps))} · CPU {(m.whole > 0 ? m.whole : m.mine):0}";
            }
            if (game.net != null && delay > 0) text += (text != "" ? " · " : "") + T("{n} ms", ("n", Mathf.RoundToInt(delay)));
            if (text != "") on.Line(Rubik, new(tight ? w / 2 - (narrow ? 66 : 80) : r - 100, U + (tight ? 48 : 12) + 8.4f), text, 12, delay > 150 ? Num.Hex(0xff9a80) : delay > 80 ? Amber : Num.Hex(0xb9ffd0), Side.Right);
            // Points, below the map
            float size = c.touch ? 19 : 22, y = c.touch ? U + 114 : U + Mathf.Clamp(w * 0.16f, 150, 236) * 1.125f + 8;
            var points = me.points.ToString();
            on.Plate(new Rect(l, y, 38 + Wide(Russo, points, size), size + 8), G2, 3);
            on.Sign("badge_star", new(l + 16.5f, y + size / 2 + 4), 16, Amber);
            on.Line(Russo, new(l + 29, y + size / 2 + 4), points, size, Amber);
        }

        /// Health, armour and class in the lower left corner.
        void Life(Flat on)
        {
            var me = game.me;
            bool touch = game.controls.touch;
            float max = me.kind.hp, hp = Mathf.Max(0, Mathf.CeilToInt(me.hp));
            bool low = hp < max * 0.35f;
            float size = touch ? 28 : 34, pad = touch ? 4 : 6, x = l + (touch ? 8 : 10), high = size + pad * 2, y = b - high, mid = y + high / 2;
            float num = Mathf.Max(touch ? 50 : 62, Wide(Russo, hp.ToString(), size)), bar = touch ? 84 : 118;
            on.Plate(new Rect(l, y, x - l + 24 + 8 + num + 8 + bar + (touch ? 11 : 13), high), Color.Lerp(G1, Num.Hex(0xb3261a, 0.92f), hurt), 4);
            on.Sign("heart", new(x + 12, mid), 24 * (low ? 1.12f + 0.12f * Mathf.Sin(now * 5.7f) : 1), low ? Bad : Num.Hex(0x7ed957));
            on.Line(Russo, new(x + 32, mid), hp.ToString(), size, low ? Low : Paper);
            var at = new Rect(x + 40 + num, mid - 7.5f, bar, 15);
            on.Plate(at, Color.black.With(0.45f), 5);
            Bar(on, at, lag / max, Num.Hex(0xffe9e0, 0.8f), Num.Hex(0xffe9e0, 0.8f), 5);
            Bar(on, at, hp / max, low ? Num.Hex(0xff8a6e) : Num.Hex(0xa4ee7f), low ? Num.Hex(0xc23a24) : Num.Hex(0x6cc746), 5);
            for (int k = 1; k <= 10; k++) on.Box(at.x + bar * k / 10 - 2, at.y, k < 10 ? 2 : 1, 15, Num.Hex(0x141811, 0.75f));

            // The class above
            y -= 5 + 20.8f;
            mid = y + 10.4f;
            on.Plate(new Rect(l, y + 0.4f, 20, 20), G2, 3);
            on.Sign("class" + me.kind.num, new(l + 10, mid), 15, Amber);
            float left = l + 25;
            void Tag(string text, Color c)
            {
                float wide = Wide(Rubik, text, 12) + 16;
                on.Plate(new Rect(left, y, wide, 20.8f), G2, 3);
                on.Line(Rubik, new(left + 8, mid), text, 12, c);
                left += wide + 5;
            }
            Tag(T(game.Hunt ? me.squad == 0 ? "Seeker" : "Hider" : me.kind.name), Paper);
            if (game.fight.Near(me)) Tag(T("Commander is close: health and damage up"), Amber);
            if (me.alive && me.burn > 0) Tag(T("On fire!"), Bad);
            if (me.alive && (me.safe > 0 || me.slow > 0)) Tag(T(me.safe > 0 ? "Protected" : "Soaked!"), Ice);
            if (me.armor <= 0) return;
            y -= 5 + 20;
            mid = y + 10;
            var armor = Mathf.CeilToInt(me.armor).ToString();
            num = Mathf.Max(24, Wide(Russo, armor, 16));
            on.Plate(new Rect(l, y, 10 + 16 + 8 + num + 8 + 74 + 10, 20), G2, 3);
            on.Sign("armor", new(l + 18, mid), 17, Ice);
            on.Line(Russo, new(l + 34, mid), armor, 16, Paper);
            at = new Rect(l + 42 + num, mid - 3.5f, 74, 7);
            on.Plate(at, Color.black.With(0.45f), 3.5f);
            Bar(on, at, me.armor / Mathf.Max(100, me.kind.armor), Ice, Ice, 3.5f);
        }

        /// The weapon in the hands, the others next to it, and grenades. A tap takes one of them.
        void Weapon(Flat on)
        {
            var me = game.me;
            var c = game.controls;
            var arm = me.hand;
            bool touch = c.touch, blade = arm.w.kind == Way.Melee, few = !blade && arm.ammo <= arm.Mag * 0.25f;
            var name = arm.gold ? T("Golden {w}", ("w", T(arm.w.name))) : me.kind.chief && arm.w.id == "wrench" ? T("Combat Knife") : T(arm.w.name);
            float pad = touch ? middle ? 9 : 12 : 14, big = touch ? 27 : 34, small = touch ? 12 : 13, line = small * 1.4f, mag = touch ? 6 : 7;
            float spare = blade || game.Hunt ? 0 : Wide(Rubik, "/ " + arm.spare, 16) + 6, count = spare + (blade ? 30 : Wide(Russo, arm.ammo.ToString(), big));
            float inner = Mathf.Max(touch ? 92 : 112, Mathf.Max(Wide(Rubik, name, small), count)), wide = touch ? inner + pad * 2 : 8 + 104 + 8 + inner + 14, high = touch ? 65.2f : 76.6f;
            float each = 70, tall = 38, room = 5, slots = me.packs.Count * (each + room) - room, between = 6;
            float x = !touch ? r - wide : middle ? r - 230 - wide : w / 2 - wide / 2, sx = r - slots, y = b - high, sy = y - between - tall;

            on.Plate(new Rect(x, y, wide, high), G1, 4);
            if (!touch) on.Gun(arm.w.num, new Rect(x + 8, y + high / 2 - 25, 104, 50), arm.gold ? Num.Hex(0xffd977) : Color.white);
            float right = x + wide - pad, top = y + (touch ? 5 : 6);
            on.Line(Rubik, new(right, top + line / 2), name, small, arm.gold ? Amber : Paper, Side.Right);
            float mid = top + line + big / 2 + 0.5f, foot = mid + big * 0.3235f;
            if (blade) on.Sign("inf", new(right - 14, mid), 30, Paper);
            else
            {
                if (!game.Hunt) on.Text(Rubik, new(right, foot), "/ " + arm.spare, 16, arm.spare <= 0 ? Low : Paper, Side.Right);
                on.Line(Russo, new(right - spare, mid), arm.ammo.ToString(), big, few ? Low : Paper, Side.Right);
            }
            var bar = new Rect(right - inner, y + high - (touch ? 5 : 7) - mag, inner, mag);
            on.Plate(bar, Color.black.With(0.45f), 2);
            if (!blade)
            {
                on.Box(bar.x, bar.y, inner * Mathf.Clamp01(arm.ammo / (float)Mathf.Max(1, arm.Mag)), mag, few ? Bad : Amber);
                int marks = Mathf.Min(40, arm.Mag);
                for (int k = 1; k <= marks; k++) on.Box(bar.x + inner * k / marks - 1, bar.y, 1, mag, Num.Hex(0x141811, 0.9f));
            }

            if (me.nades[c.kind] <= 0) for (int k = 0; k < me.nades.Length; k++) if (me.nades[k] > 0) { c.kind = k; break; }
            // For thumbs the buttons show what else there is, when they are held
            if (touch) return;
            for (int k = 0; k < me.packs.Count; k++)
            {
                var q = me.packs[k];
                var at = new Rect(sx + k * (each + room), sy, each, tall);
                bool pick = k == me.slot, sharp = q.w.kind == Way.Melee;
                float a = sharp || q.ammo > 0 ? 1 : 0.45f, pic = 62;
                on.Plate(at, (pick ? G1 : G2).With((pick ? 0.72f : 0.5f) * a), 4);
                on.clip = new Rect(at.x + 2, at.y + 2, each - 4, tall - 4);
                on.Gun(q.w.num, new Rect(at.center.x - pic / 2, at.center.y - pic / 4, pic, pic / 2), (q.gold ? Num.Hex(0xffd977) : Color.white).With(a));
                on.clip = null;
                if (pick) on.Frame(at, Amber.With(a));
                on.Line(Rubik, new(at.x + 7, at.y + 10), (k + 1).ToString(), 11, Color.white.With(a));
                if (sharp) on.Sign("inf", new(at.xMax - 13, at.yMax - 9.5f), 13, Color.white.With(a));
                else on.Line(Rubik, new(at.xMax - 7, at.yMax - 9.8f), q.ammo.ToString(), 12, Color.white.With(a), Side.Right);
            }

            // Sticky bombs stand to the left of the grenades, or in their place
            if (me.kind.charges > 0 && !game.Hunt)
            {
                var at = new Rect(r - 46 - (me.kind.Throws ? me.nades.Length * (46 + room) : 0), NadesAt, 46, tall);
                float a = me.charges > 0 ? 1 : 0.28f;
                on.Plate(at, G2.With(0.5f * a), 4);
                on.Sign("sticky", at.center, 30, Amber.With(a));
                on.Line(Rubik, new(at.xMax - 5, at.yMax - 9), me.charges.ToString(), 12, Color.white.With(a), Side.Right);
                if (!me.kind.Throws) on.Line(Rubik, new(r, NadesAt + 38 + 2 + 9.1f), T("Sticky bomb"), 13, Paper, Side.Right);
            }

            // Grenades. Most classes that cost points carry none
            if (!me.kind.Throws || game.Hunt) return;
            each = 46;
            float total = me.nades.Length * (each + room) - room;
            x = r - total;
            y = NadesAt;
            for (int k = 0; k < me.nades.Length; k++)
            {
                var at = new Rect(x + k * (each + room), y, each, tall);
                float a = me.nades[k] > 0 ? 1 : 0.28f;
                bool pick = k == c.kind;
                on.Plate(at, (pick ? G1 : G2).With((pick ? 0.72f : 0.5f) * a), 4);
                on.Small(k, at.center, tall, Color.white.With(a));
                if (pick) on.Frame(at, Amber.With(a));
                if (me.nades[k] > 1) on.Line(Rubik, new(at.xMax - 5, at.yMax - 9), me.nades[k].ToString(), 12, Color.white, Side.Right);
            }
            on.Line(Rubik, new(r, NadesAt + 38 + 2 + 9.1f), T(game.rules.nades[c.kind].name), 13, Paper, Side.Right);
        }

        /// What a drone has left, where weapons are otherwise shown.
        void Flight(Flat on, Drone q)
        {
            bool touch = game.controls.touch;
            float wide = touch ? 176 : 260, high = touch ? 62 : 74, x = touch ? l + 200 : r - wide, y = b - high, mid = y + high * 0.36f, each = (wide - 24) / 2;
            on.Plate(new Rect(x, y, wide, high), G1, 4);
            on.Sign(q.ground ? "rover" : "drone", new(x + 26, mid), 32, Amber);
            if (q.ground)
            {
                // The magazine is counted here, or a line fills while it is changed
                on.Sign("ammo", new(x + 62, mid), 20, Paper);
                on.Line(Russo, new(x + 78, mid), q.bombs > 0 ? q.bombs.ToString() : "0", 22, q.bombs > 12 ? Paper : Low);
                if (q.bombs <= 0) on.Box(x + 98, mid - 2, (wide - 180) * (1 - Mathf.Clamp01(q.load / Drone.Change)), 4, Amber);
            }
            else for (int k = 0; k < Drone.Bombs; k++) on.Sign("bomb", new(x + 64 + k * 26, mid), 25, k < q.bombs ? Paper : Color.white.With(0.22f));
            if (!q.ground && q.bombs < Drone.Bombs) on.Arc(new(x + 64 + q.bombs * 26, mid), 12, -Quarter, -Quarter + Tau * (1 - q.load / Drone.Reload), 24, Amber, 2);
            on.Line(Russo, new(x + wide - 12, mid), Mathf.CeilToInt(Mathf.Max(0, q.hp)).ToString(), 22, q.hp < q.Most * 0.35f ? Low : Paper, Side.Right);
            on.Sign("heart", new(x + wide - 22 - Wide(Russo, Mathf.CeilToInt(q.hp).ToString(), 22), mid), 16, Num.Hex(0x7ed957));
            void Row(int n, string name, float k, bool low)
            {
                float sx = x + 10 + n * (each + 4), sy = y + high - 12;
                on.Line(Rubik, new(sx, sy - 10), T(name), 11, low ? Low : Paper);
                on.Plate(new Rect(sx, sy - 2, each, 6), Color.black.With(0.45f), 2);
                on.Box(sx, sy - 2, each * Mathf.Clamp01(k), 6, low ? Bad : Amber);
            }
            float battery = q.t / game.me.kind.skill.time, signal = 1 - q.Far(game.me.Place) / Drone.Reach;
            Row(0, "Battery", battery, battery < 0.2f);
            Row(1, "Signal", Mathf.Clamp01(signal + 0.03f), signal < 0.15f);
        }

        /// The upper edge of the grenades on a computer.
        float NadesAt => b - 126 - 18.2f - 2 - 38;

        /// How full the ring around the skill is, whether it is at work, and whether it can be used.
        (float k, bool busy, bool ready) Skilled()
        {
            var me = game.me;
            var s = me.kind.skill;
            bool busy = me.act > 0, ready = !busy && (s.jet ? me.cool < s.cool * 0.9f : me.cool <= 0);
            if (ready && !full) fullT = 0.7f;
            full = ready;
            return (Mathf.Clamp01(busy ? me.act / Mathf.Max(0.1f, s.time) : 1 - me.cool / Mathf.Max(0.1f, s.cool)), busy, ready);
        }

        string Trick => !game.Hunt ? game.me.kind.skill.id : game.me.squad == 0 ? "scan" : "cloak";
        /// What the key of the skill does right now.
        string Tricks => !game.Hunt ? T(game.me.kind.skill.name) : game.me.squad == 0 ? T("Bells") : game.under >= 0 ? $"{T("Turn into")}: {T(game.valley.decoys[game.valley.items[game.under].kind].name)}" : T("Another look");

        /// The skill of the class: the ring fills while it recovers.
        void Ring(Flat on, Vector2 at, float r, float icon, float fade)
        {
            var me = game.me;
            var (k, busy, ready) = Skilled();
            if (!me.alive) fade *= 0.45f;
            if (fullT > 0) { float q = 1 - fullT / 0.7f; on.Circle(at, r + 26 * q, default, Amber.With(0.7f * (1 - q) * fade), 4); }
            on.Arc(at, r + 0.5f, -Quarter, -Quarter + Tau, 48, Num.Hex(0xfff6de, 0.16f * fade), 3);
            on.Arc(at, r + 0.5f, -Quarter, -Quarter + Tau * k, Mathf.CeilToInt(48 * k) + 1, (busy ? Color.white : Amber).With(fade), 3);
            on.Sign(Trick, at, icon, (busy ? Color.white : Amber).With((busy || ready ? 1 : 0.32f) * fade));
            if (!busy && !ready) on.Line(Russo, at, Mathf.CeilToInt(me.cool).ToString(), 20, Paper.With(fade), Side.Middle);
        }

        /// The skill beside the grenades on a computer.
        void Skill(Flat on)
        {
            float y = (!game.me.kind.Throws && game.me.kind.charges == 0 || game.Hunt ? b - 126 - 2 : NadesAt - 2) - 5 - 23, size = tight ? 21 : 23;
            var at = new Vector2(r - size, y);
            on.Circle(at, size, G1, default);
            Ring(on, at, size, 25, 1);
            on.Plate(new Rect(r + 5 - 17, y + size + 4 - 16, 17, 16), Amber, 3);
            on.Line(Rubik, new(r - 3.5f, y + size - 4), "F", 11, Ink, Side.Middle, false);
            on.Line(Rubik, new(r - size * 2 - 8, y), Tricks, 13, Paper, Side.Right);
        }

        void Buttons(Flat on)
        {
            var c = game.controls;
            var me = game.me;
            c.hidden.Clear();
            if (me.hand.w.kind == Way.Melee) { c.hidden.Add(Key.Reload); c.hidden.Add(Key.Zoom); }
            if (!me.kind.Throws) c.hidden.Add(Key.Nade);
            if (!me.kind.ninja || game.Hunt) c.hidden.Add(Key.Night);
            if (me.packs.Count < 2) c.hidden.Add(Key.Swap);
            if (me.flies != null) foreach (var k in new[] { Key.Reload, Key.Zoom, Key.Nade, Key.Swap, Key.Jump, Key.Slide }) if (me.flies.ground ? k != Key.Reload : k is not (Key.Jump or Key.Slide)) c.hidden.Add(k);
            if (game.Hunt) { c.hidden.Add(Key.Nade); c.hidden.Add(Key.Swap); }
            if (game.fight.Hides(me)) foreach (var k in new[] { Key.Fire, Key.Reload, Key.Zoom }) c.hidden.Add(k);
            int use = game.CanUse(out _);
            if (use == 0) c.hidden.Add(Key.Use);
            if (me.car is Car car)
            {
                foreach (var k in new[] { Key.Reload, Key.Zoom, Key.Nade, Key.Skill, Key.Slide, Key.Swap }) c.hidden.Add(k);
                bool battery = car.make.id == "battery";
                if (car.own == me.id) c.hidden.Remove(Key.Skill);
                if (car.make.flies) { c.hidden.Remove(Key.Slide); c.hidden.Remove(Key.Swap); }
                if (car.arms[me.seat] == null) { if (!battery) c.hidden.Add(Key.Fire); } else c.hidden.Remove(Key.Zoom);
                if (me.seat > 0) c.hidden.Add(Key.Jump);
                if (!car.make.solo && System.Array.IndexOf(car.riders, -1) >= 0) c.hidden.Remove(Key.Swap);
            }
            int next = game.NextSlot();
            foreach (var (key, (at, size, fade)) in c.buttons)
            {
                if (key is Key.Menu or Key.View || c.hidden.Contains(key)) continue;
                bool held = c[key] || (key == Key.Zoom && c.zoom) || (key == Key.Night && c.night) || (key == Key.Slide && c[Key.Crouch]);
                if (key == Key.Skill)
                {
                    on.Circle(at, size, Num.Hex(0x20251b, 0.58f * fade), default);
                    Ring(on, at, size, size * 1.04f, fade);
                    continue;
                }
                Thumb(on, key, at, size, fade, held, me, c.kind, me.packs[next > 0 ? next - 1 : Mathf.Min(me.slot, me.packs.Count - 1)].w.num, use);
            }
        }

        /// One button for a thumb. Without a fighter it is drawn for the page where buttons are moved around.
        public static void Thumb(Flat on, Key key, Vector2 at, float r, float fade, bool held, Fighter me, int nade, int gun, int what = 0)
        {
            float k = r / 28;
            bool fire = key == Key.Fire, dull = key == Key.Nade && me != null && me.nades[nade] <= 0;
            float a = fade * (dull ? 0.45f : 1);
            on.Circle(at, r, held ? Amber.With(0.9f * a) : fire ? Num.Hex(0xc4622c, 0.75f * a) : Num.Hex(0x20251b, 0.58f * a), default);
            on.Arc(at, r - 1, 0, Tau, 44, Line2.With(0.55f * a), 2);
            var ink = (held ? Ink : Color.white).With(a);
            switch (key)
            {
                case Key.Nade:
                    on.Small(nade, at, 46 * k, Color.white.With(a));
                    if (me == null) break;
                    var tag = at + new Vector2(r * 0.72f, -r * 0.72f);
                    on.Circle(tag, 10, Amber.With(a), default);
                    on.Line(Rubik, tag, me.nades[nade].ToString(), 13, Ink.With(a), Side.Middle, false);
                    break;
                case Key.Use: on.Sign(me == null ? "truck" : me.car != null ? "exit" : what == 3 ? "missile" : what == 4 ? "nade0" : what == 5 ? "sticky" : "enter", at, r * 1.15f, held ? Ink.With(a) : Amber.With(a)); break;
                case Key.Fire when me?.car?.make.id == "battery": on.Sign("strike", at, r * 1.15f, ink); break;
                case Key.Jump when me?.car != null && !me.car.make.flies: on.Sign("brake", at, r * 1.1f, ink); break;
                case Key.Swap when me?.car?.more != null: on.Sign(me.car.more.w.shell > 0 ? "missile" : "fire", at, r * 1.1f, ink); break;
                case Key.Swap when me?.car != null: on.Sign("seat", at, r * 1.1f, ink); break;
                case Key.Swap: on.Gun(gun, new Rect(at.x - r * 0.81f, at.y - r * 0.52f, r * 1.62f, r * 1.05f), Color.white.With(a)); break;
                case Key.Skill: on.Sign("dash", at, 29 * k, Amber.With(a)); break;
                case Key.Fire when me?.flies is { ground: false }: on.Sign("bomb", at, r * 1.1f, ink); break;
                case Key.Jump or Key.Slide when me != null && (me.flies != null || me.car != null || (me.kind.skill.hover && !me.ground)):
                    // Up and down
                    float s = key == Key.Jump ? -1 : 1;
                    foreach (float e in new[] { -0.2f, 0.16f }) for (int n = -1; n < 2; n += 2) on.Line(at + new Vector2(n * r * 0.42f, (e - 0.16f * s) * r), at + new Vector2(0, (e + 0.22f * s) * r), 3.5f * k, ink);
                    break;
                default: on.Sign(fire ? "fire" : key.ToString().ToLowerInvariant(), at, (fire ? r * 1.1f : 28 * k), ink); break;
            }
        }

        static void Stick(Flat on, Vector2 at, Vector2 knob, float k, bool run, float a)
        {
            on.Circle(at, 68 * k, Num.Hex(0x141811, 0.22f * a), default);
            on.Arc(at, 68 * k - 1, 0, Tau, 56, (run ? Amber : Color.white).With((run ? 1 : 0.5f) * a), 2);
            on.Circle(at, 46 * k, Color.white.With(0.16f * a), default);
            on.Circle(at + knob * 52 * k, 25 * k, Num.Hex(0xfff6de, 0.85f * a), default);
        }

        // --- Twenty times a second ---

        void Messages(Flat on)
        {
            Score(on);
            Map(on);
            Feed(on);
            bool killed = killedT > 0 && killer != null;
            if (!killed) Task(on);
            if (gainT > 0)
            {
                bool touch = game.controls.touch;
                float size = touch ? 19 : 22, y = touch ? U + 114 : U + Mathf.Clamp(w * 0.16f, 150, 236) * 1.125f + 8, at = 1 - gainT / 1.6f, a = at < 0.15f ? at / 0.15f : at > 0.75f ? (1 - at) * 4 : 1;
                on.Line(Russo, new(l + 38 + Wide(Russo, game.me.points.ToString(), size) + 7 + 18 * Mathf.Max(0, 1 - at / 0.15f), y + size / 2 + 4), "+" + gained, size, Color.white.With(a));
            }
            if (noteT > 0) Mission(on);
            if (killed) Killer(on);
            if (Watching) Watched(on);
            if (bannerT > 0)
            {
                float size = tight ? 30 : Mathf.Clamp(Mathf.Min(w, h) * 0.08f, 28, 50), wide = Mathf.Min(640, w * 0.94f), y = h * (tight ? 0.25f : 0.27f), pad = tight ? 5 : 9, high = size * 1.05f + pad * 2 + (sub != "" ? 22.4f : 0), x = w / 2 - wide / 2;
                Color ink = Num.Hex(0x141811, 0.62f), none = ink.With(0);
                void Part(float from, float to, Color a, Color c) => on.Quad(new(x + wide * from, y), new(x + wide * to, y), new(x + wide * to, y + high), new(x + wide * from, y + high), a, c);
                Part(0, 0.24f, none, ink);
                Part(0.24f, 0.76f, ink, ink);
                Part(0.76f, 1, ink, none);
                on.Line(Russo, new(w / 2, y + pad + size * 0.525f), banner, size, Amber, Side.Middle);
                if (sub != "") on.Line(Rubik, new(w / 2, y + pad + size * 1.05f + 11.2f), sub, 16, Color.white, Side.Middle);
            }
            if (game.fight.cars.Count > 0) Offer(on);
            if (toastT > 0)
            {
                float a = Mathf.Min(1, Mathf.Min(toastT, toastFor - toastT + 0.05f) * 5), wide = Wide(Rubik, toast, 16) + 32;
                on.Plate(new Rect(w / 2 - wide / 2, h * 0.8f - 42.4f, wide, 42.4f), Paper.With(a), 4);
                on.Line(Rubik, new(w / 2, h * 0.8f - 21.2f), toast, 16, Ink.With(a), Side.Middle, false);
            }
            if (game.controls[Key.Board]) Board(on, new Vector2(w, h), game, false);
            if (game.controls.touch && game.controls[Key.Board]) game.controls.chips.Add((new Rect(w / 2 - 340, 0, 680, h), Chip.Board, 0));
        }

        /// A capture point: full in the colour of its owner, with a ring that grows while somebody takes it.
        void Point(Flat on, int k, Vector2 at, float size, float letter, float a, bool shade)
        {
            var q = game.fight.flags[k];
            int own = game.me.squad;
            float s = size / 2;
            bool fight = q.n[0] > 0 && q.n[1] > 0, lost = q.owner == own && q.n[1 - own] > 0;
            if (fight || lost) { float p = Mathf.PingPong(now / 0.45f, 1); on.Arc(at, s + 2 * p, 0, Tau, 32, Num.Hex(0xfff6de, 0.75f * p * a), 4 * p); }
            on.Circle(at, s, Num.Hex(0x141811, 0.8f * a), default);
            float lean = Mathf.Abs(q.lean);
            if (lean > 0.005f) on.Arc(at, s * 0.94f, -Quarter, -Quarter + Tau * lean, Mathf.CeilToInt(32 * lean) + 1, Leans[q.lean < 0 ? 1 : 2].With(a), s * 0.12f);
            on.Circle(at, s * 0.88f, Held[q.owner + 1].With(a), default);
            on.Line(Russo, at, game.valley.points[k].name, letter, Paper.With(a), Side.Middle, shade);
        }

        /// How many are still hidden and how many were found, with the clock between them.
        void Chase(Flat on, Match m)
        {
            float side = Mathf.Clamp(w * 0.13f, 78, 150), clock = narrow ? 92 : 112;
            int hidden = m.Hidden, all = m.fighters.FindAll(f => f.squad == 1 && !f.gone).Count;
            for (int k = 0; k < 2; k++)
            {
                var at = new Rect(k == 0 ? w / 2 - clock / 2 - 4 - side : w / 2 + clock / 2 + 4, U, side, 44);
                on.Plate(at, G1, 4);
                on.Line(Russo, new(at.center.x, U + 16), (k == 0 ? hidden : all - hidden).ToString(), 22, k == 1 - game.me.squad ? Paper : Amber, Side.Middle);
                on.Line(Rubik, new(at.center.x, U + 34), T(k == 0 ? "Hidden" : "Found"), 12, Paper.With(0.85f), Side.Middle);
            }
            bool wait = m.phase == Phase.Ready || m.Hiding;
            int left = Mathf.Max(0, Mathf.CeilToInt(wait ? game.Opens : m.left));
            on.Plate(new Rect(w / 2 - clock / 2, U, clock, 48), G1, 4);
            on.Line(Russo, new(w / 2, U + 17), $"{left / 60}:{left % 60:00}", 22, !wait && left <= 30 ? Num.Hex(0xff9a80) : Paper, Side.Middle);
            on.Line(Rubik, new(w / 2, U + 36), T(wait ? "Hiding" : "Seeking"), 12, wait ? Ice : Amber, Side.Middle);
            game.controls.chips.RemoveAll(q => q.what == Chip.Board);
            game.controls.chips.Add((new Rect(w / 2 - clock / 2 - side, 0, clock + side * 2, U + 48), Chip.Board, 0));
        }

        /// Nothing but darkness and a clock, as long as the seeker keeps the eyes closed.
        void Blindfold(Flat on)
        {
            on.Box(0, 0, w, h, Num.Hex(0x0d1420));
            for (int k = 0; k < 40; k++)
            {
                // Snow falls in front of closed eyes
                float x = Mathf.Repeat(k * 0.377f + Mathf.Sin(now * 0.4f + k) * 0.02f, 1) * w, y = Mathf.Repeat(k * 0.613f + now * (0.03f + k % 5 * 0.012f), 1) * h;
                on.Circle(new(x, y), 1.5f + k % 4, Color.white.With(0.1f + k % 3 * 0.08f), default);
            }
            on.Line(Rubik, new(w / 2, h / 2 - 66), T("The others are hiding"), 20, Paper, Side.Middle);
            on.Line(Russo, new(w / 2, h / 2 - 8), Mathf.Max(0, Mathf.CeilToInt(game.Opens)).ToString(), 78, Amber, Side.Middle);
            on.Line(Rubik, new(w / 2, h / 2 + 58), T("Shoot at things that look wrong. The bells tell where to look"), tight || narrow ? 13 : 16, Paper.With(0.85f), Side.Middle);
        }

        /// Score, clock and points at the top.
        void Score(Flat on)
        {
            var m = game.fight;
            if (m.hunt) { Chase(on, m); return; }
            if (m.Bombs) { Rounds(on, m); return; }
            if (m.Raids) { Assault(on, m); return; }
            int own = game.me.squad, count = m.flags.Count;
            float ring = narrow ? 20 : 23, room = narrow ? 3 : 4, pad = narrow ? 6 : 9, side = Mathf.Clamp(w * 0.15f, 78, 190), rings = count * (ring + room) - room, time = narrow ? 18 : 21,
                clock = Mathf.Max(narrow ? 74 : 92, rings + pad * 2), x = w / 2 - side - 4 - clock / 2, inner = narrow ? 7 : 10, head = narrow ? 4 : 5;
            for (int k = 0; k < 2; k++)
            {
                float sx = k == 0 ? x : w / 2 + clock / 2 + 4, bar = side - inner * 2, size = narrow ? 20 : 24, high = size + 11, y = U + (44 - high) / 2;
                on.Plate(new Rect(sx, U, side, 44), G1, 4);
                on.Line(Russo, new(k == 0 ? sx + side - inner : sx + inner, y + size / 2), m.score[k].ToString(), size, k == own ? Amber : Paper, k == 0 ? Side.Right : Side.Left);
                run[k] += (Mathf.Min(1, m.score[k] / (float)Match.Goal) - run[k]) * 0.3f;
                on.Plate(new Rect(sx + inner, y + size + 4, bar, 7), Color.white.With(0.18f), 2);
                on.Box(k == 0 ? sx + side - inner - bar * run[k] : sx + inner, y + size + 4, bar * run[k], 7, Runs[k]);
                // Only the side that holds more points earns with them, and this is how fast
                if (m.phase == Phase.Live && m.Leader == k) on.Line(Russo, new(k == 0 ? sx + inner : sx + side - inner, y + size / 2), "+" + m.Held(k), narrow ? 14 : 16, Num.Hex(0x9be36f), k == 0 ? Side.Left : Side.Right);
            }
            int left = Mathf.Max(0, Mathf.CeilToInt(m.left));
            bool live = m.phase == Phase.Live, over = live && left <= 0;
            on.Plate(new Rect(w / 2 - clock / 2, U, clock, head * 2 + 1 + time + 4 + ring), over ? Amber : G1, 4);
            float mid = U + head + time / 2;
            if (over) on.Line(Rubik, new(w / 2, mid), T("Overtime"), 14, Ink, Side.Middle, false);
            else on.Line(Russo, new(w / 2, mid), $"{left / 60}:{left % 60:00}", time, live && left <= 60 ? Num.Hex(0xff9a80) : Paper, Side.Middle);
            for (int k = 0; k < count; k++) Point(on, k, new(w / 2 - rings / 2 + ring / 2 + k * (ring + room), U + head + time + 4 + ring / 2), ring, narrow ? 11 : 13, 1, true);
            // A tap opens the table of the match
            game.controls.chips.RemoveAll(q => q.what == Chip.Board);
            game.controls.chips.Add((new Rect(x, 0, w - x * 2, U + 59), Chip.Board, 0));
        }

        /// Map around the player, north is up. It is drawn on a sheet of 176 by 198, on which a square of the map takes 4.4.
        void Map(Flat on)
        {
            var m = game.fight;
            var v = game.valley;
            float wide = game.controls.touch ? 96 : Mathf.Clamp(w * 0.16f, 150, 236), high = game.controls.touch ? 108 : wide * 198 / 176;
            var box = new Rect(l, U, wide, high);
            var inner = new Rect(l + 2, U + 2, wide - 4, high - 4);
            const float cell = 4.4f, k = cell / Valley.Cell;
            float s = inner.width / 176, sy = inner.height / 198, allX = v.w * cell, allY = v.h * cell;
            static float Fit(float p, float view, float all) => all <= view ? (all - view) / 2 : Mathf.Clamp(p * k - view / 2, 0, all - view);
            float ox = Fit(game.Spot.x, 176, allX), oy = Fit(game.Spot.z, 198, allY);
            Vector2 On(float x, float z) => new(inner.x + (x * k - ox) * s, inner.y + (z * k - oy) * sy);
            on.Picture(Texture2D.whiteTexture, inner, new Rect(0, 0, 1, 1), new Color(0.125f, 0.145f, 0.106f, 0.66f));
            float x0 = Mathf.Max(0, ox), x1 = Mathf.Min(allX, ox + 176), y0 = Mathf.Max(0, oy), y1 = Mathf.Min(allY, oy + 198);
            on.Picture(plan, new Rect(inner.x + (x0 - ox) * s, inner.y + (y0 - oy) * sy, (x1 - x0) * s, (y1 - y0) * sy), new Rect(x0 / allX, 1 - y1 / allY, (x1 - x0) / allX, (y1 - y0) / allY), Color.white.With(0.85f));
            on.clip = inner;
            void Square(Vector2 p, float a, float c, Color ink) => on.Box(p.x - a * s, p.y - c * s, a * 2 * s, c * 2 * s, ink);
            foreach (var z in m.zones) on.Circle(On(z.at.x, z.at.z), z.r * k * s, z.kind == Match.Stuff.Flour ? Color.white.With(0.85f) : z.kind == Match.Stuff.Ammo ? Amber.With(0.55f) : z.kind == Match.Stuff.Plates ? Ice.With(0.5f) : new Color(0.91f, 0.235f, 0.118f, 0.75f), default);
            for (int n = 0; n < v.ammoSpots.Length; n++) if (m.boxes[n] <= 0) Square(On(v.ammoSpots[n].x, v.ammoSpots[n].y), 4, 3, Num.Hex(0x2f8a3a));
            foreach (var c in m.crates) Square(On(c.x, c.z), 4, 4, Num.Hex(0x59633f));
            // The points: how far each one reaches, in the colour of whoever holds it
            for (int n = 0; n < m.flags.Count; n++)
            {
                if (!game.Marked(n)) continue;
                var p = On(v.points[n].x, v.points[n].z);
                var c = Mapped[m.flags[n].owner + 1];
                float size = Valley.PointR * k * s;
                on.Circle(p, size, c.With(0.4f), default);
                on.Arc(p, size, 0, Tau, 36, c, 2 * s);
                on.Text(Russo, p + new Vector2(0, 6 * s), v.points[n].name, 17 * s, Ink, Side.Middle, false);
            }
            var me = game.me;
            if (m.cars.Count > 0) Garages(on, On, s);
            if (BombSpot(out var spot)) { var p = On(spot.x, spot.z); on.Circle(p, 8 * s, Ink, default); on.Circle(p, 6 * s, now % 0.8f < 0.4f ? Num.Hex(0xff3b1f) : Amber, default); }
            foreach (var f in m.fighters)
            {
                if (!f.alive || f.car != null || (f == game.focus && game.Flown == null) || (f.squad != me.squad && !game.spotted[f.id])) continue;
                var p = On(f.x, f.z);
                on.Circle(p, 5.75f * s, Ink, default);
                on.Circle(p, 4.25f * s, f.squad == me.squad ? f.kind.chief ? Amber : Num.Hex(0x4fd17a) : Num.Hex(0xff3b1f), default);
            }
            foreach (var q in m.drones)
            {
                bool ours = m.fighters[q.by].squad == me.squad;
                if (q == game.Flown || (!ours && Num.Long(q.at.x - game.Spot.x, q.at.z - game.Spot.z) > 45)) continue;
                on.Sign(q.ground ? "rover" : "drone", On(q.at.x, q.at.z), 15 * s, ours ? Num.Hex(0x4fd17a) : Num.Hex(0xff3b1f));
            }
            on.clip = null;
            var here = On(game.Spot.x, game.Spot.z);
            Vector2 d = new(-Mathf.Sin(game.yaw), -Mathf.Cos(game.yaw)), side = new(-d.y, d.x);
            void Arrow(float front, float back, float half, Color c) => on.Quad(here + d * front * s, here - d * back * s + side * half * s, here - d * back * s, here - d * back * s - side * half * s, c);
            Arrow(12.6f, 8, 8.6f, Ink);
            Arrow(8.6f, 6, 5.6f, Color.white);
            on.Frame(box, Line2, 4);
        }

        /// Who knocked out whom.
        void Feed(Flat on)
        {
            float y = U + 50;
            var me = game.me;
            // The buttons for thumbs begin right below on a phone
            int skip = game.controls.touch && h < 480 ? Mathf.Max(0, feed.Count - 2) : 0;
            for (int n = skip; n < feed.Count; n++)
            {
                var q = feed[n];
                bool own = q.by == null || q.by == q.to;
                var how = own ? "" : Cause(q.w);
                float slip = Mathf.Clamp01((now - q.at) / 0.2f), a = slip, to = r + 30 * (1 - slip), mid = y + 13, x = to - 8;
                string caught = own ? T(game.Hunt ? "shot at real things" : "caught an explosion") : "", lucky = q.lucky ? T("critical") : "";
                float Who(Fighter f) => 25 + Wide(Rubik, f.name, 13);
                float wide = 16 + Who(q.to) + (own ? 7 + Wide(Rubik, caught, 13) : 7 + Who(q.by)) + (how != "" ? 49 : 0) + (q.head ? 22 : 0) + (lucky != "" ? 7 + Wide(Rubik, lucky, 13) : 0);
                var box = new Rect(to - wide, y, wide, 26);
                on.Plate(box, G1.With(0.72f * a), 3);
                if (q.by == me || q.to == me) on.Frame(new Rect(box.x - 2, y - 2, wide + 4, 30), (q.by == me ? Amber : Bad).With(a), 4);
                void Name(Fighter f)
                {
                    on.Line(Rubik, new(x, mid), f.name, 13, Inks[f.squad].With(a), Side.Right);
                    x -= Who(f);
                    Badge(on, f, new(x + 10, mid), 20, false, a);
                    x -= 7;
                }
                if (own) { on.Line(Rubik, new(x, mid), caught, 13, Paper.With(a), Side.Right); x -= 7 + Wide(Rubik, caught, 13); }
                Name(q.to);
                if (lucky != "") { on.Line(Rubik, new(x, mid), lucky, 13, Amber.With(a), Side.Right); x -= 7 + Wide(Rubik, lucky, 13); }
                if (q.head) { on.Sign("head", new(x - 7.5f, mid), 16, Num.Hex(0xffb39e, a)); x -= 22; }
                if (how != "") { Tool(on, q.w, new Rect(x - 42, mid - 10.5f, 42, 21)); x -= 49; }
                if (!own) Name(q.by);
                y += 30;
            }
        }

        /// What to do next, and how far somebody is with taking the point they stand on.
        void Task(Flat on)
        {
            var m = game.fight;
            var me = game.me;
            if (m.hunt)
            {
                if (me.alive && m.phase == Phase.Live && m.Hides(me) && !game.controls[Key.Board]) on.Line(Rubik, new(w / 2, h * 0.5f + 46), (game.controls.touch ? "" : "F: ") + Tricks, 15, game.under >= 0 ? Amber : Paper, Side.Middle);
                return;
            }
            if (m.mode >= Mode.Bomb) { Order(on, m); return; }
            if (m.phase != Phase.Live || !me.alive) return;
            int k = game.valley.PointAt(me.x, me.z), foes = 0;
            string text;
            if (k >= 0)
            {
                var q = m.flags[k];
                float lean = q.lean * (me.squad == 1 ? 1 : -1);
                var name = ("s", (object)game.valley.points[k].name);
                bool held = q.owner == me.squad && lean >= 1;
                foes = q.n[1 - me.squad];
                text = foes > 0 ? T("{s} is contested. Push them out!", name) : held ? T("Point {s} is yours", name) : "";
                if (!held && foes != q.n[me.squad])
                {
                    bool freeing = q.owner == 1 - me.squad;
                    var bar = new Rect(w / 2 - 100, h * (narrow ? 0.555f : 0.63f), 200, 26);
                    on.Plate(bar, Num.Hex(0x141811, 0.75f), 4);
                    float full = 200 * Mathf.Clamp01(freeing ? 1 + lean : lean);
                    if (full > 1) on.Plate(new Rect(bar.x, bar.y, full, 26), Btn, Mathf.Min(4, full / 2));
                    on.Line(Rubik, bar.center, T(foes > q.n[me.squad] ? "Losing {s}" : freeing ? "Clearing {s}" : "Taking {s}", name), 14, Paper, Side.Middle);
                }
            }
            else text = m.flags[game.goal].owner == me.squad ? T("Hold all points") : T("Take point {s}", ("s", game.valley.points[game.goal].name));
            if (me.packs[0].ammo + me.packs[0].spare <= 0 && me.packs[0].w.kind != Way.Melee) text = T("No ammo! Find a green box");
            if (text == "" || game.controls[Key.Board] || (bannerT > 0 && foes == 0)) return;
            float y = U + 74;
            if (foes > 0)
            {
                float wide = Wide(Rubik, text, 15) + 28;
                on.Plate(new Rect(w / 2 - wide / 2, y, wide, 31), Amber, 4);
                on.Line(Rubik, new(w / 2, y + 15.5f), text, 15, Ink, Side.Middle, false);
            }
            else on.Line(Rubik, new(w / 2, y + 10.5f), text, 15, Paper, Side.Middle);
        }

        /// A mission of the day came closer.
        void Mission(Flat on)
        {
            float a = Mathf.Clamp01(Mathf.Min(noteT, 2.6f - noteT) * 5), x = l - 24 * (1 - a), y = h * (tight ? 0.36f : 0.42f), first = Wide(Russo, note, 16) + 9, room = 216 - 26;
            // The words go on in a second line where there is no room
            var words = noteText.Split(' ');
            var rows = new List<string> { "" };
            foreach (var word in words)
            {
                var longer = rows[^1] == "" ? word : rows[^1] + " " + word;
                if (rows[^1] != "" && Wide(Rubik, longer, 13) > (noteDone ? room : room - first)) rows.Add(word); else rows[^1] = longer;
            }
            float high = 14 + (noteDone ? 20 : 0) + rows.Count * 15.6f + 8;
            on.Plate(new Rect(x, y, 216, high), noteDone ? new Color(0.36f, 0.3f, 0.08f, 0.92f * a) : G2.With(0.5f * a), 3);
            on.Box(x, y, 4, high, Amber.With(a));
            on.Line(Russo, new(x + 15, y + 15), note, 16, Amber.With(a));
            for (int k = 0; k < rows.Count; k++) on.Line(Rubik, new(x + 15 + (noteDone ? 0 : first), y + 7 + 7.8f + (noteDone ? 20 : 0) + k * 15.6f), rows[k], 13, Paper.With(a));
            on.Plate(new Rect(x + 15, y + high - 12, room, 5), Color.white.With(0.18f * a), 2);
            on.Plate(new Rect(x + 15, y + high - 12, Mathf.Max(4, room * noteK), 5), Amber.With(a), 2);
        }

        string Rank(Person p) => p.level > 0 ? $"{T("Level {n}", ("n", p.level))} · {T(game.bag.TitleOf(p.level))}" : T("Guest");

        /// Who knocked the player out, and with what.
        void Killer(Flat on)
        {
            float a = Mathf.Clamp01((4.5f - killedT) * 4);
            var p = people[killer.id];
            string rank = Rank(p), how = Cause(killedW), left = T("{n} health left", ("n", killedHp));
            float text = Mathf.Max(Wide(Rubik, T("Knocked out by"), 12), Mathf.Max(Wide(Russo, killer.name, 19), Wide(Rubik, rank, 13)));
            bool one = Wide(Rubik, $"{how} · {left}", 12) <= 120;
            float with = Mathf.Max(88, one ? Wide(Rubik, $"{how} · {left}", 12) : Mathf.Max(Wide(Rubik, how + " ·", 12), Wide(Rubik, left, 12)));
            float wide = 5 + 11 + 54 + 15 + text + 15 + 15 + with + 16, inner = Mathf.Max(54, 42 + (one ? 14.4f : 28.8f)), high = inner + 18, x = w / 2 - wide / 2, y = h * (tight ? 0.46f : 0.49f) + 16 * (1 - a), mid = y + high / 2;
            on.Plate(new Rect(x, y, wide, high), G1.With(0.72f * a), 5);
            on.Box(x, y + 1, 5, high - 2, Bad.With(a));
            x += 16;
            Badge(on, killer, new(x + 27, mid), 54, true, a);
            x += 69;
            Who(on, new(x, mid), T("Knocked out by"), Num.Hex(0xffb39e, a), killer.name, rank, a);
            x += text + 15;
            on.Box(x, mid - inner / 2, 1, inner, Color.white.With(0.2f * a));
            x += 15 + with / 2;
            Tool(on, killedW, new Rect(x - 44, mid - inner / 2, 88, 42));
            if (one) on.Line(Rubik, new(x, mid + inner / 2 - 7.2f), $"{how} · {left}", 12, Paper.With(a), Side.Middle);
            else
            {
                on.Line(Rubik, new(x, mid + inner / 2 - 21.6f), how + " ·", 12, Paper.With(a), Side.Middle);
                on.Line(Rubik, new(x, mid + inner / 2 - 7.2f), left, 12, Paper.With(a), Side.Middle);
            }
        }

        static void Who(Flat on, Vector2 at, string over, Color ink, string name, string rank, float a)
        {
            on.Line(Rubik, at + new Vector2(0, -18.7f), over, 12, ink);
            on.Line(Russo, at + new Vector2(0, -0.6f), name, 19, Paper.With(a));
            if (rank != "") on.Line(Rubik, at + new Vector2(0, 18.1f), rank, 13, Paper.With(a));
        }

        /// The team-mate the camera follows while the player is out.
        void Watched(Flat on)
        {
            var f = game.focus;
            var c = game.controls;
            var rank = tight ? "" : Rank(people[f.id]);
            float face = tight ? 34 : 42, text = Mathf.Max(120, Mathf.Max(Wide(Russo, f.name, 19), Mathf.Max(Wide(Rubik, rank, 13), Wide(Rubik, T("Watching"), 12)))), room = tight ? 10 : 15, key = tight ? 42 : 46;
            float wide = 46 * 3 + face + text + room * 4 + (tight ? 16 : 27), high = (tight ? 46 : 62) + (tight ? 8 : 18), x = w / 2 - wide / 2, y = b - (tight ? 0 : 8) - high, mid = y + high / 2;
            on.Plate(new Rect(x, y, wide, high), G1, 5);
            x += tight ? 8 : 11;
            void Push(string sign, float size, int n)
            {
                var at = new Rect(x, mid - key / 2, 46, key);
                on.Plate(at, G2, 4);
                on.Line(Russo, at.center, sign, size, Color.white, Side.Middle);
                c.chips.RemoveAll(q => q.what == Chip.Mate && q.n == n);
                c.chips.Add((at, Chip.Mate, n));
                x += 46 + room;
            }
            Push("<", 24, -1);
            Badge(on, f, new(x + face / 2, mid), face, true);
            x += face + room;
            Who(on, new(x, mid - (tight ? 0 : 4)), T("Watching"), Amber, f.name, rank, 1);
            var bar = new Rect(x, mid + (tight ? 14 : 24), text, 6);
            on.Plate(bar, Color.black.With(0.45f), 3);
            Bar(on, bar, f.hp / f.kind.hp, Num.Hex(0xa4ee7f), Num.Hex(0x6cc746), 3);
            x += text + room;
            Push(">", 24, 1);
            Push(T(Prefs.first ? "3rd" : "1st"), 16, 0);
            if (!c.touch) on.Line(Rubik, new(w / 2, y - 14), T("Click or A and D: another player, V: camera"), 13, Paper, Side.Middle);
        }

        // --- The table of the match ---

        /// Everybody's knockouts, best first. Also used at the end of a match, where units are a little larger.
        public static float Board(Flat on, Vector2 screen, Game game, bool final, float at = 0)
        {
            bool low = screen.y <= 430 && !final;
            float wide = Mathf.Min(860, screen.x - 24), pad = final ? 0 : low ? 14 : 20, x = screen.x / 2 - wide / 2, line = low ? 29 : 40, cap = low ? 25 : 30, head = low ? 18 : 24, title = final ? 0 : low ? 36 : 50, col = low ? 55 : 62;
            float high = pad + title + cap + head + Match.Squad * line + (low ? 8 : pad), y = final ? at : Mathf.Max(4, (screen.y - high) / 2);
            if (!final)
            {
                on.Box(0, 0, screen.x, screen.y, Num.Hex(0x13160f, 0.6f));
                on.Plate(new Rect(x, y, wide, high), Num.Hex(0x20251b, 0.93f), 6);
                float size = low ? 22 : 28, mid = y + pad / 2 + title / 2 + (low ? -3 : 4);
                for (int k = 0; k < 3; k++) { float sx = x + pad + k * size * 0.32f, half = size * 0.36f; on.Quad(new(sx + half * 0.6f, mid - half), new(sx + half * 0.6f + size * 0.17f, mid - half), new(sx + size * 0.17f - 1, mid + half), new(sx - 1, mid + half), Amber); }
                on.Line(Russo, new(x + pad + size * 1.35f, mid), T("Scores"), size, Paper, Side.Left, false);
            }
            y += final ? 0 : pad / 2 + title;
            float column = (wide - pad * 2 - 16) / 2;
            Fighter best = null;
            static float Worth(Fighter f) => f.kills * 2 + f.assists - f.deaths * 0.5f;
            foreach (var f in game.fight.fighters) if (!f.gone && (best == null || Worth(f) > Worth(best))) best = f;
            for (int side = 0; side < 2; side++)
            {
                float left = x + pad + side * (column + 16), top = y;
                on.Plate(new Rect(left, top, column, cap), Heads[side], 3);
                on.Line(Russo, new(left + 6, top + cap / 2), T(game.Hunt ? side == 0 ? "Seeker" : "Hiders" : side == 0 ? "Raiders" : "Wardens"), 20, Paper, Side.Left, false);
                on.Line(Russo, new(left + column - 6, top + cap / 2), game.fight.score[side].ToString(), 20, Paper, Side.Right, false);
                top += cap;
                on.Line(Rubik, new(left + 6, top + head / 2), T("Player"), low ? 10.5f : 13, Paper, Side.Left, false);
                string[] names = { "KO", "Help", "Out" };
                for (int k = 0; k < 3; k++) on.Tight(Rubik, new(left + column - 4 - (2 - k) * col, top + head / 2 + 4), T(names[k]), low ? 10.5f : 11.5f, col - 4, Paper, Side.Right);
                top += head;
                foreach (var f in Table(game.fight, side))
                {
                    float mid = top + line / 2, a = final || f.alive ? 1 : 0.5f, face = low ? 24 : 28;
                    on.Box(left, top, column, 1, Color.white.With(0.18f));
                    if (f == game.me) on.Box(left, top, column, line, Amber.With(0.2f));
                    game.hud.Badge(on, f, new(left + 6 + face / 2, mid), face, true, a);
                    float text = left + 6 + face + (low ? 8 : 11), to = left + column - col * 3 - 4;
                    bool star = final && f == best;
                    on.Sign("class" + f.kind.num, new(to - 9, mid), low ? 14 : 18, Paper.With(0.75f * a));
                    if (star) on.Sign("badge_star", new(to - 32, mid), 18, Amber);
                    float size = low ? 14 : 16;
                    on.Tight(Rubik, new(text, mid + size * 0.34f), f.name, size, to - 24 - text - (star ? 22 : 0), Paper.With(a));
                    for (int k = 0; k < 3; k++) on.Line(Rubik, new(left + column - 6 - (2 - k) * col, mid), (k == 0 ? f.kills : k == 1 ? f.assists : f.deaths).ToString(), size, Paper.With(a), Side.Right, false);
                    top += line;
                }
            }
            return y + cap + head + Match.Squad * line;
        }

        static List<Fighter> Table(Match m, int side)
        {
            var all = m.fighters.FindAll(f => f.squad == side && !f.gone);
            all.Sort((a, b) => (b.kills * 2 + b.assists - b.deaths * 0.5f).CompareTo(a.kills * 2 + a.assists - a.deaths * 0.5f));
            return all;
        }

        // --- Every picture ---

        /// Where something in the world lies on the screen. False when it is behind the camera.
        bool Project(Vector3 p, out Vector2 q)
        {
            var c = view * new Vector4(p.x, p.y, p.z, 1);
            q = new Vector2((c.x / c.w * 0.5f + 0.5f) * w, (0.5f - c.y / c.w * 0.5f) * h);
            return c.w > 0.1f;
        }

        static Texture2D snow;

        void Grain()
        {
            if (snow) return;
            snow = new Texture2D(256, 256, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Repeat, filterMode = FilterMode.Point };
            var px = new Color32[256 * 256];
            for (int k = 0; k < px.Length; k++) { byte v = (byte)Random.Range(0, 256); px[k] = new Color32(v, v, v, (byte)Random.Range(40, 256)); }
            snow.SetPixels32(px);
            snow.Apply();
        }

        /// The picture of a drone that is almost out of reach: it goes dark, crackles and jumps. Outside of it the seconds run.
        void Snow(Flat on, Drone q)
        {
            float weak = q.Weak(game.focus.Place), far = q.Far(game.focus.Place) / Drone.Reach;
            if (weak <= 0.005f) return;
            Grain();
            var all = new Rect(0, 0, w, h);
            on.Picture(Texture2D.whiteTexture, all, new Rect(0, 0, 1, 1), new Color(0.02f, 0.03f, 0.03f, 0.72f * weak));
            const float grain = 2.2f;
            float wide = w / grain / 256, high = h / grain / 256, flick = 0.75f + 0.25f * Random.value;
            on.Picture(snow, all, new Rect(Random.value, Random.value, wide, high), new Color(0.8f, 0.86f, 0.84f, Mathf.Min(0.85f, 0.75f * weak * flick)));
            // Torn strips
            int strips = Mathf.RoundToInt(weak * 7);
            for (int k = 0; k < strips; k++)
            {
                float tall = Random.Range(3f, 10 + 50 * weak * Random.value), y = Random.value * h;
                on.Picture(snow, new Rect(0, y, w, tall), new Rect(Random.value, Random.value, wide * 0.12f, tall / grain / 256), new Color(0.85f, 0.95f, 0.92f, 0.25f + 0.5f * weak * Random.value));
            }
            float mid = w / 2, top = Mathf.Min(h * 0.3f, h / 2 - 118);
            if (far <= 1) { if (far > 0.85f) on.Line(Rubik, new(mid, h * 0.4f), T("The signal is getting weak"), 18, Low, Side.Middle); return; }
            on.Plate(new Rect(mid - 150, top - 26, 300, 116), Color.black.With(0.55f), 6);
            if (Mathf.Repeat(Time.time, 0.5f) < 0.33f) on.Line(Russo, new(mid, top - 4), T("No signal"), 22, Low, Side.Middle);
            on.Line(Russo, new(mid, top + 34), Mathf.Max(0, q.away).ToString("0.0", System.Globalization.CultureInfo.InvariantCulture), 40, Color.white, Side.Middle);
            on.Line(Rubik, new(mid, top + 70), T("Turn back or the drone is lost"), 15, Paper, Side.Middle);
        }

        /// The place where the player's own rockets come down, seen from above.
        void Strikes(Flat on)
        {
            var q = game.above;
            if (!q.On || q.Shown <= 0 || !Alive) return;
            float a = q.Shown, high = Mathf.Clamp(h * 0.29f, 108, 230), wide = high * 1.6f, y = b - (game.controls.touch ? 70 : 0) - high + (1 - a) * 30 - 2;
            var at = new Rect(w / 2 - wide / 2, y, wide, high);
            on.Picture(Texture2D.whiteTexture, new Rect(at.x - 3, at.y - 3, wide + 6, high + 6), new Rect(0, 0, 1, 1), new Color(0.05f, 0.055f, 0.045f, a));
            on.Picture(q.Picture, at, new Rect(0, 0, 1, 1), Color.white.With(a));
            // The marks of a camera in its corners
            var ink = Color.white.With(0.75f * a);
            for (int k = 0; k < 4; k++)
            {
                bool left = k % 2 == 0, over = k < 2;
                float x0 = left ? at.x + 7 : at.xMax - 7, y0 = over ? at.y + 7 : at.yMax - 7;
                on.Box(x0 - (left ? 0 : 14), y0 - (over ? 0 : 1.5f), 14, 1.5f, ink);
                on.Box(x0 - (left ? 0 : 1.5f), y0 - (over ? 0 : 14), 1.5f, 14, ink);
            }
            if (Mathf.Repeat(Time.time, 1) < 0.6f) on.Circle(new(at.x + 19, at.y + 19), 4, Num.Hex(0xff3b1f).With(a), default);
            on.Line(Rubik, new(at.x + 29, at.y + 19), T("Strike zone"), 12, Color.white.With(a));
            if (q.Many > 0) on.Line(Russo, new(at.xMax - 15, at.y + 19), q.Next.ToString("0.0", System.Globalization.CultureInfo.InvariantCulture) + " " + T("s"), 13, Amber.With(a), Side.Right);
        }

        void Top(Flat on, float dt)
        {
            var mid = new Vector2(w / 2, h / 2);
            var me = game.me;
            if (game.Blind) { Blindfold(on); return; }
            var cam = game.camera;
            view = cam.projectionMatrix * cam.worldToCameraMatrix;
            if (game.Flown is Drone drone) Snow(on, drone);
            Strikes(on);
            Auras(on, dt);
            // The table of scores is one layer below
            bool table = game.controls[Key.Board];
            if (!table) { Signs(on, mid); Armour(on, mid); }
            foreach (var q in cards) Damage(on, q);
            if (me.alive && !table && game.fight.phase == Phase.Live) Aim(on, mid, dt);
            if (markT > 0) Ticks(on, mid);
            foreach (var q in hits)
            {
                float a = -Quarter - Num.Turn(game.yaw, Mathf.Atan2(-(q.from.x - me.x), -(q.from.z - me.z)));
                float round = Mathf.Clamp(h * 0.2f, 78, 128), fade = Mathf.Clamp01(q.t * 1.6f);
                var c0 = (q.armor ? Num.Hex(0x5cc8ff) : Num.Hex(0xff3a22)).With(fade);
                on.Arc(mid, round, a - q.wide - 0.02f, a + q.wide + 0.02f, 18, Color.black.With(0.35f * fade), 17);
                on.Arc(mid, round, a - q.wide, a + q.wide, 18, c0, 13);
                // The tip shows the way even from the corner of the eye
                Vector2 way = new(Mathf.Cos(a), Mathf.Sin(a)), side = new(-way.y, way.x), tip = mid + way * (round + 24), foot = mid + way * (round + 8);
                on.Quad(foot - side * 13, tip, tip, foot + side * 13, c0);
            }
            var c = game.controls;
            if (!c.touch || !me.alive) return;
            if (c.choosing != Key.None) Choice(on, c);
            if (c.stickOn) Stick(on, c.stick, c.knob, (Controls.Stick + 10) / Flat.OnePoint / 68, c.knob.magnitude >= 0.8f, 1);
        }

        float goggles;

        /// The picture of night vision: green, grainy, with dark edges.
        void Goggles(Flat on, float dt)
        {
            goggles = Mathf.MoveTowards(goggles, game.Night ? 1 : 0, dt / 0.25f);
            if (goggles <= 0) return;
            var all = new Rect(0, 0, w, h);
            Grain();
            on.Box(0, 0, w, h, Num.Hex(0x1f9a45, 0.3f * goggles));
            on.Picture(snow, all, new Rect(Random.value, Random.value, w / 512, h / 512), new Color(0.45f, 1, 0.6f, 0.13f * goggles));
            on.Rim(Mathf.Min(w, h) * 0.42f, Num.Hex(0x010703, 0.95f * goggles));
            // Just switched on, they flare up for a moment
            if (game.Night && goggles < 1) on.Box(0, 0, w, h, Num.Hex(0xb8ffd0, 0.6f * (1 - goggles)));
        }

        /// Light and shade along the edges: pain, little health, and skills at work.
        void Auras(Flat on, float dt)
        {
            var me = game.me;
            Goggles(on, dt);
            Pain(on);
            if (!me.alive) { if (hurt > 0) on.Rim(112, new Color(0.784f, 0.204f, 0.118f, 0.75f * hurt)); return; }
            if (me.Guarded) { on.Rim(78, Num.Hex(0x7fd0ff, 0.6f)); Edge(on, 3, Num.Hex(0x7fd0ff, 0.6f)); }
            if (me.dash > 0) on.Rim(Mathf.Min(w, h) * 0.45f, Color.white.With(0.42f));
            if (me.Uses("cloak")) on.Rim(112, Num.Hex(0xbedcd6, 0.55f));
            if (game.Night && game.fight.Smoked(me)) on.Rim(90, Num.Hex(0x04140a, 0.7f));
            else if (me.kind.ninja && game.fight.Smoked(me)) on.Rim(140, Num.Hex(0x0c0d12, 0.85f));
            if (me.hp < me.kind.hp)
                foreach (var z in game.fight.zones)
                    if (z.kind == Match.Stuff.Care && game.fight.fighters[z.by].squad == me.squad && Num.Long(z.at.x - me.x, z.at.z - me.z) < z.r) { on.Rim(74, Num.Hex(0x6fe08a, 0.5f)); break; }
            bool low = game.fight.phase == Phase.Live && me.hp < me.kind.hp * 0.35f;
            if (low) beat += dt * 6;
            if (low && beat > Tau) { beat -= Tau; game.Beat(); }
            float red = Mathf.Max(hurt, low ? 0.32f + 0.14f * Mathf.Sin(beat) : 0);
            if (red > 0.01f) on.Rim(112 + 70 * hurt, new Color(0.8f, 0.13f, 0.07f, 0.9f * red));
            if (me.blind > 0) on.Box(0, 0, w, h, Num.Hex(0xfdfbf4, Mathf.Min(1, me.blind / 0.8f)));
        }

        /// What a hit leaves on the picture: a short flash, spots at the edge, and how much health it took.
        void Pain(Flat on)
        {
            if (struck > 0) on.Box(0, 0, w, h, new Color(0.75f, 0.06f, 0.03f, 0.2f * struck));
            foreach (var q in spots)
            {
                // Runs along the edge of the screen on the side of the shot
                Vector2 d = new(Mathf.Cos(q.way), Mathf.Sin(q.way)), at = new Vector2(w / 2, h / 2) + d * Mathf.Min(w / 2 / Mathf.Max(0.01f, Mathf.Abs(d.x)), h / 2 / Mathf.Max(0.01f, Mathf.Abs(d.y))) * q.far;
                var c = new Color(0.45f, 0.02f, 0.02f, 0.62f * Mathf.Clamp01(q.t));
                on.Circle(at, q.size, c, default);
                for (int k = 0; k < 5; k++) { float a = q.turn + k * 1.9f, r = q.size * (1.1f + k % 3 * 0.35f); on.Circle(at + new Vector2(Mathf.Cos(a), Mathf.Sin(a)) * r, q.size * (0.34f - k % 3 * 0.08f), c, default); }
            }
            bool touch = game.controls.touch;
            foreach (var q in losses)
            {
                float up = 1 - (1 - q.t / 1.2f) * (1 - q.t / 1.2f), a = Mathf.Clamp01((1.2f - q.t) * 2.5f);
                on.Line(Russo, new(l + (q.armor ? 150 : 40), b - (touch ? 86 : 100) - 34 * up), "−" + Mathf.CeilToInt(q.sum), q.armor ? 24 : 32, (q.armor ? Ice : Num.Hex(0xff4a30)).With(a), Side.Left, true, 1 + Mathf.Max(0, q.pop / 0.16f) * 0.5f);
            }
        }

        void Edge(Flat on, float t, Color c)
        {
            on.Box(0, 0, w, t, c);
            on.Box(0, h - t, w, t, c);
            on.Box(0, t, t, h - t * 2, c);
            on.Box(w - t, t, t, h - t * 2, c);
        }

        /// The sum of the last hits beside the target, and what it has left.
        void Damage(Flat on, Card q)
        {
            if (!q.gone && q.id < game.fight.fighters.Count)
            {
                // The card follows whoever can still be seen
                var f = game.fight.fighters[q.id];
                if (f.alive && game.Sees(game.me, f)) q.at = Vector3.Lerp(f.was, f.Place, 0.5f) + new Vector3(0, 1.45f - f.Low, 0);
            }
            if (!Project(q.at, out var p)) return;
            float far = (q.at - game.camera.transform.position).magnitude, a = Mathf.Min(1, q.t * 4), x = Mathf.Min(w - 84, p.x + Mathf.Min(110, 26 + 210 / Mathf.Max(1, far))), y = Mathf.Max(60, p.y) - (q.gone ? (0.8f - q.t) * 26 : 0) - 22;
            float size = q.kind == Blow.Lucky ? 31 : q.kind is Blow.Head or Blow.Ko ? 28 : 23, grow = 1 + Mathf.Max(0, q.pop / 0.17f) * (q.kind is Blow.Head or Blow.Lucky ? 0.7f : 0.35f);
            var c = Cards[(int)q.kind];
            var text = q.sum.ToString();
            on.Line(Russo, new(x, y + size * 0.525f), text, size, c.With(a), Side.Left, true, grow);
            if (q.kind is Blow.Lucky or Blow.Guard && !q.gone) on.Line(Rubik, new(x + Wide(Russo, text, size) * grow + 5, y + size * 0.62f), T(q.kind == Blow.Lucky ? "critical" : "Blocked"), 12, c.With(a));
            if (q.gone && q.t < 0.45f) return;
            y += size * 1.05f;
            if (q.armor > 0) { on.Box(x, y, 64 * q.armor, 3, Num.Hex(0x7fb8ff, a)); y += 5; }
            on.Box(x - 1, y - 1, 66, 7, Num.Hex(0x14160f, 0.72f * a));
            on.Box(x, y, 64 * q.ghost, 5, Num.Hex(0xff4a2e, a));
            on.Box(x, y, 64 * q.hp, 5, Color.white.With(a));
        }

        /// The mark of a hit around the crosshair.
        void Ticks(Flat on, Vector2 mid)
        {
            bool ko = mark == Blow.Ko;
            float at = 1 - markT / markFor, a, grow;
            if (ko) { grow = at < 0.22f ? Mathf.Lerp(1.7f, 0.9f, at / 0.22f) : at < 0.7f ? Mathf.Lerp(0.9f, 1, (at - 0.22f) / 0.48f) : 1; a = at < 0.7f ? 1 : (1 - at) / 0.3f; }
            else { grow = at < 0.35f ? Mathf.Lerp(1.35f, 1, at / 0.35f) : 1; a = at < 0.35f ? 1 : (1 - at) / 0.65f; }
            float from = (15 * markSize - (ko ? 9 : 6)) * grow, to = (15 * markSize + (ko ? 8 : 6)) * grow, wide = (mark >= Blow.Head ? 4 : 3) * grow;
            foreach (var d in Corners)
            {
                var n = d.normalized;
                on.Line(mid + n * (from - 1), mid + n * (to + 1), wide + 2, Num.Hex(0x141612, 0.75f * a));
                on.Line(mid + n * from, mid + n * to, wide, Marks[(int)mark].With(a));
            }
            if (!ko) return;
            float ring = Mathf.Clamp01(at * 0.55f / 0.45f);
            if (ring < 1) on.Arc(mid, 21 * Mathf.Lerp(0.6f, 1.7f, ring), 0, Tau, 40, Num.Hex(0xff4a2e, 0.9f * (1 - ring)), 2);
        }

        /// Points as signs that show through walls and are held at the edge of the screen, marked enemies, and names of the team.
        void Signs(Flat on, Vector2 mid)
        {
            var m = game.fight;
            var me = game.me;
            taken.Clear();
            if (m.phase == Phase.Live)
            {
                Birds(on);
                bool touch = game.controls.touch;
                // Signs at the right edge stay clear of the buttons there, wherever the player has put them
                right = 34;
                if (touch)
                    foreach (var k in Layout.Keys)
                    {
                        var (at, r, _) = Layout.Of(k, new Vector2(w, h));
                        if (at.x > w * 0.65f && at.y < h * 0.62f + 40) right = Mathf.Min(w * 0.35f, Mathf.Max(right, w - at.x + r + 22));
                    }
                // On a phone they would cover too much. The small map and the score show the points there
                if (!touch && !m.hunt && game.scope < 0.5f) for (int k = 0; k < m.flags.Count; k++)
                {
                    if (!game.Marked(k)) continue;
                    var p = game.valley.points[k];
                    float far = Num.Long(p.x - game.Spot.x, p.z - game.Spot.z);
                    var q = Edged(new Vector3(p.x, game.valley.FloorAt(p.x, p.z) + 7.6f, p.z), touch);
                    // Letters never cover each other: a later one moves below, and not over the health: a new row begins beside them
                    for (int tries = 0; tries < 16; tries++)
                    {
                        int hit = taken.FindIndex(o => Mathf.Abs(o.x - q.x) < 34 && Mathf.Abs(o.y - q.y) < 46);
                        if (hit >= 0) q.y = taken[hit].y + 46;
                        if (q.y > b - 78) { q.x += q.x < w / 2 ? 44 : -44; q.y = Top(q.x, touch); }
                        else if (hit < 0) break;
                    }
                    taken.Add(q);
                    if (far < Valley.PointR) continue;
                    float a = (q - mid).magnitude < 60 ? 0.35f : 1;
                    Point(on, k, q - new Vector2(0, 7.5f), 32, 17, a, true);
                    on.Line(Rubik, q + new Vector2(0, 16), $"{Mathf.RoundToInt(far)} {T("m")}", 13, (m.flags[k].owner == me.squad ? Color.white : Paper).With(a), Side.Middle);
                }
                if (game.scope < 0.5f && BombSpot(out var lies))
                {
                    var q = Edged(lies + new Vector3(0, 2.4f, 0), touch);
                    on.Circle(q, 14, Num.Hex(0x141811, 0.85f), now % 0.8f < 0.4f ? Num.Hex(0xff3b1f) : Amber, 2);
                    on.Sign("nade0", q, 18, Paper);
                    on.Line(Rubik, q + new Vector2(0, 24), $"{Mathf.RoundToInt(Num.Long(lies.x - game.Spot.x, lies.z - game.Spot.z))} {T("m")}", 13, Paper, Side.Middle);
                }
                if (me.alive)
                    foreach (var f in m.fighters)
                    {
                        if (!f.alive || f.squad == me.squad || f.marked <= 0) continue;
                        float far = Num.Long(f.x - game.Spot.x, f.z - game.Spot.z);
                        if (far < 4) continue;
                        var q = Edged(new Vector3(f.x, f.y + 2.2f, f.z), touch);
                        float a = (q - mid).magnitude < 60 ? 0.35f : 1;
                        on.Circle(q - new Vector2(0, 7.5f), 12, Num.Hex(0xc8402a, a), Color.white.With(a), 2);
                        on.Line(Russo, q - new Vector2(0, 7.5f), "!", 15, Paper.With(a), Side.Middle);
                        if (!touch) on.Line(Rubik, q + new Vector2(0, 12), $"{Mathf.RoundToInt(far)} {T("m")}", 13, Paper.With(a), Side.Middle);
                    }
            }
            var eye = game.camera.transform.position;
            foreach (var f in m.fighters)
            {
                if (f == me || f == game.focus || !f.alive || f.Inside || f.squad != me.squad) continue;
                var at = new Vector3(f.x, f.y + 2.05f, f.z);
                if ((at - eye).sqrMagnitude > 900 || !game.town.InSight(f.x, f.z) || !Project(at, out var q)) continue;
                on.Line(Rubik, q, f.name, 12, Num.Hex(0xb9ffd0, 0.9f), Side.Middle);
            }
        }

        /// Frames around the drones that can be seen, because they are small.
        void Birds(Flat on)
        {
            var eye = game.camera.transform.position;
            foreach (var q in game.fight.drones)
            {
                if (q == game.Flown || !Project(q.at, out var p)) continue;
                float far = (q.at - eye).magnitude;
                if (far > 60 || !game.valley.CanSee(eye, q.at)) continue;
                var ink = (game.fight.fighters[q.by].squad == game.me.squad ? Num.Hex(0xb9ffd0) : Num.Hex(0xff5a3c)).With(0.85f);
                float s = Mathf.Clamp(300 / far, 9, 40);
                foreach (var c in Corners)
                {
                    var o = p + c * s;
                    on.Box(c.x > 0 ? o.x - 5 : o.x, o.y - 1, 5, 2, ink);
                    on.Box(o.x - 1, c.y > 0 ? o.y - 5 : o.y, 2, 5, ink);
                }
            }
        }

        /// How high signs may go: below the small map and the points on the left, below the score elsewhere.
        float Top(float x, bool touch)
        {
            float map = Mathf.Clamp(w * 0.16f, 150, 236);
            return touch ? x < 110 ? 172 : 128 : x < map + 30 ? map * 1.125f + 72 : 128;
        }

        /// A place in the world on the screen, or at the edge to turn to when it is out of sight.
        Vector2 Edged(Vector3 p, bool touch)
        {
            var c = view * new Vector4(p.x, p.y, p.z, 1);
            bool behind = c.w < 0.1f;
            float x = behind ? (c.x < 0 ? -2 : 2) : c.x / c.w, y = behind ? 0.1f : c.y / c.w;
            float px = Mathf.Clamp((x + 1) / 2 * w, 34, w - (touch ? right : 34));
            return new Vector2(px, Mathf.Max(Top(px, touch), Mathf.Min(h * 0.62f, (1 - y) / 2 * h)));
        }

        /// A thin cross for the eye, and a ring where a bomb would come down.
        void Bombsight(Flat on, Vector2 mid)
        {
            var ink = Color.white.With(0.55f);
            on.Box(mid.x - 9, mid.y - 0.75f, 18, 1.5f, ink);
            on.Box(mid.x - 0.75f, mid.y - 9, 1.5f, 18, ink);
            var q = game.me.flies;
            if (q.ground) { on.Arc(mid, 13, 0, Tau, 32, (game.onFoe >= 0 ? Bad : Color.white).With(0.75f), 1.5f); return; }
            if (q.bombs <= 0 || !Project(game.target, out var p)) return;
            on.Arc(p, 17, 0, Tau, 36, Color.black.With(0.4f), 5);
            on.Arc(p, 17, 0, Tau, 36, Amber, 2.5f);
            on.Circle(p, 3, Amber, default);
        }

        /// What a held button offers: weapons or grenades in an arc around it.
        void Choice(Flat on, Controls c)
        {
            var me = game.me;
            for (int k = 0; k < c.many(c.choosing); k++)
            {
                var at = c.Choice(k, out float r);
                bool nade = c.choosing == Key.Nade, can = c.has(c.choosing, k), pick = k == c.over, now = k == (nade ? c.kind : me.slot);
                float a = can ? 1 : 0.4f;
                on.Circle(at, pick ? r * 1.12f : r, pick ? Amber.With(0.92f) : Num.Hex(0x20251b, 0.92f * a), default);
                on.Arc(at, (pick ? r * 1.12f : r) - 1, 0, Tau, 40, (now ? Amber : Line2).With(a), now ? 2.5f : 1.5f);
                string text;
                if (nade)
                {
                    on.Small(k, at - new Vector2(0, 2), r * 1.5f, Color.white.With(a));
                    text = me.nades[k].ToString();
                }
                else
                {
                    var q = me.packs[k];
                    on.Gun(q.w.num, q.w.kind == Way.Melee ? new Rect(at.x - r * 1.15f, at.y - r * 0.7f, r * 2.3f, r * 1.4f) : new Rect(at.x - r * 0.88f, at.y - r * 0.62f, r * 1.76f, r * 1.05f), (q.gold ? Num.Hex(0xffd977) : Color.white).With(a));
                    text = q.w.kind == Way.Melee ? "" : $"{q.ammo}/{q.spare}";
                }
                if (text != "") on.Line(Rubik, at + new Vector2(0, r * 0.66f), text, 11, pick ? Ink : Color.white.With(a), Side.Middle, !pick);
                if (pick)
                {
                    // The name stays clear of the thumb
                    var name = T(nade ? game.rules.nades[k].name : me.packs[k].w.name);
                    float wide = Wide(Rubik, name, 13) + 16, x = Mathf.Clamp(at.x + (c.buttons[c.choosing].at.x > w / 2 ? -r * 1.12f - 6 - wide : r * 1.12f + 6), 4, w - wide - 4);
                    on.Plate(new Rect(x, at.y - 12, wide, 24), G1, 4);
                    on.Line(Rubik, new(x + 8, at.y), name, 13, Paper);
                }
            }
        }

        /// Through the scope: a round picture in the dark, with thin lines that show where the round goes and how far it is.
        void Scope(Flat on)
        {
            float k = Mathf.Clamp01(game.scope * 2 - 1), R = h * 0.47f, far = Mathf.Max(w, h);
            var mid = new Vector2(w / 2, h / 2);
            // The eye comes to the glass in the dark
            if (game.scope < 0.5f) { on.Box(0, 0, w, h, Color.black.With(game.scope * 2)); return; }
            const int Steps = 72;
            for (int n = 0; n < Steps; n++)
            {
                float a = Tau * n / Steps, e = Tau * (n + 1) / Steps;
                Vector2 p = new(Mathf.Cos(a), Mathf.Sin(a)), q = new(Mathf.Cos(e), Mathf.Sin(e));
                Vector2 In(Vector2 d, float r) => mid + d * r;
                on.Quad(In(p, R), In(p, far), In(q, far), In(q, R), Color.black);
                on.Quad(In(p, R * 0.9f), In(p, R), In(q, R), In(q, R * 0.9f), Color.black.With(0.16f), Color.black.With(0.95f));
                on.Quad(In(p, R * 0.66f), In(p, R * 0.9f), In(q, R * 0.9f), In(q, R * 0.66f), Color.black.With(0), Color.black.With(0.16f));
            }
            on.Arc(mid, R + 3, 0, Tau, Steps, Num.Hex(0x2a2d28), 3);
            var ink = Num.Hex(0x0a0b09, 0.9f);
            float step = R / 11;
            for (int s = 0; s < 4; s++)
            {
                var d = new Vector2(Mathf.Cos(s * Quarter), Mathf.Sin(s * Quarter));
                var o = new Vector2(-d.y, d.x);
                on.Line(mid + d * 7, mid + d * R * 0.6f, 1.3f, ink);
                on.Line(mid + d * R * 0.6f, mid + d * R, 4.5f, ink);
                for (int n = 1; n <= 6; n++) { float half = n % 2 == 0 ? 6 : 3.5f; on.Line(mid + d * step * n - o * half, mid + d * step * n + o * half, 1.2f, ink); }
            }
            on.Circle(mid, 5, Num.Hex(0xff3a24, 0.3f), default);
            on.Circle(mid, 1.9f, Num.Hex(0xff4a30), default);
            var side = mid + new Vector2(-R * 0.62f, R * 0.52f);
            on.Line(Russo, side, $"{game.me.hand.w.zoom:0.#}×".Replace(',', '.'), 14, Num.Hex(0xff5a40, 0.85f), Side.Left, false);
            if (game.Far < 89) on.Line(Russo, side - new Vector2(0, 18), $"{Mathf.RoundToInt(game.Far)} {T("m")}", 14, Num.Hex(0xff5a40, 0.85f), Side.Left, false);
            if (k < 1) on.Box(0, 0, w, h, Color.black.With(1 - k));
        }

        /// The mark that belongs to the sight on the weapon.
        void Sight(Flat on, Vector2 mid, Gun gun)
        {
            Color glow = Num.Hex(0xff3a24, 0.7f), soft = Num.Hex(0xff3a24, 0.25f);
            if (gun.aim == "ring")
            {
                // All pellets land inside
                float r = Mathf.Max(12, gap);
                for (int k = 0; k < 4; k++) { float a = Quarter * (k + 0.5f); on.Arc(mid, r, a - 0.42f, a + 0.42f, 12, Color.black.With(0.4f), 4); on.Arc(mid, r, a - 0.4f, a + 0.4f, 12, Color.white.With(0.9f), 2); }
            }
            if (gun.aim == "ladder")
                for (int k = 1; k < 4; k++) { float half = 11 - k * 2.5f, y = mid.y + k * 11; on.Line(new Vector2(mid.x - half, y), new Vector2(mid.x + half, y), 1.6f, glow); }
            if (gun.aim == "dot" && gun.zoom > 1.4f)
            {
                on.Arc(mid, 13, 0, Tau, 32, glow.With(0.55f), 1.5f);
                for (int k = 0; k < 4; k++) { var d = new Vector2(Mathf.Cos(k * Quarter), Mathf.Sin(k * Quarter)); on.Line(mid + d * 13, mid + d * 17, 1.7f, glow); }
            }
            on.Circle(mid, 5.5f, soft, default);
            on.Circle(mid, 2.4f, Num.Hex(0xff5a40), default);
        }

        /// The gap in the crosshair is the real spread of the shots. While reloading a ring takes its place.
        void Aim(Flat on, Vector2 mid, float dt)
        {
            var me = game.me;
            if (me.flies != null) { Bombsight(on, mid); return; }
            if (me.car != null && me.car.arms[me.seat] == null) return;
            var gun = me.hand.w;
            if (game.scope > 0.5f) return;
            float to = 3 + (gun.kind == Way.Melee ? 5 : Mathf.Tan(Match.SpreadOf(gun, Num.Long(me.vx, me.vz), me.ground, game.Zoomed, me.heat, me.crouch)) / Mathf.Tan(game.camera.fieldOfView * Mathf.Deg2Rad / 2) * mid.y);
            gap += (to - gap) * Num.Ease(16, dt);
            if (me.reload > 0)
            {
                float k = Mathf.Clamp01(1 - me.reload / (gun.reload * me.kind.load));
                on.Circle(mid, 34, G2, default);
                on.Arc(mid, 27.8f, 0, Tau, 40, Num.Hex(0x141811, 0.75f), 9.3f);
                on.Arc(mid, 27.8f, -Quarter, -Quarter + Tau * k, Mathf.CeilToInt(40 * k) + 1, Amber, 7);
                on.Line(Russo, mid, me.reload.ToString("0.0", System.Globalization.CultureInfo.InvariantCulture), 19, Color.white, Side.Middle);
                return;
            }
            if (game.lean > 0 && game.eyes)
            {
                if (game.Zoomed && game.lean >= 1) Sight(on, mid, gun);
                return;
            }
            float g = Mathf.Round(gap) + 1;
            for (int pass = 0; pass < 2; pass++)
            {
                float e = pass == 0 ? 1.2f : 0;
                var c = pass == 0 ? Color.black.With(0.42f) : Color.white;
                on.Box(mid.x - 1 - e, mid.y - g - 8 - e, 2 + e * 2, 8 + e * 2, c);
                on.Box(mid.x - 1 - e, mid.y + g - e, 2 + e * 2, 8 + e * 2, c);
                on.Box(mid.x - g - 8 - e, mid.y - 1 - e, 8 + e * 2, 2 + e * 2, c);
                on.Box(mid.x + g - e, mid.y - 1 - e, 8 + e * 2, 2 + e * 2, c);
            }
        }
    }
}
