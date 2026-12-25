using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Threading;
using Gunfire;

/// Runs matches for the game server, which talks to it in lines of text: orders come in as JSON, and every step of a match goes out as one line
/// with tabs between its parts. See src/server/arena.ts for the other side.
static class Arena
{
    class Place { public Host m; public string code; }

    static readonly Dictionary<string, byte[]> files = new();
    static readonly Dictionary<string, Place> all = new();
    static Rules rules;

    static int Main(string[] a)
    {
        var from = a.Length > 0 ? a[0] : Path.Combine(AppContext.BaseDirectory, "files");
        rules = new Rules(new Pack(File.ReadAllBytes(Path.Combine(from, "rules.bin"))).head);
        // In the order in which the game lists them
        var maps = File.ReadAllText(Path.Combine(from, "maps.txt")).Split('\n');
        foreach (var m in maps) files[m] = File.ReadAllBytes(Path.Combine(from, "maps", m + ".bin"));
        var told = new ConcurrentQueue<string>();
        bool open = true;
        new Thread(() =>
        {
            var line = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
            while (line.ReadLine() is string s) told.Enqueue(s);
            open = false;
        }) { IsBackground = true }.Start();
        using var to = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false), 1 << 16) { AutoFlush = false, NewLine = "\n" };
        to.WriteLine($"H\t{Host.Version}\t{string.Join(',', maps)}");
        to.Flush();
        var clock = System.Diagnostics.Stopwatch.StartNew();
        double due = 0;
        while (open)
        {
            while (told.TryDequeue(out var s))
                try { Hear(s); }
                catch (Exception e) { Console.Error.WriteLine(e); }
            double now = clock.Elapsed.TotalSeconds;
            if (now < due) { Thread.Sleep(Math.Max(1, (int)((due - now) * 1000) - 1)); continue; }
            // After a long pause it goes on from there instead of catching up
            due = Math.Max(due + Match.Tick, now - 0.2);
            foreach (var p in new List<Place>(all.Values))
                try { Step(p, to); }
                catch (Exception e)
                {
                    Console.Error.WriteLine(e);
                    all.Remove(p.code);
                    to.WriteLine($"X\t{p.code}");
                }
            to.Flush();
        }
        return 0;
    }

    static void Step(Place p, StreamWriter to)
    {
        p.m.Step();
        var o = new Note();
        o.s.Append("S\t").Append(p.code).Append('\t').Append(p.m.phase == Phase.Live ? '1' : '0').Append('\t');
        p.m.Counted(o.s);
        o.s.Append('\t');
        p.m.Shared(o);
        o.s.Append('\t');
        p.m.Told(o);
        foreach (var f in p.m.fighters)
        {
            if (!f.human) continue;
            o.s.Append('\t').Append(f.id).Append(' ').Append(f.kind.kin).Append(' ');
            var me = new Note();
            p.m.Self(me, f.id);
            o.s.Append(me.s);
        }
        to.WriteLine(o.s.ToString());
    }

    static void Hear(string s)
    {
        var d = Pack.D(new Json(s).Read());
        string code = (string)d["r"], what = (string)d["t"];
        if (what == "start")
        {
            var v = new Valley(new Pack(files[(string)d["map"]]));
            all[code] = new Place { code = code, m = new Host(v, rules, Pack.L(d["names"]), Pack.I(d["level"]), d.TryGetValue("mode", out var play) ? (Mode)Pack.I(play) : Mode.Battle) };
            return;
        }
        if (!all.TryGetValue(code, out var p)) return;
        if (what == "end") { all.Remove(code); return; }
        int i = Pack.I(d["i"]);
        if (i < 0 || i >= p.m.fighters.Count) return;
        float F(string k) => Pack.F(d[k]);
        switch (what)
        {
            case "seat": p.m.Seat(i, (string)d["name"], d["on"] is true); break;
            case "gone": p.m.Clear(p.m.fighters[i], d["on"] is true); break;
            case "cmd": p.m.Want(i, Pack.L(d["c"])); break;
            case "class": p.m.Class(i, (int)F("n"), (int)F("arm"), d["o"] is true); break;
            case "deploy": p.m.Come(i, (int)F("at")); break;
            case "strike": p.m.Call(i, F("x"), F("z"), (int)F("bird")); break;
        }
    }
}
