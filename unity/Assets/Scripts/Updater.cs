using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Networking;
using static Gunfire.Words;

namespace Gunfire
{
    /// Renews the Android app. The game server says which version is the newest and where it lies, Updater.java loads and installs it.
    /// Browsers always get the newest version by themselves.
    public static class Updater
    {
        const string Java = "game.gunfire.Updater";
        enum State { Idle, Loading, Ready, Installing, Failed }

        static string version, url, sum;
        static long size;
        static bool asked;
        static State state;
        static float part, lookT;

        static AndroidJavaObject Activity => new AndroidJavaClass("com.unity3d.player.UnityPlayer").GetStatic<AndroidJavaObject>("currentActivity");

        /// Asks once for every start of the game, and begins loading at once where the network costs nothing.
        public static async void Look()
        {
            if (asked || Application.platform != RuntimePlatform.Android) return;
            asked = true;
            using var ask = UnityWebRequest.Get(Net.Address + "/app.json");
            ask.timeout = 20;
            await ask.SendWebRequest();
            if (ask.result != UnityWebRequest.Result.Success) { asked = false; return; }
            try
            {
                // A server that knows nothing of this answers with a page
                if (new Json(ask.downloadHandler.text).Read() is not Dictionary<string, object> d || !d.ContainsKey("sha256")) return;
                if (new Version((string)d["version"]) <= new Version(Application.version)) return;
                (version, url, sum, size) = ((string)d["version"], (string)d["url"], (string)d["sha256"], (long)(double)d["size"]);
                if (!url.StartsWith("https://")) { version = null; return; }
                using var a = Activity;
                using var java = new AndroidJavaClass(Java);
                if (!java.CallStatic<bool>("metered", a)) Load();
            }
            catch (Exception e) { Debug.Log("update: " + e.Message); }
        }

        static void Load()
        {
            using var a = Activity;
            using var java = new AndroidJavaClass(Java);
            java.CallStatic("load", a, url, $"gunfire-{version}.apk", size, sum);
            state = State.Loading;
        }

        /// What the button in the menu says, or null when there is nothing newer.
        public static string Label(out bool ready)
        {
            ready = false;
            if (version == null) return null;
            if (Time.unscaledTime > lookT)
            {
                lookT = Time.unscaledTime + 0.4f;
                using var java = new AndroidJavaClass(Java);
                state = (State)java.GetStatic<int>("state");
                part = java.GetStatic<float>("part");
            }
            ready = state is not (State.Loading or State.Installing);
            return state switch
            {
                State.Loading => T("Loading version {v}: {n}%", ("v", version), ("n", Mathf.FloorToInt(part * 100))),
                State.Ready => T("Install version {v}", ("v", version)),
                State.Installing => T("Installing. Open the game again afterwards"),
                State.Failed => T("The update failed. Try again"),
                _ => T("Update to {v} ({n} MB)", ("v", version), ("n", size / 1000000)),
            };
        }

        public static void Press()
        {
            lookT = 0;
            if (state != State.Ready) { Load(); return; }
            using var a = Activity;
            using var java = new AndroidJavaClass(Java);
            java.CallStatic<bool>("install", a);
        }
    }
}
