// Reads people of the Microsoft Rocketbox library (MIT), sets them on the joints of the game and writes their shapes down for people.py.
//   git clone --filter=blob:none https://github.com/microsoft/Microsoft-Rocketbox
//   node unity/tools/people.mjs <Rocketbox>/Assets/Avatars <folder for the raw shapes>
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';

Object.assign(globalThis, { window: globalThis, self: globalThis, document: { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) } });
const THREE = await import('three'), { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
// Some of them only lend a head, a suit or boots, see CAST in people.py
const [, , FROM, TO] = process.argv, NAMES = ['Military_Male_01', 'Medical_Female_03', 'Military_Male_04', 'Military_Male_05', 'Military_Male_03', 'Police_Male_02', 'Sports_Male_01', 'Military_Female_01', 'Sports_Female_02', 'Female_Adult_05', 'Fire_Male_07', 'Military_Male_06', 'Sports_Male_04'];
const pack = gunzipSync(readFileSync('src/client/assets/soldiers.gz')), men = JSON.parse(pack.subarray(4, 4 + pack.readUInt32LE(0))), J = Object.fromEntries(men.joints.map((n, i) => [n, i])), rest = men.bones.warden.map((p) => new THREE.Vector3(...p));

/** Their joints and ours. Their back is divided at other heights. */
const JOINT = (n) => {
  const side = /_L_/.test(n) ? 'Left' : /_R_/.test(n) ? 'Right' : '', k = n.replace(/^Bip01_?/, '').replace(/^[LR]_/, '');
  if (side) return J[side + (/^Clav/.test(k) ? 'Shoulder' : /^Upper/.test(k) ? 'Arm' : /^Forearm/.test(k) ? 'ForeArm' : /^(Hand|Finger)/.test(k) ? 'Hand' : /^Thigh/.test(k) ? 'UpLeg' : /^Calf/.test(k) ? 'Leg' : /^Foot/.test(k) ? 'Foot' : 'ToeBase')];
  return J[k === 'Neck' ? 'Neck' : k === 'Spine' ? 'Spine' : k === 'Spine1' || k === 'Spine2' ? 'Spine2' : k === '' || k === 'Pelvis' || k === 'Footsteps' ? 'Hips' : 'Head'];
};
/** A place in their figure in our metres. They look the other way. */
const ours = (v) => new THREE.Vector3(-v.x, v.y, -v.z).multiplyScalar(0.01);

for (const name of NAMES) {
  const file = readFileSync(resolve(FROM, /_Adult_/.test(name) ? 'Adults' : 'Professions', name, 'Export', `${name}.fbx`)), root = new FBXLoader().parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.length), ''); root.updateMatrixWorld(true);
  let mesh; const at = {}; root.traverse((o) => { if (o.isSkinnedMesh) mesh = o; if (o.isBone) at[o.name] = ours(o.getWorldPosition(new THREE.Vector3())); });
  const g = mesh.geometry, n = g.attributes.position.count, mats = [].concat(mesh.material).map((m) => m.name.replace(/^[a-z]+\d+_/, '')), of = new Uint8Array(n); for (const q of g.groups) of.fill(q.materialIndex, q.start, q.start + q.count);
  // Every limb is turned and stretched from its old joints to the new ones. The body stays as it is.
  const moves = rest.map(() => new THREE.Matrix4());
  const limb = (j, a, b, p, q) => {
    const u = b.clone().sub(a), v = q.clone().sub(p), k = v.length() / u.length(), axis = u.clone().normalize(), turn = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(axis, v.clone().normalize()));
    const [x, y, z] = axis.toArray(), s = k - 1, pull = new THREE.Matrix4().set(1 + s * x * x, s * x * y, s * x * z, 0, s * x * y, 1 + s * y * y, s * y * z, 0, s * x * z, s * y * z, 1 + s * z * z, 0, 0, 0, 0, 1);
    moves[j].makeTranslation(...p.toArray()).multiply(turn).multiply(pull).multiply(new THREE.Matrix4().makeTranslation(...a.clone().negate().toArray()));
  };
  for (const [s, w] of [['L', 'Left'], ['R', 'Right']]) {
    const b = (k) => at[`Bip01_${s}_${k}`], r = (k) => rest[J[w + k]], hip = b('Thigh').clone(); hip.y = r('UpLeg').y;
    moves[J[`${w}Shoulder`]].makeTranslation(...r('Arm').clone().sub(b('UpperArm')).multiplyScalar(0.5).toArray());
    limb(J[`${w}Arm`], b('UpperArm'), b('Forearm'), r('Arm'), r('ForeArm')); limb(J[`${w}ForeArm`], b('Forearm'), b('Hand'), r('ForeArm'), r('Hand'));
    moves[J[`${w}Hand`]].copy(moves[J[`${w}ForeArm`]]);
    limb(J[`${w}UpLeg`], hip, b('Calf'), r('UpLeg'), r('Leg')); limb(J[`${w}Leg`], b('Calf'), b('Foot'), r('Leg'), r('Foot'));
    for (const k of ['Foot', 'ToeBase']) moves[J[w + k]].makeTranslation(...r('Foot').clone().sub(b('Foot')).toArray());
  }
  const joint = mesh.skeleton.bones.map((b) => JOINT(b.name)), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), pull = new Float32Array(n * 22), p = new THREE.Vector3(), q = new THREE.Vector3(), sum = new THREE.Vector3(), m = new THREE.Matrix4(), side = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const w = pull.subarray(i * 22, i * 22 + 22); let all = 0;
    for (let k = 0; k < 4; k++) { const v = g.attributes.skinWeight.getComponent(i, k), j = joint[g.attributes.skinIndex.getComponent(i, k)]; if (j === undefined) continue; w[j] += v; all += v; }
    for (let j = 0; j < 22; j++) w[j] /= all;
    p.fromBufferAttribute(g.attributes.position, i).applyMatrix4(mesh.matrixWorld); p.copy(ours(p)); q.fromBufferAttribute(g.attributes.normal, i).transformDirection(mesh.matrixWorld); q.set(-q.x, q.y, -q.z);
    const e = m.elements.fill(0); for (let j = 0; j < 22; j++) if (w[j]) for (let k = 0; k < 16; k++) e[k] += moves[j].elements[k] * w[j];
    sum.copy(p).applyMatrix4(m); side.copy(q).applyMatrix3(new THREE.Matrix3().getNormalMatrix(m)).normalize();
    pos.set(sum.toArray(), i * 3); nor.set(side.toArray(), i * 3); uv.set([g.attributes.uv.getX(i), g.attributes.uv.getY(i)], i * 2);
  }
  writeFileSync(resolve(TO, `${name}.json`), JSON.stringify({ n, mats, head: at.Bip01_Head.toArray() })); writeFileSync(resolve(TO, `${name}.bin`), Buffer.concat([pos, nor, uv, pull, of].map((a) => Buffer.from(a.buffer)))); console.log(name, n / 3, mats.join(' '));
}
