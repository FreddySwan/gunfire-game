using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// Plays the sounds of the browser game. Loudness and side are worked out here, the engine only mixes. Follows src/client/audio.ts.
    public class Sounds
    {
        /// Sounds that are heard from further away than nine metres.
        static readonly Dictionary<string, float> Carry = new() { ["boom"] = 26, ["finale"] = 60, ["glitter"] = 20, ["scrap"] = 16, ["smash"] = 13, ["sentry"] = 13, ["jingle"] = 24, ["war"] = 60, ["whiz"] = 5, ["ric"] = 12 };
        /// How each weapon sounds from far away: 0 pistols and submachine guns, 1 rifles, 2 heavy rifles, 3 shotguns, -1 for quiet ones.
        static readonly int[] Far = { 0, 0, 1, 3, 2, 3, -1, 0, 2, 1, -1, -1, 2, 3, 0, -1, 1, 0, 3, -1, 1, -1, 3, 2, 3, -1, -1 };
        /// Which set of loading sounds a weapon has. None for the shovel.
        static readonly int[] Loads = { 0, 1, 1, 3, 2, 3, 4, 4, 2, 1, 4, 1, 4, 4, 0, -1, 1, 1, 1, 2, 4, 0, 3, 3, 3, -1, 4 };
        /// All melee weapons sound like this one. So many sounds of others start with one picture.
        const int Blade = 15, Most = 4, Voices = 22, Mine = 10;
        /// The engine plays the clips a little louder than a browser does.
        const float All = 0.62f;

        /// What the floor of the map sounds like: "", "snow" or "sand".
        public string ground = "";
        readonly Dictionary<string, AudioClip[]> clips = new();
        readonly AudioSource[] voices = new AudioSource[Voices], flat = new AudioSource[Mine];
        /// Goes on for as long as somebody asks for it: the hum of the closest drone, and the roar of fire.
        readonly AudioSource[] loops = new AudioSource[7];
        readonly float[] loopTo = new float[7], loopPitch = { 1, 1, 1, 1, 1, 1, 1 };
        readonly AudioClip[] engines = new AudioClip[2];
        readonly List<(float loud, AudioClip clip, Vector3 at)> wish = new();
        int next, flatNext;
        float hitAt;
        Vector3 ear, right;

        public Sounds()
        {
            foreach (var q in Pack.D(Pack.Read("Baked/sounds")))
            {
                var all = new AudioClip[Pack.I(q.Value)];
                for (int k = 0; k < all.Length; k++) all[k] = Resources.Load<AudioClip>($"Baked/sound/{q.Key}_{k}");
                clips[q.Key] = all;
            }
            var root = new GameObject("Sounds", typeof(AudioListener));
            AudioSource New()
            {
                var s = root.AddComponent<AudioSource>();
                s.playOnAwake = false;
                s.spatialBlend = 0;
                return s;
            }
            for (int k = 0; k < Voices; k++) voices[k] = New();
            for (int k = 0; k < Mine; k++) flat[k] = New();
            for (int k = 0; k < 2; k++) engines[k] = Motor(k == 1);
            for (int k = 0; k < loops.Length; k++)
            {
                (loops[k] = New()).loop = true;
                loops[k].volume = 0;
                loops[k].clip = k == 0 ? Hum() : k == 1 ? Roar() : k == 4 ? Static() : k == 5 ? null : k == 6 ? Any("fly") : engines[0];
            }
        }

        const int Rate = 22050;

        static AudioClip Clip(string name, float[] v)
        {
            var c = AudioClip.Create(name, v.Length, 1, Rate, false);
            c.SetData(v, 0);
            return c;
        }

        /// Four propellers that never turn equally fast.
        static AudioClip Hum()
        {
            var v = new float[Rate];
            // Whole numbers of turns, so that the end meets the beginning
            foreach (int f in new[] { 182, 187, 193, 199 })
                for (int k = 0; k < Rate; k++) { float a = Num.Mod(k * f / (float)Rate, 1); v[k] += (a * 2 - 1) * 0.07f + Mathf.Sin(a * Num.Tau * 2) * 0.05f; }
            float low = 0;
            for (int turn = 0; turn < 2; turn++) for (int k = 0; k < Rate; k++) { low += (v[k] - low) * 0.42f; if (turn == 1) v[k] = low; }
            return Clip("hum", v);
        }

        /// Noise with its high part taken away, that flutters like a flame.
        static AudioClip Roar()
        {
            const int more = 4000;
            var raw = new float[Rate + more];
            float a = 0, b = 0;
            for (int k = 0; k < raw.Length; k++)
            {
                a += (Random.Range(-1f, 1f) - a) * 0.16f;
                b += (a - b) * 0.02f;
                raw[k] = (a - b) * 1.5f * (0.75f + 0.25f * Mathf.Sin(k * Num.Tau * 9 / Rate) * Mathf.Sin(k * Num.Tau * 5 / Rate));
            }
            var v = new float[Rate];
            for (int k = 0; k < Rate; k++) v[k] = k < more ? Mathf.Lerp(raw[Rate + k], raw[k], k / (float)more) : raw[k];
            return Clip("roar", v);
        }

        /// The beat of a diesel engine: every cylinder a little different, over a deep hum. A large one has the noise of its tracks on top.
        static AudioClip Motor(bool large)
        {
            var v = new float[Rate];
            int beats = large ? 36 : 44;
            float a = 0, b = 0;
            var state = new System.Random(large ? 5 : 3);
            for (int k = 0; k < Rate; k++)
            {
                float p = Num.Mod(k * beats / (float)Rate, 1), which = Mathf.Floor(k * beats / (float)Rate) % 6, strong = 0.7f + 0.3f * Mathf.Sin(which * 2.4f);
                float noise = (float)state.NextDouble() * 2 - 1;
                a += (noise - a) * 0.22f;
                b += (a - b) * 0.05f;
                float x = Mathf.Exp(-p * 7) * strong, wave = Mathf.Sin(k * Num.Tau * beats * 2 / Rate) * 0.16f + Mathf.Sin(k * Num.Tau * beats / Rate) * 0.2f;
                v[k] = x * (Mathf.Sin(p * 19) * 0.42f + (a - b) * 0.8f) + wave + (large ? (a - b) * (0.18f + 0.18f * Mathf.Sin(k * Num.Tau * 12 / Rate)) : (a - b) * 0.1f);
            }
            return Clip(large ? "tank" : "motor", v);
        }

        /// The engine of one's own vehicle (0), and the loudest of the others (1).
        public void Engine(int k, float loud, float pitch, bool large)
        {
            var s = loops[2 + k];
            var clip = engines[large ? 1 : 0];
            if (s.clip != clip) { bool on = s.isPlaying; s.clip = clip; if (on) s.Play(); }
            (loopTo[2 + k], loopPitch[2 + k]) = (loud, pitch);
        }

        /// The blades of a helicopter beat the sound of the engine about nine times a second.
        public void Blades(int k, float loud, float gas) => Engine(k, loud * (0.62f + 0.38f * Mathf.Sin(Time.time * 58)), 0.72f + gas * 0.16f, true);

        /// Asks for the hum (0) or the roar (1) in this picture. The loudest wish wins.
        public void Loop(int k, Vector3 place, float loud, float pitch = 1, bool own = false)
        {
            float v = loud / (own ? 1 : 1 + Mathf.Pow((place - ear).magnitude / 9, 1.6f));
            if (v > loopTo[k]) (loopTo[k], loopPitch[k]) = (v, pitch);
        }

        /// A radio that loses its signal. `weak` is 0 when it is just fine and 1 when nothing is left.
        public void Crackle(float weak)
        {
            loopTo[4] = 0.55f * weak * (0.55f + 0.45f * Mathf.PerlinNoise(Time.time * 7, 0)) * (Random.value < 0.12f ? 0.2f : 1);
            loopPitch[4] = 0.8f + 0.5f * Mathf.PerlinNoise(0, Time.time * 3);
        }

        /// Hiss with clicks in it.
        static AudioClip Static()
        {
            var v = new float[Rate];
            float low = 0, click = 0;
            for (int k = 0; k < Rate; k++)
            {
                float x = Random.Range(-1f, 1f);
                low += (x - low) * 0.5f;
                if (Random.value < 0.0025f) click = Random.Range(0.4f, 1);
                click *= 0.985f;
                v[k] = Mathf.Clamp(low * 0.32f + x * click * 0.8f, -1, 1);
            }
            return Clip("static", v);
        }

        /// What the air around a map sounds like, under everything else: "wind", "snow", "sea", "town" or nothing.
        public string air = "";
        const int Around = 5, Rockets = 6;

        /// A rocket on its way. The closest one is heard.
        public void Flies(Vector3 at) => Loop(Rockets, at, 1.1f, 1.05f);

        /// Something dull far away, now and then, on any side.
        float warT = 8;
        void Afar()
        {
            if (air == "") return;
            loopTo[Around] = 0.8f;
            loopPitch[Around] = 1;
            var clip = Any("air_" + air);
            if (loops[Around].clip != clip) loops[Around].clip = clip;
            if ((warT -= Time.unscaledDeltaTime) > 0 || Prefs.effects <= 0) return;
            warT = Random.Range(16f, 34f);
            var far = Any("war");
            if (!far) return;
            Play(voices[next], far, Random.Range(0.25f, 0.6f), Random.Range(-0.8f, 0.8f), 0.08f);
            next = (next + 1) % Voices;
        }

        public void Hush() { foreach (var s in loops) { s.Stop(); s.volume = 0; } }

        public void Watch(Vector3 at, Vector3 r) { ear = at; right = r; }

        AudioClip Any(string name) => clips.TryGetValue(name, out var all) && all.Length > 0 ? all[Random.Range(0, all.Length)] : null;

        /// A burst of hits does not add up to one loud noise.
        bool Burst(string name)
        {
            if (name != "hit" && name != "armor" && name != "metal" && name != "guard") return false;
            float now = Time.unscaledTime;
            if (now - hitAt < 0.035f) return true;
            hitAt = now;
            return false;
        }

        static void Play(AudioSource s, AudioClip clip, float loud, float side, float pitch)
        {
            s.clip = clip;
            s.volume = loud * Prefs.effects * All;
            s.panStereo = side;
            s.pitch = Random.Range(1 - pitch, 1 + pitch);
            s.Play();
        }

        /// Something of the player's own, or that has no place.
        public void Own(string name, float loud = 0.9f)
        {
            if (Prefs.effects <= 0) return;
            if (name == "step") { name += ground; loud *= 0.38f; }
            var clip = Any(name);
            if (!clip || Burst(name)) return;
            Play(flat[flatNext], clip, loud, 0, 0.03f);
            flatNext = (flatNext + 1) % Mine;
        }

        public void At(string name, Vector3 place, float loud = 0.9f, float carry = 0)
        {
            if (carry <= 0 && !Carry.TryGetValue(name, out carry)) carry = 9;
            float v = loud / (1 + Mathf.Pow((place - ear).magnitude / carry, 1.6f));
            if (v < 0.02f || Prefs.effects <= 0) return;
            var clip = Any(name == "step" ? name + ground : name);
            if (clip && !Burst(name)) wish.Add((v, clip, place));
        }

        /// Starts the loudest sounds of the last moment. In a large fight nobody hears the others anyway.
        public void Update()
        {
            Afar();
            for (int k = 0; k < loops.Length; k++)
            {
                var s = loops[k];
                if (!s.clip) continue;
                float ease = Num.Ease(14, Time.unscaledDeltaTime);
                s.volume += (loopTo[k] * Prefs.effects * All - s.volume) * ease;
                s.pitch += (loopPitch[k] - s.pitch) * ease;
                if (s.volume > 0.004f != s.isPlaying) { if (s.isPlaying) s.Stop(); else s.Play(); }
                loopTo[k] = 0;
            }
            if (wish.Count > Most) wish.Sort((a, b) => b.loud.CompareTo(a.loud));
            for (int k = 0; k < Most && k < wish.Count; k++)
            {
                Play(voices[next], wish[k].clip, wish[k].loud, Vector3.Dot((wish[k].at - ear).normalized, right) * 0.8f, 0.04f);
                next = (next + 1) % Voices;
            }
            wish.Clear();
        }

        /// Weapons that only this game has borrow the sound of another one.
        static int Like(Gun w) => w.id switch { "javelin" or "cannon" or "pods" or "salvo" or "flak" => 13, "mounted" => 12, "autocannon" or "chin" => 8, "whisper" => 21, "volt" => 1, "riveter" => 2, "girder" => 9, "spike" => 13, "eagle" => 23, _ => w.num < Far.Length ? w.num : 2 };
        string Name(Gun w) => clips.ContainsKey("s" + w.id) ? "s" + w.id : "s" + (w.kind == Way.Melee ? Blade : Like(w));

        /// A shot sounds sharp close by and dull from afar.
        public void Shot(Gun w, Vector3 place)
        {
            if (w.kind == Way.Flame) return;
            if (w.id == "cannon") At("boom", place, 0.8f, 30);
            int kind = Far[Like(w)];
            float far = kind >= 0 ? Mathf.Clamp01(((place - ear).magnitude - 16) / 34) : 0, carry = kind >= 0 ? 15 : 8;
            At(Name(w), place, 0.8f * Mathf.Sqrt(1 - far), carry);
            if (far > 0.05f) At("f" + kind, place, 0.95f * Mathf.Sqrt(far), carry);
        }

        public void ShotOwn(Gun w) { if (w.id == "cannon") Own("boom", 0.8f); if (w.kind != Way.Flame) Own(Name(w), 0.75f); }

        /// A weapon comes out. Every family sounds different.
        public void Raise(Gun w) => Own("up_" + w.family, 0.8f);

        /// The magazine leaves, the new one goes in, the action closes: `step` is out, in or act.
        public void Reload(string step, Gun w) { int k = Loads[Like(w)]; if (k >= 0) Own(step + k, 0.8f); }
    }

    public enum Mood { Off, Menu, Draw, Live, Hot }

    /// Music in layers that run together and are mixed by what happens. Follows src/client/music.ts.
    public class Music
    {
        static readonly string[] Layers = { "menu", "base", "drums", "hook" };
        static readonly float[][] Mix = { new float[4], new[] { 1.35f, 0, 0, 0 }, new[] { 0, 0.72f, 0.64f, 0.64f }, new[] { 0, 0.42f, 0.1f, 0 }, new[] { 0, 0.5f, 0.45f, 0.32f } };
        const float All = 0.55f;

        readonly AudioSource[] tracks = new AudioSource[4];
        readonly AudioSource brief;
        readonly float[] loud = new float[4];
        Mood mood;
        /// How long the short piece keeps the rest down.
        float duck = 1, rest;

        /// The New Year map has a piece of its own that goes on through the whole match.
        public bool yule;
        AudioSource feast;
        float bright;

        public Music()
        {
            var root = new GameObject("Music");
            AudioSource New(bool loop)
            {
                var s = root.AddComponent<AudioSource>();
                s.playOnAwake = false;
                s.spatialBlend = 0;
                s.loop = loop;
                s.volume = 0;
                return s;
            }
            for (int k = 0; k < 4; k++) (tracks[k] = New(true)).clip = Resources.Load<AudioClip>("Baked/music_" + Layers[k]);
            brief = New(false);
            feast = New(true);
        }

        public void Turn(Mood to)
        {
            if (to == mood) return;
            mood = to;
            // Both pieces start from their first bar, and all layers of the match start together
            if (to == Mood.Menu && !tracks[0].isPlaying) tracks[0].Play();
            if (to > Mood.Menu && !tracks[1].isPlaying)
            {
                double at = AudioSettings.dspTime + 0.1;
                for (int k = 1; k < 4; k++) tracks[k].PlayScheduled(at);
            }
        }

        /// A short piece. The rest is turned down for as long as it lasts.
        public void Sting(string name)
        {
            brief.clip = Resources.Load<AudioClip>("Baked/sting_" + name);
            brief.volume = Prefs.music * All;
            brief.Play();
            if (name == "go") return;
            duck = 0.12f;
            rest = 5;
        }

        public void Update(float dt)
        {
            rest -= dt;
            if (rest < 0) duck = Mathf.MoveTowards(duck, 1, dt * 0.8f);
            for (int k = 0; k < 4; k++)
            {
                float to = Mix[(int)mood][k];
                if (yule && k > 0) to = 0;
                loud[k] += (to - loud[k]) * Num.Ease(2, dt);
                if (loud[k] < 0.004f && to == 0 && (k == 0 || mood <= Mood.Menu)) { if (tracks[k].isPlaying) tracks[k].Stop(); continue; }
                tracks[k].volume = Mathf.Min(1, loud[k] * duck * Prefs.music * All);
            }
            bool on = yule && mood > Mood.Menu;
            if (on && !feast.isPlaying)
            {
                feast.clip ??= Resources.Load<AudioClip>("Baked/music_yule");
                feast.Play();
            }
            bright += ((on ? mood == Mood.Hot ? 0.44f : 0.34f : 0) - bright) * Num.Ease(2, dt);
            feast.volume = Mathf.Min(1, bright * duck * Prefs.music * All);
            if (!on && bright < 0.004f && feast.isPlaying) feast.Stop();
        }
    }
}
