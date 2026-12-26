using System;
using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    [Flags]
    public enum Keys { None = 0, Fire = 1, Jump = 2, Reload = 4, Hold = 8, Toss = 16, Zoom = 32, Slide = 64, Skill = 2048, Crouch = 4096, Use = 8192, Night = 16384 }

    /// A weapon somebody carries.
    public class Arm
    {
        public Gun w;
        public bool gold;
        public int ammo, spare;
        public int Mag => gold ? Mathf.RoundToInt(w.mag * 1.5f) : w.mag;
    }

    /// One person in the match, moved by a player or a bot. Follows src/sim/move.ts of the browser game.
    public class Fighter
    {
        /// Which weapon to take out, 1 to 3, and which grenade, travel in the bits above, as in the messages to the server.
        public const int NadeBits = 7, SlotBits = 9;
        public const float Radius = 0.45f, Body = 0.36f, Eye = 1.5f, Walk = 5.4f, Gravity = 18;
        /// How far away a jump turns into a vault, where it ends behind the fence, and how long it takes.
        const float Reach = 1.35f, Past = 0.8f;
        public const float Vault = 0.6f;
        /// Jetpack: how high it lifts the feet, how fast it climbs, and how much faster it is than walking.
        const float JetHigh = 3.9f, HoverHigh = 6.6f, JetClimb = 4.6f, JetSink = 3.6f, JetSpeed = 1.5f;

        // What somebody wants to do in one step
        public float mx, mz, aimYaw, aimPitch;
        public Keys keys;

        public int id, squad;
        public string name = "";
        public bool human;
        /// Nobody plays in this place, not even a bot.
        public bool gone;
        public Brain brain;

        public float x, y, z, vx, vy, vz, yaw, pitch;
        /// Where it was one step ago, for drawing between two steps.
        public Vector3 was;
        public float wasYaw, wasPitch;
        public bool ground = true;
        /// A jetpack is at work right now, and whether it only keeps its height.
        public bool lift, hover;
        public bool floats;
        /// The drone that is being steered, whether the skill was wanted a step ago, how long the clothes burn on, and who lit them.
        public Drone flies;
        public bool pressed;
        /// The vehicle they sit in and the seat, whether getting in or out was wanted a step ago, and the second weapon that a launcher replaced.
        public Car car;
        public int seat;
        public bool used;
        public Arm kept;
        /// The vehicle in the sight of a launcher, how far it has locked on from 0 to 1, the pause between two wheels, and work done on vehicles.
        public int locks;
        public float lockT, rolled, fixes;
        /// Somebody on the roof can be hit like everybody else, whoever sits inside cannot.
        public bool Exposed => car != null && car.make.open == seat;
        public bool Inside => car != null && car.make.open != seat;
        /// Hangs from a parachute, on the way to a place where one can stand.
        public bool chute;
        public Vector2 below;
        public float burn;
        public int burnBy;
        public int jumps;
        public bool held;
        public float slide, run, crouch, vault, cool, dash;

        public float hp = 100, armor;
        public bool alive = true, ready;
        /// Bombs left that stick to vehicles and walls.
        public int charges;
        /// Main weapon, second weapon and melee weapon, and which one is in the hands.
        public readonly List<Arm> packs = new();
        public int slot, at = -1, kills, deaths, assists, points, arm, nextArm, baseArm, chain;
        public Arm hand;
        /// The last weapon ran dry and this one came out by itself.
        public bool forced;
        /// Class now, the choice for the next life, and the last free one.
        public Kind kind, nextKind, baseKind;
        /// `act` is how long the skill of the class still works.
        public float reload, fire, heat, rush, slow, marked, blind, act, chainT, safe, hurt = 9, down, toss;
        /// Who hurt them, and when.
        public readonly Dictionary<int, float> hitBy = new();
        /// Grenades left of each kind.
        public readonly int[] nades = { 1, 1, 1, 1 };
        /// What somebody has turned into while hiding, counted from 1, and which way it is turned.
        public int lure;
        public float veer;
        float ledge;
        /// A grenade is in the hand and ready to be thrown, and which kind.
        public bool arming;
        public int nade;
        /// Nobody shoots with a grenade in the hand, nor in the moment after a throw.
        public bool Busy => arming || toss > 0.42f;

        public Vector3 Place => new Vector3(x, y, z);
        public float Low => Mathf.Max(slide > 0 ? 0.55f : 0, crouch * 0.55f);
        public Vector3 EyeAt => new Vector3(x, y + Eye - Low, z);
        public float Sprint => Mathf.Clamp01((run - 0.5f) / 0.35f);
        public bool Has(Keys k) => (keys & k) != 0;
        /// Whether a skill works right now.
        public bool Uses(string id) => act > 0 && alive && kind.skill.id == id;
        /// Infiltrators see through smoke with their goggles on, and little else.
        public bool Night => kind.ninja && Has(Keys.Night);
        public bool Guarded => Uses("guard") || Uses("siege");
        /// Whether somebody at a place cannot make out this fighter.
        public bool Unseen(float px, float pz) => marked <= 0 && Uses("cloak") && Num.Long(px - x, pz - z) > 7;

        public void Born()
        {
            vx = vy = vz = slide = run = crouch = vault = dash = 0;
            jumps = 0;
            lift = hover = floats = false;
            ground = true;
            burn = 0;
            flies = null;
            car = null;
            chute = false;
            kept = null;
            locks = 0;
            lockT = rolled = 0;
        }

        /// Room that somebody needs above their feet, upright and with drawn-in legs or on their knees.
        const float Tall = 1.7f, Small = 1.15f;
        /// What there is to stand on at the last place that `Under` looked at, whether or not something is in the way.
        float stand;
        /// Kneels because there is no room to stand.
        bool cramped;

        /// Pieces of a house around a body: what it stands on, and whether something is in the way.
        bool Indoors(Valley v, int[] all, float px, float pz, float feet, float tall, ref float top)
        {
            bool blocked = false;
            foreach (int n in all)
            {
                var q = v.props[n];
                if (q.whole > 0 && q.tough <= 0) continue;
                float dx = Mathf.Clamp(px, q.lo.x, q.hi.x) - px, dz = Mathf.Clamp(pz, q.lo.z, q.hi.z) - pz;
                if (dx * dx + dz * dz >= Body * Body) continue;
                if (q.hi.y <= feet + Valley.Step) top = Mathf.Max(top, q.hi.y);
                else if (q.lo.y < feet + tall) { blocked = true; ledge = Mathf.Max(ledge, q.hi.y); }
            }
            return blocked;
        }

        /// How far down the ceiling is above somebody who jumps.
        float Ceiling(Valley v, float feet)
        {
            float low = float.PositiveInfinity;
            for (int j = Mathf.FloorToInt((z - Body) / 2); j <= Mathf.FloorToInt((z + Body) / 2); j++)
                for (int i = Mathf.FloorToInt((x - Body) / 2); i <= Mathf.FloorToInt((x + Body) / 2); i++)
                {
                    if (i < 0 || j < 0 || i >= v.w || j >= v.h || v.home[j * v.w + i] is not { } all) continue;
                    foreach (int n in all)
                    {
                        var q = v.props[n];
                        if ((q.whole > 0 && q.tough <= 0) || q.lo.y < feet + Small) continue;
                        float dx = Mathf.Clamp(x, q.lo.x, q.hi.x) - x, dz = Mathf.Clamp(z, q.lo.z, q.hi.z) - z;
                        if (dx * dx + dz * dz < Body * Body) low = Mathf.Min(low, q.lo.y);
                    }
                }
            return low;
        }

        /// Height of what a body stands on, even where it does not fit.
        public float Stand(Valley v, float px, float pz, float feet) { Under(v, px, pz, feet); return stand; }

        /// No room for a body.
        public const float None = -90;

        /// Height of the floor under a body, or `None` when something is in the way.
        public float Under(Valley v, float px, float pz, float feet, float tall = Small)
        {
            ledge = -99;
            stand = 0;
            int c = v.CellAt(px, pz);
            float lift = v.Lift(px, pz);
            if (c >= 0 && v.easy[c] != 0) return stand = v.floors[c] + lift;
            float top = lift;
            bool blocked = false;
            for (int j = Mathf.FloorToInt((pz - Radius) / 2); j <= Mathf.FloorToInt((pz + Radius) / 2); j++)
                for (int i = Mathf.FloorToInt((px - Radius) / 2); i <= Mathf.FloorToInt((px + Radius) / 2); i++)
                {
                    float high = i < 0 || j < 0 || i >= v.w || j >= v.h ? Valley.Wall : v.heights[j * v.w + i];
                    if (high == 0) continue;
                    if (high == Valley.Wall && i >= 0 && j >= 0 && i < v.w && j < v.h && v.home[j * v.w + i] is { } all) { blocked |= Indoors(v, all, px, pz, feet, tall, ref top); continue; }
                    float dx = Mathf.Clamp(px, i * 2f, i * 2f + 2) - px, dz = Mathf.Clamp(pz, j * 2f, j * 2f + 2) - pz;
                    if (dx * dx + dz * dz >= Radius * Radius) continue;
                    if (high == Valley.Wall || high + lift > feet + Valley.Step) { blocked = true; ledge = Mathf.Max(ledge, high + lift); }
                    else top = Mathf.Max(top, high + lift);
                }
            stand = top;
            return blocked ? None : top;
        }

        /// Whether a step runs into a fence. Moving away from one is always possible.
        bool Fenced(Valley v, float nx, float nz)
        {
            int c = v.CellAt(nx, nz);
            if (c >= 0 && v.easy[c] != 0) return false;
            if (!v.FenceNear(nx, nz, 0.36f) || y >= v.fenceTop) return false;
            return v.fenceD < Num.Long(v.fenceAt.x - x, v.fenceAt.y - z) - 1e-6f;
        }

        /// Starts a vault when there is a fence ahead with room behind it.
        bool Over(Valley v, float dx, float dz)
        {
            for (int k = 0; k < 2; k++)
            {
                if (!v.FenceNear(x + dx * 0.8f * k, z + dz * 0.8f * k, Reach)) continue;
                bool along = v.fenceX;
                float top = v.fenceTop, way = along ? v.fenceAt.y - z : v.fenceAt.x - x, d = Mathf.Abs(way);
                float nx = along ? 0 : way < 0 ? -1 : 1, nz = along ? way < 0 ? -1 : 1 : 0;
                if (d > Reach || d < 0.05f || dx * nx + dz * nz < 0.45f || top - y > 1.2f || top - y < 0.2f) continue;
                if (!v.FenceNear(x + nx * d, z + nz * d, 0.3f) || v.fenceX != along) continue;
                float far = d + Past, tx = x + nx * far, tz = z + nz * far;
                if (Mathf.Abs(v.FloorAt(tx, tz) - v.FloorAt(x, z)) > Valley.Step) continue;
                if (Under(v, x + nx * d, z + nz * d, y) < None || Under(v, tx, tz, y) < None || v.FenceNear(tx, tz, 0.36f)) continue;
                vault = Vault;
                vx = nx * far / Vault;
                vz = nz * far / Vault;
                vy = run = crouch = dash = 0;
                jumps = 1;
                ground = false;
                slide = Mathf.Min(0, slide);
                return true;
            }
            return false;
        }

        /// Every kick off a wall counts like this many jumps, so that three of them are the end.
        const int Kicks = 4;

        /// Pushes off a wall close by, up and away from it.
        bool Kick(Valley v)
        {
            float px = 0, pz = 0;
            for (int n = 0; n < 4; n++)
            {
                float dx = n == 0 ? 1 : n == 1 ? -1 : 0, dz = n == 2 ? 1 : n == 3 ? -1 : 0;
                if (Under(v, x + dx * 0.3f, z + dz * 0.3f, y) < None) { px -= dx; pz -= dz; }
            }
            float far = Num.Long(px, pz);
            if (far < 0.5f) return false;
            // What leads into the wall is lost, what leads along it stays
            px /= far;
            pz /= far;
            float into = Mathf.Min(0, vx * px + vz * pz);
            vx += px * (6.5f - into);
            vz += pz * (6.5f - into);
            vy = 7.8f;
            return true;
        }

        static float Arc(float k) => 0.62f * Mathf.Sin(Mathf.PI * Mathf.Clamp01(k));

        public void Move(Valley v, float speed, bool frozen, float dt)
        {
            float ix = frozen ? 0 : mx, iz = frozen ? 0 : mz, m = Num.Long(ix, iz);
            if (m > 1) { ix /= m; iz /= m; }
            float s = Mathf.Sin(yaw), k = Mathf.Cos(yaw);

            if (vault > 0)
            {
                cool = Mathf.Max(0, cool - dt);
                held = Has(Keys.Jump);
                float ax = x + vx * dt, az = z + vz * dt, from = 1 - vault / Vault;
                vault -= dt;
                if (vault < 1e-6f) vault = 0;
                if (Under(v, ax, az, y) < None) { vault = vx = vz = 0; return; }
                x = ax;
                z = az;
                y = Mathf.Max(v.FloorAt(ax, az), y + Arc(1 - vault / Vault) - Arc(from));
                return;
            }

            // Running straight ahead without shooting turns into a sprint
            bool straight = m > 0.9f && iz > 0.6f && !Has(Keys.Fire | Keys.Zoom | Keys.Crouch | Keys.Hold) && !frozen && !kind.heavy;
            run = straight ? Mathf.Min(0.85f, run + dt) : 0;
            crouch = Mathf.Clamp01(crouch + ((Has(Keys.Crouch) || cramped) && ground ? dt : -dt) / 0.16f);
            // The tank of a jetpack is `cool`: 0 is full. It only fills up on the ground.
            var skill = kind.skill;
            bool up = skill.jet && !frozen && cool < skill.cool && (Has(Keys.Skill) || (Has(Keys.Jump) && !ground));
            // Some of them hang in the air afterwards until the fuel is gone, and crouching brings them down for as long as they want
            floats = skill.hover && (up || (floats && !ground && !frozen && cool < skill.cool));
            hover = floats && !up;
            lift = up || hover;
            // Heavy weapons slow down whoever shoots or takes aim
            if (hand != null && Has(Keys.Fire | Keys.Zoom)) speed *= hand.w.walk;
            float pace = Walk * speed * (up ? JetSpeed : hover ? 1.2f : 1) * (1 + Sprint * 0.25f) * (1 - 0.52f * crouch);
            float tx = (ix * k - iz * s) * pace, tz = (-ix * s - iz * k) * pace, want = Num.Long(tx, tz);

            if (slide > 0)
            {
                slide -= dt;
                if (slide <= 0 || frozen || !ground) slide = -1.1f;
            }
            else if (slide < 0) slide = Mathf.Min(0, slide + dt);
            float fast = Num.Long(vx, vz);
            if (Has(Keys.Slide) && !kind.heavy && slide == 0 && ground && !frozen && fast > 3.6f)
            {
                float go = 9.4f * Mathf.Clamp(speed, 0.8f, 1.25f);
                slide = 0.65f;
                vx = (want > 1 ? tx / want : vx / fast) * go;
                vz = (want > 1 ? tz / want : vz / fast) * go;
            }

            if (!skill.jet || ground) cool = Mathf.Max(0, cool - dt);
            if (dash > 0)
            {
                dash -= dt;
                if (dash <= 1e-6f || frozen) { dash = 0; vx *= 0.4f; vz *= 0.4f; }
            }
            if (skill.dash && Has(Keys.Skill) && cool <= 0 && !frozen)
            {
                vx = (want > 1 ? tx / want : -s) * 17;
                vz = (want > 1 ? tz / want : -k) * 17;
                dash = 0.2f;
                cool = skill.cool;
                slide = Mathf.Min(0, slide);
            }

            float floorHere = v.FloorAt(x, z, y);
            int at = v.CellAt(x, z);
            bool inside = at >= 0 && v.home[at] != null;
            // In the air one draws in the legs, and climbs through windows that way
            cramped = ground && Under(v, x, z, y, Small) > None && Under(v, x, z, y, Tall) < None;
            float tall = !ground || cramped || slide > 0 || crouch > 0.5f ? Small : Tall;
            // 1 is ice, 2 a bounce pad
            int under = ground && y < floorHere + 0.1f ? v.kinds[Mathf.Max(0, v.CellAt(x, z))] : 0;
            float a = dash > 0 ? 0 : Mathf.Min(1, dt * (slide > 0 ? 1.5f : under == 1 ? 2.6f : ground ? 14 : lift ? 6 : 3.5f));
            vx += (tx - vx) * a;
            vz += (tz - vz) * a;

            bool jump = !frozen && Has(Keys.Jump), stood = ground;
            if (jump && (!held || !ground) && Over(v, want > 0.5f ? tx / want : -s, want > 0.5f ? tz / want : -k)) { held = true; return; }
            if (jump && !held && kind.ninja && !ground && jumps < Kicks * 3 && Kick(v)) jumps += Kicks;
            else if (jump && !held && !kind.heavy && (ground || (kind.ninja ? jumps % Kicks : jumps) < kind.jumps))
            {
                vy = kind.ninja ? 7.5f : 6.9f;
                jumps = ground ? 1 : jumps + 1;
                ground = false;
            }
            held = jump;
            if (lift)
            {
                cool = Mathf.Min(skill.cool, cool + dt * skill.cool / skill.time * (hover ? 0.42f : 1));
                vy = hover ? vy + ((Has(Keys.Slide | Keys.Crouch) ? -JetSink : Mathf.Sin(cool * 5) * 0.25f) - vy) * Mathf.Min(1, dt * 7) + Gravity * dt : Mathf.Min(JetClimb, vy + (Gravity + 16) * dt);
                ground = false;
                float top = Mathf.Max((skill.hover ? HoverHigh : JetHigh) + v.Hill(x, z), floorHere + 2);
                if (y > top - 1) vy = Mathf.Min(vy, (top - y) * 4 + Gravity * dt);
            }
            if (under == 2 && !frozen) { vy = 10.5f; jumps = 1; ground = false; }

            float wall = -99, nx = x + vx * dt;
            if (Under(v, nx, z, y, tall) > None && !Fenced(v, nx, z)) x = nx;
            else
            {
                if (Mathf.Abs(tx) > 1) wall = Mathf.Max(wall, ledge);
                vx = 0;
            }
            float nz = z + vz * dt;
            if (Under(v, x, nz, y, tall) > None && !Fenced(v, x, nz)) z = nz;
            else
            {
                if (Mathf.Abs(tz) > 1) wall = Mathf.Max(wall, ledge);
                vz = 0;
            }
            // Pull up onto a ledge when jumping against it
            float rise = wall - y;
            if (!ground && vy < 3.2f && wall > floorHere && wall - floorHere <= 2.21f && (wall - floorHere < 3.7f || inside) && rise > Valley.Step && rise <= 1.35f)
                vy = Mathf.Sqrt(2 * Gravity * (rise + 0.12f));

            if (dash > 0 && vy <= 0) vy = 0;
            else vy -= Gravity * dt;
            float feet = y;
            y += vy * dt;
            if (vy > 0)
            {
                float top = Ceiling(v, feet) - Tall;
                if (y > top) { y = Mathf.Max(feet, top); vy = 0; }
            }
            float f = Stand(v, x, z, feet);
            if (vy <= 0 && (y <= f || (stood && ground && y - f <= Valley.Step))) { y = f; vy = 0; ground = true; jumps = 0; }
            else ground = false;
        }
    }
}
