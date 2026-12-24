using System;
using UnityEngine;
using static Gunfire.Flat;
using static Gunfire.Ui;
using static Gunfire.Words;

namespace Gunfire
{
    /// Everything the player can turn. The same list is in the main menu and in the pause.
    public static class Settings
    {
        /// Draws the list and returns where it ends.
        public static float Draw(Ui ui, Meter meter, float x, float y, float wide)
        {
            const float tall = 48, gap = 8;
            float half = Mathf.Min(420, wide * 0.55f);
            var on = ui.on;
            Rect Line(string name)
            {
                on.Tight(Rubik, new(x + 4, y + 31), T(name), 19, wide - half - 12, Paper);
                var r = new Rect(x + wide - half, y, half, tall);
                y += tall + gap;
                return r;
            }
            void Slide(string name, ref float v, float low, float high, float step)
            {
                var r = Line(name);
                ui.Slider(name, new Rect(r.x, r.y, r.width - 70, r.height), ref v, low, high, step);
                on.Text(Rubik, new(r.xMax, r.y + 31), high > 1 ? v.ToString("0.0", System.Globalization.CultureInfo.InvariantCulture) : $"{v * 100:0}%", 18, Amber, Side.Right, false);
            }
            // One button that goes through the possibilities
            bool Choice(string name, string now)
            {
                if (!ui.Button(Line(name), T(now), size: 18)) return false;
                return true;
            }
            Slide("Music", ref Prefs.music, 0, 1, 0.05f);
            Slide("Effects", ref Prefs.effects, 0, 1, 0.05f);
            Slide("Look speed", ref Prefs.sens, 0.3f, 2.5f, 0.1f);
            bool some = false;
            if (Choice("Sharpness", Prefs.sharp < 0 ? "adapts by itself" : $"{Meter.Steps[Prefs.sharp] * 100:0}%")) { some = true; Prefs.sharp = Prefs.sharp + 1 < Meter.Steps.Length ? Prefs.sharp + 1 : -1; meter.Choose(Prefs.sharp); }
            if (Choice("View", Prefs.first ? "Through the eyes" : "From the shoulder")) { some = true; Prefs.first = !Prefs.first; }
            if (Choice("Fire by itself on touch", Prefs.auto ? "Yes" : "No")) { some = true; Prefs.auto = !Prefs.auto; }
            if (Choice("Frames a second", Prefs.rate ? "Yes" : "No")) { some = true; Prefs.rate = !Prefs.rate; }
            if (Choice("Language", Prefs.lang == "uk" ? "Українська" : "English")) { some = true; Prefs.lang = Prefs.lang == "uk" ? "en" : "uk"; }
            if (some) Prefs.Save();
            return y;
        }
    }

    /// The pause and the end of a match: how it went, the settings and the measured frame rate.
    public class Menu
    {
        readonly Game game;
        readonly Ui ui;
        public bool open;
        string title, sub;
        bool over;
        Meter.Result result;

        public Menu(Game g, Ui u) { game = g; ui = u; }

        public void Open(string head, string line, bool end)
        {
            title = head;
            sub = line;
            over = end;
            open = true;
            result = game.meter.Summary();
            ui.ToTop("menu");
        }

        public void Draw()
        {
            if (!open) return;
            var on = ui.on;
            float edge = Mathf.Max(24 + Inset, (Size.x - 900) / 2), wide = Size.x - edge * 2;
            on.Box(0, 0, Size.x, Size.y, Night);
            float y = ui.Scroll("menu", new Rect(edge, 12, wide, Size.y - 24));
            on.Tight(Russo, new(Size.x / 2, y + 42), title, 38, wide, Paper, Side.Middle);
            on.Tight(Rubik, new(Size.x / 2, y + 72), sub, 19, wide, Amber, Side.Middle);
            y += 88;
            var net = game.net;
            int count = over && net == null ? 2 : over || net != null ? 2 : 3, k = 0;
            bool Next(string text, bool main, bool enabled = true)
            {
                float each = (wide - 12 * (count - 1)) / count;
                return ui.Button(new Rect(edge + k++ * (each + 12), y, each, 58), T(text), main, enabled);
            }
            if (Next(net != null ? "Leave game" : "Main menu", false)) { game.Quit(); return; }
            if (net == null) { if (Next("New match", over)) { game.Restart(); return; } }
            else if (over && Next(net.Hosting ? "Play again" : "Waiting for the host", true, net.Hosting)) net.Say("again");
            if (!over && Next("Resume", true)) { game.Pause(false); return; }
            y += 72;
            if (over)
            {
                y = Vault.Reward(ui, game.prize, game.bag, game.rules, edge, y, wide) + 12;
                y = Board(edge, y, wide);
            }
            else y = Settings.Draw(ui, game.meter, edge, y, wide);
            if (result.any)
            {
                var m = game.meter;
                y += 6 + ui.Note(edge, y + 6, wide, $"{T("On average {a} frames a second, {b} in the hardest moments", ("a", Mathf.RoundToInt(result.average)), ("b", Mathf.RoundToInt(result.low)))}. {T("40 and more: {n}% of the time", ("n", Mathf.RoundToInt(result.good * 100)))}\n{SystemInfo.graphicsDeviceName}, {Screen.width}×{Screen.height}, {m.Scale * 100:0}%, CPU {(m.whole > 0 ? m.whole : m.mine):0.0} ms", 14, null, Side.Middle);
            }
            ui.EndScroll("menu", y + 8);
        }

        /// Both teams with knockouts and points.
        float Board(float x, float y, float wide)
        {
            var on = ui.on;
            float half = (wide - 16) / 2;
            for (int side = 0; side < 2; side++)
            {
                float left = x + side * (half + 16), at = y + 34;
                on.Plate(new Rect(left, y, half, 46 + Match.Squad * 29), Ink);
                on.Tight(Russo, new(left + 14, y + 30), $"{T(side == 0 ? "Raiders" : "Wardens")}  {game.fight.score[side]}", 19, half - 190, Sides[side].Light(0.3f));
                for (int k = 0; k < 3; k++) on.Sign(k == 0 ? "fire" : k == 1 ? "badge_skull" : "badge_gem", new(left + half - 30 - (2 - k) * 54, y + 23), 20, Paper);
                foreach (var f in Hud.Table(game.fight, side))
                {
                    var ink = f == game.me ? Amber : Paper;
                    on.Sign("class" + f.kind.num, new(left + 24, at + 20), 20, Paper);
                    on.Tight(Rubik, new(left + 42, at + 26), f.name, 17, half - 220, ink);
                    for (int k = 0; k < 3; k++) on.Text(Rubik, new(left + half - 30 - (2 - k) * 54, at + 26), (k == 0 ? f.kills : k == 1 ? f.deaths : f.points).ToString(), 17, ink, Side.Middle, false);
                    at += 29;
                }
            }
            return y + 46 + Match.Squad * 29;
        }
    }
}
