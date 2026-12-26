using System.Collections.Generic;
using UnityEngine;
using static Gunfire.Flat;
using static Gunfire.Ui;
using static Gunfire.Words;

namespace Gunfire
{
    /// What every button and key does. The same page is in the main menu and in the pause.
    public static class Manual
    {
        /// Whether the page is about the screen or about the keyboard. Nothing until somebody chooses.
        static bool? chosen;

        /// How the skills are used that need more than one press.
        static readonly Dictionary<string, (string touch, string keys)> Ways = new()
        {
            ["jet"] = ("Hold the button to rise and let go to hover. The slide button takes you down", "Hold F to rise and let go to hover. C takes you down"),
            ["drone"] = ("Press to launch it. The stick flies, the buttons with arrows go up and down, the bomb button drops a bomb. Press again to come back", "F launches it. W A S D fly, Space goes up, C down, the left mouse button drops a bomb. F again brings you back"),
            ["rover"] = ("Press to send it out. The stick drives, the fire button shoots. Press again to come back", "F sends it out. W A S D drive, the mouse aims and shoots, R loads. F again brings you back"),
            ["command"] = ("Press to open the tablet, choose bombs or supplies, tap a place and send the plane", "F opens the tablet. Choose bombs or supplies, click a place and send the plane"),
            ["strike"] = ("Stop the truck, press to open the map, tap an enemy that your team has found and fire", "Stop the truck, open the map with F, click an enemy that your team has found and fire"),
        };

        /// Draws the page and returns where it ends. `mine` is the class of whoever is in a match.
        public static float Draw(Ui ui, Rules rules, bool touched, Kind mine, float x, float y, float wide)
        {
            var on = ui.on;
            bool touch = chosen ?? touched;
            float half = (wide - 10) / 2;
            if (ui.Button(new Rect(x, y, half, 44), T("Phone and tablet"), touch, true, 18)) chosen = true;
            if (ui.Button(new Rect(x + half + 10, y, half, 44), T("Keyboard and mouse"), !touch, true, 18)) chosen = false;
            y += 54;

            // Two columns where there is room for them. A row is as high as the longer text
            bool two = wide >= 620;
            float each = two ? (wide - 20) / 2 : wide, sign = touch ? 56 : 92, row = 0;
            int col = 0;
            void End() { if (col > 0) y += row; col = 0; row = 0; }
            void Head(string name) { End(); on.Tight(Russo, new(x, y + 25), name, 20, wide, Amber); y += 36; }
            float Text(string name, string text)
            {
                float left = x + col * (each + 20) + sign;
                on.Tight(Rubik, new(left, y + 16), name, 17, each - sign, Paper);
                float tall = Mathf.Max(56, 22 + ui.Note(left, y + 22, each - sign, text + ".", 15) + 10);
                row = Mathf.Max(row, tall);
                return tall;
            }
            void Next() { if (++col >= (two ? 2 : 1)) End(); }
            void Cap(string keys)
            {
                var r = new Rect(x + col * (each + 20), y + 5, sign - 12, 32);
                on.Plate(r, new Color(0.93f, 0.9f, 0.8f, 0.95f), 6, Amber, 1.5f);
                on.Tight(Rubik, new(r.center.x, r.y + 22), T(keys), 16, r.width - 10, Dark, Side.Middle);
            }
            Vector2 Spot() => new(x + col * (each + 20) + 23, y + 25);
            void Disc(string icon)
            {
                var at = Spot();
                on.Circle(at, 21, Num.Hex(0x20251b, 0.9f), Paper.With(0.35f), 1.5f);
                if (icon == "stick") on.Circle(at + new Vector2(5, -5), 9, Amber, default); else on.Sign(icon, at, 26, Amber);
            }
            // A button of the screen as it looks there, or a key
            void Line(Key key, string keys, string name, string press, string type)
            {
                if (touch && press == null || !touch && type == null) return;
                if (touch) Hud.Thumb(on, key, Spot(), 21, 1, false, null, 0, 0); else Cap(keys);
                Text(T(name), T(touch ? press : type));
                Next();
            }
            void Other(string icon, string keys, string name, string press, string type)
            {
                if (touch && press == null || !touch && type == null) return;
                if (touch) Disc(icon); else Cap(keys);
                Text(T(name), T(touch ? press : type));
                Next();
            }
            void Trick(Kind c, Skill s, bool named)
            {
                if (touch) Disc(s.id); else Cap("F");
                string how = Ways.TryGetValue(s.id, out var w) ? T(touch ? w.touch : w.keys) : T(touch ? "One press" : "Press F once");
                Text(named ? $"{T(c.name)}: {T(s.name)}" : T(s.name), s.id == "jet" ? how : $"{T(s.blurb)}. {how}");
                Next();
            }

            if (mine != null)
            {
                Head($"{T("Your class")}: {T(mine.name)}");
                Trick(mine, mine.skill, false);
                if (mine.ninja)
                {
                    Line(Key.Night, "N", "Night vision", "On and off. It sees far through any smoke, but only a few steps outside of it", "On and off. It sees far through any smoke, but only a few steps outside of it");
                    Line(Key.Jump, "Space", "Kick off a wall", "Jump again beside a wall, up to three times", "Jump again beside a wall, up to three times");
                }
            }

            Head(T("Movement"));
            Other("stick", "W A S D", "Walk and run", "Put the left thumb anywhere on the left half and push. A little is a slow walk, all the way is a run", "The arrows work too. Hold the left Shift to walk slowly");
            Other("view", "Mouse", "Look around", "Slide the right thumb over the right half. The fire and grenade buttons also turn the view while you hold them", "Move the mouse. If the pointer is free, click the picture once");
            Line(Key.Jump, "Space", "Jump", "Close to a window or a low wall it climbs over", "Close to a window or a low wall it climbs over");
            Line(Key.Slide, "C / Ctrl", "Crouch and slide", "While you run it slides. While you stand it crouches, and another press gets you up. Weapons are steadier when you crouch", "While you run it slides. Hold it to stay crouched. Weapons are steadier when you crouch");
            Other("view", "V", "View", "The button beside the menu button changes between the eyes and the shoulder", "Changes between the eyes and the shoulder");

            Head(T("Fight"));
            Line(Key.Fire, "LMB", "Fire", "Hold it to keep firing, and move the thumb to aim. The weapon can also fire by itself, you can turn that off in the settings", "The left mouse button. Hold it to keep firing");
            Line(Key.Zoom, "RMB", "Aim", "Press to look through the sight, press again to stop", "Hold the right mouse button to look through the sight");
            Line(Key.Reload, "R", "Reload", "Fills the magazine. An empty one is filled by itself", "Fills the magazine. An empty one is filled by itself");
            Line(Key.Swap, "1 2 3", "Change weapon", "Tap for the next weapon. Hold it and slide to the one you want", "X or the wheel takes the next weapon");
            Line(Key.Nade, "G", "Grenade", "Hold and move the thumb to aim, let go to throw. Hold it without moving to choose another kind", "Hold it to aim, let go to throw");
            Other("nade1", "4 5 6 7", "Kind of grenade", null, "Chooses the grenade that G throws");
            Other("dash", "F", "Skill", "Every class has its own, they are all below. The ring around the button shows when it is ready", "Every class has its own, they are all below. The ring around the sign shows when it is ready");
            Other("list", "Tab", "Score", "Tap the score at the top. Another tap closes it", "Hold it to see the table");

            Head(T("The button that appears beside things"));
            Other("enter", "E", "Get in", "Beside a vehicle. The same button gets you out", "Beside a vehicle. E again gets you out");
            Other("sticky", "E", "Sticky bomb", "Only classes with explosives. Close to an enemy vehicle or a wall that can break. Run away, it goes off after 3 seconds", "Only classes with explosives. Close to an enemy vehicle or a wall that can break. Run away, it goes off after 3 seconds");
            Other("missile", "E", "Harpoon", "Take it from a rack on the map, aim at a vehicle until it locks on, then fire", "Take it from a rack on the map, aim at a vehicle until it locks on, then fire");
            Other("bomb", "E", "Bomb", "In the bomb mode, hold it at the point to plant the bomb or to take it apart", "In the bomb mode, hold it at the point to plant the bomb or to take it apart");

            Head(T("Vehicles"));
            Other("stick", "W A S D", "Drive", "The stick drives and steers. Pull it back to go backwards", "W and S drive forwards and backwards, A and D steer");
            Other("brake", "Space", "Brake", "The jump button turns into the brake", "Hold it to stop");
            Other("seat", "X", "Change places", "Takes the next free seat, for example at the gun", "Takes the next free seat, for example at the gun");
            Other("gunner", "LMB", "Gun of a vehicle", "Whoever sits at a gun turns it with the right thumb, and has the fire and aim buttons", "Whoever sits at a gun aims with the mouse and fires with the left button");
            Other("heli", "Space C", "Helicopter", "The stick flies, the buttons with arrows go up and down, the one with a weapon changes between the gun and rockets", "W A S D fly, Space goes up, C down, X changes between the gun and rockets");
            Other("battery", "LMB", "Artillery", "Stop, open the strike map with the fire button and tap an enemy that your team has found", "Stop, open the strike map with the left button or F and click an enemy that your team has found");

            Head(T("Skills of all classes"));
            foreach (var c in rules.classes)
            {
                if (c.gone) continue;
                Trick(c, c.skill, true);
                if (c.other != null) Trick(c, c.other.skill, true);
            }

            Head(T("Other modes"));
            Other("cloak", "F", "Hide and seek: hider", "The skill button turns you into the thing under the crosshair, or into any other one", "Turns you into the thing under the crosshair, or into any other one");
            Other("scan", "F", "Hide and seek: seeker", "The skill button makes the hidden ones ring. Wrong shots cost health", "Makes the hidden ones ring. Wrong shots cost health");
            Other("head", "A / D", "While you are out", "Tap the arrows beside the name to watch another team-mate", "Watch another team-mate. The mouse buttons work too");
            Other("scan", "T", "Test mode", "Start it in the settings. The button at the top then opens the page where you add bots and vehicles", "Start it in the settings. T then opens the page where you add bots and vehicles");
            Other("list", "Esc", "Menu", "The button at the top right opens this menu", "Opens this menu. The match with friends goes on meanwhile");
            End();
            return y;
        }
    }
}
