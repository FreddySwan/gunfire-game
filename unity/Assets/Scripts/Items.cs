using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// Colours and pattern of a skin.
    public class Paint
    {
        public string pattern;
        public Color[] colors;
        public float size = 1;
    }

    /// Something that can be won, bought and worn.
    public class Item
    {
        public int num;
        public string id, kind, name, shape;
        public int rank, box, gun, model;
        /// Only for those who play a class a lot. It cannot be bought or sold.
        public bool earn;
        public Paint paint;

        public static List<Item> Read(object list)
        {
            var all = new List<Item>();
            foreach (var o in Pack.L(list))
            {
                var d = Pack.D(o);
                int I(string k, int or) => d.TryGetValue(k, out var v) && v != null ? Pack.I(v) : or;
                var q = new Item { num = all.Count, id = (string)d["id"], kind = (string)d["kind"], name = (string)d["name"], rank = I("rank", 0), box = I("case", 0), gun = I("gun", -1), model = I("model", 0), earn = d.TryGetValue("earn", out var e) && e != null && e is not false };
                if (d.TryGetValue("shape", out var s)) q.shape = s as string;
                if (d.TryGetValue("paint", out var p) && p != null)
                {
                    var c = Pack.D(p);
                    q.paint = new Paint { pattern = (string)c["p"], colors = Pack.L(c["c"]).ConvertAll(Hex).ToArray(), size = c.TryGetValue("size", out var z) && z != null ? Pack.F(z) : 1 };
                }
                all.Add(q);
            }
            return all;
        }

        public static Color Hex(object text) => ColorUtility.TryParseHtmlString((string)text, out var c) ? c : Color.white;
    }
}
