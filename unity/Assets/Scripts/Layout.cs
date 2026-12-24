using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using UnityEngine;
using static Gunfire.Flat;
using static Gunfire.Ui;
using static Gunfire.Words;

namespace Gunfire
{
    /// Where the buttons for thumbs lie. Three layouts can be kept, and every button can be moved, made larger or fainter.
    /// The one it starts with puts everything where players of tactical shooters on phones expect it.
    public static class Layout
    {
        /// Distance of the middle from the side and from the lower edge on a phone 375 points high, then size and strength.
        public class Spot { public float x, y, size = 1, fade = 1; }

        static readonly Dictionary<Key, (bool left, float x, float y, float r)> Own = new()
        {
            [Key.Stick] = (true, 122, 140, 68), [Key.Fire2] = (true, 166, 237, 30),
            [Key.Fire] = (false, 112, 110, 42), [Key.Zoom] = (false, 46, 172, 30), [Key.Jump] = (false, 40, 101, 28), [Key.Slide] = (false, 40, 38, 28),
            [Key.Reload] = (false, 118, 194, 26), [Key.Nade] = (false, 206, 116, 26), [Key.Skill] = (false, 196, 44, 28),
        };
        public static IEnumerable<Key> Keys => Own.Keys;
        public const int Slots = 3;

        static readonly Dictionary<Key, Spot>[] slots = new Dictionary<Key, Spot>[Slots];
        static Dictionary<Key, Spot> Now => slots[Prefs.layout] ??= Read(PlayerPrefs.GetString("layout" + Prefs.layout, ""));
        static Spot At(Key k) => Now.TryGetValue(k, out var s) ? s : Now[k] = new Spot { x = Own[k].x, y = Own[k].y };

        static Dictionary<Key, Spot> Read(string text)
        {
            var all = new Dictionary<Key, Spot>();
            foreach (var row in text.Split(';', StringSplitOptions.RemoveEmptyEntries))
            {
                var q = row.Split(' ');
                if (q.Length != 5 || !Enum.TryParse(q[0], out Key k) || !Own.ContainsKey(k)) continue;
                float F(int n) => float.TryParse(q[n], NumberStyles.Float, CultureInfo.InvariantCulture, out float v) ? v : 1;
                all[k] = new Spot { x = F(1), y = F(2), size = Mathf.Clamp(F(3), 0.6f, 1.8f), fade = Mathf.Clamp(F(4), 0.1f, 1) };
            }
            return all;
        }

        static void Save()
        {
            string N(float v) => v.ToString("0.##", CultureInfo.InvariantCulture);
            PlayerPrefs.SetString("layout" + Prefs.layout, string.Join(";", Now.Select(q => $"{q.Key} {N(q.Value.x)} {N(q.Value.y)} {N(q.Value.size)} {N(q.Value.fade)}")));
            Prefs.Save();
        }

        /// Tablets get larger buttons, because they are held further away and their edges are further apart.
        static float Grow(Vector2 page) => Mathf.Clamp(page.y / 375, 0.85f, 1.35f);

        /// Middle, radius and strength of a button on a screen of this size in points.
        public static (Vector2 at, float r, float fade) Of(Key k, Vector2 page)
        {
            var o = Own[k];
            var s = At(k);
            float g = Grow(page), r = o.r * s.size * g, x = Aside + s.x * g;
            return (new(Mathf.Clamp(o.left ? x : page.x - x, r, page.x - r), Mathf.Clamp(page.y - Below - s.y * g, r, page.y - r)), r, s.fade);
        }

        // --- Moving them around ---

        public static bool Open { get; private set; }
        static Key held, picked = Key.Fire;
        static Vector2 grip;

        public static void Edit() { Open = true; held = Key.None; picked = Key.Fire; }

        /// The whole screen while buttons are moved. Menus are measured in larger units than the buttons.
        public static void Draw(Ui ui, Controls input)
        {
            var on = ui.on;
            float k = OnePoint;
            var page = Size / k;
            on.Box(0, 0, Size.x, Size.y, new Color(0.09f, 0.1f, 0.075f));
            for (float x = 0; x < Size.x; x += 40 * k) on.Box(x, 0, 1, Size.y, Color.white.With(0.05f));
            for (float y = 0; y < Size.y; y += 40 * k) on.Box(0, y, Size.x, 1, Color.white.With(0.05f));
            foreach (var key in Own.Keys)
            {
                var (at, r, fade) = Of(key, page);
                Hud.Thumb(on, key, at * k, r * k, fade, false, null, 0);
                if (key == picked) on.Circle(at * k, r * k + 6, default, Amber, 3);
            }

            // What stands in the middle leaves the corners to the buttons
            float wide = Mathf.Min(460, Size.x * 0.4f), left = (Size.x - wide) / 2, top = 14;
            var panel = new Rect(left - 12, top - 8, wide + 24, 262);
            on.Plate(panel, Deep, 8);
            on.Text(Rubik, new(Size.x / 2, top + 20), T("Drag a button to move it"), 16, Paper, Side.Middle, false);
            float each = (wide - 16) / 3;
            for (int n = 0; n < Slots; n++) if (ui.Button(new Rect(left + n * (each + 8), top + 32, each, 44), T("Layout {n}", ("n", n + 1)), n == Prefs.layout, size: 17)) { Prefs.layout = n; Prefs.Save(); }
            var s = At(picked);
            bool turned = false;
            void Slide(string name, float y, ref float v, float low, float high)
            {
                on.Tight(Rubik, new(left + 4, y + 28), T(name), 17, wide * 0.32f, Paper);
                turned |= ui.Slider(name, new Rect(left + wide * 0.34f, y, wide * 0.5f, 40), ref v, low, high, 0.05f);
                on.Text(Rubik, new(left + wide, y + 28), $"{v * 100:0}%", 16, Amber, Side.Right, false);
            }
            Slide("Size", top + 84, ref s.size, 0.6f, 1.8f);
            Slide("Opacity", top + 128, ref s.fade, 0.1f, 1);
            if (turned) Save();
            if (ui.Button(new Rect(left, top + 180, wide * 0.6f - 8, 54), T("Reset the layout"), size: 17)) { Now.Clear(); Save(); }
            if (ui.Button(new Rect(left + wide * 0.6f, top + 180, wide * 0.4f, 54), T("Done"), true, size: 19)) { Save(); Open = false; return; }

            var p = input.pointer / k;
            if (input.pressed && !panel.Contains(input.pointer))
            {
                float best = 14;
                foreach (var key in Own.Keys)
                {
                    var (at, r, _) = Of(key, page);
                    float far = (at - p).magnitude - r;
                    if (far < best) { best = far; held = picked = key; grip = at - p; }
                }
            }
            if (held == Key.None) return;
            if (input.holding)
            {
                float g = Grow(page);
                var to = p + grip;
                var o = At(held);
                o.x = ((Own[held].left ? to.x : page.x - to.x) - Aside) / g;
                o.y = (page.y - Below - to.y) / g;
            }
            else { held = Key.None; Save(); }
        }
    }
}
