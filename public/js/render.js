// Draws the hand and its tool in 3D with WebGL. No library is needed: there is one skinned mesh (the hand) and one mesh made of tubes (sleeve and tool).
// Space: 1 unit is about 1 mm of a real hand. x runs right, y up, z towards the viewer, and the tip of the tool is at (0, 0, 0).
const Render = (() => {
  // ---------- the hand model ----------
  let loading = null;
  const model = () => loading ||= fetch('models/hand/hand.glb').then(r => { if (!r.ok) throw new Error('No hand model'); return r.arrayBuffer(); }).then(read).catch(e => { loading = null; throw e; });
  function read(buf) {
    const n = new DataView(buf).getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, n))), bin = 28 + n;
    const get = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = { 5126: Float32Array, 5121: Uint8Array, 5123: Uint16Array }[a.componentType], size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type], from = bin + (v.byteOffset || 0) + (a.byteOffset || 0); return new T(buf.slice(from, from + a.count * size * T.BYTES_PER_ELEMENT)); };
    const p = j.meshes[0].primitives[0], at = p.attributes, mesh = { pos: get(at.POSITION).map(v => v * 1000), nor: get(at.NORMAL), joint: get(at.JOINTS_0), weight: get(at.WEIGHTS_0), index: get(p.indices) };
    return { mesh: refine(mesh), rest: j.skins[0].joints.map(i => ({ p: j.nodes[i].translation.map(v => v * 1000), q: j.nodes[i].rotation })) };
  }
  // Split every triangle in four and round the new corners outwards, so the outline of the hand is smooth.
  function refine({ pos, nor, joint, weight, index }) {
    const P = [...pos], N = [...nor], J = [...joint], W = [...weight], made = new Map(), out = [];
    const middle = (a, b) => {
      const key = a < b ? a * 65536 + b : b * 65536 + a; if (made.has(key)) return made.get(key); const id = P.length / 3, m = [0, 1, 2].map(k => (P[a * 3 + k] + P[b * 3 + k]) / 2), flat = v => { let d = 0; for (let k = 0; k < 3; k++) d += (m[k] - P[v * 3 + k]) * N[v * 3 + k]; return [0, 1, 2].map(k => m[k] - d * N[v * 3 + k]); }, u = flat(a), v = flat(b);
      const n = [0, 1, 2].map(k => N[a * 3 + k] + N[b * 3 + k]), l = Math.hypot(...n) || 1; for (let k = 0; k < 3; k++) { P.push(m[k] * .3 + (u[k] + v[k]) * .35); N.push(n[k] / l); }
      const mix = new Map(); for (const c of [a, b]) for (let k = 0; k < 4; k++) mix.set(J[c * 4 + k], (mix.get(J[c * 4 + k]) || 0) + W[c * 4 + k] / 2); const best = [...mix].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = best.reduce((t, x) => t + x[1], 0); for (let k = 0; k < 4; k++) { J.push(best[k]?.[0] || 0); W.push((best[k]?.[1] || 0) / sum); }
      made.set(key, id); return id;
    };
    for (let i = 0; i < index.length; i += 3) { const [a, b, c] = index.subarray(i, i + 3), d = middle(a, b), e = middle(b, c), f = middle(c, a); out.push(a, d, f, d, b, e, f, e, c, d, e, f); }
    return { pos: new Float32Array(P), nor: new Float32Array(N), joint: new Uint8Array(J), weight: new Float32Array(W), index: new Uint16Array(out) };
  }

  // ---------- light and materials ----------
  const HEAD = '#version 300 es\nprecision highp float;\n';
  const HAND_V = HEAD + `layout(location=0) in vec3 pos; layout(location=1) in vec3 nor; layout(location=2) in vec4 joint; layout(location=3) in vec4 weight;
    uniform mat4 bone[25]; uniform mat3 turn; uniform vec4 lens; out vec3 P, N, R, RN; out float fade;
    void main() { mat4 m = bone[int(joint.x)] * weight.x + bone[int(joint.y)] * weight.y + bone[int(joint.z)] * weight.z + bone[int(joint.w)] * weight.w;
      P = (m * vec4(pos, 1.)).xyz; N = mat3(m) * nor; R = pos; RN = nor; fade = 1.; vec3 q = turn * P; gl_Position = vec4(q.xy * lens.xy + lens.zw, -q.z / 3000., 1.); }`;
  const TUBE_V = HEAD + `layout(location=0) in vec3 pos; layout(location=1) in vec3 nor; layout(location=2) in vec4 col; layout(location=3) in float mat;
    uniform mat4 place; uniform mat3 turn; uniform float elbow, fore; uniform vec3 hinge; uniform vec4 lens; out vec3 P, N, L; out vec4 C; out float M;
    vec3 around(vec3 v, vec3 a, float t) { return v * cos(t) + cross(a, v) * sin(t) + a * dot(a, v) * (1. - cos(t)); }
    void main() { vec3 p = pos, n = nor;
      if (elbow > 0. && pos.y < 52. - fore) { // the sleeve follows a curve of 104 mm around the elbow, with the bone showing on the outside
        const float R = 104.; float A = fore - 52.; vec3 Y = vec3(0, 1, 0), a = normalize(hinge - Y * hinge.y), side = cross(a, Y); float s = -pos.y - A, t = elbow * min(s / R, 1.), k = elbow / R, rest = max(s - R, 0.), q = (s - R * .5) / 34.;
        vec3 ring = vec3(pos.x, 0., pos.z); float outer = max(0., -dot(normalize(ring + 1e-4), side)); ring *= 1. + outer * outer * .3 * min(1., elbow) * exp(-q * q); vec3 mid = -Y * A + (-Y * sin(t) + side * (1. - cos(t))) / k + (-Y * cos(t) + side * sin(t)) * rest;
        p = mid + around(ring, a, -t); n = around(nor, a, -t); }
      P = (place * vec4(p, 1.)).xyz; N = mat3(place) * n; L = pos; C = col; M = mat; vec3 q = turn * P; gl_Position = vec4(q.xy * lens.xy + lens.zw, -q.z / 3000., 1.); }`;
  const LIGHT = `uniform vec3 stickA[16], stickB[16]; uniform float stickR[16]; uniform mat3 turn; out vec4 color;
    const vec3 KEY = normalize(vec3(-.52, .62, .62)), RIM = normalize(vec3(.8, .25, .25));
    float hash(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
    float fbm(vec3 p) { return noise(p) * .55 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 3.) * .15; }
    // Fingers and tool shade each other: x is how much sky is left, y how much of the lamp.
    vec2 shade(vec3 p, vec3 n, vec3 l) { float sky = 1., sun = 1.;
      for (int i = 0; i < 16; i++) { float r = stickR[i]; if (r <= 0.) continue; vec3 a = stickA[i], ba = stickB[i] - a, pa = p - a; float bb = dot(ba, ba), h = clamp(dot(pa, ba) / bb, 0., 1.); vec3 d = h * ba - pa; float q = length(d); sky *= 1. - .85 * clamp(dot(n, d) / q, 0., 1.) * min(1., r * r / (q * q));
        vec3 o = pa + n * 2.5; float bd = dot(ba, l), oa = dot(ba, o), od = dot(l, o), t = clamp((bb * od * -1. + bd * oa) / max(bb - bd * bd, 1e-3), 4., 90.), s = clamp((oa + t * bd) / bb, 0., 1.); t = max(4., dot(s * ba - o, l)); float g = length(o + l * t - s * ba) - r * .92; sun = min(sun, smoothstep(-.35, 1., g / (t * .16 + .8))); }
      return vec2(sky, sun); }
    float ggx(vec3 n, vec3 v, vec3 l, float rough) { vec3 h = normalize(l + v); float a = rough * rough, d = max(dot(n, h), 0.); d = d * d * (a * a - 1.) + 1.; float nl = max(dot(n, l), 0.), nv = max(dot(n, v), .05), k = a * .5; return a * a / (3.1416 * d * d) * nl / (4. * (nl * (1. - k) + k) * (nv * (1. - k) + k)); }
    vec3 bump(vec3 p, vec3 n, float h) { vec3 x = dFdx(p), y = dFdy(p), a = cross(y, n), b = cross(n, x); float d = dot(x, a); vec3 g = sign(d) * (dFdx(h) * a + dFdy(h) * b); return normalize(abs(d) * n - g); }
    vec3 finish(vec3 c) { c = c * 1.08; c = c * (1. + c * .12) / (1. + c * .42); return pow(max(c, 0.), vec3(1. / 2.2)); }
  `;
  const HAND_F = HEAD + LIGHT + `in vec3 P, N, R, RN; in float fade; uniform vec3 jointP[25]; uniform mat3 jointR[25]; uniform float flex[25]; uniform vec3 paint;
    void main() {
      vec3 n = normalize(N), v = vec3(0, 0, 1) * turn, l = KEY * turn, rn = normalize(RN); float back = smoothstep(-.35, .5, rn.x), h = 0., crease = 0., red = 0., nail = 0., rim = 0., moon = 0., edge = 0.;
      for (int i = 2; i < 25; i++) { int k = i % 5; if (i > 4 && (k == 0 || k == 1)) continue; vec3 q = (R - jointP[i]) * jointR[i]; float far = length(q); if (far > 22.) continue; // place on the skin, seen from this joint: x across, y out of the back, z towards the wrist
        bool tip = i == 4 || k == 4 && i > 4;
        if (!tip) { float up = smoothstep(.5, 5., q.y), bow = q.z - q.x * q.x * .035, wide = 1. - smoothstep(4., 9., abs(q.x)), old = 1. - .6 * flex[i];
            crease += up * wide * old * exp(-bow * bow / 16.) * pow(.5 + .5 * sin(bow * 2.5 + noise(R * .6) * 2.), 3.); crease += (1. - smoothstep(-5., -1.5, q.y)) * exp(-pow(q.z - .5, 2.) / .7) * .9; red += .8 * up * exp(-far * far / 95.); h += up * .5 * exp(-dot(q.xz, q.xz) / 40.); }
        else { bool th = i == 4; float w = th ? 7. : i == 24 ? 4.4 : 5.5, len = th ? 7.5 : i == 24 ? 5. : 6.2, mid = th ? 5.2 : 4.6; vec2 e = vec2(q.x / w, (q.z - mid) / len); float s = pow(abs(e.x), 3.2) + pow(abs(e.y), e.y > 0. ? 2.4 : 3.4), up = smoothstep(.8, 2.6, q.y); float m = (1. - smoothstep(.86, 1.02, s)) * up;
          nail = max(nail, m); rim += up * exp(-pow((s - 1.06) / .2, 2.)); moon += m * smoothstep(.62, .86, e.y + e.x * e.x * -.35); edge += m * smoothstep(-.68, -.84, e.y - e.x * e.x * -.12); red += .75 * exp(-far * far / 120.); } }
      // tendons and veins on the back of the hand
      float palm = smoothstep(-26., -8., R.y) * (1. - smoothstep(38., 58., R.y)), veins = 0.; { float w = R.z + 4. * sin(R.y * .07 + 1.) + 3. * noise(R * .09); veins = back * palm * (exp(-pow((w - 9.) / 2.2, 2.)) + exp(-pow((w - 27. - R.y * .12) / 2., 2.)) * .8 + exp(-pow((w + 5. - R.y * .3) / 1.900, 2.)) * .6); }
      for (int i = 6; i < 22; i += 5) { vec3 a = jointP[i], b = vec3(33., 50., 9.); float t = clamp((R.y - a.y) / (b.y - a.y), 0., 1.), z = mix(a.z, b.z, t); h += back * .75 * exp(-pow((R.z - z) / 2.6, 2.)) * smoothstep(0., .12, t) * (1. - smoothstep(.45, .8, t)); }
      float pores = fbm(R * 1.7), tone = fbm(R * .13 + 4.); h += veins * .5 - crease * .42 - rim * .3 + nail * .45 + pores * .16 * (1. - nail); n = bump(P, n, h);
      vec3 dark = vec3(.43, .205, .105), pale = vec3(.62, .335, .215), skin = mix(pale, dark, back) * (.86 + .28 * tone) * (.95 + .1 * pores);
      skin = mix(skin, skin * vec3(1.12, .74, .66), clamp(red, 0., 1.) * .62); skin = mix(skin, skin * vec3(.86, .97, 1.02), clamp(veins, 0., 1.) * .3); skin *= 1. - .42 * clamp(crease, 0., 1.); skin *= 1. - .38 * clamp(rim, 0., 1.) * (1. - nail);
      vec3 plate = mix(vec3(.66, .36, .27), vec3(.8, .56, .46), clamp(moon, 0., 1.) * .7); plate = mix(plate, vec3(.86, .78, .68), clamp(edge, 0., 1.)); skin = mix(skin, plate, nail);
      vec2 s = shade(P, n, l); float nl = dot(n, l); vec3 soft = vec3(.42, .17, .1), lit = clamp((nl + soft) / (1. + soft), 0., 1.); lit *= mix(vec3(s.y), vec3(1.), vec3(.1, .02, .0)); // light travels through skin, so shadows turn red at the edge
      lit += vec3(.09, .018, .008) * smoothstep(.0, .5, s.y * (1. - s.y) * 4.) ; float up = dot(n, vec3(0, 1, 0) * turn) * .5 + .5; vec3 sky = mix(vec3(.3, .25, .22), vec3(.46, .49, .55), up) * mix(vec3(s.x), vec3(1.), vec3(.16, .05, .03));
      float glow = pow(1. - max(dot(n, v), 0.), 3.); vec3 c = skin * (lit * vec3(1.62, 1.54, 1.42) + sky + max(dot(n, RIM * turn), 0.) * .16 * s.x);
      float rough = mix(.52 + .1 * pores, .26, nail), shine = ggx(n, v, l, rough) * .045 + ggx(n, v, l, rough * .62) * .012; c += shine * s.y * mix(3.2, 5., nail) + glow * .09 * s.x * vec3(1., .9, .85) + nail * .035 * s.x * smoothstep(.3, .95, dot(reflect(-v, n), normalize(vec3(-.2, .9, .5)) * turn));
      color = vec4(finish(c), 1.); }`;
  const TUBE_F = HEAD + LIGHT + `in vec3 P, N, L; in vec4 C; in float M; uniform vec3 paint; uniform float stop;
    void main() {
      if (stop > 0. && L.y < -stop) discard; vec3 n = normalize(N), v = vec3(0, 0, 1) * turn, l = KEY * turn; if (dot(n, v) < 0.) n = -n; int m = int(M + .5); vec3 base = mix(C.rgb, paint, C.a); float rough = .75, spec = .04, h = 0.;
      if (m == 1) { rough = .22; base *= .92 + .16 * noise(vec3(L.xz * 1.2, L.y * .12)); } else if (m == 2) rough = .3; else if (m == 3 || m == 4) { float s = L.x * 1.5 + L.z * .8; h = noise(vec3(s, L.x * .6, L.y * .05)) * .8; base *= .6 + .7 * noise(vec3(s * 1.2, L.x * .5, L.y * .04)); if (m == 4) { h *= .55; base = mix(base, C.a > .5 ? paint : C.rgb, .62); rough = .3; } }
      else if (m == 5) { h = noise(L * vec3(.07, .045, .07)) * 1.8 + noise(L * .15) * .5; base *= .93 + .12 * noise(L * vec3(1.1, .5, 1.1)); rough = .9; } else if (m == 9) { // the coat: seams, stitches, and folds that hang from the shoulders and pull towards the raised arm
        float x = L.x + 205., y = L.y, down = smoothstep(-20., -170., y); vec2 pit = L.xy - vec2(-6., -96.); float ray = atan(pit.y, -pit.x), reach = exp(-dot(pit, pit) / 26000.) * smoothstep(12., 50., length(pit));
        float pull = sin(ray * 9. + noise(L * .02) * 3.) * reach, hang = sin(x * .052 + noise(vec3(x * .012, y * .006, 1.)) * 5.) * down, small = fbm(vec3(L.xy * .035, 2.));
        h = pull * 7. + hang * 6. + small * 8. + noise(L * vec3(.9, .9, .9)) * .3; base *= .86 + .1 * small + .1 * noise(L * .012) + .05 * sin(L.x * 2.4 + L.y * 2.4) * sin(L.x * 2.4 - L.y * 2.4) + .05 * hang + .05 * pull;
        float seam = exp(-pow(x - 2. * sin(y * .02), 2.) / 2.2) * step(y, 44.), yoke = exp(-pow(y + 62. - x * x * .00035, 2.) / 2.2) * step(abs(x), 212.), arm = exp(-pow(abs(x) - 192. + (y + 10.) * (y + 10.) * .0011, 2.) / 3.) * step(-120., y) * step(y, 40.), line = max(max(seam, yoke), arm); h -= line * 1.3; base *= 1. - .42 * line;
        base *= 1. - .5 * smoothstep(40., 95., y) * smoothstep(118., 40., abs(x)) - .3 * exp(-dot(vec2(abs(x) - 206., y + 120.), vec2(abs(x) - 206., y + 120.)) / 1400.); rough = .92; }
      else if (m == 10) { float pores = fbm(L * 1.3); h = pores * .25 + noise(L * vec3(.05, .35, .2)) * .5; base *= .82 + .26 * fbm(L * .07) + .08 * pores; base *= mix(vec3(1.), vec3(1.1, .8, .72), noise(L * .05) * .6); rough = .55; }
      else if (m == 8) { float r = length(L.xz), a = atan(L.z, L.x); h = .7 * sin(r * 1.1 + L.y * .9) + .4 * sin(a * 60.); base *= .8 + .2 * sin(r * 1.1 + L.y * .9) + .12 * sin(a * 60. + floor(r * .175) * 3.1) + .16 * noise(L * .09); } else if (m == 7) { h = noise(L * vec3(.35, .12, .35)) * 1.8; rough = .28; } else if (m == 6) base *= .82 + .3 * noise(vec3(L.xz * 1.6, L.y * .2)); else { h = noise(L * 1.1) * .35; base *= .9 + .18 * noise(L * .9); }
      n = bump(P, n, h); vec2 s = shade(P, n, l); float nl = max(dot(n, l), 0.), up = dot(n, vec3(0, 1, 0) * turn) * .5 + .5; vec3 sky = mix(vec3(.3, .27, .25), vec3(.5, .53, .58), up) * s.x, r = reflect(-v, n) * mat3(1.); float ry = dot(r, vec3(0, 1, 0) * turn), rx = dot(r, vec3(1, 0, 0) * turn), room = mix(.16, 1.05, smoothstep(-.25, .75, ry - rx * .45)), glow = pow(1. - max(dot(n, v), 0.), 4.);
      vec3 c; if (m == 2) { float band = smoothstep(.1, .3, rx + ry * .3) * (1. - smoothstep(.42, .62, rx + ry * .3)); c = base * ((room * 1.15 + band * .5) * mix(.35, 1., s.x) + nl * .25 * s.y + .1) + base * ggx(n, v, l, rough) * .5 * s.y; } else { c = base * (nl * s.y * vec3(1.62, 1.54, 1.42) + sky); c += (ggx(n, v, l, rough) * spec * 3.2 * s.y); if (m == 1 || m == 4 || m == 7) c += room * (.03 + .22 * glow) * s.x; if (m == 5) c += base * glow * .3; }
      if (m == 9) c *= .94; else if (m != 5) c *= m == 2 ? .72 : .74; color = vec4(finish(c), 1.); }`;

  const build = (g, vs, fs) => { const p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]]) { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(x)); g.attachShader(p, x); } g.linkProgram(p); const at = {}; return { p, at: n => at[n] ??= g.getUniformLocation(p, n) }; };
  // A picture surface of its own. scale: how many pixels one millimetre gets. Returns draw(pose, colour).
  async function view(canvas) {
    const { mesh, rest } = await model(), g = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true }); if (!g) throw new Error('No WebGL');
    let hand, tube, skin, arm, figure, tools; const K = Skeleton;
    const upload = (list, index) => { const a = g.createVertexArray(), made = []; g.bindVertexArray(a); list.forEach(([data, size, whole], i) => { const b = g.createBuffer(); made.push(b); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, data, g.STATIC_DRAW); g.enableVertexAttribArray(i); g.vertexAttribPointer(i, size, whole ? g.UNSIGNED_BYTE : g.FLOAT, false, 0, 0); }); const e = g.createBuffer(); made.push(e); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, e); g.bufferData(g.ELEMENT_ARRAY_BUFFER, index, g.STATIC_DRAW); g.bindVertexArray(null); return { a, n: index.length, free: () => { made.forEach(b => g.deleteBuffer(b)); g.deleteVertexArray(a); } }; };
    const shape = m => upload([[new Float32Array(m.pos), 3], [new Float32Array(m.nor), 3], [new Float32Array(m.col), 4], [new Float32Array(m.mat), 1]], new Uint16Array(m.index));
    const basis = q => [K.rot(q, [1, 0, 0]), K.rot(q, [0, 1, 0]), K.rot(q, [0, 0, 1])];
    function start() {
      hand = build(g, HAND_V, HAND_F); tube = build(g, TUBE_V, TUBE_F); skin = upload([[mesh.pos, 3], [mesh.nor, 3], [mesh.joint, 4, true], [mesh.weight, 4]], mesh.index); arm = shape(Shapes.sleeve()); figure = null; tools = new Map();
      g.useProgram(hand.p); g.uniform3fv(hand.at('jointP'), rest.flatMap(j => j.p)); g.uniformMatrix3fv(hand.at('jointR'), false, rest.flatMap(j => basis(j.q).flat())); g.enable(g.DEPTH_TEST); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    }
    start(); canvas.addEventListener('webglcontextlost', e => e.preventDefault()); canvas.addEventListener('webglcontextrestored', start);
    const matrix = (q, p, s = 1) => { const [x, y, z] = basis(q); return [...x.map(v => v * s), 0, ...y.map(v => v * s), 0, ...z.map(v => v * s), 0, ...p, 1]; };
    // pose: from hand.js. size: pixels for each millimetre. origin: where the tip is on the canvas, in pixels.
    function draw(pose, colour, size, [ox, oy]) {
      if (g.isContextLost()) return; const W = canvas.width, H = canvas.height, a = -pose.angle * Math.PI / 180, turn = [Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 1], lens = [2 * size / W, 2 * size / H, 2 * ox / W - 1, 1 - 2 * oy / H];
      g.viewport(0, 0, W, H); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      const J = pose.joints, sticks = [...K.STICKS.map(([i, k, r]) => [J[i].p, J[k].p, r]), pose.shaft || [[0, 0, 0], [0, 0, 0], 0]];
      const common = s => { g.useProgram(s.p); g.uniformMatrix3fv(s.at('turn'), false, turn); g.uniform4fv(s.at('lens'), lens); g.uniform3fv(s.at('stickA'), sticks.flatMap(k => k[0])); g.uniform3fv(s.at('stickB'), sticks.flatMap(k => k[1])); g.uniform1fv(s.at('stickR'), sticks.map(k => k[2])); };
      common(hand); g.uniformMatrix4fv(hand.at('bone'), false, J.flatMap((j, i) => { const q = K.mul(j.q, K.inv(rest[i].q)); return matrix(q, K.add(j.p, K.rot(q, rest[i].p), -1)); })); g.uniform1fv(hand.at('flex'), pose.flex); g.bindVertexArray(skin.a); g.drawElements(g.TRIANGLES, skin.n, g.UNSIGNED_SHORT, 0);
      common(tube); g.uniform1f(tube.at('elbow'), 0); g.uniform1f(tube.at('stop'), 0); g.uniform3fv(tube.at('paint'), colour.map(v => (v / 255) ** 2.2)); const put = (s, m) => { g.uniformMatrix4fv(tube.at('place'), false, m); g.bindVertexArray(s.a); g.drawElements(g.TRIANGLES, s.n, g.UNSIGNED_SHORT, 0); };
      const key = pose.tool + pose.end; if (!tools.has(key)) { if (tools.size > 12) { const [k, old] = tools.entries().next().value; old.forEach(s => s.free()); tools.delete(k); } tools.set(key, Shapes.tool(pose.tool, pose.end).map(shape)); }
      tools.get(key).forEach((s, i) => { const t = pose.parts[i] || pose.parts[0]; put(s, matrix(t.q, t.p, pose.scale)); }); g.uniform1f(tube.at('elbow'), pose.arm.bend); g.uniform1f(tube.at('stop'), pose.arm.stop || 0); g.uniform1f(tube.at('fore'), pose.arm.fore); g.uniform3fv(tube.at('hinge'), pose.arm.hinge); g.enable(g.CULL_FACE); g.cullFace(g.FRONT); put(arm, matrix(pose.arm.q, pose.arm.p)); g.disable(g.CULL_FACE);
      if (pose.painter) { // he stands upright, whichever way the hand is turned
        if (!figure) { const m = Shapes.painter(); figure = { body: shape(m.body), head: shape(m.head) }; } const { at, look } = pose.painter; g.uniformMatrix3fv(tube.at('turn'), false, [1, 0, 0, 0, 1, 0, 0, 0, 1]); g.uniform1fv(tube.at('stickR'), Array(16).fill(0)); g.uniform1f(tube.at('elbow'), 0); g.uniform1f(tube.at('stop'), 0);
        put(figure.body, matrix([0, 0, 0, 1], at)); put(figure.head, matrix(K.axis(0, 0, 1, look), K.add(at, Shapes.NECK)));
      } g.bindVertexArray(null);
    }
    return { draw, close: () => g.getExtension('WEBGL_lose_context')?.loseContext() };
  }
  return { model, view };
})();
