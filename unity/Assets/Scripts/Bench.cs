using System;
using UnityEngine;
using static Gunfire.Flat;
using static Gunfire.Ui;
using static Gunfire.Words;

namespace Gunfire
{
    /// The page of the test mode in the pause: who and what is on the map, and what the player is.
    public static class Bench
    {
        static readonly string[] Pages = { "Enemies", "Team", "Vehicles", "Me", "Weapons" };
        static int page;
        /// How fast the match runs.
        public static readonly float[] Speeds = { 1, 0.5f, 0.2f, 0.05f };
        /// What was done last.
        static string news = "";

        public static void Fresh() => news = "";

        /// Draws the page and returns where it ends.
        public static float Draw(Ui ui, Game game, float x, float y, float wide)
        {
            const float tall = 46, gap = 8;
            var on = ui.on;
            var m = game.fight;
            var me = game.me;
            // What was done last takes the place of the hint, so that nothing moves under the finger
            void Note(string text) => y += ui.Note(x + 2, y, wide, news != "" ? news : text, 15, news != "" ? Green : null) + 8;
            if (m.phase != Phase.Live) { Note(T("Starts together with the match.")); return y; }

            // A row of buttons that wraps by itself
            int column = 0, across = Mathf.Max(2, Mathf.FloorToInt(wide / 205));
            float each = (wide - gap * (across - 1)) / across;
            Rect Next()
            {
                if (column == across) { column = 0; y += tall + gap; }
                return new Rect(x + column++ * (each + gap), y, each, tall);
            }
            void End() { if (column > 0) y += tall + gap; column = 0; }
            bool Push(string text, bool main = false, string icon = null, bool enabled = true) => ui.Button(Next(), text, main, enabled, 17, null, default, icon != null ? Side.Left : Side.Middle, icon);
            void Switch(string name, ref bool v) { if (Push($"{T(name)}: {T(v ? "Yes" : "No")}", v)) v = !v; }

            Switch("No damage to me", ref m.iron);
            Switch("Endless ammo", ref m.endless);
            Switch("Bots stand still", ref m.still);
            Switch("Bots do not shoot", ref m.quiet);
            Switch("Bots come back", ref m.back);
            if (Push($"{T("Speed")}: {Speeds[game.speed] * 100:0}%", game.speed > 0)) game.speed = (game.speed + 1) % Speeds.Length;
            if (Push(T("Knock me out"), false, "head", me.alive)) { m.Fell(me); game.Pause(false); return y; }
            if (Push(T("Heal me"), false, "heal", me.alive)) { m.Heal(me); news = T("You are healed"); }
            if (Push(T("Tidy up the map"))) { m.Tidy(); news = T("The map is tidy"); }
            End();
            y += 4;
            float part = (wide - gap * (Pages.Length - 1)) / Pages.Length;
            for (int k = 0; k < Pages.Length; k++) if (ui.Button(new Rect(x + k * (part + gap), y, part, tall), T(Pages[k]), page == k, true, 18)) { page = k; news = ""; }
            y += tall + gap;

            // One line for something on the map, with what can be done to it
            void Entry(string icon, string text, bool alive, Action fell, Action remove)
            {
                on.Plate(new Rect(x, y, wide, tall), Pane);
                on.Sign(icon, new(x + 26, y + tall / 2), 28, Paper.With(alive ? 1 : 0.4f));
                on.Tight(Rubik, new(x + 50, y + 29), text, 17, wide - 350, Paper.With(alive ? 1 : 0.5f));
                if (ui.Button(new Rect(x + wide - 290, y + 4, 140, tall - 8), T("Destroy"), false, alive, 16)) fell();
                if (ui.Button(new Rect(x + wide - 144, y + 4, 140, tall - 8), T("Remove"), false, true, 16)) remove();
                y += tall + 6;
            }

            if (page < 2)
            {
                int squad = page == 0 ? 1 - me.squad : me.squad;
                string Many() => T("On the map: {n} of {m}", ("n", m.fighters.FindAll(f => f.squad == squad && !f.gone).Count), ("m", Match.Squad));
                Note($"{T("Tap a class to put a bot in front of you.")} {Many()}");
                foreach (var c in game.rules.classes)
                    if (!c.gone && Push(T(c.name), false, "class" + c.num)) news = m.Add(me, c, squad) != null ? $"{T("Added: {s}", ("s", T(c.name)))}. {Many()}" : T("There is no more room on this side");
                End();
                var bots = m.fighters.FindAll(f => f.squad == squad && !f.human && !f.gone);
                if (bots.Count == 0) return y;
                if (Push(T("Destroy all"))) foreach (var f in bots) m.Fell(f);
                if (Push(T("Remove all"))) foreach (var f in bots) m.Clear(f, true);
                End();
                foreach (var f in bots) Entry("class" + f.kind.num, $"{f.name} · {T(f.kind.name)}{(f.alive ? "" : $" · {T("knocked out")}")}", f.alive, () => m.Fell(f), () => m.Clear(f, true));
            }
            else if (page == 2)
            {
                Note(T("Get in yourself, or put one in front of you: empty, or with a crew."));
                foreach (var make in Make.All)
                {
                    on.Plate(new Rect(x, y, wide, tall), Pane);
                    on.Sign(make.id, new(x + 26, y + tall / 2), 32, Paper);
                    float button = Mathf.Min(120, (wide - 200) / 4), at = x + wide - (button + 6) * 4;
                    on.Tight(Rubik, new(x + 50, y + 29), T(make.name), 17, at - x - 56, Paper);
                    bool Do(string text, bool main) { bool hit = ui.Button(new Rect(at, y + 4, button, tall - 8), T(text), main, true, 16); at += button + 6; return hit; }
                    if (Do("Get in", true)) { m.Board(me, make); game.Turned(); game.Pause(false); return y; }
                    for (int k = -1; k < 2; k++)
                        if (Do(k < 0 ? "Empty" : k == 0 ? "Ours" : "Enemy", false))
                            news = m.Add(me, make, k < 0 ? -1 : k == 0 ? me.squad : 1 - me.squad) != null ? T("Added: {s}", ("s", T(make.name))) : T("There is no more room on this side");
                    y += tall + 6;
                }
                if (m.cars.Count == 0) return y;
                y += 6;
                if (Push(T("Destroy all"))) foreach (var c in m.cars.ToArray()) if (c.Alive) m.Wreck(c, me);
                if (Push(T("Remove all"))) foreach (var c in m.cars.ToArray()) m.Remove(c);
                End();
                foreach (var c in m.cars.ToArray())
                {
                    int crew = m.Crew(c);
                    Entry(c.make.id, $"{T(c.make.name)} · {T(!c.Alive ? "wreck" : crew < 0 ? "Empty" : crew == me.squad ? "Ours" : "Enemy")} · {Num.Long(c.at.x - me.x, c.at.z - me.z):0} {T("m")}", c.Alive, () => m.Wreck(c, me), () => m.Remove(c));
                }
            }
            else if (page == 3)
            {
                Note(T("Tap a class and go on as it, right where you are."));
                foreach (var c in game.rules.classes)
                    foreach (var k in new[] { c, c.other })
                    {
                        if (k == null || c.gone || !Push(T(c.name) + (c.other != null ? $": {T(k.skill.name)}" : ""), me.kind == k, "class" + c.num)) continue;
                        m.Become(me, k, 0);
                        game.Turned();
                        game.Pause(false);
                        return y;
                    }
                End();
            }
            else
            {
                Note(T(me.car != null ? "Get out of the vehicle first." : "Tap a weapon to hold it instead of your first one."));
                int row = Mathf.Max(3, Mathf.FloorToInt(wide / 150)), n = 0;
                float w = (wide - gap * (row - 1)) / row;
                foreach (var g in game.rules.guns)
                {
                    if (!game.rules.classes.Exists(c => c.second == g.num || Array.IndexOf(c.arms, g.num) >= 0) && g.num != game.rules.missile && g.num != game.rules.melee) continue;
                    if (Deploy.Arm(ui, new Rect(x + n % row * (w + gap), y, w, 88), g, me.hand?.w == g, me.car == null && me.alive)) { m.Hand(me, g); game.Pause(false); return y; }
                    if (++n % row == 0) y += 88 + gap;
                }
                if (n % row != 0) y += 88 + gap;
            }
            return y;
        }
    }
}
