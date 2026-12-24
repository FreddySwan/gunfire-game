using System;
using System.Collections.Generic;
using UnityEngine;
using static Gunfire.Flat;

namespace Gunfire
{
    /// The pause and the end of a match, with the measured frame rate.
    public class Menu
    {
        readonly Game game;
        readonly Flat flat;
        readonly List<(Rect box, Action run)> buttons = new();
        string title, sub;
        bool over;
        int moved;

        public Menu(Game g, Canvas canvas) { game = g; flat = new Flat(canvas, "Menu") { Visible = false }; }

        public void Open(string head, string more, bool end)
        {
            title = head;
            sub = more;
            over = end;
            flat.Visible = true;
            Draw();
        }

        public void Close() => flat.Visible = false;

        /// Takes a tap, and draws again when letters or the window have changed.
        public void Update(List<Vector2> taps, bool changed)
        {
            foreach (var t in taps)
                foreach (var b in buttons)
                    if (b.box.Contains(t))
                    {
                        game.sounds.Own("click");
                        b.run();
                        if (flat.Visible) Draw();
                        return;
                    }
            if (changed || moved != Moved) Draw();
        }

        void Button(float x, float y, float w, string text, Action run)
        {
            var box = new Rect(x, y, w, 58);
            flat.Box(box, new Color(0.16f, 0.18f, 0.13f, 0.95f));
            flat.Text(Rubik, box.center + new Vector2(0, 8), text, 22, Hud.Paper, Side.Middle, false);
            buttons.Add((box, run));
        }

        void Draw()
        {
            moved = Moved;
            buttons.Clear();
            var s = Size;
            float x = s.x / 2, y = s.y / 2 - (over ? 265 : 300);
            flat.Box(0, 0, s.x, s.y, new Color(0.05f, 0.06f, 0.04f, 0.72f));
            flat.Text(Russo, new(x, y + 46), title, 46, Hud.Paper, Side.Middle);
            flat.Text(Rubik, new(x, y + 82), sub, 20, Hud.Amber, Side.Middle);
            var m = game.meter;
            var q = m.Summary();
            string[] lines = !q.any ? new[] { "Частоту кадрів ще не виміряно" } : new[] {
                $"У середньому {q.average:0} кадрів/с, у найважчі миті {q.low:0}", $"40 і більше кадрів: {q.good * 100:0}% часу",
                $"{SystemInfo.graphicsDeviceName}, екран {Screen.width}×{Screen.height}, чіткість {m.Scale * 100:0}%",
                $"процесор на кадр: {(m.whole > 0 ? $"усього {m.whole:0.0} мс, " : "")}гра {m.mine:0.0} мс (з них матч {m.sim:0.0})" };
            y += 122;
            foreach (var l in lines) { flat.Text(Rubik, new(x, y), l, 20, Hud.Paper, Side.Middle); y += 28; }
            if (!over) { Button(x - 280, y, 560, "Продовжити", () => game.Pause(false)); y += 68; }
            Button(x - 280, y, 560, "Новий матч", game.Restart);
            Button(x - 280, y + 68, 560, m.chosen < 0 ? "Чіткість: сама підлаштовується" : $"Чіткість: {m.Scale * 100:0}%", () => m.Choose(m.chosen < Meter.Steps.Length - 1 ? m.chosen + 1 : -1));
            Button(x - 280, y + 136, 90, "−", () => game.sens = Mathf.Max(0.3f, game.sens - 0.1f));
            Button(x + 190, y + 136, 90, "+", () => game.sens = Mathf.Min(3, game.sens + 0.1f));
            flat.Text(Rubik, new(x, y + 173), $"Чутливість: {game.sens:0.0}", 20, Hud.Paper, Side.Middle);
            Button(x - 280, y + 204, 560, game.sounds.on ? "Звук: так" : "Звук: ні", () => game.sounds.on = !game.sounds.on);
            flat.Show();
        }
    }
}
