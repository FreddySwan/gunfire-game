using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// Plays the sounds of the browser game. Loudness and side are worked out here, the engine only mixes. Follows src/client/audio.ts.
    public class Sounds
    {
        /// Sounds that are heard from further away than nine metres.
        static readonly Dictionary<string, float> Carry = new() { ["boom"] = 26, ["finale"] = 60, ["glitter"] = 20, ["scrap"] = 16, ["smash"] = 13, ["sentry"] = 13 };
        /// How each weapon sounds from far away: 0 pistols and submachine guns, 1 rifles, 2 heavy rifles, 3 shotguns, -1 for quiet ones.
        static readonly int[] Far = { 0, 0, 1, 3, 2, 3, -1, 0, 2, 1, -1, -1, 2, 3, 0, -1, 1, 0, 3, -1, 1, -1, 3, 2, 3, -1 };
        /// Which set of loading sounds a weapon has. None for the shovel.
        static readonly int[] Loads = { 0, 1, 1, 3, 2, 3, 4, 4, 2, 1, 4, 1, 4, 4, 0, -1, 1, 1, 1, 2, 4, 0, 3, 3, 3, -1 };
        /// All melee weapons sound like this one. So many sounds of others start with one picture.
        const int Blade = 15, Most = 4, Voices = 22, Mine = 10;
        /// The engine plays the clips a little louder than a browser does.
        const float All = 0.62f;

        /// What the floor of the map sounds like: "", "snow" or "sand".
        public string ground = "";
        readonly Dictionary<string, AudioClip[]> clips = new();
        readonly AudioSource[] voices = new AudioSource[Voices], flat = new AudioSource[Mine];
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
        }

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
            if (wish.Count > Most) wish.Sort((a, b) => b.loud.CompareTo(a.loud));
            for (int k = 0; k < Most && k < wish.Count; k++)
            {
                Play(voices[next], wish[k].clip, wish[k].loud, Vector3.Dot((wish[k].at - ear).normalized, right) * 0.8f, 0.04f);
                next = (next + 1) % Voices;
            }
            wish.Clear();
        }

        static string Name(Gun w) => "s" + (w.kind == Way.Melee ? Blade : w.num);

        /// A shot sounds sharp close by and dull from afar.
        public void Shot(Gun w, Vector3 place)
        {
            int kind = Far[w.num];
            float far = kind >= 0 ? Mathf.Clamp01(((place - ear).magnitude - 16) / 34) : 0, carry = kind >= 0 ? 15 : 8;
            At(Name(w), place, 0.8f * Mathf.Sqrt(1 - far), carry);
            if (far > 0.05f) At("f" + kind, place, 0.95f * Mathf.Sqrt(far), carry);
        }

        public void ShotOwn(Gun w) => Own(Name(w), 0.75f);

        /// The magazine leaves, the new one goes in, the action closes: `step` is out, in or act.
        public void Reload(string step, Gun w) { if (Loads[w.num] >= 0) Own(step + Loads[w.num], 0.8f); }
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
                loud[k] += (to - loud[k]) * Num.Ease(2, dt);
                if (loud[k] < 0.004f && to == 0 && (k == 0 || mood <= Mood.Menu)) { if (tracks[k].isPlaying) tracks[k].Stop(); continue; }
                tracks[k].volume = Mathf.Min(1, loud[k] * duck * Prefs.music * All);
            }
        }
    }
}
