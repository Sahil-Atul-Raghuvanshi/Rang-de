// The caricature: compares each face with an average one, pushes what is different further, and draws the result in black outlines.
const Caricature = (() => {
  const { clamp, blur } = Vision;
  const EYES = [[33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246], [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466]]; // from the outer corner, along the lower lid, back along the upper
  const BROWS = [[70, 63, 105, 66, 107, 55, 65, 52, 53, 46], [300, 293, 334, 296, 336, 285, 295, 282, 283, 276]];
  const LIPS = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185], MOUTH = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191];
  const NOSE = [129, 64, 98, 97, 2, 326, 327, 294, 358], JAW = [234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 454], OVAL = [...JAW, 356, 389, 251, 284, 332, 297, 338, 10, 109, 67, 103, 54, 21, 162, 127];

  // ---------- finding the points ----------
  let worker, waiting = null;
  function landmarks(base) {
    if (base.points) return base.points; if (!base.faces.length) return base.points = Promise.resolve({ faces: [] });
    worker ??= new Worker('js/landmarks.js', { type: 'module' }); waiting?.(new Error('Replaced by a newer photo'));
    const found = new Promise((yes, no) => {
      const mine = {}, end = (e, d) => { clearTimeout(t); if (waiting === quit) waiting = null; e ? no(e) : yes(d); }, quit = e => end(e), t = setTimeout(() => { worker?.terminate(); worker = null; end(new Error('The face points took too long')); }, 60000); waiting = quit;
      const id = landmarks.id = (landmarks.id || 0) + 1, w = worker; mine.id = id;
      w.addEventListener('message', function on({ data: d }) { if (d.id !== mine.id) return; w.removeEventListener('message', on); if (d.error && worker === w) { w.terminate(); worker = null; } end(d.error ? new Error(d.error) : null, d); });
      w.addEventListener('error', e => { if (worker === w) worker = null; end(new Error(e.message || 'The face points could not be loaded')); }, { once: true });
      const buf = base.full.data.slice().buffer; w.postMessage({ id, pixels: buf, w: base.W, h: base.H, boxes: base.faces }, [buf]);
    });
    base.points = found; found.catch(() => { if (base.points === found) base.points = null; }); return found; // a failure may be tried again
  }

  // ---------- what makes this face different ----------
  let mirror;
  function twins(avg) { // the matching point on the other half of the face
    if (mirror) return mirror; const n = avg.length / 3; mirror = new Uint16Array(n);
    for (let i = 0; i < n; i++) { let best = 1e9; for (let j = 0; j < n; j++) { const d = Math.hypot(avg[i * 3] + avg[j * 3], avg[i * 3 + 1] - avg[j * 3 + 1], avg[i * 3 + 2] - avg[j * 3 + 2]); if (d < best) { best = d; mirror[i] = j; } } } return mirror;
  }
  // Turn, scale and shift the average face onto this one (Horn's method), so that the way someone looks at the camera is not mistaken for their features.
  function align(avg, pts) {
    const n = avg.length / 3, A = i => [avg[i * 3], -avg[i * 3 + 1], -avg[i * 3 + 2]], ma = [0, 0, 0], mp = [0, 0, 0]; for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { ma[c] += A(i)[c] / n; mp[c] += pts[i][c] / n; }
    const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; let va = 0, vp = 0;
    for (let i = 0; i < n; i++) { const a = A(i); for (let r = 0; r < 3; r++) { va += (a[r] - ma[r]) ** 2; vp += (pts[i][r] - mp[r]) ** 2; for (let c = 0; c < 3; c++) M[r][c] += (a[r] - ma[r]) * (pts[i][c] - mp[c]); } }
    const [[a, b, c], [d, e, f], [g, h, k]] = M, N = [[a + e + k, f - h, g - c, b - d], [f - h, a - e - k, b + d, g + c], [g - c, b + d, e - a - k, f + h], [b - d, g + c, f + h, k - a - e]], big = Math.sqrt(va * vp) * 2; let q = [1, .01, .01, .01];
    for (let t = 0; t < 400; t++) { const v = N.map((r, i) => r.reduce((s, x, j) => s + x * q[j], 0) + big * q[i]), m = Math.hypot(...v); q = v.map(x => x / m); }
    const [w, x, y, z] = q, R = [[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)], [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]], s = Math.sqrt(vp / va);
    const turn = v => R.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]), back = v => [0, 1, 2].map(c => R[0][c] * v[0] + R[1][c] * v[1] + R[2][c] * v[2]);
    return { s, turn, differ: Array.from({ length: n }, (_, i) => { const m = back(pts[i].map((v, c) => (v - mp[c]) / s)), o = A(i); return m.map((v, c) => v - (o[c] - ma[c])); }) };
  }
  function moves(pts, avg, amount) { // how far each point travels, in pixels of the small picture
    const { s, turn, differ } = align(avg, pts), twin = twins(avg), far = 2.6;
    const push = differ.map((d, i) => { const t = differ[twin[i]], v = [d[0] * .65 - t[0] * .35, d[1] * .65 + t[1] * .35, 0].map(q => q * amount * 3.6), m = Math.hypot(...v); return v.map(q => q / (1 + m / far)); }); // mostly even on both sides, and never absurdly far
    const out = push.map(v => turn(v).map(q => q * s));
    for (const eye of EYES) { const c = [0, 1].map(k => eye.reduce((t, i) => t + pts[i][k], 0) / eye.length); for (const i of eye) for (const k of [0, 1]) out[i][k] += (pts[i][k] - c[k]) * .42 * amount; } // wide-awake eyes
    return out;
  }

  // ---------- bending the picture ----------
  // Every pixel of the caricature asks where in the photo it comes from. The answer is worked out on a coarse grid and filled in between.
  function bend(w, h, faces, avg, amount) {
    const G = 4, gw = Math.ceil(w / G) + 2, gh = Math.ceil(h / G) + 2, dx = new Float32Array(gw * gh), dy = new Float32Array(gw * gh);
    const heads = faces.map(p => { const xs = OVAL.map(i => p[i][0]), ys = OVAL.map(i => p[i][1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); return { p, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0, top: y0 - (y1 - y0) * .32 }; });
    for (const f of heads) {
      const size = Math.max(f.w, f.h * .8), near = Math.min(9, ...heads.filter(o => o !== f).map(o => Math.hypot(o.x - f.x, o.y - f.y) / size)); // in a crowd, heads grow less
      const g = 1 + .62 * amount * clamp((near - .9) / 1.2, 0, 1), edge = h * .015, top = Math.max(f.top, edge), pin = [clamp(f.x, w * .1, w * .9), g > 1.001 ? clamp((g * top - edge) / (g - 1), edge, f.y + f.h * .3) : f.y]; // hair stays inside the picture
      const cx = pin[0] + (f.x - pin[0]) * g, cy = pin[1] + (f.y - f.h * .12 - pin[1]) * g, rx = f.w * .72 * g, ry = f.h * .74 * g, reach = Math.min(2.1, Math.max(1.5, near));
      const d = moves(f.p, avg, amount), sigma = size * .09, stop = (sigma * 4) ** 2, at = d.map((v, i) => [f.p[i][0] + v[0], f.p[i][1] + v[1], v[0], v[1]]);
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        const X = x * G, Y = y * G, i = y * gw + x, r = Math.hypot((X - cx) / rx, (Y - cy) / ry); if (r > reach + .6) continue;
        const t = clamp((r - 1) / (reach - 1), 0, 1), k = 1 / g + (1 - 1 / g) * t * t * (3 - 2 * t), hx = pin[0] + (X - pin[0]) * k, hy = pin[1] + (Y - pin[1]) * k; let W = .04, a = 0, b = 0;
        for (const q of at) { const e = (hx - q[0]) ** 2 + (hy - q[1]) ** 2; if (e > stop) continue; const v = Math.exp(-e / (2 * sigma * sigma)); W += v; a += v * q[2]; b += v * q[3]; }
        dx[i] += hx - a / W - X; dy[i] += hy - b / W - Y;
      }
    }
    const from = (x, y) => { const X = clamp(x / G, 0, gw - 1.001), Y = clamp(y / G, 0, gh - 1.001), a = X | 0, b = Y | 0, u = X - a, v = Y - b, i = b * gw + a, mix = f => (f[i] * (1 - u) + f[i + 1] * u) * (1 - v) + (f[i + gw] * (1 - u) + f[i + gw + 1] * u) * v; return [x + mix(dx), y + mix(dy)]; };
    const to = (x, y) => { let X = x, Y = y; for (let t = 0; t < 40; t++) { const [a, b] = from(X, Y); X += (x - a) * .7; Y += (y - b) * .7; } return [X, Y]; }; // the other way round, by closing in on it
    return { from, to };
  }
  function pixels(src, W, H, k, from) { // smooth sampling. k: how much larger this picture is than the small one
    const out = new Uint8ClampedArray(src.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const p = from(x / k, y / k), X = clamp(p[0] * k, 0, W - 1.001), Y = clamp(p[1] * k, 0, H - 1.001), a = X | 0, b = Y | 0, u = X - a, v = Y - b, i = (b * W + a) * 4, j = i + W * 4, o = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) out[o + c] = (src[i + c] * (1 - u) + src[i + 4 + c] * u) * (1 - v) + (src[j + c] * (1 - u) + src[j + 4 + c] * u) * v; out[o + 3] = 255;
    } return out;
  }

  const inSmall = (faces, { w, h }) => faces.map(p => p.map(([x, y, z]) => [x * w, y * h, z * w]));
  // A quick look while the slider moves.
  function preview(base, found, amount) {
    const { w, h } = base, f = bend(w, h, inSmall(found.faces.filter(Boolean), base), found.average, amount); return new ImageData(pixels(base.small.data, w, h, 1, f.from), w, h);
  }
  // The analysed photo, bent into a caricature. Everything the planner needs is carried along, so the photo is not analysed again.
  function view(base, found, amount) {
    const { w, h, W, H, k, a } = base, seen = inSmall(found.faces.filter(Boolean), base); if (!seen.length) return { ...base, marks: [] };
    const { from, to } = bend(w, h, seen, found.average, amount), n = w * h, labels = new a.labels.constructor(n), luma = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = from(x, y), i = y * w + x, j = clamp(Math.round(p[1]), 0, h - 1) * w + clamp(Math.round(p[0]), 0, w - 1); labels[i] = a.labels[j]; luma[i] = a.luma[j]; }
    const faces = base.faces.map(f => { const m = (x, y) => { const p = to(x * w, y * h); return [p[0] / w, p[1] / h]; }, l = m(f.x - f.w / 2, f.y), r = m(f.x + f.w / 2, f.y), t = m(f.x, f.y - f.h / 2), b = m(f.x, f.y + f.h / 2); return { ...f, x: (l[0] + r[0]) / 2, y: (t[1] + b[1]) / 2, w: r[0] - l[0], h: b[1] - t[1], marks: f.marks.map(p => m(...p)) }; });
    const face = Vision.faceMap(faces, w, h), art = { ...a, labels, luma };
    return { ...base, a: art, faces, face, full: { data: pixels(base.full.data, W, H, k, from) }, small: { data: pixels(base.small.data, w, h, 1, from) }, lines: [], marks: seen.map(p => p.map(q => to(q[0], q[1]))) };
  }

  // ---------- drawing ----------
  const INK = [0, 0, 0], BACK = ['sky', 'cloud', 'mountain', 'sea', 'water', 'river', 'tree', 'grass', 'sand', 'snow', 'road', 'rock', 'ground', 'wall', 'floor', 'building', 'shape'];
  const ring = (x, y, r, n = 28) => Array.from({ length: n + 1 }, (_, i) => [x + Math.cos(i / n * 6.2832) * r, y + Math.sin(i / n * 6.2832) * r]);
  function curve(p) { let q = p; for (let t = 0; t < 3; t++) q = q.flatMap((a, i) => { const b = q[i + 1]; return b ? [...(i ? [] : [a]), [a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75], ...(i === q.length - 2 ? [b] : [])] : []; }); return q; }
  // One mark: a black line of even width, or a small solid shape (brow, pupil).
  function mark(ctx, s) {
    const draw = p => p.forEach((q, i) => i ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.save(); ctx.lineCap = ctx.lineJoin = 'round'; if (s.clip) { ctx.beginPath(); draw(s.clip); ctx.clip(); }
    ctx.beginPath(); ctx.fillStyle = ctx.strokeStyle = Painter.css(s.c, 0, 1); if (s.loops) { s.loops.forEach(draw); ctx.fill(); } else { draw(s.pts); ctx.lineWidth = s.r * 2; ctx.stroke(); } ctx.restore();
  }

  function hull(points) { // the outermost points, in order around the face
    const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = l => { const e = []; for (const q of l) { while (e.length > 1) { const a = e[e.length - 2], b = e[e.length - 1]; if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) >= 0) e.pop(); else break; } e.push(q); } return e.slice(0, -1); };
    return [...half(p), ...half(p.reverse())];
  }
  function inside(poly, w, h, visit) { // every pixel whose centre lies in the shape
    const ys = poly.map(p => p[1]); for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < Math.min(h, Math.max(...ys)); y++) {
      const Y = y + .5, cut = []; poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; if (a[1] > Y !== b[1] > Y) cut.push(a[0] + (Y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }); cut.sort((a, b) => a - b);
      for (let q = 0; q + 1 < cut.length; q += 2) for (let x = Math.max(0, Math.ceil(cut[q] - .5)); x < Math.min(w, cut[q + 1] - .5); x++) visit(y * w + x); }
  }

  // Divide the figure into closed areas, as in a colouring book, and return the borders between them.
  // A border can only end at another border or at the edge of the paper, so no line ever breaks off.
  function network(scene) {
    const { w, h, planes, labels, elements, marks } = scene, n = w * h, CHIN = 1000, OPEN = -9;
    // Behind a figure the paper stays white. Without one, everything is drawn.
    const front = new Set(elements.filter(e => !BACK.includes(e.kind)).map(e => e.id));
    for (const m of marks) { const p = m[1]; front.add(labels[clamp(Math.round(p[1]), 0, h - 1) * w + clamp(Math.round(p[0]), 0, w - 1)]); } // whoever has a face is a figure
    const own = Int16Array.from(labels, l => front.size && !front.has(l) ? -1 : scene.exact || !front.size ? l : 0); // in a photo, colour finds the border between a person and what they hold
    // The recognised outline can be a few pixels off, so near it the photo decides which side a pixel belongs to.
    if (!scene.exact && front.size) { const reach = blur(Float32Array.from(own, v => v < 0 ? 0 : 1), w, h, 4, 2); for (let i = 0; i < n; i++) if (reach[i] > .06 && reach[i] < .94) own[i] = OPEN; }
    const same = (a, b) => own[a] === own[b] || own[a] === OPEN || own[b] === OPEN;
    const soft = planes.map(p => blur(p, w, h, 1, 2)), lab = new Float32Array(n * 3), grad = new Float32Array(n), core = new Uint8Array(n), calm = new Uint8Array(n);
    for (let i = 0; i < n; i++) Vision.toLab(soft[0][i], soft[1][i], soft[2][i], lab, i * 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, l = x ? i - 1 : i, r = x < w - 1 ? i + 1 : i, u = y ? i - w : i, d = y < h - 1 ? i + w : i; let s = 0; for (let c = 0; c < 3; c++) s += (lab[r * 3 + c] - lab[l * 3 + c]) ** 2 + (lab[d * 3 + c] - lab[u * 3 + c]) ** 2; grad[i] = Math.sqrt(s); }
    // A face is one calm area, because its features are drawn separately. Its lower edge, from ear to ear, is always a line.
    marks.forEach((m, f) => {
      const votes = {}; let mine = -1; for (const p of m) { const v = own[clamp(Math.round(p[1]), 0, h - 1) * w + clamp(Math.round(p[0]), 0, w - 1)]; if (v >= 0) votes[v] = (votes[v] || 0) + 1; } for (const v in votes) if (mine < 0 || votes[v] > votes[mine]) mine = +v; if (mine < 0) return;
      const [l, r] = [m[234], m[454]], low = p => (p[1] - l[1]) * (r[0] - l[0]) - (p[0] - l[0]) * (r[1] - l[1]) >= 0;
      inside(hull([...JAW, ...BROWS.flat(), ...EYES.flat()].map(i => m[i])), w, h, i => { own[i] = mine; grad[i] = 0; calm[i] = f + 1; });
      inside(hull(m.slice(0, 468)), w, h, i => { if (low([i % w + .5, Math.floor(i / w) + .5])) { own[i] = mine; grad[i] = 0; calm[i] = core[i] = f + 1; } });
      // The forehead belongs to the face as far as its skin goes. Hair that falls over it does not.
      const skin = [0, 1, 2].map(c => { const v = [m[9], m[151], m[108], m[337], m[50], m[280]].map(t => lab[(clamp(Math.round(t[1]), 0, h - 1) * w + clamp(Math.round(t[0]), 0, w - 1)) * 3 + c]).sort((a, b) => a - b); return (v[2] + v[3]) / 2; });
      const todo = [], over = new Uint8Array(n); inside(hull(m.slice(0, 468)), w, h, i => { over[i] = 1; if (calm[i] === f + 1) todo.push(i); });
      while (todo.length) { const i = todo.pop(), x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && over[j] && !calm[j] && Math.hypot(...skin.map((v, c) => (lab[j * 3 + c] - v) * (c ? 1 : .6))) < 15) { calm[j] = f + 1; own[j] = mine; grad[j] = 0; todo.push(j); } }
    });
    const low = new Uint8Array(n); marks.forEach((m, f) => { const [l, r] = [m[234], m[454]], L = Math.hypot(r[0] - l[0], r[1] - l[1]) || 1; for (let i = 0; i < n; i++) if (((Math.floor(i / w) + .5 - l[1]) * (r[0] - l[0]) - (i % w + .5 - l[0]) * (r[1] - l[1])) / L > 1.5) low[i] = 1; });

    // Start from many small basins and join neighbours, weakest border first.
    const root = Int32Array.from({ length: n }, (_, i) => i), find = i => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; }, first = {};
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (calm[i]) { const f = calm[i]; first[f] === undefined ? first[f] = i : root[find(i)] = find(first[f]); continue; }
      let best = i; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, j = Y * w + X; if (X < 0 || Y < 0 || X >= w || Y >= h || own[j] !== own[i] || calm[j]) continue; if (grad[j] < grad[best] || (grad[j] === grad[best] && j < best)) best = j; } if (best !== i) root[find(i)] = find(best); }
    const area = new Map(), near = new Map(), tone = new Map(), faces = new Set(); for (let i = 0; i < n; i++) { const a = find(i); area.set(a, (area.get(a) || 0) + 1); if (!near.has(a)) { near.set(a, new Map()); tone.set(a, [0, 0, 0]); } const t = tone.get(a); for (let c = 0; c < 3; c++) t[c] += lab[i * 3 + c]; if (calm[i]) faces.add(a); }
    const apart = (a, b) => { const [s, l] = near.get(a).get(b), p = tone.get(a), q = tone.get(b), m = area.get(a), n = area.get(b); const sharp = s / l; const face = faces.has(a) || faces.has(b); return Math.min(sharp * (face ? 6 : 2.8), sharp * .6 + Math.hypot(p[0] / m - q[0] / n, p[1] / m - q[1] / n, p[2] / m - q[2] / n)) * (own[a] === -1 && own[b] === -1 && sharp < CHIN / 2 ? .6 : face ? 1.4 : 1); }; // how clear a border is: its sharpness, and the difference in colour across it. Soft shading is no border, though a hairline may be soft, and the background needs a very clear one
    const touch = (a, b, s, l) => { const m = near.get(a), e = m.get(b); e ? (e[0] += s, e[1] += l) : m.set(b, [s, l]); }, chin = (i, j) => core[i] !== core[j] && low[i] && low[j];
    const pair = (i, j) => { const a = find(i), b = find(j); if (a === b) return; const s = chin(i, j) ? CHIN : Math.max(grad[i], grad[j]); touch(a, b, s, 1); touch(b, a, s, 1); };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x < w - 1) pair(i, i + 1); if (y < h - 1) pair(i, i + w); }
    const heap = [], push = e => { let i = heap.push(e) - 1; while (i) { const p = i - 1 >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
    const pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[i] = heap[c]; i = c; } heap[i] = e; } return top; };
    const join = (a, b) => { if (near.get(a).size < near.get(b).size) [a, b] = [b, a]; if (own[a] === OPEN) own[a] = own[b]; if (faces.has(b)) faces.add(a); root[b] = a; area.set(a, area.get(a) + area.get(b)); const t = tone.get(b); tone.get(a).forEach((v, c, all) => { all[c] = v + t[c]; }); tone.delete(b); near.get(a).delete(b); for (const [c, [s, l]] of near.get(b)) { if (c === a) continue; near.get(c).delete(b); touch(a, c, s, l); touch(c, a, s, l); } near.delete(b); area.delete(b); return a; };
    const queue = a => { for (const b of near.get(a).keys()) if (same(a, b)) push([apart(a, b), a, b]); };
    for (const a of near.keys()) queue(a);
    while (heap.length) { const [s, a, b] = pop(); if (!near.has(a) || !near.has(b)) continue; if (!near.get(a).has(b) || Math.abs(apart(a, b) - s) > 1e-6) continue; if (s >= 27) break; queue(join(a, b)); }
    // Scraps and slivers would only make the drawing busy.
    for (let again = true, t = 0; again && t < 12; t++) { again = false; for (const a of [...near.keys()].sort((p, q) => area.get(p) - area.get(q))) { if (!near.has(a) || !near.get(a).size) continue; let edge = 0; for (const [, [, l]] of near.get(a)) edge += l; if (own[a] !== OPEN && area.get(a) > n * .0006 && area.get(a) / edge > 1.9) continue;
      let to = -1, best = Infinity; for (const [b, [, l]] of near.get(a)) { const v = apart(a, b) * (1.2 - l / edge) + (same(a, b) ? 0 : 500); if (v < best) { best = v; to = b; } } const keep = own[to] === OPEN || (own[a] !== OPEN && area.get(a) > area.get(to)) ? own[a] : own[to], r = join(a, to); own[r] = keep; again = true; } }

    // Follow the borders from crossing to crossing.
    const id = Int32Array.from({ length: n }, (_, i) => find(i)), V = w + 1, links = new Map(), link = (p, q, i, j) => { for (const [a, b] of [[p, q], [q, p]]) { if (!links.has(a)) links.set(a, []); links.get(a).push([b, i, j]); } };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x < w - 1 && id[i] !== id[i + 1]) link(y * V + x + 1, (y + 1) * V + x + 1, i, i + 1); if (y < h - 1 && id[i] !== id[i + w]) link((y + 1) * V + x, (y + 1) * V + x + 1, i, i + w); }
    const figures = new Map(); for (let i = 0; i < n; i++) if (!front.size || front.has(labels[i])) { const m = figures.get(id[i]) || figures.set(id[i], {}).get(id[i]); m[labels[i]] = (m[labels[i]] || 0) + 1; } // what each area belongs to
    const used = new Set(), key = (a, b) => a < b ? a * V * (h + 1) + b : b * V * (h + 1) + a, out = [];
    const mostly = m => m ? +Object.keys(m).sort((p, q) => m[q] - m[p])[0] : -1;
    const walk = (from, step) => {
      const pts = [from]; let [at, i, j] = step, prev = from, jaw = 0; const side = [id[i], id[j]];
      for (;;) { used.add(key(prev, at)); pts.push(at); if (chin(i, j)) jaw++; const next = links.get(at); if (next.length !== 2 || at === from) break; const go = next[0][0] === prev ? next[1] : next[0]; if (used.has(key(at, go[0]))) break; prev = at; [at, i, j] = go; }
      const closed = pts[0] === pts[pts.length - 1]; let p = pts.map(v => [v % V, Math.floor(v / V)]), m = p.length; if (closed) { p.pop(); m--; }
      const [a, b] = side.map(r => own[r]), type = jaw > pts.length * .5 ? 'face' : a !== b ? 'edge' : 'inner';
      for (let t = 0; t < (scene.exact ? 14 : 26) && m > 2; t++) p = p.map((q, a) => { if (!closed && (!a || a === m - 1)) return q; const l = p[(a - 1 + m) % m], r = p[(a + 1) % m]; return [(l[0] + 2 * q[0] + r[0]) / 4, (l[1] + 2 * q[1] + r[1]) / 4]; }); // round off the pixel steps; the ends stay put
      if (closed) p.push(p[0]); p = p.filter((_, a) => a % 2 === 0 || a === p.length - 1);
      out.push({ pts: p, el: scene.exact ? Math.max(a, b) : mostly(figures.get(side[a >= 0 ? 0 : 1])), type });
    };
    for (const pass of [0, 1]) for (const [v, l] of links) if (pass || l.length !== 2) for (const s of l) if (!used.has(key(v, s[0]))) walk(v, s);
    return out;
  }

  // Eyes, brows, nose and mouth, drawn from the points instead of copied from the photo.
  function features(marks, k) {
    const out = []; for (const m of marks) {
      const P = m.map(p => [p[0] * k, p[1] * k]), get = l => l.map(i => P[i]), loop = l => curve([...get(l), P[l[0]]]), gap = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]), r = Math.max(.55 * k / 2, gap(234, 454) * .0075), line = (pts, by = 1, clip) => out.push({ pts, r: r * by, c: INK, ...(clip && { clip }) });
      for (const b of BROWS) out.push({ loops: [loop(b)], c: INK });
      for (const e of EYES) {
        const eye = loop(e), wide = gap(e[0], e[8]), open = gap(e[4], e[12]) / (wide || 1), upper = [e[0], ...e.slice(9).reverse(), e[8]];
        if (open > .13) {
          const c = [0, 1].map(q => e.reduce((t, i) => t + P[i][q], 0) / e.length), far = i => Math.hypot(P[i][0] - c[0], P[i][1] - c[1]), iris = far(468) < far(473) ? 468 : 473, [x, y] = P[iris], R = Math.max(...[1, 2, 3, 4].map(i => gap(iris, iris + i))) * 1.04;
          line(eye); line(ring(x, y, R), .9, eye); out.push({ loops: [ring(x, y, R * .55)], c: INK, clip: eye }, { loops: [ring(x - R * .2, y - R * .24, R * .2)], c: [255, 255, 255], clip: eye }); line(curve(get(upper).map(p => [p[0], p[1] - wide * .14])), .7);
        }
        line(curve(get(upper)), 1.6);
      }
      line(loop(LIPS)); if (gap(13, 14) / gap(61, 291) > .035) line(loop(MOUTH)); else line(curve(get([61, 78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 291])), 1.2); line(curve(get(NOSE)), 1.2);
    }
    return out;
  }

  // The whole drawing: the outline of each figure, then the faces, then the lines inside.
  function steps(scene) {
    const { W, H, k, elements, marks } = scene, S = Math.max(W, H) / 1200, net = network(scene), wide = { edge: 1.9, face: 1.7, inner: 1.15 }, SIZE = 24;
    const strokes = l => { const p = l.pts.map(q => [q[0] * k, q[1] * k]), out = []; for (let a = 0; a < p.length - 1; a += SIZE) out.push({ pts: p.slice(a, a + SIZE + 1), r: wide[l.type] * S, c: INK }); return out; }; // hand-sized pieces that share their end points
    const pick = test => net.filter(test).sort((a, b) => b.pts.length - a.pts.length).flatMap(strokes), secs = marks => 4 + Math.min(8, marks.length / 12);
    const step = (name, kind, marks, el) => ({ name, kind, el, secs: secs(marks), batches: [() => marks] }), out = elements.map(e => step(e.name, e.kind, pick(l => l.type === 'edge' && l.el === e.id), e)), known = new Set(elements.map(e => e.id));
    if (marks.length) out.push(step(marks.length > 1 ? 'Faces' : 'Face details', 'face', [...pick(l => l.type === 'face'), ...features(marks, k)])); out.push(step('Lines inside', 'details', pick(l => l.type === 'inner' || (l.type === 'edge' && !known.has(l.el)) || (l.type === 'face' && !marks.length))));
    scene.lines = [...net.map(l => ({ pts: l.pts.map(p => [p[0] - .5, p[1] - .5]), main: l.type !== 'inner' })), ...features(marks, 1).filter(s => !s.clip).map(s => ({ pts: s.pts || s.loops[0], main: false }))]; // for the printed sheet
    const full = out.filter(s => s.batches[0]().length); return full.length ? full : out.slice(-1);
  }
  return { landmarks, preview, view, mark, steps, network, bend };
})();
