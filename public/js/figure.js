// The person who paints: a whole body with real measures. His bones never change length. To reach a place he steps, leans, crouches or stands on his toes.
// The bodies and clothes were made from MakeHuman models, see models/people/README.md. Space: millimetres, x right, y up, z towards the viewer, the tip of the tool at (0, 0, 0).
const Figure = (() => {
  const K = Skeleton, { add, dot, rot, mul, inv, axis } = K, { clamp } = Vision, mix = (a, b, t) => a + (b - a) * t, sub = (a, b) => add(a, b, -1), len = v => Math.hypot(...v), unit = v => { const l = len(v) || 1; return v.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], ONE = [0, 0, 0, 1];
  const PEOPLE = ['gogh', 'sahil'], made = {};
  // The file: a list of bones, and for every corner of the mesh its place, direction, place in the picture, bones, weights, colour and material.
  const load = who => made[who] ||= Promise.all([fetch(`models/people/${who}.bin`).then(r => { if (!r.ok) throw new Error('No figure'); return r.arrayBuffer(); }), new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('No figure')); i.src = `models/people/${who}.webp`; })]).then(([buf, picture]) => {
    const size = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))), n = h.n; let at = 4 + size; const take = (T, count) => { const v = new T(buf, at, count); at += Math.ceil(v.byteLength / 4) * 4; return v; };
    h.pos = take(Int16Array, n * 3); h.nor = take(Int8Array, n * 3); h.uv = take(Uint16Array, n * 2); h.joint = take(Uint8Array, n * 4); h.weight = take(Uint8Array, n * 4); h.col = take(Uint8Array, n * 4); h.mat = take(Uint8Array, n); h.index = take(Uint16Array, h.tris);
    h.picture = picture; h.who = who; h.id = Object.fromEntries(h.bones.map((b, i) => [b, i])); const d = (a, b) => len(sub(h.at[h.id[a]], h.at[h.id[b]])); h.arm = [d('upperarm_r', 'lowerarm_r'), d('lowerarm_r', 'hand_r')]; h.leg = [d('thigh_r', 'calf_r'), d('calf_r', 'foot_r')]; h.hips = h.at[h.id.pelvis]; h.shoulder = h.at[h.id.upperarm_r]; return h;
  }).catch(e => { delete made[who]; throw e; });

  // The turn that brings one pair of directions onto another: first `a` exactly, then `b` as well as it goes.
  const frame = (a, b) => { const x = unit(a), z = unit(cross(x, b)), y = cross(z, x); return [x, y, z]; };
  function between([a, b, c], [x, y, z]) { const m = [0, 1, 2].map(i => [0, 1, 2].map(j => x[i] * a[j] + y[i] * b[j] + z[i] * c[j])), t = m[0][0] + m[1][1] + m[2][2]; let q; // the matrix as a turn
    if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, s / 4]; } else { const i = m[0][0] > m[1][1] && m[0][0] > m[2][2] ? 0 : m[1][1] > m[2][2] ? 1 : 2, j = (i + 1) % 3, k = (i + 2) % 3, s = Math.sqrt(1 + m[i][i] - m[j][j] - m[k][k]) * 2; q = []; q[i] = s / 4; q[j] = (m[j][i] + m[i][j]) / s; q[k] = (m[k][i] + m[i][k]) / s; q[3] = (m[k][j] - m[j][k]) / s; } return q; }
  const blend = (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, q = a.map((v, i) => v * (1 - t) + b[i] * t * s), l = Math.hypot(...q); return q.map(v => v / l); };
  const swing = (a, b) => { a = unit(a); b = unit(b); const c = cross(a, b), w = 1 + dot(a, b), l = Math.hypot(...c, w) || 1; return w < 1e-4 ? axis(...unit(cross(a, [1, .1, 0])), Math.PI) : [...c.map(v => v / l), w / l]; };
  // Where the middle joint goes, for two bones of fixed length. pole: the side to which it bends.
  function bend(from, to, a, b, pole) { const v = sub(to, from), d = clamp(len(v), Math.abs(a - b) + 1, (a + b) * .9995), u = unit(v), k = (a * a + d * d - b * b) / (2 * a * d), side = unit(sub(pole, u.map(x => x * dot(pole, u)))); return add(add(from, u, a * k), side, a * Math.sqrt(Math.max(0, 1 - k * k))); }

  // s: what he remembers. tip: where the brush is. wrist: where his hand has to be, seen from the tip. Everything in millimetres; `floor` is the height of the floor.
  // above: he stands at a table and is seen from above. Then y is away from him over the table, and z is up.
  function place(s, B, { tip, wide, wrist, dt, above }) {
    const fresh = s.x === undefined, ease = t => fresh ? 1 : 1 - Math.exp(-dt / t), [a, b] = B.arm, most = (a + b) * .975, W = add(tip, wrist), tall = B.shoulder[1], spine = B.shoulder[1] - B.hips[1], half = Math.abs(B.shoulder[0]);
    if (above) { // He stands at the edge and bends over it. His shoulders stay behind the edge, so only his arms and the top of his head are over the picture.
      const lean = .86, reach = most * .93, edge = Math.min(-185, W[1] - 270), want = { x: W[0] - 90 - half, y: Math.max(edge, W[1] - reach) - spine * .7, lean };
      s.x = fresh ? want.x : mix(s.x, want.x, ease(.5)); s.y = fresh ? want.y : mix(s.y, want.y, ease(.5)); s.lean = lean; return;
    }
    // He stands left of the brush, so the painting stays in view. Near the left edge he stands on the other side and turns round.
    s.stand = tip[0] < (s.stand === -1 ? 760 : 560) && wide > 900 ? -1 : 1; const low = clamp((700 - tip[1]) / 600, 0, 1), left = s.stand > 0, turn = left ? .5 - .25 * low : -.95 + .3 * low, body = left ? -mix(255, 235, low) - half * Math.cos(turn) : mix(245, 215, low);
    const dx = body + half * Math.cos(turn), dz = left ? mix(215, 150, low) : 190, reach = Math.sqrt(Math.max(1e4, most * most - dx * dx - dz * dz)), high = W[1] + Math.min(reach, 250) > tall ? tall : clamp(W[1] + reach * .93, 560, tall), up = clamp(W[1] - reach - tall, 0, 125);
    const want = { x: W[0] + body, h: W[1] > tall + reach * .6 ? tall + up : high, turn }; s.x = fresh ? want.x : mix(s.x, want.x, ease(.55)); s.h = fresh ? want.h : mix(s.h, want.h, ease(.4)); s.turn = fresh ? turn : mix(s.turn, turn, ease(.5));
  }
  // All bones of this moment. side: the turn of the whole picture, for a person at another edge of the table.
  function pose(s, B, { tip, wrist, dt, above }) {
    const Q = [], P = [], { id, at } = B, up = above ? [0, 0, 1] : [0, 1, 0], W = add(tip, wrist), dir = (i, j) => sub(at[id[j]], at[id[i]]);
    const facing = above ? between([[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]]) : axis(0, 1, 0, Math.PI - s.turn), spine = B.shoulder[1] - B.hips[1];
    const drop = above ? 0 : B.shoulder[1] - s.h, lean = above ? s.lean : clamp(drop / 760, 0, 1) * .85 + .05, sink = above ? 0 : Math.max(-130, drop - spine * (1 - Math.cos(lean))), fwd = rot(facing, [0, 0, 1]), left = rot(facing, [1, 0, 0]);
    let hips = above ? [s.x, s.y, 235 - spine * .7] : [s.x, B.hips[1] - sink, 395]; hips = add(hips, fwd, above ? 0 : -spine * Math.sin(lean) * .55); const set = (n, q, p) => { Q[id[n]] = q; P[id[n]] = p; }, next = (n, q) => { const i = id[n], f = B.parent[i]; set(n, q, add(P[f], rot(Q[f], sub(at[i], at[f])))); };
    const build = () => { set('Root', facing, hips); const tilt = t => mul(axis(...left, t), facing); set('pelvis', tilt(lean * .45), hips); next('spine_01', tilt(lean * .7)); next('spine_02', tilt(lean * .95)); next('spine_03', tilt(lean * 1.12)); const chest = Q[id.spine_03]; next('clavicle_l', chest); next('clavicle_r', chest); next('upperarm_l', chest); next('upperarm_r', chest);
      const rise = clamp(dot(unit(sub(W, P[id.upperarm_r])), up), -.2, 1) * .38; next('clavicle_r', mul(axis(...fwd, -rise), chest)); next('upperarm_r', Q[id.clavicle_r]); }; build();
    const [a, b] = B.arm, most = (a + b) * .985; for (let i = 0; i < 2; i++) { const v = sub(W, P[id.upperarm_r]), d = len(v); if (d <= most) break; const go = v.map(x => x * (1 - most / d)); if (!above) go[1] = Math.max(go[1], -(hips[1] - 250)); hips = add(hips, go); s.x += go[0]; if (above) s.y += go[1]; else s.h += go[1]; build(); } // too far: the whole body goes, the arm stays as long as it is
    // An arm: the elbow hangs down and a little out.
    const limb = (x, goal, pole, lower, upper, end) => { const from = P[id[upper]], m = bend(from, goal, a, b, pole), hinge = cross(sub(m, from), sub(goal, m)), rest = cross(dir(upper, lower), dir(lower, end)), q1 = between(frame(dir(upper, lower), rest), frame(sub(m, from), hinge)), free = mul(swing(rot(Q[id[upper]], dir(upper, lower)), sub(m, from)), Q[id[upper]]); set(upper, blend(q1, free, .5), from); const q2 = between(frame(dir(lower, end), rest), frame(sub(goal, m), hinge)), free2 = mul(swing(rot(Q[id[upper]], dir(lower, end)), sub(goal, m)), Q[id[upper]]); set(lower, blend(q2, free2, .5), m); set(end, Q[id[lower]], goal); return m; };
    const right = left.map(v => -v), elbow = limb('r', W, add(add(up.map(v => v * (above ? -.5 : -1)), right, above ? 1 : .35), fwd, -.25), 'lowerarm_r', 'upperarm_r', 'hand_r');
    const pl = P[id.upperarm_l], hold = above ? add(add(add(pl, left, 120), fwd, 140), up, -Math.max(0, pl[2] - 52)) : add(add(add(pl, left, 105), up, -268 + 60 * lean), fwd, 168); s.sway = (s.sway || 0) + dt; const hand = add(hold, up, above ? 0 : 5 * Math.sin(s.sway * 1.1)); limb('l', hand, add(add(up.map(v => -v), left, .55), fwd, -.5), 'lowerarm_l', 'upperarm_l', 'hand_l');
    // The head turns to the brush, as far as a neck can.
    next('neck_01', mul(axis(...left, lean * .5), facing)); { const h = add(P[id.neck_01], up, 130), v = rot(inv(facing), sub(tip, h)), yaw = clamp(Math.atan2(v[0], Math.max(60, v[2])), -.95, .95), pitch = clamp(Math.atan2(-v[1], Math.hypot(v[0], v[2])), -.55, above ? .95 : .7), k = s.yaw === undefined ? 1 : 1 - Math.exp(-dt / .25); s.yaw = mix(s.yaw ?? yaw, yaw, k); s.pitch = mix(s.pitch ?? pitch, pitch, k); const look = f => mul(facing, mul(axis(0, 1, 0, s.yaw * f), axis(1, 0, 0, s.pitch * f))); next('neck_01', blend(mul(axis(...left, lean * .8), facing), look(.55), .6)); next('head', look(.92)); }
    // The legs: the feet stay where they are until he has to take a step.
    const [t, c] = B.leg, sole = B.at[id.foot_l][1], feet = s.feet ||= {}; for (const [n, x] of [['l', 1], ['r', -1]]) { const hip = `thigh_${n}`; next(hip, Q[id.pelvis]); const h = P[id[hip]], crouch = clamp(sink / 500, 0, 1);
      const spot = above ? add(add([h[0], h[1], h[2] - (t + c) * .8], fwd, -(t + c) * .52), left, x * 45) : add([h[0] + left[0] * x * (52 + 70 * crouch), sole, h[2] + left[2] * x * 60], fwd, n === 'l' ? 55 : -35), f = feet[n] ||= { at: spot, from: spot, t: 1 };
      if (above) f.at = spot; else { const off = Math.hypot(spot[0] - f.at[0], spot[2] - f.at[2]), other = feet[n === 'l' ? 'r' : 'l']; if (off > 520) { f.at = spot; f.t = 1; } if (f.t >= 1 && off > 125 && (other?.t ?? 1) >= 1) { f.from = f.at; f.t = 0; } if (f.t < 1) { f.t = Math.min(1, f.t + dt / .34); const e = f.t * f.t * (3 - 2 * f.t); f.at = f.from.map((v, i) => mix(v, spot[i], e)); f.at[1] = sole + 70 * Math.sin(Math.PI * e); } }
      const toes = Math.max(0, -sink) * .9 + crouch * 55, foot = add(f.at, [0, 1, 0], above ? 0 : toes), far = len(sub(foot, h)), goal = far > (t + c) * .998 ? add(h, unit(sub(foot, h)), (t + c) * .998) : foot, knee = bend(h, goal, t, c, add(add(fwd, left, x * mix(.25, n === 'l' ? 1.1 : .5, crouch)), up, .1));
      const thigh = `thigh_${n}`, calf = `calf_${n}`, ankle = `foot_${n}`, out = mul(facing, axis(0, 1, 0, x * mix(.16, .5, crouch))), hinge = rot(out, [1, 0, 0]), rest = [1, 0, 0]; set(thigh, between(frame(dir(thigh, calf), rest), frame(sub(knee, h), hinge)), h); set(calf, between(frame(dir(calf, ankle), rest), frame(sub(goal, knee), hinge)), knee);
      const raise = clamp(Math.asin(clamp((toes + (f.t < 1 ? 45 * Math.sin(Math.PI * f.t) : 0)) / 190, 0, .9)), 0, 1); set(ankle, mul(out, axis(1, 0, 0, raise)), goal); next(`ball_${n}`, out); }
    for (let i = 0; i < at.length; i++) if (!Q[i]) { const f = B.parent[i]; Q[i] = Q[f]; P[i] = add(P[f], rot(Q[f], sub(at[i], at[f]))); }
    return { Q, P, elbow, shoulder: P[id.upperarm_r], hand, arm: sub(hand, P[id.lowerarm_l]), up, fwd, left };
  }
  // The same bones, seen from the tip of the tool, for a picture that is turned by `side` quarter turns.
  function seen({ Q, P, ...o }, tip, side) { const q = axis(0, 0, 1, -side * Math.PI / 2), at = p => rot(q, sub(p, tip)), to = v => rot(q, v); return { Q: Q.map(x => mul(q, x)), P: P.map(at), hand: at(o.hand), arm: to(o.arm), up: to(o.up), fwd: to(o.fwd), left: to(o.left) }; }
  return { load, place, pose, seen, frame, between, PEOPLE };
})();
