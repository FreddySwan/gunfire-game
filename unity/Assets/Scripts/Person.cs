using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// Who somebody is besides their figure: a badge and a level. Bots get both from their name, so the same bot is always the same. Follows src/sim/people.ts of the browser game.
    public struct Person
    {
        /// Picture and colour of the badge. The first picture shows the own face. Level 0 is somebody without an account.
        public int icon, color, level;

        public static readonly string[] Icons = { "me", "star", "bolt", "bullet", "beacon", "wolf", "flame", "moon", "skull", "grenade", "robot", "shield", "crown", "gem", "rocket", "trophy" };
        static readonly int[] Opens = { 1, 1, 1, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30 }, Titles = { 1, 5, 10, 20, 35, 50 };
        public static readonly Color[] Colors = { Num.Hex(0x3f6f94), Num.Hex(0xc8743a), Num.Hex(0xe9a92c), Num.Hex(0x6a4f7d), Num.Hex(0x59633f), Num.Hex(0x7f949c), Num.Hex(0xa63a28), Num.Hex(0x2b2f33) };
        /// Frames of the badge, one for each title.
        static readonly Color[] Frames = { Num.Hex(0x9fb6c3), Num.Hex(0xeaa566), Num.Hex(0xe3edf3), Num.Hex(0xffc62e), Num.Hex(0xff8cc2), Num.Hex(0x6ff0ff) };

        public int Title { get { int n = 0; while (n + 1 < Titles.Length && level >= Titles[n + 1]) n++; return n; } }
        public Color Frame => Frames[Title];

        /// What stands in a message of the server or in an account.
        public static Person Of(object badge, int level)
        {
            var b = badge is List<object> { Count: 2 } l ? l : null;
            return new Person { icon = b == null ? 0 : Mathf.Clamp(Pack.I(b[0]), 0, Icons.Length - 1), color = b == null ? 0 : Mathf.Clamp(Pack.I(b[1]), 0, Colors.Length - 1), level = level };
        }

        public static Person Bot(string name)
        {
            uint h = 2166136261;
            foreach (char c in name) h = unchecked((h ^ c) * 16777619);
            double Roll()
            {
                unchecked
                {
                    h += 0x6d2b79f5;
                    uint t = (h ^ (h >> 15)) * (1 | h);
                    t = (t + (t ^ (t >> 7)) * (61 | t)) ^ t;
                    return (t ^ (t >> 14)) / 4294967296.0;
                }
            }
            double a = Roll();
            var p = new Person { level = 1 + (int)(a * a * 44) };
            int open = System.Array.FindAll(Opens, l => l <= p.level).Length;
            p.icon = Roll() < 0.45 ? 0 : (int)(Roll() * open);
            p.color = (int)(Roll() * Colors.Length);
            return p;
        }
    }
}
