using System;
using System.Collections.Generic;
using UnityEngine;
using static Gunfire.Flat;

namespace Gunfire
{
    /// The pieces that all screens are made of. A screen is drawn anew for every picture, and a piece says at once whether it was touched.
    public class Ui
    {
        public static readonly Color Ink = new(0.078f, 0.094f, 0.066f, 0.72f), Deep = new(0.06f, 0.07f, 0.05f, 0.93f), Pane = new(0.16f, 0.18f, 0.13f, 0.95f), Night = new(0.05f, 0.06f, 0.04f, 0.86f),
            Paper = Num.Hex(0xf2ecd9), Amber = Num.Hex(0xe9a92c), Green = Num.Hex(0x8fd45a), Red = Num.Hex(0xff6a4d), Sky = Num.Hex(0x8fd0ff), Dark = Num.Hex(0x1b1e14);
        public static readonly Color[] Sides = { Num.Hex(0xd0682f), Num.Hex(0x4d8fc6) };

        public Flat on;
        readonly Controls input;
        readonly Dictionary<string, (float at, float full, float speed)> scrolls = new();
        Rect? view;
        string dragged, sliding, editing;
        float blink;
        /// Plays when a button is pressed.
        public Action click = () => { };

        public Ui(Flat to, Controls from) { on = to; input = from; }

        /// A tap inside of a rectangle that can be seen right now.
        public bool Tapped(Rect r) => input.tapped && r.Contains(input.pointer) && (view is not Rect v || v.Contains(input.pointer));
        bool Over(Rect r) => (input.holding || !input.touch) && r.Contains(input.pointer) && (view is not Rect v || v.Contains(input.pointer));

        public bool Button(Rect r, string text, bool main = false, bool enabled = true, int size = 22, Color? back = null, Color edge = default, Side side = Side.Middle, string icon = null)
        {
            var fill = back ?? (main ? Amber : Pane);
            var ink = main ? Dark : Paper;
            Press(r, ref fill, enabled);
            if (!enabled) ink.a = 0.4f;
            on.Plate(r, fill, 8, edge);
            float x = r.x + 12, wide = r.width - 24;
            if (icon != null) { on.Sign(icon, new(x + 14, r.center.y), 28, ink); x += 36; wide -= 36; }
            on.Tight(Rubik, new(side == Side.Middle ? x + wide / 2 : x, r.center.y + size * 0.35f), text, size, wide, ink, side);
            return Hit(r, enabled);
        }

        /// How a plate looks under the finger.
        public void Press(Rect r, ref Color fill, bool enabled = true)
        {
            if (!enabled) fill.a *= 0.45f;
            else if (Over(r)) fill = input.holding ? Color.Lerp(fill, Color.black.With(fill.a), 0.2f) : fill.Light(0.08f);
        }

        public bool Hit(Rect r, bool enabled = true)
        {
            if (!enabled || !Tapped(r)) return false;
            input.tapped = false;
            click();
            return true;
        }

        /// A small heading and what is chosen below it.
        public bool Field(Rect r, string title, string value, bool enabled = true)
        {
            var fill = Pane;
            Press(r, ref fill, enabled);
            on.Plate(r, fill);
            float a = enabled ? 1 : 0.5f;
            on.Text(Rubik, new(r.x + 16, r.y + 23), title, 14, Paper.With(0.65f * a), Side.Left, false);
            on.Tight(Rubik, new(r.x + 16, r.y + 48), value, 21, r.width - 50, Paper.With(a));
            on.Text(Rubik, new(r.xMax - 26, r.y + 42), "›", 28, Amber.With(a), Side.Left, false);
            return Hit(r, enabled);
        }

        /// Words that go on in the next line. Returns the height they take.
        public float Note(float x, float y, float wide, string text, int size = 16, Color? c = null, Side side = Side.Left) => Flow(x, y, wide, size, side, (text, c ?? Paper.With(0.75f)));

        readonly List<(string word, Color c, float w)> line = new();

        public float Flow(float x, float y, float wide, int size, Side side, params (string text, Color c)[] parts)
        {
            float high = size * 1.32f, now = 0, gap = Wide(Rubik, " ", size), top = y;
            line.Clear();
            void End()
            {
                float at = side == Side.Left ? x : x + (wide - now) / (side == Side.Middle ? 2 : 1);
                foreach (var q in line) { on.Text(Rubik, new(at, y + size), q.word, size, q.c, Side.Left, false); at += q.w + gap; }
                line.Clear();
                now = 0;
                y += high;
            }
            foreach (var (text, c) in parts)
            {
                var rows = text.Split('\n');
                for (int k = 0; k < rows.Length; k++)
                {
                    if (k > 0) End();
                    foreach (var word in rows[k].Split(' ', StringSplitOptions.RemoveEmptyEntries))
                    {
                        float w = Wide(Rubik, word, size);
                        if (line.Count > 0 && now + gap + w > wide) End();
                        now += (line.Count > 0 ? gap : 0) + w;
                        line.Add((word, c, w));
                    }
                }
            }
            if (line.Count > 0) End();
            return y - top;
        }

        /// Everything until EndScroll() moves with the finger. Returns where its upper edge lies now.
        public float Scroll(string key, Rect r)
        {
            scrolls.TryGetValue(key, out var s);
            if (input.pressed && r.Contains(input.pointer) && sliding == null) dragged = key;
            if (dragged == key && input.holding) { s.at -= input.drag.y; s.speed = Mathf.Lerp(s.speed, -input.drag.y / Mathf.Max(0.004f, Time.unscaledDeltaTime), 0.4f); }
            else { s.at += s.speed * Time.unscaledDeltaTime; s.speed *= Mathf.Exp(-4 * Time.unscaledDeltaTime); }
            if (!input.holding && dragged == key) dragged = null;
            if (r.Contains(input.pointer)) s.at -= input.wheel * 60;
            s.at = Mathf.Clamp(s.at, 0, Mathf.Max(0, s.full - r.height));
            scrolls[key] = s;
            on.clip = view = r;
            return r.y - s.at;
        }

        /// `end` is where the last thing inside ends.
        public void EndScroll(string key, float end)
        {
            var r = view.Value;
            on.clip = view = null;
            // A tap may have led to another page in the meantime
            if (!scrolls.TryGetValue(key, out var s)) return;
            s.full = end - (r.y - s.at);
            scrolls[key] = s;
            if (s.full <= r.height + 1) return;
            float part = r.height / s.full;
            on.Plate(new Rect(r.xMax + 5, r.y + s.at * part, 5, r.height * part), Paper.With(0.3f), 2.5f);
        }

        public void ToTop(string key) => scrolls.Remove(key);

        /// True while it is being moved.
        public bool Slider(string key, Rect r, ref float v, float low, float high, float step)
        {
            var bar = new Rect(r.x + 14, r.center.y - 3, r.width - 28, 6);
            if (input.pressed && r.Contains(input.pointer) && (view is not Rect w || w.Contains(input.pointer))) { sliding = key; dragged = null; }
            bool now = sliding == key;
            if (now) v = Mathf.Clamp(low + Mathf.Round((Mathf.Clamp01((input.pointer.x - bar.x) / bar.width) * (high - low)) / step) * step, low, high);
            if (now && !input.holding) { sliding = null; Prefs.Save(); }
            float k = (v - low) / (high - low);
            on.Plate(bar, Color.white.With(0.18f), 3);
            on.Plate(new Rect(bar.x, bar.y, bar.width * k, bar.height), Amber, 3);
            on.Circle(new(bar.x + bar.width * k, bar.center.y), 13, Paper, Color.black.With(0.4f));
            return now;
        }

        /// A place for words. Browsers and phones bring their own keyboard. True when the player has finished.
        public bool Edit(string key, Rect r, ref string text, string empty, int max, bool secret = false, int size = 20, bool big = false)
        {
            bool now = editing == key, done = false;
            if (!now && Tapped(r))
            {
                input.tapped = false;
                editing = key;
                now = true;
                Typing.Open(text, empty, max, secret);
            }
            else if (now && input.tapped && !r.Contains(input.pointer)) { Typing.Close(); }
            if (now)
            {
                done = !Typing.Read(ref text, max, out bool entered);
                if (done) { editing = null; done = entered; }
                if (big) text = text.ToUpperInvariant();
            }
            on.Plate(r, Pane, 8, now ? Amber : default);
            var show = secret ? new string('•', text.Length) : text;
            blink += Time.unscaledDeltaTime;
            if (now && blink % 1 < 0.5f) show += "|";
            on.Tight(big ? Russo : Rubik, new(r.x + 14, r.center.y + size * 0.35f), show == "" ? empty : show, size, r.width - 28, Paper.With(show == "" ? 0.45f : 1));
            return done;
        }

        /// A dark page with a heading and a way back. True when the player goes back.
        public bool Sheet(string title, out Rect inside)
        {
            float edge = 26 + Inset;
            bool back = Button(new Rect(edge, 18, 150, 48), "‹  " + Words.T("Back"));
            on.Tight(Russo, new(edge + 170, 53), title, 30, Size.x - edge * 2 - 400, Paper);
            inside = new Rect(edge, 80, Size.x - edge * 2, Size.y - 92);
            return back;
        }
    }

    /// The keyboard: that of the browser page, of the phone, or the real one.
    public static class Typing
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        [System.Runtime.InteropServices.DllImport("__Internal")] static extern void GunfireAsk(string text, string empty, int max, int secret);
        [System.Runtime.InteropServices.DllImport("__Internal")] static extern int GunfireState();
        [System.Runtime.InteropServices.DllImport("__Internal")] static extern string GunfireText();
        [System.Runtime.InteropServices.DllImport("__Internal")] static extern void GunfireStop();
        [System.Runtime.InteropServices.DllImport("__Internal")] static extern void GunfireCopy(string text);

        public static void Open(string text, string empty, int max, bool secret) => GunfireAsk(text, empty, max, secret ? 1 : 0);
        public static void Close() => GunfireStop();
        public static void Copy(string text) => GunfireCopy(text);

        /// False once the player has finished, `entered` when it was with the Enter key.
        public static bool Read(ref string text, int max, out bool entered)
        {
            int s = GunfireState();
            text = GunfireText();
            entered = s == 2;
            return s == 1;
        }
#else
        static TouchScreenKeyboard board;
        static bool closed;

        public static void Open(string text, string empty, int max, bool secret)
        {
            closed = false;
            board = TouchScreenKeyboard.isSupported ? TouchScreenKeyboard.Open(text, TouchScreenKeyboardType.Default, false, false, secret, false, empty, max) : null;
        }

        public static void Close() { closed = true; if (board != null) board.active = false; }
        public static void Copy(string text) => GUIUtility.systemCopyBuffer = text;

        public static bool Read(ref string text, int max, out bool entered)
        {
            entered = false;
            if (board != null)
            {
                if (board.status != TouchScreenKeyboard.Status.Canceled) text = board.text;
                entered = board.status == TouchScreenKeyboard.Status.Done;
                return board.status == TouchScreenKeyboard.Status.Visible && !closed;
            }
            foreach (char c in Input.inputString)
                if (c == '\b') text = text.Length > 0 ? text[..^1] : text;
                else if (c == '\n' || c == '\r') { entered = true; return false; }
                else if (text.Length < max && !char.IsControl(c)) text += c;
            return !closed;
        }
#endif
    }
}
