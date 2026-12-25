using UnityEngine;

namespace Gunfire
{
    /// A second, small camera high above the place where the player's own rockets come down.
    public class Above
    {
        /// How far around the place things are shown, how high the camera hangs, and how long it stays after the last rocket.
        public const float Room = 34, High = 38, Stay = 2.6f;
        /// Flashes and smoke are laid out for each of the two cameras, on these layers.
        public const int Main = 29, Own = 30;

        readonly Game game;
        readonly Camera camera;
        readonly RenderTexture sheet = new(512, 320, 24, RenderTextureFormat.ARGB32) { filterMode = FilterMode.Bilinear, name = "Above" };
        Vector3 at;
        float left;
        int frame;

        public bool On => left > 0;
        public Texture Picture => sheet;
        /// Rockets still in the air, and the seconds until the next one lands.
        public int Many { get; private set; }
        public float Next { get; private set; }
        /// From 0 to 1, how far the picture has faded in or out.
        public float Shown { get; private set; }

        public Above(Game g)
        {
            game = g;
            camera = new GameObject("Above", typeof(Camera)).GetComponent<Camera>();
            camera.enabled = false;
            camera.targetTexture = sheet;
            camera.clearFlags = CameraClearFlags.SolidColor;
            camera.backgroundColor = new Color(0.1f, 0.11f, 0.09f, 1);
            camera.nearClipPlane = 1;
            camera.farClipPlane = 140;
            camera.fieldOfView = 42;
            camera.aspect = 1.6f;
            camera.depth = -5;
            camera.cullingMask = ~(1 << Main);
        }

        public bool Sees(float x, float z) => On && Num.Long(x - at.x, z - at.z) < Room;

        /// Looks for rockets of whoever is watched. Comes before anything decides what is drawn.
        public void Update(float dt)
        {
            var sum = Vector3.zero;
            int many = 0;
            float next = float.PositiveInfinity;
            foreach (var s in game.fight.shells)
            {
                if (s.takes <= 0 || s.by != game.focus.id) continue;
                sum += s.to;
                many++;
                next = Mathf.Min(next, (1 - s.k) * s.takes);
            }
            Many = many;
            Next = next;
            // The first rockets need a few seconds: the picture comes shortly before they land
            if (many > 0 && (On || next < 2.4f))
            {
                var to = sum / many;
                to.y = game.valley.FloorAt(to.x, to.z);
                at = On ? Vector3.Lerp(at, to, Num.Ease(1.5f, dt)) : to;
                left = Stay;
            }
            else if (many == 0) left -= dt;
            Shown = Mathf.MoveTowards(Shown, left > 0.25f ? 1 : 0, dt * 4);
            if (!On) { camera.enabled = false; game.town.Also(at, 0); return; }
            // Every second picture is enough for something so small
            camera.enabled = frame++ % 2 == 0;
            var turn = Quaternion.Euler(-74, 0, 0);
            var eye = at + turn * new Vector3(0, 0, High);
            camera.transform.SetPositionAndRotation(eye, turn);
            camera.worldToCameraMatrix = Matrix4x4.TRS(eye, turn, Vector3.one).inverse;
            game.effects.Watch2(eye, turn * Vector3.right, turn * Vector3.up);
            game.town.Also(at, Room);
        }

        public void Close()
        {
            Object.Destroy(camera.gameObject);
            sheet.Release();
            Object.Destroy(sheet);
        }
    }
}
