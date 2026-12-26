using System.Collections.Generic;
using UnityEngine;
using static Gunfire.Words;

namespace Gunfire
{
    /// Hide and seek as the player sees it: the things that people have turned into, what the crosshair points at, and what happens.
    public partial class Game
    {
        /// The shape of every kind of thing, and one place for each fighter.
        readonly List<Mesh> lures = new();
        readonly MeshRenderer[] guises = new MeshRenderer[Match.Squad * 2];
        /// Which match of a room this is.
        int round;
        bool closed;
        /// The thing that the player would turn into, or -1.
        public int under = -1;

        public bool Hunt => fight.hunt;
        /// The player sees nothing while the others hide.
        public bool Blind => fight.hunt && me.squad == 0 && fight.phase != Phase.Done && fight.Frozen(me);
        /// Seconds until the seeker opens the eyes.
        public float Opens => fight.phase == Phase.Ready ? fight.left + Match.HideFor : fight.left - Match.SeekFor;

        int Round => net?.go != null && net.go.TryGetValue("round", out var n) && n is double k ? (int)k : 0;

        void Guises(float k)
        {
            if (!fight.hunt) return;
            for (int n = Match.Squad; n < guises.Length; n++)
            {
                var f = fight.fighters[n];
                bool on = f.alive && !f.gone && f.lure > 0 && f.lure <= lures.Count && !(f == focus && eyes);
                if (on && !guises[n]) guises[n] = town.Add(lures[f.lure - 1], town.surface);
                if (!guises[n]) continue;
                guises[n].enabled = on;
                if (!on) continue;
                var shape = guises[n].GetComponent<MeshFilter>();
                if (shape.sharedMesh != lures[f.lure - 1]) shape.sharedMesh = lures[f.lure - 1];
                var at = Vector3.Lerp(f.was, f.Place, k);
                guises[n].transform.SetPositionAndRotation(at, Quaternion.Slerp(guises[n].transform.rotation, Quaternion.Euler(0, f.veer * Mathf.Rad2Deg, 0), 0.25f));
            }
        }

        void Plain()
        {
            foreach (var g in guises) if (g) g.enabled = false;
            town.Points(Marked);
            closed = true;
            if (fight.hunt) hud.Banner(T(me.squad == 0 ? "You are the seeker" : "You are hiding"), T(me.squad == 0 ? "Close your eyes. The others are hiding" : "Turn into a thing and stand still"), 6);
        }

        /// The eyes of the seeker open.
        void Opened()
        {
            if (!fight.hunt) return;
            bool now = fight.phase == Phase.Ready || fight.Hiding;
            if (closed && !now && fight.phase == Phase.Live)
            {
                hud.Banner(T(me.squad == 0 ? "Go and find them!" : "The seeker is coming!"), T(me.squad == 0 ? "Some things here are not what they seem" : "Stand still"), 2.6f);
                sounds.Own("live");
                music.Sting("go");
            }
            closed = now;
        }

        /// What only this game says. True when nothing else has to be shown.
        bool Hunted(in Happening e, Fighter by, Fighter to, Vector3 here)
        {
            if (!fight.hunt) return false;
            switch (e.what)
            {
                case What.Change:
                    for (int k = 0; k < 7; k++) effects.Puff(by.Place + new Vector3(Rnd(-0.4f, 0.4f), Rnd(0.1f, 1.3f), Rnd(-0.4f, 0.4f)), new Vector3(Rnd(-1, 1), Rnd(0.2f, 1), Rnd(-1, 1)), 0.3f, 0.5f, new Color(0.95f, 0.97f, 1, 0.55f), 1.2f);
                    if (by == me) sounds.Own("toss"); else sounds.At("toss", here, 0.5f);
                    return true;
                case What.Bell:
                    if (by == me) sounds.Own("jingle", 0.6f); else sounds.At("jingle", e.a);
                    if (me.squad == 0 && me.alive) hud.From(e.a, 10, true);
                    return true;
                case What.Skill:
                    if (by != me) hud.Toast(T("The seeker rings the bells!"));
                    return true;
                case What.Live: return true;
                case What.Hit:
                    // Every miss costs the seeker a little
                    if (by != to) return false;
                    if (to == me) hud.Hurt(1, 0, me.Place);
                    return true;
                case What.Ko:
                    var at = to.Place + new Vector3(0, 0.7f, 0);
                    if (by != to) { effects.Pieces(at, 30, 5, Bright); effects.Sparkle(at); sounds.At("glitter", at); }
                    hud.Feed(by, to, e.w, false, false);
                    if (to == me)
                    {
                        hud.Banner(T(by == to ? "Out of strength" : "You were found"), by == to ? T("Every miss costs health") : by.name, 2.4f);
                        controls.Clear();
                        focus = me;
                    }
                    else if (by == me)
                    {
                        hud.Mark(Hud.Blow.Ko);
                        hud.Out(to.id);
                        Did("ko");
                        hud.Banner(T("Found!"), to.name, 1.4f);
                        sounds.Own("kill");
                    }
                    else if (by != to) hud.Toast(T("{n} was found", ("n", to.name)));
                    return true;
                case What.Done:
                    music.Sting(e.by == me.squad ? "victory" : "defeat");
                    hud.Banner(T(e.by == 0 ? "Everybody was found" : "The hiders win!"), e.late ? T("Time ran out") : "", 3);
                    return true;
            }
            return false;
        }

        /// The end of a round in two lines.
        (string head, string line) Ending()
        {
            if (fight.Raids) return (T(fight.winner == 0 ? "You beat the boss!" : "The enemies were stronger"), T("Knocked out {a}, was out {b} times", ("a", me.kills), ("b", me.deaths)));
            if (!fight.hunt) return (T(fight.winner == me.squad ? "Your squad wins!" : "The other squad wins."), T("Knocked out {a}, was out {b} times", ("a", me.kills), ("b", me.deaths)));
            return (T(fight.winner == 0 ? "The seeker wins!" : "The hiders win!"), me.squad == 0 ? T("Found: {n}", ("n", me.kills)) : T(me.alive ? "Nobody found you" : "You were found"));
        }
    }
}
