using System;
using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    public enum Key { None, Fire, Jump, Zoom, Slide, Reload, Skill, Nade, Menu, View, Board, Crouch, Fire2, Stick }

    /// Touch, mouse and keyboard. All of them end up in the same few numbers.
    public class Controls
    {
        /// How far the thumb pushes the stick for full speed, and how far the view turns, both in points of the screen.
        public const float Stick = 62;
        const float LookBy = 0.0058f;
        /// A weapon from 1 to 3, or this for the next one.
        public const int Next = 4;

        class Finger { public Vector2 at; public Key held; public bool looks; }

        /// Things of the HUD that can be touched besides the buttons.
        public enum Chip { Arm, Nade, Board, Mate }

        public Vector2 move, look;
        readonly bool[] down = new bool[15];
        /// `slot` and `toss` are asked for once and taken by the next step. `kind` is the grenade that is thrown next.
        public int slot, kind;
        public bool zoom, toss, touch, active, stickOn;
        /// Where the stick was put down and where the thumb is now.
        public Vector2 stick, knob;
        /// Middle, radius and strength of every button, in points.
        public readonly Dictionary<Key, (Vector2 at, float r, float fade)> buttons = new();
        /// Buttons that make no sense right now, such as aiming with a knife.
        public readonly HashSet<Key> hidden = new();
        /// Weapons, grenades and the score. The panels that draw them fill this in.
        public readonly List<(Rect box, Chip what, int n)> chips = new();
        /// Somebody else is watched while the player is out.
        public Action<int> watch = _ => { };
        public Action menu = () => { }, view = () => { };

        /// For menus: the finger or the mouse. A tap ends where it began, everything else is a drag.
        public Vector2 pointer, drag;
        public bool pressed, holding, tapped;
        public float wheel;
        /// No finger. Phones number them as they like, also below zero.
        const int Nobody = int.MinValue;
        int pointing = Nobody, stickId = Nobody, held;
        readonly List<int> lifted = new();
        bool caught;
        float way;

        readonly Dictionary<int, Finger> fingers = new();

        public Controls(bool asTouch)
        {
            Input.simulateMouseWithTouches = false;
#if UNITY_WEBGL && !UNITY_EDITOR
            // Otherwise the engine never says that the browser has let go of the mouse
            WebGLInput.stickyCursorLock = false;
            // Fields for typing belong to the page and need the keys too
            WebGLInput.captureAllKeyboardInput = false;
#endif
            touch = asTouch;
            Place();
        }

        public bool this[Key k] => down[(int)k];

        /// Puts the buttons where the player wants them on a screen of this size.
        public void Place()
        {
            Flat.Points();
            var s = Flat.Size;
            foreach (var k in Layout.Keys) buttons[k] = Layout.Of(k, s);
            float x = s.x - Mathf.Max(12, Flat.Aside);
            buttons[Key.Menu] = (new(x - 21, 29), 21, 1);
            buttons[Key.View] = (new(x - 70, 29), 21, 1);
            Flat.Units();
        }

        /// Where the stick waits for the thumb.
        public Vector2 Rest => buttons[Key.Stick].at;

        /// Slow and precise first, running near the edge.
        static float Pace(float m) => m < 0.12f ? 0 : m < 0.55f ? 0.2f + (m - 0.12f) / 0.43f * 0.3f : Mathf.Min(1, 0.5f + (m - 0.55f) / 0.35f * 0.5f);

        public void Clear()
        {
            Array.Clear(down, 0, down.Length);
            move = look = Vector2.zero;
            zoom = toss = stickOn = false;
            slot = 0;
            stickId = Nobody;
            fingers.Clear();
        }

        /// Lets the player fight, or gives the mouse back.
        public void Give(bool on)
        {
            if (active == on) return;
            active = on;
            Place();
            Clear();
            if (!touch || !on) Cursor.lockState = on ? CursorLockMode.Locked : CursorLockMode.None;
        }

        bool Press(Vector2 at, Finger f)
        {
            foreach (var (k, b) in buttons)
            {
                if (k == Key.Stick || hidden.Contains(k) || (at - b.at).magnitude >= b.r * 1.12f) continue;
                Press(k, f);
                return true;
            }
            foreach (var (box, what, n) in chips)
            {
                if (!box.Contains(at)) continue;
                if (what == Chip.Nade) kind = n;
                else if (what == Chip.Arm) slot = n + 1;
                else if (what == Chip.Board) down[(int)Key.Board] = !this[Key.Board];
                else watch(n);
                return true;
            }
            return false;
        }

        void Press(Key k, Finger f)
        {
            switch (k)
            {
                case Key.Menu: menu(); return;
                case Key.View: view(); return;
                case Key.Zoom: zoom = !zoom; return;
                case Key.Slide:
                    // One button for both: a slide while running, otherwise down and up again
                    if (!this[Key.Crouch] && move.magnitude > 0.7f) { down[(int)Key.Slide] = true; f.held = Key.Slide; }
                    else down[(int)Key.Crouch] = !this[Key.Crouch];
                    return;
                case Key.Jump: down[(int)Key.Crouch] = false; break;
            }
            f.held = k;
            f.looks = k == Key.Fire || k == Key.Nade;
            down[(int)(k == Key.Fire2 ? Key.Fire : k)] = true;
        }

        void Release(int id)
        {
            if (fingers.Remove(id, out var f) && f.held != Key.None)
            {
                if (f.held == Key.Nade) toss = true;
                down[(int)f.held] = false;
                // Either thumb can hold the trigger
                down[(int)Key.Fire] = false;
                foreach (var q in fingers.Values) if (q.held is Key.Fire or Key.Fire2) down[(int)Key.Fire] = true;
            }
            if (id != stickId) return;
            stickId = Nobody;
            stickOn = false;
            move = Vector2.zero;
        }

        void Push(Vector2 at)
        {
            var d = (at - stick) / (Stick * buttons[Key.Stick].r / 68);
            knob = Vector2.ClampMagnitude(d, 1);
            move = knob.normalized * Pace(d.magnitude);
            move.y = -move.y;
        }

        static Vector2 Units(Vector2 p) => new Vector2(p.x / Flat.Scale, (Screen.height - p.y) / Flat.Scale);

        void Point(Vector2 at, bool begins, bool on)
        {
            pressed = begins;
            if (begins) { way = 0; holding = true; pointer = at; }
            else if (on || holding) { drag = at - pointer; way += drag.magnitude; }
            if (holding && !on) { tapped = way < 12; holding = false; }
            pointer = at;
        }

        public void Update()
        {
            pressed = tapped = false;
            drag = Vector2.zero;
            wheel = Input.mouseScrollDelta.y;
            bool any = Input.touchCount > 0;
            for (int k = 0; k < Input.touchCount; k++)
            {
                var t = Input.GetTouch(k);
                var at = Units(t.position);
                bool begins = t.phase == TouchPhase.Began, ends = t.phase == TouchPhase.Ended || t.phase == TouchPhase.Canceled;
                touch = true;
                if (begins && pointing == Nobody) pointing = t.fingerId;
                if (t.fingerId == pointing)
                {
                    Point(at, begins, !ends);
                    if (ends) pointing = Nobody;
                }
                // The match is measured in points, the menus are not
                at = Flat.OnPage(t.position);
                if (!active) { if (ends) Release(t.fingerId); continue; }
                if (begins)
                {
                    var f = new Finger { at = at };
                    fingers[t.fingerId] = f;
                    if (Press(at, f)) continue;
                    if (stickId == Nobody && t.position.x < Screen.width * 0.42f)
                    {
                        stickId = t.fingerId;
                        stick = Prefs.still ? Rest : at;
                        stickOn = true;
                        Push(at);
                    }
                    else f.looks = true;
                }
                else if (ends) Release(t.fingerId);
                else if (fingers.TryGetValue(t.fingerId, out var f))
                {
                    if (t.fingerId == stickId) Push(at);
                    // Every finger is measured against where it was itself. A leap over a third of the screen is two fingers that were mixed up.
                    else if (f.looks && (at - f.at).magnitude < Flat.OnPage(Vector2.zero).y * 0.35f) look += (at - f.at) * LookBy;
                    f.at = at;
                }
            }
            if (any && fingers.Count > 0)
            {
                // A finger that left without a word lets go of what it held
                lifted.AddRange(fingers.Keys);
                for (int k = 0; k < Input.touchCount; k++) lifted.Remove(Input.GetTouch(k).fingerId);
                foreach (int id in lifted) Release(id);
                lifted.Clear();
            }
            if (any) return;
            // Nothing stays pressed when the end of a touch was never reported
            if (pointing != Nobody) { pointing = Nobody; holding = false; }
            if (fingers.Count > 0) Clear();
            Desk();
        }

        /// Mouse and keyboard.
        void Desk()
        {
            bool click = Input.GetMouseButtonDown(0), locked = Cursor.lockState == CursorLockMode.Locked;
            var mouse = Units(Input.mousePosition);
            if (!locked && (!touch || click || holding || (mouse - pointer).sqrMagnitude > 1 && Input.GetAxisRaw("Mouse X") != 0))
            {
                touch = false;
                Point(mouse, click, Input.GetMouseButton(0));
            }
            // Browsers keep the Escape key to themselves and only let go of the mouse
            bool lost = held > 0 && !locked;
            held = locked ? held + 1 : 0;
            if (Input.GetKeyDown(KeyCode.Escape) || (lost && active)) { menu(); return; }
            if (!active) return;
            if (!locked && click) { Cursor.lockState = CursorLockMode.Locked; caught = true; return; }
            if (touch && !Input.anyKeyDown) return;
            touch = false;
            if (locked)
            {
                // The way to where the pointer was caught is not a turn of the head
                if (held > 3) look += new Vector2(Input.GetAxisRaw("Mouse X"), -Input.GetAxisRaw("Mouse Y")) * 0.024f;
                // Neither is the click that caught it a shot
                caught &= Input.GetMouseButton(0);
                down[(int)Key.Fire] = Input.GetMouseButton(0) && !caught;
                zoom = Input.GetMouseButton(1);
                if (wheel != 0) slot = Next;
            }
            down[(int)Key.Jump] = Input.GetKey(KeyCode.Space);
            down[(int)Key.Reload] = Input.GetKey(KeyCode.R);
            down[(int)Key.Skill] = Input.GetKey(KeyCode.F);
            down[(int)Key.Slide] = down[(int)Key.Crouch] = Input.GetKey(KeyCode.C) || Input.GetKey(KeyCode.LeftControl);
            if (Input.GetKeyUp(KeyCode.G)) toss = true;
            down[(int)Key.Nade] = Input.GetKey(KeyCode.G);
            down[(int)Key.Board] = Input.GetKey(KeyCode.Tab);
            if (Input.GetKeyDown(KeyCode.V)) view();
            // For whoever is out: another team-mate
            if (Input.GetKeyDown(KeyCode.D) || Input.GetMouseButtonDown(0)) watch(1);
            if (Input.GetKeyDown(KeyCode.A) || Input.GetMouseButtonDown(1)) watch(-1);
            if (Input.GetKeyDown(KeyCode.X)) slot = Next;
            for (int k = 0; k < 3; k++) if (Input.GetKeyDown(KeyCode.Alpha1 + k)) slot = k + 1;
            for (int k = 0; k < 4; k++) if (Input.GetKeyDown(KeyCode.Alpha4 + k)) kind = k;
            float Axis(KeyCode a, KeyCode b, KeyCode c, KeyCode d) => (Input.GetKey(a) || Input.GetKey(b) ? 1 : 0) - (Input.GetKey(c) || Input.GetKey(d) ? 1 : 0);
            move = Vector2.ClampMagnitude(new Vector2(Axis(KeyCode.D, KeyCode.RightArrow, KeyCode.A, KeyCode.LeftArrow), Axis(KeyCode.W, KeyCode.UpArrow, KeyCode.S, KeyCode.DownArrow)), 1) * (Input.GetKey(KeyCode.LeftShift) ? 0.45f : 1);
        }
    }
}
