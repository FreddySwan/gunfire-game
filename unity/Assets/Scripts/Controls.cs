using System;
using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    public enum Key { None, Fire, Jump, Zoom, Slide, Reload, Swap, Skill, Frag, Menu, Crouch }

    /// Touch, mouse and keyboard. All of them end up in the same few numbers.
    public class Controls
    {
        public const float Stick = 62;
        const float LookBy = 0.0058f;

        class Finger { public Vector2 at; public Key held; public bool looks; }

        public Vector2 move, look;
        public readonly bool[] down = new bool[11];
        /// `swap` and `toss` are asked for once and taken by the next step.
        public bool zoom, swap, toss, touch, active = true, stickOn;
        /// Where the stick was put down and where the thumb is now.
        public Vector2 stick, knob;
        /// Middle and radius of every button, in the units of the screen.
        public readonly Dictionary<Key, (Vector2 at, float r)> buttons = new();
        public Action menu;
        /// Taps and clicks that no button took, for the menu and the places to come back to.
        public readonly List<Vector2> taps = new();
        readonly Dictionary<int, Finger> fingers = new();
        int stickId = -1, held;

        public Controls(bool asTouch)
        {
            Input.simulateMouseWithTouches = false;
#if UNITY_WEBGL && !UNITY_EDITOR
            // Otherwise the engine never says that the browser has let go of the mouse
            WebGLInput.stickyCursorLock = false;
#endif
            touch = asTouch;
            Place();
        }

        public bool this[Key k] => down[(int)k];

        public void Place()
        {
            var s = Flat.Size;
            buttons[Key.Fire] = (new(s.x - 218, s.y - 190), 68);
            buttons[Key.Jump] = (new(s.x - 74, s.y - 88), 46);
            buttons[Key.Zoom] = (new(s.x - 74, s.y - 204), 42);
            buttons[Key.Slide] = (new(s.x - 86, s.y - 314), 42);
            buttons[Key.Reload] = (new(s.x - 338, s.y - 88), 42);
            buttons[Key.Swap] = (new(s.x - 356, s.y - 200), 42);
            buttons[Key.Skill] = (new(s.x - 304, s.y - 304), 44);
            buttons[Key.Frag] = (new(s.x - 196, s.y - 330), 42);
            buttons[Key.Menu] = (new(s.x - 48, 44), 34);
        }

        /// Slow and precise first, running near the edge.
        static float Pace(float m) => m < 0.12f ? 0 : m < 0.55f ? 0.2f + (m - 0.12f) / 0.43f * 0.3f : Mathf.Min(1, 0.5f + (m - 0.55f) / 0.35f * 0.5f);

        public void Clear()
        {
            Array.Clear(down, 0, down.Length);
            move = look = Vector2.zero;
            zoom = toss = swap = stickOn = false;
            stickId = -1;
            fingers.Clear();
        }

        Key ButtonAt(Vector2 at)
        {
            foreach (var b in buttons) if ((at - b.Value.at).magnitude < b.Value.r * 1.12f) return b.Key;
            return Key.None;
        }

        void Press(Key k, Finger f)
        {
            switch (k)
            {
                case Key.Menu: menu?.Invoke(); return;
                case Key.Zoom: zoom = !zoom; return;
                case Key.Swap: swap = true; return;
                case Key.Slide:
                    // One button for both: a slide while running, otherwise down and up again
                    if (!this[Key.Crouch] && move.magnitude > 0.7f) { down[(int)Key.Slide] = true; f.held = Key.Slide; }
                    else down[(int)Key.Crouch] = !this[Key.Crouch];
                    return;
                case Key.Jump: down[(int)Key.Crouch] = false; break;
            }
            down[(int)k] = true;
            f.held = k;
            f.looks = k == Key.Fire || k == Key.Frag;
        }

        void Release(int id)
        {
            if (fingers.Remove(id, out var f) && f.held != Key.None)
            {
                if (f.held == Key.Frag) toss = true;
                down[(int)f.held] = false;
            }
            if (id != stickId) return;
            stickId = -1;
            stickOn = false;
            move = Vector2.zero;
        }

        static Vector2 Units(Vector2 p) => new Vector2(p.x / Flat.Scale, (Screen.height - p.y) / Flat.Scale);

        public void Update()
        {
            taps.Clear();
            for (int k = 0; k < Input.touchCount; k++)
            {
                var t = Input.GetTouch(k);
                var at = Units(t.position);
                touch = true;
                if (t.phase == TouchPhase.Began)
                {
                    taps.Add(at);
                    if (!active) continue;
                    var f = new Finger { at = at };
                    fingers[t.fingerId] = f;
                    var b = ButtonAt(at);
                    if (b != Key.None) Press(b, f);
                    else if (stickId < 0 && at.x < Flat.Size.x * 0.45f) { stickId = t.fingerId; stick = at; knob = Vector2.zero; stickOn = true; }
                    else f.looks = true;
                }
                else if (t.phase == TouchPhase.Ended || t.phase == TouchPhase.Canceled) Release(t.fingerId);
                else if (fingers.TryGetValue(t.fingerId, out var f))
                {
                    if (t.fingerId == stickId)
                    {
                        var d = (at - stick) / Stick;
                        knob = Vector2.ClampMagnitude(d, 1);
                        move = knob.normalized * Pace(d.magnitude);
                        move.y = -move.y;
                    }
                    else if (f.looks) look += (at - f.at) * LookBy;
                    f.at = at;
                }
            }
            if (Input.touchCount == 0) Desk();
        }

        /// Mouse and keyboard.
        void Desk()
        {
            bool click = Input.GetMouseButtonDown(0), locked = Cursor.lockState == CursorLockMode.Locked;
            if (click && !locked) taps.Add(Units(Input.mousePosition));
            // Browsers keep the Escape key to themselves and only let go of the mouse
            bool lost = held > 0 && !locked;
            held = locked ? held + 1 : 0;
            if (Input.GetKeyDown(KeyCode.Escape) || (lost && active)) { menu?.Invoke(); return; }
            if (!active) return;
            if (!locked && click) { touch = false; Cursor.lockState = CursorLockMode.Locked; return; }
            if (touch && !Input.anyKeyDown) return;
            touch = false;
            if (locked)
            {
                // The way to where the pointer was caught is not a turn of the head
                if (held > 3) look += new Vector2(Input.GetAxisRaw("Mouse X"), -Input.GetAxisRaw("Mouse Y")) * 0.024f;
                down[(int)Key.Fire] = Input.GetMouseButton(0);
                zoom = Input.GetMouseButton(1);
                if (Input.mouseScrollDelta.y != 0) swap = true;
            }
            down[(int)Key.Jump] = Input.GetKey(KeyCode.Space);
            down[(int)Key.Reload] = Input.GetKey(KeyCode.R);
            down[(int)Key.Skill] = Input.GetKey(KeyCode.F);
            down[(int)Key.Slide] = down[(int)Key.Crouch] = Input.GetKey(KeyCode.C);
            if (Input.GetKeyUp(KeyCode.G)) toss = true;
            down[(int)Key.Frag] = Input.GetKey(KeyCode.G);
            if (Input.GetKeyDown(KeyCode.X)) swap = true;
            float Axis(KeyCode a, KeyCode b, KeyCode c, KeyCode d) => (Input.GetKey(a) || Input.GetKey(b) ? 1 : 0) - (Input.GetKey(c) || Input.GetKey(d) ? 1 : 0);
            move = Vector2.ClampMagnitude(new Vector2(Axis(KeyCode.D, KeyCode.RightArrow, KeyCode.A, KeyCode.LeftArrow), Axis(KeyCode.W, KeyCode.UpArrow, KeyCode.S, KeyCode.DownArrow)), 1) * (Input.GetKey(KeyCode.LeftShift) ? 0.45f : 1);
        }
    }

    /// The camera behind the shoulder. Follows src/client/rig.ts of the browser game.
    public class Rig
    {
        public Vector3 place;
        public float back = 3.1f;
        float side = 0.72f, y, low;
        Vector2 at, to;
        bool known;

        public void Reset(float high) { known = false; y = high; back = 3.1f; side = 0.72f; }

        static float Free(Valley v, Vector3 o, Vector3 d, float far, float gap) => v.Raycast(o, d, far + gap) ? Mathf.Max(0, v.hitT - gap) : far;

        public void Third(Valley v, Vector3 p, float lower, float yaw, float pitch, bool zoomed, float dt)
        {
            low += (lower - low) * Num.Ease(12, dt);
            var now = new Vector2(p.x, p.z);
            if (!known || (now - at).magnitude >= 3) at = to = now;
            known = true;
            if (dt > 0) { var lag = (now - to) / (dt * 20); at = now - lag + (at - to + lag) * Mathf.Exp(-20 * dt); }
            to = now;
            y = Mathf.Clamp(y + (p.y - y) * Num.Ease(14, dt), p.y - 0.45f, p.y + 0.45f);
            var o = new Vector3(at.x, y + 1.72f - low, at.y);
            float s = Mathf.Sin(yaw), c = Mathf.Cos(yaw), wide = zoomed ? 0.62f : 0.72f;
            var right = new Vector3(c, 0, -s);
            float hardSide = Free(v, o, right, wide, 0.2f), beside = side;
            side += (Mathf.Min(wide, Free(v, o, right, wide, 0.45f)) - side) * Num.Ease(10, dt);
            side = Mathf.Max(Mathf.Min(side, hardSide), beside - 9 * dt);
            var from = o + right * side;
            float far = zoomed ? 1.9f : 3.1f;
            var d = new Vector3(s * Mathf.Cos(pitch), -Mathf.Sin(pitch), c * Mathf.Cos(pitch));
            float hard = Free(v, from, d, far, 0.15f), soft = hard;
            for (float q = -0.9f; q < 1; q += 1.8f)
            {
                // Fan out from the shoulder, so nearby corners count before they block
                float a = Mathf.Atan2(q, far), ca = Mathf.Cos(a), sa = Mathf.Sin(a);
                soft = Mathf.Min(soft, Mathf.Max(0.5f, Free(v, from, new Vector3(d.x * ca + d.z * sa, d.y, d.z * ca - d.x * sa), far, 0.25f)));
            }
            float was = back;
            back += (soft - back) * Num.Ease(soft < back ? 14 : 4, dt);
            back = Mathf.Max(Mathf.Min(back, hard), was - 14 * dt);
            place = from + d * back;
            place.y = Mathf.Max(0.25f, place.y);
        }
    }
}
