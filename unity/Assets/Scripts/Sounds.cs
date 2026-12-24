using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// Plays the sounds of the browser game. Loudness and side are worked out here, the engine only mixes.
    public class Sounds
    {
        /// How loud a sound is, and how far it carries.
        static readonly Dictionary<string, (float loud, float far)> How = new() {
            ["s16"] = (0.5f, 15), ["s14"] = (0.42f, 15), ["f1"] = (0.5f, 15), ["f0"] = (0.42f, 15), ["boom"] = (0.9f, 26), ["step"] = (0.16f, 9), ["hit"] = (0.4f, 9), ["head"] = (0.55f, 9),
            ["hurt"] = (0.45f, 9), ["kill"] = (0.5f, 9), ["ko"] = (0.35f, 9), ["ammo"] = (0.5f, 9), ["dash"] = (0.45f, 9), ["slide"] = (0.4f, 9), ["jump"] = (0.3f, 9), ["toss"] = (0.35f, 9),
            ["empty"] = (0.4f, 9), ["live"] = (0.6f, 9), ["win"] = (0.6f, 9), ["lose"] = (0.6f, 9), ["click"] = (0.35f, 9), ["tick"] = (0.35f, 9) };

        readonly Dictionary<string, AudioClip[]> clips = new();
        readonly AudioSource[] voices = new AudioSource[20], flat = new AudioSource[8];
        int next, flatNext;
        public bool on = true;
        Vector3 ear, right;

        public Sounds()
        {
            var table = (Dictionary<string, object>)new Json(Resources.Load<TextAsset>("Baked/sounds").text).Read();
            foreach (var q in table)
            {
                var all = new AudioClip[Pack.I(q.Value)];
                for (int k = 0; k < all.Length; k++) all[k] = Resources.Load<AudioClip>($"Baked/sound/{q.Key}_{k}");
                clips[q.Key] = all;
            }
            var root = new GameObject("Sounds", typeof(AudioListener));
            for (int k = 0; k < 28; k++)
            {
                var s = root.AddComponent<AudioSource>();
                s.playOnAwake = false;
                s.spatialBlend = 0;
                if (k < 20) voices[k] = s;
                else flat[k - 20] = s;
            }
        }

        public void Watch(Vector3 at, Vector3 r) { ear = at; right = r; }

        void Play(AudioSource s, string name, float loud, float pan, float pitch)
        {
            var c = clips[name];
            s.clip = c[Random.Range(0, c.Length)];
            s.volume = loud;
            s.panStereo = pan;
            s.pitch = Random.Range(1 - pitch, 1 + pitch);
            s.Play();
        }

        /// Something of the player's own, or that has no place.
        public void Own(string name, float loud = 1)
        {
            if (!on) return;
            Play(flat[flatNext], name, (How.TryGetValue(name, out var h) ? h.loud : 0.4f) * loud, 0, 0.03f);
            flatNext = (flatNext + 1) % flat.Length;
        }

        public void At(string name, Vector3 place, float loud = 1)
        {
            if (!on) return;
            var h = How.TryGetValue(name, out var q) ? q : (0.4f, 9);
            var d = place - ear;
            float far = d.magnitude, v = h.Item1 * loud / (1 + Mathf.Pow(far / h.Item2, 1.6f));
            if (v < 0.012f) return;
            Play(voices[next], name, v, Vector3.Dot(d, right) / Mathf.Max(far, 1) * 0.8f, 0.04f);
            next = (next + 1) % voices.Length;
        }

        /// A shot sounds sharp close by and dull from afar.
        public void Shot(int slot, Vector3 place)
        {
            float far = Mathf.Clamp01(((place - ear).magnitude - 16) / 34);
            At(slot == 0 ? "s16" : "s14", place, Mathf.Sqrt(1 - far));
            if (far > 0.05f) At(slot == 0 ? "f1" : "f0", place, Mathf.Sqrt(far));
        }
    }
}
