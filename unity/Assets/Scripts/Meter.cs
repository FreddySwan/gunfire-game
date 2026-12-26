using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace Gunfire
{
    /// Counts frames, and lowers the sharpness of the picture when a device cannot keep up. Works by the same rules as in the Godot version.
    public class Meter
    {
        /// What the picture is measured against: this many frames a second.
        const float Goal = 40;
        public static readonly float[] Steps = { 1, 0.85f, 0.75f, 0.65f, 0.55f, 0.5f };

        public struct Result { public bool any; public float average, low, good; }

        public int fps, step;
        /// Milliseconds of a frame that the processor needs: for scripts, for the match alone, and for the whole frame without waiting (0 when unknown).
        public float mine, sim, whole;
        /// Chosen by hand, or -1 to let the meter decide.
        public int chosen = -1;
        readonly List<float> list = new();
        float t, longest, sumMine, sumSim, sumWhole, clock, rest;
        int n, wholes, slow, fast;
        /// Step and rate before the picture was made coarser.
        int from = -1, had;
        /// The device never shows more than 30, for example an iPhone that saves its battery. A coarser picture does not help then.
        bool capped;
        readonly float[] failed = { -999, -999, -999, -999, -999, -999 };
        readonly FrameTiming[] timing = new FrameTiming[1];

        public float Scale => Steps[step];

        public Meter(bool mobile) { step = mobile ? 1 : 0; Apply(); }

        public void Choose(int k) { chosen = k; if (k >= 0) step = k; Apply(); }

        void Apply()
        {
            ((UniversalRenderPipelineAsset)GraphicsSettings.currentRenderPipeline).renderScale = Steps[step];
            // The picture is built anew, so the next moment does not count
            rest = 0.5f;
        }

        public void Clear() => list.Clear();

        public void Frame(float dt, float scriptMs, float matchMs, bool counts)
        {
            clock += dt;
            rest -= dt;
            if (counts && rest <= 0 && dt < 1) list.Add(dt);
            t += dt;
            n++;
            longest = Mathf.Max(longest, dt);
            sumMine += scriptMs;
            sumSim += matchMs;
            FrameTimingManager.CaptureFrameTimings();
            if (FrameTimingManager.GetLatestTimings(1, timing) > 0 && timing[0].cpuMainThreadFrameTime > 0)
            {
                // Scripts and drawing run side by side where there are two threads, so the slower one counts
                sumWhole += (float)System.Math.Max(timing[0].cpuMainThreadFrameTime, timing[0].cpuRenderThreadFrameTime);
                wholes++;
            }
            if (t < 1) return;
            fps = Mathf.RoundToInt(n / t);
            mine = sumMine / n;
            sim = sumSim / n;
            whole = wholes > 0 ? sumWhole / wholes : 0;
            if (counts && chosen < 0 && rest <= 0) Decide();
            if (fps > 33) from = -1;
            t = longest = sumMine = sumSim = sumWhole = 0;
            n = wholes = 0;
        }

        void Decide()
        {
            // Fewer points on the screen do not help when it is the processor that is late
            bool busy = mine * fps / 1000 > 0.8f;
            if (capped && fps > 33) capped = false;
            slow = fps < (capped ? 27 : Goal + 6) && !busy ? slow + 1 : 0;
            if (from >= 0 && step - from >= 2 && slow >= 2 && had >= 28 && had <= 31 && Mathf.Abs(fps - had) <= 1)
            {
                capped = true;
                step = from;
                from = -1;
                slow = 0;
                Apply();
                return;
            }
            fast = fps >= Goal + 16 ? fast + 1 : 0;
            if (slow >= 2 && step < Steps.Length - 1)
            {
                failed[step] = clock;
                if (from < 0) { from = step; had = fps; }
                step = Mathf.Min(step + (fps > 33 ? 1 : 2), Steps.Length - 1);
                slow = 0;
                Apply();
            }
            else if (fast >= 6 && step > 0 && clock - failed[step - 1] > 60) { step--; fast = 0; Apply(); }
        }

        /// Average rate, rate of the slowest hundredth of all frames, and the share of time with at least 40.
        public Result Summary()
        {
            if (list.Count < 30) return default;
            var all = new List<float>(list);
            all.Sort();
            float sum = 0, tail = 0, part = 0, good = 0;
            foreach (float v in all) sum += v;
            int last = Mathf.Max(1, all.Count / 100), frames = 0, seconds = 0;
            for (int k = 0; k < last; k++) tail += all[all.Count - 1 - k];
            // Seconds, not frames: a slow second counts as much as a fast one
            foreach (float v in list)
            {
                part += v;
                frames++;
                if (part < 1) continue;
                seconds++;
                if (frames / part >= Goal) good++;
                part = 0;
                frames = 0;
            }
            return new Result { any = true, average = all.Count / sum, low = last / tail, good = good / Mathf.Max(1, seconds) };
        }
    }
}
