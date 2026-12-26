using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Gunfire
{
    /// Draws flat things in three calls: all shapes, then words in each of the two fonts. Pictures of their own lie below them.
    /// Menus are measured in units of a screen that is 540 to 800 units high, from the upper left corner. During a match everything is
    /// measured in the points of a browser page instead, so that it has the same size as in the browser game.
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
        const float W = 1024, H = 3072;
        const int Cell = 96, IconsAt = 128, GunsAt = 1024;
        /// Pictures of weapons on the sheet.
        public const int GunWide = 256, GunHigh = 128;
        /// Pictures of grenades, the sentry gun and faces, square and eight in a row, below the weapons.
        public const int Thumb = 128;
        /// Shapes that need more than a corner: a wide ring, and the shade along the edges of the screen.
        const int MoreAt = 2816;
        static readonly Dictionary<string, Rect> icons = new();
        static int guns, thumbsAt;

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

        struct Word { public int font, size; public float grow; public Vector2 at; public string text; public Color color; public bool shade; public Rect? clip; }

        readonly Layer[] layers = { new(), new(), new() };
        readonly List<(Layer layer, Material mat)> pictures = new();
        readonly Transform below;
        int used;
        /// Nothing is drawn outside of it.
        public Rect? clip;
        readonly List<Word> words = new();
        readonly GameObject root;

        /// Loads fonts and draws the picture with shapes: a white square, a disc, two rings, icons and weapons below.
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
            float Rim(float at) => Mathf.Max(0, 1 / (1 + Mathf.Exp((at - 0.2f) * 4.2f)) - 0.034f);
            for (int y = 0; y < 128; y++)
                for (int x = 0; x < 128; x++)
                {
                    float r = Num.Long(x - 63.5f, y - 63.5f), u = Rim(Mathf.Min(x, 127 - x) / 63f), v = Rim(Mathf.Min(y, 127 - y) / 63f);
                    int o = (MoreAt + y) * (int)W + x;
                    px[o] = new Color32(255, 255, 255, C(Mathf.Min(62 - r, r - 31)));
                    px[o + 128] = new Color32(255, 255, 255, C(1 - (1 - u) * (1 - v)));
                }
            var all = Resources.Load<Texture2D>("Baked/icons");
            var from = all.GetPixels32();
            var names = Pack.L(Pack.Read("Baked/iconnames"));
            for (int y = 0; y < all.height; y++) System.Array.Copy(from, (all.height - 1 - y) * all.width, px, (IconsAt + y) * (int)W, all.width);
            for (int n = 0; n < names.Count; n++)
            {
                var at = new Rect(n % 10 * Cell + 4, IconsAt + n / 10 * Cell + 4, 88, 88);
                icons[(string)names[n]] = at;
                // Where nothing is drawn it is white too, or edges would look dark once the picture is made smaller. Dark parts become holes
                for (int y = (int)at.y - 4; y < at.yMax + 4; y++) for (int x = (int)at.x - 4; x < at.xMax + 4; x++) { int o = y * (int)W + x; px[o] = new Color32(255, 255, 255, (byte)(px[o].a > 0 && px[o].r < 128 ? px[o].a * px[o].r / 255 : px[o].a)); }
            }
            Resources.UnloadAsset(all);
            sheet = new Texture2D((int)W, (int)H, TextureFormat.RGBA32, true) { wrapMode = TextureWrapMode.Clamp };
            sheet.SetPixels32(px);
            sheet.Apply();
            shapes = new Material(Resources.Load<Shader>("Shaders/Flat")) { mainTexture = sheet };
            for (int k = 0; k < 2; k++) { letters[k] = new Material(shapes.shader); letters[k].SetFloat("_Letters", 1); }
        }

        /// Adds pictures of the weapons, four in a row, from the first line down.
        public static void AddGuns(Color32[] px, int count)
        {
            guns = count;
            sheet.SetPixels32(0, GunsAt, (int)W, (count + 3) / 4 * GunHigh, px);
            sheet.Apply();
        }

        /// Adds the small square pictures. `count` lines of eight.
        public static void AddThumbs(Color32[] px, int count)
        {
            thumbsAt = GunsAt + (guns + 3) / 4 * GunHigh;
            sheet.SetPixels32(0, thumbsAt, (int)W, count * Thumb, px);
            sheet.Apply();
        }

        /// The same screen measured in the points of a browser page.
        static float dots = 1, unit = 1;
        static Vector2 page, large;
        /// What cut corners take on the left and right, and what the bar at the lower edge takes, in points.
        public static float Aside, Below;

        /// Everything until Units() is measured in points.
        public static void Points() { Scale = dots; Size = page; }
        public static void Units() { Scale = unit; Size = large; }
        /// Units of the menus that make up one point.
        public static float OnePoint => dots / unit;
        /// From the points of the engine, which count from below, to those of the page.
        public static Vector2 OnPage(Vector2 p) => new(p.x / dots, (Screen.height - p.y) / dots);

        /// Space that cut corners and cameras of a screen take on the left and right.
        public static float Inset;

        /// Follows the size of the window. Phones get fewer units, so that text and buttons stay large enough for thumbs. True when it has changed.
        public static bool Fit()
        {
            float high = 800, low = Mathf.Min(Screen.width, Screen.height);
            if (Application.platform == RuntimePlatform.WebGLPlayer) high = Mathf.Clamp(low / Mathf.Max(1, Screen.dpi / 96) * 0.64f + 320, 540, 800);
            else if (Application.isMobilePlatform) high = Mathf.Clamp(low / Mathf.Max(100, Screen.dpi) * 160 * 0.64f + 320, 540, 800);
            float k = Mathf.Min(Screen.width / (high * 1.6f), Screen.height / high);
            var size = new Vector2(Screen.width / k, Screen.height / k);
            var safe = Screen.safeArea;
            Inset = Application.isMobilePlatform && Screen.width > Screen.height ? Mathf.Max(safe.x, Screen.width - safe.xMax) / k : 0;
            float d = Application.platform == RuntimePlatform.WebGLPlayer ? Mathf.Max(1, Screen.dpi / 96) : Application.isMobilePlatform ? Mathf.Max(1, Screen.dpi / 160) : 1;
            Aside = Inset * k / d;
            Below = Application.isMobilePlatform ? safe.y / d : 0;
            if (k == unit && size == large && d == dots) return false;
            dots = d;
            page = new Vector2(Screen.width / d, Screen.height / d);
            unit = k;
            large = size;
            Units();
            return true;
        }

        public Flat(Canvas canvas, string name)
        {
            root = new GameObject(name, typeof(RectTransform));
            Corner(root, canvas.transform);
            below = new GameObject("Pictures", typeof(RectTransform)).transform;
            Corner(below.gameObject, root.transform);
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
                if (value) return;
                foreach (var l in layers) l.on.Clear();
                foreach (var p in pictures) p.layer.on.Clear();
            }
        }

        /// Above everything else.
        public void Up() => root.transform.SetAsLastSibling();

        public void Remove()
        {
            Visible = false;
            foreach (var l in layers) Object.Destroy(l.mesh);
            foreach (var p in pictures) { Object.Destroy(p.layer.mesh); Object.Destroy(p.mat); }
            Object.Destroy(root);
        }

        void Four(Layer l, Vector2 a, Vector2 b, Vector2 c, Vector2 d, Vector2 ua, Vector2 ub, Vector2 uc, Vector2 ud, Color32 ca, Color32 cb)
        {
            int n = l.at.Count;
            if (clip is Rect r)
            {
                if (Mathf.Min(a.y, c.y) >= r.yMax || Mathf.Max(a.y, c.y) <= r.y || Mathf.Min(a.x, c.x) >= r.xMax || Mathf.Max(a.x, c.x) <= r.x) return;
                if (a.y == b.y && a.x == d.x && b.x == c.x && c.x > a.x && c.y > a.y)
                {
                    float w = c.x - a.x, h = c.y - a.y, x0 = Mathf.Max(0, r.x - a.x) / w, x1 = Mathf.Min(1, (r.xMax - a.x) / w), y0 = Mathf.Max(0, r.y - a.y) / h, y1 = Mathf.Min(1, (r.yMax - a.y) / h);
                    if (x0 > 0 || y0 > 0 || x1 < 1 || y1 < 1)
                    {
                        Vector2 p = a, u = ua, ux = ub - ua, uy = ud - ua;
                        Vector2 On(float x, float y) => new(p.x + w * x, p.y + h * y);
                        Vector2 At(float x, float y) => u + ux * x + uy * y;
                        (a, b, c, d) = (On(x0, y0), On(x1, y0), On(x1, y1), On(x0, y1));
                        (ua, ub, uc, ud) = (At(x0, y0), At(x1, y0), At(x1, y1), At(x0, y1));
                    }
                }
            }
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
        /// A picture above the shapes drawn so far, and below all that follow.
        public void Above(Texture what, Rect on)
        {
            var under = Sheet(sheet);
            var now = layers[0];
            under.at.AddRange(now.at);
            under.uv.AddRange(now.uv);
            under.color.AddRange(now.color);
            under.ix.AddRange(now.ix);
            Clear(now);
            Picture(what, on, new Rect(0, 0, 1, 1), Color.white);
        }

        /// Colours that run from the upper to the lower edge.
        public void Fade(Rect r, Color top, Color low) => Quad(new(r.x, r.yMax), new(r.x, r.y), new(r.xMax, r.y), new(r.xMax, r.yMax), low, top);

        /// A frame inside of a small plate, as wide as half of its round corners.
        public void Frame(Rect r, Color c, float round = 4)
        {
            float w = round / 2;
            Corners(r, round, 0, c, MoreAt);
            Box(r.x + round, r.y, r.width - round * 2, w, c);
            Box(r.x + round, r.yMax - w, r.width - round * 2, w, c);
            Box(r.x, r.y + round, w, r.height - round * 2, c);
            Box(r.xMax - w, r.y + round, w, r.height - round * 2, c);
        }

        /// Shade that comes in from the edges of the screen, `deep` points far.
        public void Rim(float deep, Color c)
        {
            float x = Size.x, y = Size.y, d = Mathf.Min(deep, y / 2);
            Corners(new Rect(0, 0, x, y), d, 128, c, MoreAt);
            var side = new Rect(130, MoreAt + 62, 62, 4);
            void Edge(Vector2 a, Vector2 b, Vector2 e, Vector2 f)
            {
                Vector2 o = new(side.x / W, side.y / H), i = new(side.xMax / W, side.y / H);
                Four(layers[0], a, b, e, f, o, i, i, o, c, c);
            }
            Edge(new(0, d), new(d, d), new(d, y - d), new(0, y - d));
            Edge(new(x, d), new(x - d, d), new(x - d, y - d), new(x, y - d));
            Edge(new(d, 0), new(d, d), new(x - d, d), new(x - d, 0));
            Edge(new(d, y), new(d, y - d), new(x - d, y - d), new(x - d, y));
        }

        /// A small square picture by its number.
        public void Small(int n, Vector2 at, float size, Color c) => Part(at.x - size / 2, at.y - size / 2, size, size, new Rect(n % 8 * Thumb + 1, thumbsAt + n / 8 * Thumb + 1, Thumb - 2, Thumb - 2), c);

        /// A plate with round corners, and a line around it when `edge` has a colour.
        public void Plate(Rect r, Color fill, float round = 8, Color edge = default, float wide = 2)
        {
            round = Mathf.Min(round, Mathf.Min(r.width, r.height) / 2);
            if (fill.a > 0)
            {
                Corners(r, round, 128, fill);
                Box(r.x + round, r.y, r.width - round * 2, r.height, fill);
                Box(r.x, r.y + round, round, r.height - round * 2, fill);
                Box(r.xMax - round, r.y + round, round, r.height - round * 2, fill);
            }
            if (edge.a <= 0) return;
            Corners(r, round, 384, edge);
            wide = Mathf.Min(wide, round * 0.2f);
            Box(r.x + round, r.y, r.width - round * 2, wide, edge);
            Box(r.x + round, r.yMax - wide, r.width - round * 2, wide, edge);
            Box(r.x, r.y + round, wide, r.height - round * 2, edge);
            Box(r.xMax - wide, r.y + round, wide, r.height - round * 2, edge);
        }

        void Corners(Rect r, float q, float from, Color c, float down = 0)
        {
            Part(r.x, r.y, q, q, new Rect(from + 2, down + 2, 62, 62), c);
            Part(r.xMax - q, r.y, q, q, new Rect(from + 64, down + 2, 62, 62), c);
            Part(r.x, r.yMax - q, q, q, new Rect(from + 2, down + 64, 62, 62), c);
            Part(r.xMax - q, r.yMax - q, q, q, new Rect(from + 64, down + 64, 62, 62), c);
        }

        public void Sign(string id, Vector2 at, float size, Color c) { if (icons.TryGetValue(id, out var from)) Part(at.x - size / 2, at.y - size / 2, size, size, from, c); }

        /// A weapon, fitted into a rectangle.
        public void Gun(int n, Rect on, Color c)
        {
            if (n >= guns) return;
            float k = Mathf.Min(on.width / GunWide, on.height / GunHigh), w = GunWide * k, h = GunHigh * k;
            Part(on.center.x - w / 2, on.center.y - h / 2, w, h, new Rect(n % 4 * GunWide + 1, GunsAt + n / 4 * GunHigh + 1, GunWide - 2, GunHigh - 2), c);
        }

        /// The next layer below all shapes, for corners that show parts of `what`.
        Layer Sheet(Texture what)
        {
            if (used == pictures.Count)
            {
                var o = new GameObject("Picture", typeof(RectTransform), typeof(CanvasRenderer));
                Corner(o, below);
                var made = new Layer { on = o.GetComponent<CanvasRenderer>() };
                made.mesh.MarkDynamic();
                pictures.Add((made, new Material(shapes.shader)));
            }
            var (l, m) = pictures[used++];
            m.mainTexture = what;
            return l;
        }

        /// Another picture, below all shapes. `from` counts from 0 to 1, starting at the lower left corner of the picture.
        public void Picture(Texture what, Rect on, Rect from, Color c)
        {
            if (!what) return;
            var l = Sheet(what);
            Four(l, new(on.x, on.y), new(on.xMax, on.y), new(on.xMax, on.yMax), new(on.x, on.yMax), new(from.x, from.yMax), new(from.xMax, from.yMax), new(from.xMax, from.y), new(from.x, from.y), c, c);
        }

        /// How many times wider than high the logo is.
        public const float LogoForm = 860f / 192;
        static Texture2D logo;
        public void Logo(Rect on) => Picture(logo ? logo : logo = Resources.Load<Texture2D>("Baked/logo"), on, new Rect(0, 0, 1, 1), Color.white);

        /// The part of a picture that covers a rectangle of another form.
        public static Rect Cover(Texture what, Rect on, float middle = 0.5f)
        {
            float a = on.width / on.height, b = what.width / (float)what.height;
            return a > b ? new Rect(0, (1 - b / a) * (1 - middle), 1, b / a) : new Rect((1 - a / b) / 2, 0, a / b, 1);
        }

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

        static int Px(float size) => Mathf.Max(1, Mathf.RoundToInt(size * Scale));

        public static float Wide(Font font, string text, float size)
        {
            font.RequestCharactersInTexture(text, Px(size));
            float x = 0;
            foreach (char c in text) if (font.GetCharacterInfo(c, out var i, Px(size))) x += i.advance;
            return x / Scale;
        }

        /// Text that becomes smaller instead of leaving its place.
        public void Tight(Font font, Vector2 at, string text, float size, float wide, Color c, Side side = Side.Left, bool shade = false)
        {
            float w = Wide(font, text, size);
            Text(font, at, text, w <= wide ? size : Mathf.Max(9, Mathf.FloorToInt(size * wide / w)), c, side, shade);
        }

        /// Text with its middle at the height of `at`, as a page puts it into a line.
        public void Line(Font font, Vector2 at, string text, float size, Color c, Side side = Side.Left, bool shade = true, float grow = 1) =>
            Text(font, at + new Vector2(0, size * grow * (font == Russo ? 0.3235f : 0.3425f)), text, size, c, side, shade, grow);

        /// Words are measured now and drawn above all shapes. `at` is on the line that the letters stand on. `grow` makes them larger without drawing new letters.
        public void Text(Font font, Vector2 at, string text, float size, Color c, Side side = Side.Left, bool shade = true, float grow = 1)
        {
            if (string.IsNullOrEmpty(text) || c.a <= 0) return;
            float wide = Wide(font, text, size) * grow;
            if (side != Side.Left) at.x -= side == Side.Right ? wide : wide / 2;
            if (clip is Rect r && (at.y - size > r.yMax || at.y + size < r.y)) return;
            words.Add(new Word { clip = clip, font = font == Rubik ? 1 : 2, size = Px(size), grow = grow, at = at, text = text, color = c, shade = shade });
        }

        void Put(in Word w, Vector2 at, Color32 c)
        {
            var font = w.font == 1 ? Rubik : Russo;
            float x = Mathf.Round(at.x * Scale), y = Mathf.Round(at.y * Scale);
            foreach (char q in w.text)
            {
                if (!font.GetCharacterInfo(q, out var i, w.size)) continue;
                float x0 = (x + i.minX * w.grow) / Scale, x1 = (x + i.maxX * w.grow) / Scale, y0 = (y - i.maxY * w.grow) / Scale, y1 = (y - i.minY * w.grow) / Scale;
                Four(layers[w.font], new(x0, y0), new(x1, y0), new(x1, y1), new(x0, y1), i.uvTopLeft, i.uvTopRight, i.uvBottomRight, i.uvBottomLeft, c, c);
                x += i.advance * w.grow;
            }
        }

        /// Hands everything to the engine and starts over.
        public void Show()
        {
            foreach (var w in words)
            {
                clip = w.clip;
                if (w.shade && Scale != dots) Put(w, w.at + new Vector2(0, 2), new Color(0, 0, 0, 0.55f * w.color.a));
                // Two faint ones side by side look like the soft shadow of a page
                else if (w.shade) for (int k = -1; k < 2; k += 2) Put(w, w.at + new Vector2(0.7f * k, 1.2f), new Color(0, 0, 0, 0.36f * w.color.a));
                Put(w, w.at, w.color);
            }
            clip = null;
            words.Clear();
            for (int k = 0; k < 3; k++)
            {
                var m = k == 0 ? shapes : letters[k - 1];
                if (k > 0) m.mainTexture = (k == 1 ? Rubik : Russo).material.mainTexture;
                Hand(layers[k], m);
            }
            for (int k = 0; k < pictures.Count; k++) Hand(pictures[k].layer, pictures[k].mat);
            used = 0;
        }

        static void Hand(Layer l, Material m)
        {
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
                l.on.SetMaterial(m, m.mainTexture);
            }
            Clear(l);
        }

        static void Clear(Layer l)
        {
            l.at.Clear();
            l.color.Clear();
            l.uv.Clear();
            l.ix.Clear();
        }
    }
}
