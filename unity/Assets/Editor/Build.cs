using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Android;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace Gunfire
{
    /// The app may renew itself, see Updater.java.
    public class Permissions : IPostGenerateGradleAndroidProject
    {
        public int callbackOrder => 1;

        public void OnPostGenerateGradleAndroidProject(string path)
        {
            var file = System.IO.Path.Combine(path, "src/main/AndroidManifest.xml");
            var text = System.IO.File.ReadAllText(file);
            foreach (var name in new[] { "REQUEST_INSTALL_PACKAGES", "UPDATE_PACKAGES_WITHOUT_USER_ACTION", "ACCESS_NETWORK_STATE" })
                if (!text.Contains(name)) text = text.Replace("<application", $"<uses-permission android:name=\"android.permission.{name}\" />\n  <application");
            System.IO.File.WriteAllText(file, text);
        }
    }

    /// Prepares the project and builds it without the editor's windows. Used by build.sh.
    public static class Build
    {
        const string Scene = "Assets/Scenes/Main.unity", Settings = "Assets/Settings";

        /// Everything that would otherwise be clicked together in windows.
        public static void Prepare()
        {
            Directory.CreateDirectory(Settings);
            AssetDatabase.Refresh();
            var path = Settings + "/Pipeline.asset";
            var pipe = AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>(path);
            if (!pipe)
            {
                var draw = ScriptableObject.CreateInstance<UniversalRendererData>();
                AssetDatabase.CreateAsset(draw, Settings + "/Renderer.asset");
                ResourceReloader(draw);
                pipe = UniversalRenderPipelineAsset.Create(draw);
                AssetDatabase.CreateAsset(pipe, path);
            }
            // There are no lamps, shadows or effects on the finished picture, so none of it is paid for
            var s = new SerializedObject(pipe);
            void Set(string name, int v)
            {
                var q = s.FindProperty(name) ?? throw new Exception("No setting " + name);
                if (q.propertyType == SerializedPropertyType.Boolean) q.boolValue = v != 0; else q.intValue = v;
            }
            Set("m_RequireDepthTexture", 0);
            Set("m_RequireOpaqueTexture", 0);
            Set("m_SupportsHDR", 0);
            Set("m_MSAA", 1);
            Set("m_MainLightRenderingMode", 0);
            Set("m_AdditionalLightsRenderingMode", 0);
            Set("m_MainLightShadowsSupported", 0);
            Set("m_AdditionalLightShadowsSupported", 0);
            Set("m_SoftShadowsSupported", 0);
            Set("m_UseSRPBatcher", 1);
            Set("m_SupportsLightCookies", 0);
            s.ApplyModifiedPropertiesWithoutUndo();
            GraphicsSettings.defaultRenderPipeline = pipe;
            for (int k = QualitySettings.names.Length - 1; k > 0; k--)
            {
                QualitySettings.SetQualityLevel(k);
                QualitySettings.renderPipeline = pipe;
                QualitySettings.vSyncCount = 0;
                QualitySettings.anisotropicFiltering = AnisotropicFiltering.Disable;
            }

            PlayerSettings.companyName = "Gunfire";
            PlayerSettings.productName = "Gunfire";
            PlayerSettings.bundleVersion = "0.19.0";
            PlayerSettings.colorSpace = ColorSpace.Gamma;
            PlayerSettings.enableFrameTimingStats = true;
            PlayerSettings.stripEngineCode = true;
            PlayerSettings.gcIncremental = true;
            PlayerSettings.muteOtherAudioSources = false;
            PlayerSettings.SplashScreen.show = false;
            PlayerSettings.SplashScreen.showUnityLogo = false;
            PlayerSettings.SplashScreen.backgroundColor = new Color(0.078f, 0.094f, 0.066f);
            PlayerSettings.defaultInterfaceOrientation = UIOrientation.AutoRotation;
            PlayerSettings.allowedAutorotateToPortrait = PlayerSettings.allowedAutorotateToPortraitUpsideDown = false;
            PlayerSettings.allowedAutorotateToLandscapeLeft = PlayerSettings.allowedAutorotateToLandscapeRight = true;
            foreach (var to in new[] { NamedBuildTarget.Android, NamedBuildTarget.WebGL })
            {
                PlayerSettings.SetScriptingBackend(to, ScriptingImplementation.IL2CPP);
                PlayerSettings.SetManagedStrippingLevel(to, ManagedStrippingLevel.Medium);
                PlayerSettings.SetIl2CppCompilerConfiguration(to, Il2CppCompilerConfiguration.Release);
            }
            PlayerSettings.SetApplicationIdentifier(NamedBuildTarget.Android, "game.gunfire.unity");
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel25;
            PlayerSettings.Android.bundleVersionCode = 22;
            PlayerSettings.Android.renderOutsideSafeArea = true;
            // The same graphics interface as in the Godot trial, so that only the engines differ
            PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.Android, false);
            PlayerSettings.SetGraphicsAPIs(BuildTarget.Android, new[] { GraphicsDeviceType.OpenGLES3 });
            PlayerSettings.SetMobileMTRendering(NamedBuildTarget.Android, true);
            PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
            PlayerSettings.WebGL.exceptionSupport = Environment.GetEnvironmentVariable("TRACE") != null ? WebGLExceptionSupport.FullWithStacktrace : WebGLExceptionSupport.None;
            PlayerSettings.WebGL.debugSymbolMode = WebGLDebugSymbolMode.Off;
            PlayerSettings.WebGL.dataCaching = false;
            PlayerSettings.WebGL.nameFilesAsHashes = false;
            PlayerSettings.WebGL.initialMemorySize = 256;
            PlayerSettings.WebGL.powerPreference = WebGLPowerPreference.HighPerformance;
            PlayerSettings.WebGL.template = "PROJECT:Gunfire";
            Icons();
            Pictures();
            Audio();

            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            RenderSettings.ambientMode = AmbientMode.Flat;
            RenderSettings.skybox = null;
            new GameObject("Main").AddComponent<Main>();
            Directory.CreateDirectory("Assets/Scenes");
            EditorSceneManager.SaveScene(scene, Scene);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(Scene, true) };
            AssetDatabase.SaveAssets();
            Debug.Log("prepared");
        }

        static void ResourceReloader(UniversalRendererData d) => EditorUtility.SetDirty(d);

        static void Icons()
        {
            Texture2D T(string n)
            {
                var a = (TextureImporter)AssetImporter.GetAtPath($"Assets/Icons/{n}.png");
                if (a.textureCompression != TextureImporterCompression.Uncompressed) { a.textureCompression = TextureImporterCompression.Uncompressed; a.mipmapEnabled = false; a.SaveAndReimport(); }
                return AssetDatabase.LoadAssetAtPath<Texture2D>($"Assets/Icons/{n}.png");
            }
            var to = NamedBuildTarget.Android;
            var both = PlayerSettings.GetPlatformIcons(to, AndroidPlatformIconKind.Adaptive);
            foreach (var i in both) i.SetTextures(T("back"), T("front"));
            PlayerSettings.SetPlatformIcons(to, AndroidPlatformIconKind.Adaptive, both);
            var one = PlayerSettings.GetPlatformIcons(to, AndroidPlatformIconKind.Legacy);
            foreach (var i in one) i.SetTexture(T("icon"));
            PlayerSettings.SetPlatformIcons(to, AndroidPlatformIconKind.Legacy, one);
        }

        /// Short sounds lie ready in memory. Music is unpacked while it plays.
        static void Audio()
        {
            foreach (var f in AssetDatabase.FindAssets("t:AudioClip", new[] { "Assets/Resources/Baked" }).Select(AssetDatabase.GUIDToAssetPath))
            {
                var a = (AudioImporter)AssetImporter.GetAtPath(f);
                var q = a.defaultSampleSettings;
                bool music = f.EndsWith(".ogg");
                var load = music ? AudioClipLoadType.CompressedInMemory : AudioClipLoadType.DecompressOnLoad;
                var format = music ? AudioCompressionFormat.Vorbis : AudioCompressionFormat.ADPCM;
                if (q.loadType == load && q.compressionFormat == format) continue;
                q.loadType = load;
                q.compressionFormat = format;
                q.quality = 0.5f;
                q.preloadAudioData = true;
                a.defaultSampleSettings = q;
                a.SaveAndReimport();
            }
        }

        /// One sheet with pictures side by side becomes a stack that a shader picks from.
        static void Stack(string name, int columns, int rows, int aniso)
        {
            var a = (TextureImporter)AssetImporter.GetAtPath("Assets/Resources/Baked/" + name);
            var s = new TextureImporterSettings();
            a.ReadTextureSettings(s);
            if (s.textureShape == TextureImporterShape.Texture2DArray && s.flipbookRows == rows && a.maxTextureSize == 8192) return;
            s.textureShape = TextureImporterShape.Texture2DArray;
            s.flipbookColumns = columns;
            s.flipbookRows = rows;
            s.sRGBTexture = true;
            s.mipmapEnabled = true;
            s.wrapMode = TextureWrapMode.Repeat;
            s.filterMode = FilterMode.Bilinear;
            s.aniso = aniso;
            s.alphaSource = TextureImporterAlphaSource.None;
            a.SetTextureSettings(s);
            a.maxTextureSize = 8192;
            a.textureCompression = TextureImporterCompression.Compressed;
            var q = a.GetPlatformTextureSettings("Android");
            q.overridden = true;
            q.maxTextureSize = 8192;
            q.format = TextureImporterFormat.ASTC_6x6;
            a.SetPlatformTextureSettings(q);
            a.SaveAndReimport();
        }

        static void Pictures()
        {
            Stack("surfaces.png", 8, 8, 1);
            Stack("people.jpg", 4, 3, 2);
            TextureImporter a = (TextureImporter)AssetImporter.GetAtPath("Assets/Resources/Baked/logo.png");
            if (a.npotScale != TextureImporterNPOTScale.None)
            {
                a.npotScale = TextureImporterNPOTScale.None;
                a.alphaIsTransparency = true;
                a.mipmapEnabled = true;
                a.wrapMode = TextureWrapMode.Clamp;
                a.textureCompression = TextureImporterCompression.Uncompressed;
                a.SaveAndReimport();
            }
            // The game copies these into one picture with everything flat
            a = (TextureImporter)AssetImporter.GetAtPath("Assets/Resources/Baked/icons.png");
            if (a.isReadable) return;
            a.isReadable = true;
            a.mipmapEnabled = false;
            a.npotScale = TextureImporterNPOTScale.None;
            a.textureCompression = TextureImporterCompression.Uncompressed;
            a.SaveAndReimport();
        }

        static void Run(BuildTarget to, string path, int subtarget = 0)
        {
            var r = BuildPipeline.BuildPlayer(new BuildPlayerOptions { scenes = new[] { Scene }, target = to, targetGroup = BuildPipeline.GetBuildTargetGroup(to), locationPathName = path, subtarget = subtarget });
            Debug.Log($"built {path}: {r.summary.result}, {r.summary.totalSize / 1e6:0.0} MB in {r.summary.totalTime.TotalSeconds:0} s");
            if (r.summary.result != BuildResult.Succeeded) EditorApplication.Exit(1);
        }

        public static void Android()
        {
            PlayerSettings.Android.useCustomKeystore = true;
            PlayerSettings.Android.keystoreName = Environment.GetEnvironmentVariable("KEYSTORE");
            PlayerSettings.Android.keystorePass = PlayerSettings.Android.keyaliasPass = Environment.GetEnvironmentVariable("KEYPASS");
            PlayerSettings.Android.keyaliasName = "unity";
            try { Run(BuildTarget.Android, "build/gunfire-unity.apk"); }
            finally { PlayerSettings.Android.useCustomKeystore = false; PlayerSettings.Android.keystoreName = PlayerSettings.Android.keyaliasName = ""; }
        }

        /// Phones and computers read different packed pictures, so there are two files with data. The page takes the one that fits.
        public static void Web()
        {
            // The page may be asked for one kind only while something is being tried out
            var only = Environment.GetEnvironmentVariable("ONLY");
            if (only != "dxt") Web(WebGLTextureSubtarget.ASTC, TextureImporterFormat.ASTC_6x6, "astc");
            if (only != "astc") Web(WebGLTextureSubtarget.DXT, TextureImporterFormat.DXT1, "dxt");
            foreach (var kind in new[] { "astc", "dxt" }) if (File.Exists($"build/{kind}.data")) File.Copy($"build/{kind}.data", $"build/web/Build/{kind}.data", true);
        }

        static void Web(WebGLTextureSubtarget to, TextureImporterFormat format, string name)
        {
            EditorUserBuildSettings.webGLBuildSubtarget = to;
            // The format is spelled out, because the setting above alone left both files with the pictures for computers
            foreach (var n in new[] { "surfaces.png", "people.jpg" })
            {
                var a = (TextureImporter)AssetImporter.GetAtPath("Assets/Resources/Baked/" + n);
                var q = a.GetPlatformTextureSettings("WebGL");
                q.overridden = true;
                q.maxTextureSize = 8192;
                q.format = format;
                a.SetPlatformTextureSettings(q);
                a.SaveAndReimport();
            }
            Run(BuildTarget.WebGL, "build/web", (int)to);
            File.Delete($"build/{name}.data");
            File.Move("build/web/Build/web.data", $"build/{name}.data");
        }

        /// Bots play a match on every map without a picture, and the shop has to agree with the server.
        public static void Check()
        {
            var q = Pack.Load("Baked/men");
            var rules = new Rules(q.head);
            int bad = 0;
            foreach (var f in Directory.GetFiles("Assets/StreamingAssets/maps", "*.bin").OrderBy(f => f))
            {
                var p = new Pack(File.ReadAllBytes(f));
                bad += Trial.Play(Path.GetFileNameWithoutExtension(f), new Match(new Valley(p), rules, Pack.L(p.head["names"]), 3), t => Debug.Log(t));
            }
            var wrong = new Bag(Item.Read(q.head["items"])).Trial();
            if (wrong != null) { bad++; Debug.Log(wrong); }
            Debug.Log(bad > 0 ? $"FAILED {bad}" : "passed");
            EditorApplication.Exit(bad > 0 ? 1 : 0);
        }
    }
}
