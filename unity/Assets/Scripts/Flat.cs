using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Gunfire
{
    /// Draws flat things in three calls: all shapes, then words in each of the two fonts. Everything is measured in units
    /// of a screen of 1280 by 800 that grows with the window, from the upper left corner.
    public class Flat
    {
        public enum Side { Left, Middle, Right }

        public static Vector2 Size;
        public static float Scale = 1;
        public static Font Rubik, Russo;
        static Texture2D sheet;
        static Material shapes;
        static readonly Material[] letters = new Material[2];
        /// The engine moved the letters around in its picture, so everything has to be drawn again.
        public static int Moved;
        const float W = 512, H = 256;

        class Layer
        {
            public readonly List<Vector3> at = new();
            public readonly List<Color32> color = new();
            public readonly List<Vector2> uv = new();
            public readonly List<int> ix = new();
            public readonly Mesh mesh = new();
            public CanvasRenderer on;
            public bool full;
        }

        struct Word { public int font, size; public Vector2 at; public string text; public Color color; public bool shade; }

        readonly Layer[] layers = { new(), new(), new() };
        readonly List<Word> words = new();
        readonly GameObject root;

        /// Loads fonts and draws the picture with shapes: a white square, a disc, two rings, and the map below them.
        public static void Prepare()
        {
            Rubik = Resources.Load<Font>("Baked/rubik");
            Russo = Resources.Load<Font>("Baked/russo");
            Font.textureRebuilt += _ => Moved++;
            var px = new Color32[(int)(W * H)];
            byte C(float v) => (byte)(Mathf.Clamp01(v) * 255);
            for (int y = 0; y < 128; y++)
                for (int x = 0; x < 128; x++)
                {
                    float r = Num.Long(x - 63.5f, y - 63.5f);
                    int o = y * (int)W + x;
                    // Clear around the edge, or it would show as a thin line beside every disc
                    px[o] = new Color32(255, 255, 255, Mathf.Abs(x - 63.5f) < 40 ? (byte)255 : (byte)0);
                    px[o + 128] = new Color32(255, 255, 255, C(62 - r));
                    px[o + 256] = new Color32(255, 255, 255, C(Mathf.Min(62 - r, r - 56)));
                    px[o + 384] = new Color32(255, 255, 255, C(Mathf.Min(62 - r, r - 50)));
                }
            sheet = new Texture2D((int)W, (int)H, TextureFormat.RGBA32, true) { wrapMode = TextureWrapMode.Clamp };
            sheet.SetPixels32(px);
            sheet.Apply();
            shapes = new Material(Resources.Load<Shader>("Shaders/Flat")) { mainTexture = sheet };
            for (int k = 0; k < 2; k++) { letters[k] = new Material(shapes.shader); letters[k].SetFloat("_Letters", 1); }
        }

        public static void SetMap(int w, int h, Color32[] px) { sheet.SetPixels32(0, 128, w, h, px); sheet.Apply(); }

        /// Follows the size of the window. True when it has changed.
        public static bool Fit()
        {
            float k = Mathf.Min(Screen.width / 1280f, Screen.height / 800f);
            var size = new Vector2(Screen.width / k, Screen.height / k);
            if (k == Scale && size == Size) return false;
            Scale = k;
            Size = size;
            return true;
        }

        public Flat(Canvas canvas, string name)
        {
            root = new GameObject(name, typeof(RectTransform));
            Corner(root, canvas.transform);
            for (int k = 0; k < 3; k++)
            {
                var o = new GameObject("Layer", typeof(RectTransform), typeof(CanvasRenderer));
                Corner(o, root.transform);
                layers[k].on = o.GetComponent<CanvasRenderer>();
                layers[k].mesh.MarkDynamic();
            }
        }

        static void Corner(GameObject o, Transform to)
        {
            var r = (RectTransform)o.transform;
            r.SetParent(to, false);
            r.anchorMin = r.anchorMax = r.pivot = r.sizeDelta = r.anchoredPosition = Vector2.zero;
        }

        public bool Visible
        {
            get => root.activeSelf;
            set
            {
                root.SetActive(value);
                // Unity goes on drawing the last picture of a hidden layer until it is taken away
                if (!value) foreach (var l in layers) l.on.Clear();
            }
        }

        void Four(Layer l, Vector2 a, Vector2 b, Vector2 c, Vector2 d, Vector2 ua, Vector2 ub, Vector2 uc, Vector2 ud, Color32 ca, Color32 cb)
        {
            int n = l.at.Count;
            foreach (var p in stackalloc[] { a, b, c, d }) l.at.Add(new Vector3(p.x * Scale, Screen.height - p.y * Scale));
            l.uv.Add(ua); l.uv.Add(ub); l.uv.Add(uc); l.uv.Add(ud);
            l.color.Add(ca); l.color.Add(cb); l.color.Add(cb); l.color.Add(ca);
            l.ix.Add(n); l.ix.Add(n + 1); l.ix.Add(n + 2); l.ix.Add(n); l.ix.Add(n + 2); l.ix.Add(n + 3);
        }

        static readonly Vector2 White = new(64 / W, 64 / H);

        /// Four corners in one colour, or running from one to another between the left and the right side.
        public void Quad(Vector2 a, Vector2 b, Vector2 c, Vector2 d, Color from, Color? to = null) => Four(layers[0], a, b, c, d, White, White, White, White, from, to ?? from);

        void Part(float x, float y, float w, float h, Rect of, Color c) =>
            Four(layers[0], new(x, y), new(x + w, y), new(x + w, y + h), new(x, y + h), new(of.x / W, of.y / H), new(of.xMax / W, of.y / H), new(of.xMax / W, of.yMax / H), new(of.x / W, of.yMax / H), c, c);

        public void Box(float x, float y, float w, float h, Color c) => Quad(new(x, y), new(x + w, y), new(x + w, y + h), new(x, y + h), c);
        public void Box(Rect r, Color c) => Box(r.x, r.y, r.width, r.height, c);
        public void Map(Rect on, Vector2 from, float cells) => Part(on.x, on.y, on.width, on.height, new Rect(from.x, 128 + from.y, cells, cells), Color.white);

        public void Circle(Vector2 at, float r, Color fill, Color edge, float wide = 2.5f)
        {
            float h = r * 64 / 62;
            if (fill.a > 0) Part(at.x - h, at.y - h, h * 2, h * 2, new Rect(128, 0, 128, 128), fill);
            if (edge.a > 0) Part(at.x - h, at.y - h, h * 2, h * 2, new Rect(wide / r > 0.13f ? 384 : 256, 0, 128, 128), edge);
        }

        public void Line(Vector2 a, Vector2 b, float wide, Color c)
        {
            var d = (b - a).normalized * (wide / 2);
            var n = new Vector2(-d.y, d.x);
            Quad(a + n, b + n, b - n, a - n, c);
        }

        public void Lines(Color c, float wide, params Vector2[] p) { for (int k = 1; k < p.Length; k++) Line(p[k - 1], p[k], wide, c); }

        public void Arc(Vector2 at, float r, float from, float to, int steps, Color c, float wide)
        {
            float h = wide / 2;
            for (int k = 0; k < steps; k++)
            {
                float a = Mathf.Lerp(from, to, k / (float)steps), b = Mathf.Lerp(from, to, (k + 1f) / steps);
                Vector2 p = new(Mathf.Cos(a), Mathf.Sin(a)), q = new(Mathf.Cos(b), Mathf.Sin(b));
                Quad(at + p * (r + h), at + q * (r + h), at + q * (r - h), at + p * (r - h), c);
            }
        }

        static int Px(int size) => Mathf.Max(1, Mathf.RoundToInt(size * Scale));

        public static float Wide(Font font, string text, int size)
        {
            font.RequestCharactersInTexture(text, Px(size));
            float x = 0;
            foreach (char c in text) if (font.GetCharacterInfo(c, out var i, Px(size))) x += i.advance;
            return x / Scale;
        }

        /// Words are measured now and drawn above all shapes. `at` is on the line that the letters stand on.
        public void Text(Font font, Vector2 at, string text, int size, Color c, Side side = Side.Left, bool shade = true)
        {
            if (string.IsNullOrEmpty(text) || c.a <= 0) return;
            float wide = Wide(font, text, size);
            if (side != Side.Left) at.x -= side == Side.Right ? wide : wide / 2;
            words.Add(new Word { font = font == Rubik ? 1 : 2, size = Px(size), at = at, text = text, color = c, shade = shade });
        }

        void Put(in Word w, Vector2 at, Color32 c)
        {
            var font = w.font == 1 ? Rubik : Russo;
            float x = Mathf.Round(at.x * Scale), y = Mathf.Round(at.y * Scale);
            foreach (char q in w.text)
            {
                if (!font.GetCharacterInfo(q, out var i, w.size)) continue;
                float x0 = (x + i.minX) / Scale, x1 = (x + i.maxX) / Scale, y0 = (y - i.maxY) / Scale, y1 = (y - i.minY) / Scale;
                Four(layers[w.font], new(x0, y0), new(x1, y0), new(x1, y1), new(x0, y1), i.uvTopLeft, i.uvTopRight, i.uvBottomRight, i.uvBottomLeft, c, c);
                x += i.advance;
            }
        }

        /// Hands everything to the engine and starts over.
        public void Show()
        {
            foreach (var w in words)
            {
                if (w.shade) Put(w, w.at + new Vector2(0, 2), new Color(0, 0, 0, 0.55f * w.color.a));
                Put(w, w.at, w.color);
            }
            words.Clear();
            for (int k = 0; k < 3; k++)
            {
                var l = layers[k];
                if (l.at.Count > 0 || l.full)
                {
                    l.full = l.at.Count > 0;
                    l.mesh.Clear();
                    l.mesh.SetVertices(l.at);
                    l.mesh.SetColors(l.color);
                    l.mesh.SetUVs(0, l.uv);
                    l.mesh.SetTriangles(l.ix, 0, true);
                    l.on.SetMesh(l.mesh);
                    l.on.materialCount = 1;
                    var m = k == 0 ? shapes : letters[k - 1];
                    if (k > 0) m.mainTexture = (k == 1 ? Rubik : Russo).material.mainTexture;
                    l.on.SetMaterial(m, k == 0 ? sheet : m.mainTexture);
                }
                l.at.Clear();
                l.color.Clear();
                l.uv.Clear();
                l.ix.Clear();
            }
        }
    }
}
