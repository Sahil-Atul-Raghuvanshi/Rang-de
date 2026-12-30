// The bones of the hand: 25 joints, as in the model. Turns joint angles into positions, and bends fingers until they touch the tool.
// Space: x right, y up, z towards the viewer, in millimetres. The tip of the tool is at (0, 0, 0).
const Skeleton = (() => {
  const { cos, sin, hypot, exp } = Math;
  const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const inv = q => [-q[0], -q[1], -q[2], q[3]], axis = (x, y, z, a) => { const s = sin(a / 2); return [x * s, y * s, z * s, cos(a / 2)]; }, spin = v => { const a = hypot(...v); return a < 1e-9 ? [0, 0, 0, 1] : axis(v[0] / a, v[1] / a, v[2] / a, a); };
  const rot = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const FACE = [.5, .5, .5, .5].map((v, i) => [.5, -.5, .5, -.5][i]); // set by `load`: turns the model so its back faces the viewer and the fingers point up
  // The angles of a hand, in order: how it is turned (3), where the wrist is (3), the thumb (5), and three for each finger: sideways, knuckle, middle joint.
  const THUMB = 6, FINGER = [11, 14, 17, 20], COUNT = 23, ROOT = [6, 11, 16, 21]; // ROOT: the knuckle joint of each finger
  let rest = null, link = null;
  function load(joints) {
    rest = joints; const parent = [-1, 0, 1, 2, 3, 0, 5, 6, 7, 8, 0, 10, 11, 12, 13, 0, 15, 16, 17, 18, 0, 20, 21, 22, 23];
    link = rest.map((j, i) => i ? { of: parent[i], q: mul(inv(rest[parent[i]].q), j.q), p: rot(inv(rest[parent[i]].q), add(j.p, rest[parent[i]].p, -1)) } : null);
    // columns: model x to z, y to -y, z to x
    const m = [[0, 0, 1], [0, -1, 0], [1, 0, 0]], w = Math.sqrt(Math.max(0, 1 + m[0][0] + m[1][1] + m[2][2])) / 2; const q = w > .01 ? [(m[2][1] - m[1][2]) / (4 * w), (m[0][2] - m[2][0]) / (4 * w), (m[1][0] - m[0][1]) / (4 * w), w] : [Math.SQRT1_2, 0, Math.SQRT1_2, 0]; q.forEach((v, i) => FACE[i] = v);
  }
  const bend = (side, flex) => mul(axis(0, 1, 0, side), axis(1, 0, 0, -flex));
  // which: only these fingers (0 thumb, 1 index, 2 middle, 3 ring, 4 little), on top of joints that are known already
  function pose(a, which = [0, 1, 2, 3, 4], J = []) {
    const put = (i, turn) => { const l = link[i], b = J[l.of], q = mul(b.q, l.q); J[i] = { q: turn ? mul(q, turn) : q, p: add(b.p, rot(b.q, l.p)) }; };
    if (!J[0]) J[0] = { q: mul(spin(a.slice(0, 3)), mul(FACE, rest[0].q)), p: a.slice(3, 6) };
    for (const f of which) if (!f) { put(1, mul(bend(a[6], a[7]), axis(0, 0, 1, a[8]))); put(2, bend(0, a[9])); put(3, bend(0, a[10])); put(4); }
      else { const k = FINGER[f - 1], i = ROOT[f - 1]; put(i - 1); put(i, bend(a[k], a[k + 1])); put(i + 1, bend(0, a[k + 2])); put(i + 2, bend(0, a[k + 2] * .55)); put(i + 3); }
    return J;
  }
  // The pad of a finger: the soft side, a little before its tip.
  const PAD = [[0, -8.5, 6], [0, -6.8, 5], [0, -7, 5], [0, -6.6, 5], [0, -5.8, 4]], TIP = [4, 9, 14, 19, 24];
  const pad = (J, f) => add(J[TIP[f]].p, rot(J[TIP[f]].q, PAD[f])), padFace = (J, f) => rot(J[TIP[f]].q, [0, -1, 0]);
  // Bones as rounded sticks: used against bumping, and for the soft shadows between fingers. [from, to, thickness, finger]
  const STICKS = [[1, 2, 12, 0], [2, 3, 10, 0], [3, 4, 8.6, 0], [6, 7, 9, 1], [7, 8, 7.8, 1], [8, 9, 6.8, 1], [11, 12, 9.2, 2], [12, 13, 8, 2], [13, 14, 7, 2], [16, 17, 8.8, 3], [17, 18, 7.6, 3], [18, 19, 6.6, 3], [21, 22, 7.8, 4], [22, 23, 6.8, 4], [23, 24, 5.8, 4]];

  // Bend one finger so its pad reaches `goal`, staying close to the angles it has in `like`. A few small steps are enough, because the last moment is the start.
  function reach(a, like, f, goal, J, steps = 3) {
    const from = f ? FINGER[f - 1] : THUMB, n = f ? 3 : 5, slack = f ? [10, 5, 5] : [9, 9, 14, 7, 7];
    for (let s = 0; s < steps; s++) {
      const p = pad(pose(a, [f], J), f), M = Array.from({ length: n }, () => new Float64Array(n + 1)), e = 1e-3, G = [];
      for (let i = 0; i < n; i++) { const v = a[from + i]; a[from + i] = v + e; G.push(add(pad(pose(a, [f], J), f), p, -1).map(v => v / e)); a[from + i] = v; }
      for (let i = 0; i < n; i++) { for (let k = 0; k < n; k++) M[i][k] = dot(G[i], G[k]); M[i][i] += slack[i] ** 2; M[i][n] = dot(G[i], add(goal, p, -1)) + slack[i] ** 2 * (like[from + i] - a[from + i]); }
      for (let i = 0; i < n; i++) for (let r = 0; r < n; r++) if (r !== i) { const k = M[r][i] / M[i][i]; for (let c = i; c <= n; c++) M[r][c] -= k * M[i][c]; }
      for (let i = 0; i < n; i++) a[from + i] += Math.max(-.3, Math.min(.3, M[i][n] / M[i][i]));
    }
    pose(a, [f], J);
  }
  return { load, pose, pad, padFace, reach, mul, inv, axis, spin, rot, add, dot, STICKS, TIP, COUNT, rest: () => rest, face: () => FACE };
})();
