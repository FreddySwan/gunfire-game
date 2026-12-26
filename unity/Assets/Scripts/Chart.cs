using UnityEngine;
using UnityEngine.Rendering;

namespace Gunfire
{
    /// The map from straight above, taken of the place itself: ground, roofs, trees and shadows as they stand there. It is taken again
    /// some time after a wall has come down or a shell has torn up the ground.
    public class Chart
    {
        /// Points of the picture for each metre, and the most that one side may have.
        const float Fine = 7;
        const int Most = 1536;
        /// Seconds between two pictures of a place that keeps falling apart.
        const float Rest = 4;
        static readonly int WideId = Shader.PropertyToID("_Wide"), EyeId = Shader.PropertyToID("_WorldSpaceCameraPos"), SkyId = Shader.PropertyToID("_SkyLight"), SunId = Shader.PropertyToID("_SunLight");

        readonly Town town;
        readonly Vector2 room;
        readonly bool white;
        readonly CommandBuffer list = new() { name = "Chart" };
        readonly RenderTexture sheet;
        float wait;

        public Texture Picture => sheet;

        public Chart(Town t, Valley v)
        {
            town = t;
            white = v.white;
            room = new Vector2(v.w, v.h) * Valley.Cell;
            float k = Mathf.Min(Fine, Most / Mathf.Max(room.x, room.y));
            sheet = new RenderTexture(Mathf.RoundToInt(room.x * k), Mathf.RoundToInt(room.y * k), 0, RenderTextureFormat.ARGB32) { name = "Chart", useMipMap = true, autoGenerateMips = false, filterMode = FilterMode.Trilinear, wrapMode = TextureWrapMode.Clamp };
            Take();
        }

        public void Update(float dt)
        {
            wait -= dt;
            // The system may take pictures away while the game is in the background
            if (sheet.IsCreated() && !(town.changed && wait <= 0)) return;
            Take();
        }

        void Take()
        {
            town.changed = false;
            wait = Rest;
            const float high = 90;
            var fine = RenderTexture.GetTemporary(sheet.width, sheet.height, 24, RenderTextureFormat.ARGB32, RenderTextureReadWrite.Default, 4);
            var eye = new Vector3(room.x / 2, high, room.y / 2);
            Vector4 wide = Shader.GetGlobalVector(WideId), sky = Shader.GetGlobalVector(SkyId), sun = Shader.GetGlobalVector(SunId);
            // A small picture has to be brighter than the place, most of all at night. Snow is bright enough by day
            float more = Mathf.Clamp((white ? 1 : 1.45f) * 3 / (sky.x + sky.y + sky.z), 1, 2.6f);
            list.Clear();
            list.SetRenderTarget(fine);
            list.ClearRenderTarget(true, true, new Color(0.125f, 0.145f, 0.106f, 1));
            list.SetViewProjectionMatrices(Matrix4x4.TRS(eye, Quaternion.Euler(-90, 0, 0), Vector3.one).inverse, Matrix4x4.Ortho(-room.x / 2, room.x / 2, -room.y / 2, room.y / 2, 1, high + 30));
            list.SetGlobalVector(EyeId, eye);
            // No haze from up here, whatever the weather
            list.SetGlobalVector(WideId, new Vector4(wide.x, wide.y, 1e5f, 1));
            list.SetGlobalVector(SkyId, new Vector4(sky.x * more, sky.y * more, sky.z * more, sky.w));
            list.SetGlobalVector(SunId, sun * more);
            town.Everything((mesh, mat, at) => list.DrawMesh(mesh, at, mat, 0, 0));
            list.SetGlobalVector(WideId, wide);
            list.SetGlobalVector(SkyId, sky);
            list.SetGlobalVector(SunId, sun);
            Graphics.ExecuteCommandBuffer(list);
            Graphics.Blit(fine, sheet);
            sheet.GenerateMips();
            RenderTexture.active = null;
            RenderTexture.ReleaseTemporary(fine);
        }

        public void Remove()
        {
            sheet.Release();
            Object.Destroy(sheet);
            list.Release();
        }
    }
}
