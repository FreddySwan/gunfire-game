using System;
using System.Collections.Generic;

namespace Gunfire
{
    public enum Way { Ray, Lob, Honk, Melee, Flame }

    public class Gun
    {
        public int num, mag, pellets, spare;
        public string id, name, blurb, about;
        public Way kind;
        public float dmg, rate, reload, spread, run, bloom, kick, sway, reach, speed, zoom;
        public float shell, blast, slow, mark, rush, heal, wreck = 1;
        public bool ramp, pierce, punch, burn;
        /// What one looks through: `dot` is a light in the glass, `ladder` has marks for rounds that fall, `post` is only the metal on the barrel, `ring` shows where all the pellets go, `scope` fills the picture.
        public string aim;
        public bool scoped;
        /// What sort of weapon it is, and what this means: how much of the spread is gone when crouched and what is left of it behind the sights,
        /// the share of its range at which bullets begin to lose force and how much stays in the end, the time to get it ready, and how fast one walks while shooting or aiming.
        public string family;
        public float crouch, steady, near, least, draw, walk;
        /// Follows vehicles, or gets through their armour.
        public bool hunts, pen;
    }

    /// One class of fighters.
    public class Kind
    {
        public int num, second, kin, price, jumps;
        public string id, name, blurb, flaw;
        /// The vehicle this class starts in, or nothing.
        public string ride;
        public int[] arms;
        public float hp, soak, armor, speed, load, take;
        public bool heavy;
        /// Leads the team: only one at a time, helps everybody close by and calls planes.
        public bool chief;
        /// Sees through smoke, kicks off walls and makes no noise.
        public bool ninja;
        /// Bombs that stick to vehicles and walls at the start of a life.
        public int charges;
        /// Grenades of each kind at the start of a life.
        public int[] nades;
        public bool Throws => nades[0] + nades[1] + nades[2] + nades[3] > 0;
        public Skill skill;
        /// The same class with its other skill, if it has one.
        public Kind other;
        /// Nobody can choose it any more.
        public bool gone;
        /// The same class, whichever skill was chosen.
        public bool Is(Kind k) => k != null && k.num == num;
        public Kind With(Skill s) { var k = (Kind)MemberwiseClone(); k.skill = s; k.other = this; return k; }
    }

    public class Skill
    {
        public int num;
        public string id, name, blurb;
        public float cool, time;
        public bool dash, jet, hover;
    }

    public class Nade
    {
        public string id, name, blurb;
        public float speed, fuse;
        public bool splat;
    }

    /// Weapons, classes, skills and grenades with their numbers. They come from src/sim/config.ts of the browser game and keep their
    /// positions in the lists, because the server and saved skins count by them. What only this game has comes after them, see tools/next.ts.
    public class Rules
    {
        public readonly List<Gun> guns = new();
        public readonly List<Kind> classes = new();
        public readonly List<Skill> skills = new();
        public readonly List<Nade> nades = new();
        public readonly int melee, torch, missile = -1;
        /// Classes that cost nothing.
        public readonly List<Kind> free;
        /// The number of a class that somebody chose earlier, or of the closest one that is free here.
        public int Fit(int kind, int kin = 0) => free.Exists(k => k.num == kind) ? kind : free.Exists(k => k.num == kin) ? kin : free[0].num;
        /// Tops of the houses of every map: place, size and height of one after the other.
        public readonly Dictionary<string, object> roofs;

        /// With `server` only what the server plays by.
        public Rules(Dictionary<string, object> d, bool server = false)
        {
            foreach (var o in Pack.L(d[server ? "old" : "weapons"]))
            {
                var w = Pack.D(o);
                float F(string k, float or = 0) => w.TryGetValue(k, out var q) ? Pack.F(q) : or;
                string S(string k) => w.TryGetValue(k, out var q) ? (string)q : "";
                bool B(string k) => w.TryGetValue(k, out var q) && (bool)q;
                if (S("id") == "wrench") melee = guns.Count;
                if (S("id") == "torch") torch = guns.Count;
                if (S("id") == "javelin") missile = guns.Count;
                guns.Add(new Gun {
                    num = guns.Count, id = S("id"), name = S("name"), blurb = S("blurb"), about = S("about"), kind = (Way)Array.IndexOf(new[] { "ray", "lob", "honk", "melee", "flame" }, S("kind")),
                    mag = (int)F("mag"), pellets = (int)F("pellets", 1), spare = (int)F("spare"), dmg = F("dmg"), rate = F("rate"), reload = F("reload"), spread = F("spread"), run = F("run"),
                    bloom = F("bloom"), kick = F("kick"), sway = F("sway"), reach = F("range"), speed = F("speed"), zoom = F("zoom"), shell = F("shell"), blast = F("blast"), slow = F("slow"),
                    mark = F("mark"), rush = F("rush"), heal = F("heal"), wreck = F("wreck", 1), ramp = B("ramp"), pierce = B("pierce"), punch = B("punch"), burn = B("burn"), hunts = B("hunts"), pen = B("pen"),
                    aim = S("aim"), scoped = S("aim") == "scope",
                    family = S("family"), crouch = F("crouch", 0.3f), steady = F("steady", 0.55f), near = F("near", 0.35f), least = F("least", 0.55f), draw = F("draw", 0.35f), walk = F("walk", 1) });
            }
            foreach (var o in Pack.L(d["skills"]))
            {
                var s = Pack.D(o);
                var id = (string)s["id"];
                skills.Add(new Skill { num = skills.Count, id = id, name = (string)s["name"], blurb = (string)s["blurb"], cool = Pack.F(s["cool"]), time = Pack.F(s["time"]), dash = id is "dash" or "blitz", jet = id == "jet", hover = s.TryGetValue("hover", out var q) && (bool)q });
            }
            foreach (var o in Pack.L(d[server ? "server" : "classes"]))
            {
                var c = Pack.D(o);
                float F(string k) => Pack.F(c[k]);
                classes.Add(new Kind {
                    num = classes.Count, id = (string)c["id"], name = (string)c["name"], blurb = (string)c["blurb"], flaw = (string)c["flaw"], arms = Pack.L(c["arms"]).ConvertAll(Pack.I).ToArray(),
                    second = (int)F("p"), kin = (int)F("kin"), price = (int)F("price"), jumps = (int)F("jumps"), hp = F("hp"), soak = F("soak"), armor = F("armor"), speed = F("speed"), load = F("load"),
                    take = F("take"), heavy = (bool)c["heavy"], skill = skills[(int)F("skill")], gone = c.TryGetValue("gone", out var q) && (bool)q, ride = c.TryGetValue("ride", out q) ? (string)q : null });
                classes[^1].charges = c.TryGetValue("charges", out q) ? (int)Pack.F(q) : 0;
                classes[^1].chief = classes[^1].id == "commander";
                classes[^1].ninja = c.TryGetValue("ninja", out q) && (bool)q;
                int each = classes[^1].price > 0 ? 0 : 1;
                classes[^1].nades = c.TryGetValue("bombs", out q) ? Pack.L(q).ConvertAll(Pack.I).ToArray() : new[] { each, each, each, each };
                if (c.TryGetValue("other", out q)) classes[^1].other = classes[^1].With(skills[Pack.I(q)]);
            }
            foreach (var o in Pack.L(d["nades"]))
            {
                var n = Pack.D(o);
                nades.Add(new Nade { id = (string)n["id"], name = (string)n["name"], blurb = (string)n["blurb"], speed = Pack.F(n["speed"]), fuse = Pack.F(n["fuse"]), splat = n.TryGetValue("splat", out var q) && (bool)q });
            }
            free = classes.FindAll(c => c.price == 0 && !c.gone);
            roofs = Pack.D(d["roofs"]);
        }
    }
}
