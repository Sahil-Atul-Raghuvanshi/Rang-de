// Plans and draws brush strokes. Everything is seeded, so replaying a step gives the same painting.
const Painter = (() => {
  const { blur, clamp, gradients } = Vision;
  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  // Natural brush direction per subject, used where the photo has no clear direction of its own.
  const REST = { sky: 0, cloud: -.25, sea: 0, water: 0, river: 0, grass: -1.35, tree: -1.1, mountain: -.7, sand: .05, snow: .1, building: 1.57, road: .1, wall: .6 };
  const SIZES = { sky: [30, 18, 9], cloud: [18, 11, 6], mountain: [24, 13, 6.5], tree: [17, 9, 5], grass: [20, 11, 5.5], person: [14, 8, 4], animal: [14, 8, 4], flower: [12, 7, 4], building: [18, 10, 5] };
  const LENGTH = { sky: 9, sea: 9, water: 8, river: 7, cloud: 4, tree: 3, flower: 2.5, grass: 5 };

  function directions(luma, w, h, r) {
    const [gx, gy] = gradients(blur(luma, w, h, 1, 2), w, h), n = w * h, xx = new Float32Array(n), yy = new Float32Array(n), xy = new Float32Array(n);
    for (let i = 0; i < n; i++) { xx[i] = gx[i] * gx[i]; yy[i] = gy[i] * gy[i]; xy[i] = gx[i] * gy[i]; }
    const a = blur(xx, w, h, r), b = blur(yy, w, h, r), c = blur(xy, w, h, r), cos = new Float32Array(n), sin = new Float32Array(n), str = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = .5 * Math.atan2(2 * c[i], a[i] - b[i]) + Math.PI / 2, e = a[i] + b[i];
      const coh = Math.hypot(a[i] - b[i], 2 * c[i]) / (e + 1e-3);
      cos[i] = Math.cos(2 * t); sin[i] = Math.sin(2 * t); str[i] = coh * Math.min(1, e / 260);
    }
    return { cos, sin, str };
  }

  // Fill colours outside `mask` by spreading its own colours outwards, as a painter carries sky behind a tree.
  function spread(planes, mask, w, h) {
    const n = w * h, out = planes.map(p => Float32Array.from(p)), done = Uint8Array.from(mask);
    for (const r of [4, 14, 45, 140]) {
      const m = new Float32Array(n); for (let i = 0; i < n; i++) m[i] = mask[i];
      const bm = blur(m, w, h, r, 2), bp = planes.map(p => { const t = new Float32Array(n); for (let i = 0; i < n; i++) if (mask[i]) t[i] = p[i]; return blur(t, w, h, r, 2); });
      for (let i = 0; i < n; i++) if (!done[i] && bm[i] > .02) { done[i] = 1; for (let c = 0; c < 3; c++) out[c][i] = bp[c][i] / bm[i]; }
    }
    return out;
  }

  function distance(region, w, h) { // distance in pixels to the edge of the region; the picture's own border doesn't count
    const d = new Float32Array(w * h);
    for (let i = 0; i < d.length; i++) d[i] = region[i] ? 1e4 : 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x) d[i] = Math.min(d[i], d[i - 1] + 1); if (y) { d[i] = Math.min(d[i], d[i - w] + 1); if (x) d[i] = Math.min(d[i], d[i - w - 1] + 1.41); if (x < w - 1) d[i] = Math.min(d[i], d[i - w + 1] + 1.41); } }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (x < w - 1) d[i] = Math.min(d[i], d[i + 1] + 1); if (y < h - 1) { d[i] = Math.min(d[i], d[i + w] + 1); if (x < w - 1) d[i] = Math.min(d[i], d[i + w + 1] + 1.41); if (x) d[i] = Math.min(d[i], d[i + w - 1] + 1.41); } }
    return d;
  }

  // scene: { w, h, W, H, k, planes (small rgb), full (large rgba), labels, elements, dir, fine }
  function trace(scene, x, y, r, len, dir, rest, ok, random) {
    const { w, h, k, W, H } = scene, half = (sx) => {
      const pts = []; let X = x, Y = y, px = 0, py = 0;
      for (let s = 0; s < len / 2; s++) {
        const i = clamp(Math.floor(Y / k), 0, h - 1) * w + clamp(Math.floor(X / k), 0, w - 1), q = dir.str[i];
        const c = dir.cos[i] * q + Math.cos(2 * rest) * (1 - q) * .6, z = dir.sin[i] * q + Math.sin(2 * rest) * (1 - q) * .6, t = .5 * Math.atan2(z, c);
        let vx = Math.cos(t), vy = Math.sin(t);
        if (s === 0) { vx *= sx; vy *= sx; } else if (vx * px + vy * py < 0) { vx = -vx; vy = -vy; }
        if (s) { vx = vx * .6 + px * .4; vy = vy * .6 + py * .4; const m = Math.hypot(vx, vy) || 1; vx /= m; vy /= m; }
        px = vx; py = vy; X += vx * r; Y += vy * r;
        if (X < -r || Y < -r || X > W + r || Y > H + r || !ok(X, Y)) break;
        pts.push([X, Y]);
      }
      return pts;
    };
    const a = half(-1).reverse(), b = half(1);
    const pts = [...a, [x, y], ...b];
    if (pts.length === 1) { const t = rest + (random() - .5); pts.push([x + Math.cos(t) * r * .7, y + Math.sin(t) * r * .7]); }
    return pts;
  }

  // The few colours an area needs. base: the one it uses most. dark and light: for its shading and its light, if it has them. all: every colour group.
  const luma = c => .3 * c[0] + .59 * c[1] + .11 * c[2], differ = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  function tones(scene, el) {
    const known = (scene.tones ??= [])[el.id]; if (known) return known; const { planes, labels } = scene, own = []; for (let i = 0; i < labels.length; i++) if (labels[i] === el.id) own.push(i);
    const every = Math.max(1, Math.floor(own.length / 3000)), px = own.filter((_, i) => i % every === 0).map(i => { const c = planes.map(p => p[i]), lab = [0, 0, 0]; Vision.toLab(...c, lab, 0); return { c, lab }; }).sort((a, b) => a.lab[0] - b.lab[0]); if (!px.length) return scene.tones[el.id] = { base: [128, 128, 128], all: [[128, 128, 128]] };
    const { as } = Vision.kmeans(Float32Array.from(px.flatMap(p => p.lab)), 3, 6), all = Array.from({ length: 6 }, () => ({ n: 0, c: [0, 0, 0], lab: [0, 0, 0] })); px.forEach((p, i) => { const g = all[as[i]]; g.n++; for (let q = 0; q < 3; q++) { g.c[q] += p.c[q]; g.lab[q] += p.lab[q]; } });
    const g = all.filter(g => g.n).map(g => ({ n: g.n / px.length, c: g.c.map(v => v / g.n), lab: g.lab.map(v => v / g.n) })), far = (a, b) => Math.hypot(...a.lab.map((v, i) => v - b.lab[i])), use = a => (g.reduce((t, b) => t + b.n * Math.exp(-((far(a, b) / 18) ** 2)), 0) + a.n * .2) * (.5 + a.lab[0] / 100); // near colours count too, and a lighter one is easier to shade than a dark one
    const base = g.reduce((a, b) => use(b) > use(a) ? b : a), pick = way => g.filter(q => (q.lab[0] - base.lab[0]) * way > 5 && q.n > .03).sort((a, b) => b.n * far(b, base) - a.n * far(a, base))[0]?.c;
    return scene.tones[el.id] = { base: base.c, dark: pick(-1), light: pick(1), all: g.map(q => q.c) };
  }
  // An area is painted in layers, as in a painting class: 0 one flat colour, 1 the shading, 2 the light, 3 blending with smaller strokes.
  const BLOCK = 24; // how different a colour must be from the base before it gets paint of its own
  function elementStrokes(scene, el, part) {
    const { w, h, k, W, H, planes, labels, dir, elements } = scene, n = w * h, random = rng(101 + el.id * 977 + part * 131), rest = REST[el.kind] ?? .5, S = Math.max(W, H) / 1200;
    const st = scene.style, small = (el.area < .02 ? .55 : el.area < .08 ? .75 : 1) * (st.size || 1), sizes = (SIZES[el.kind] || [20, 11, 5.5]).map(s => s * S * small), strokes = [];
    if (scene.ready?.id !== el.id) {
      const own = new Uint8Array(n), region = new Uint8Array(n); for (let i = 0; i < n; i++) own[i] = labels[i] === el.id ? 1 : 0;
      // Paint a little behind anything nearer, so no paper shows between elements.
      const cloud = elements.find(e => e.kind === 'cloud'), reach = blur(Float32Array.from(own), w, h, 7, 2);
      for (let i = 0; i < n; i++) region[i] = own[i] || (!st.solo && !el.focus && labels[i] > el.id && (reach[i] > .02 || (el.kind === 'sky' && cloud && labels[i] === cloud.id))) ? 1 : 0;
      const src = spread(planes, own, w, h); scene.ready = { id: el.id, region, dist: distance(region, w, h), levels: sizes.map(r => src.map(p => blur(p, w, h, Math.max(1, r / k * .45), 2))) };
    }
    const { region, dist, levels } = scene.ready, { base, all } = tones(scene, el), of = (lv, i) => [lv[0][i], lv[1][i], lv[2][i]];
    const mixed = c => { let best = base, d = Infinity; for (const t of all) { const q = differ(t, c); if (q < d) { d = q; best = t; } } return c.map((v, q) => v * .4 + best[q] * .6); }; // few colours, so they are easy to mix
    const J = st.jitter || 1;
    // want(i, d, R): the colour for this place, or nothing. free: the stroke may cross into other colours.
    const lay = (r, gap, lv, len, want, { free, lim = 58, vary = 1 } = {}) => {
      const step = r * gap, out = [];
      for (let gy = step / 2; gy < H + step; gy += step) for (let gx = step / 2; gx < W + step; gx += step) {
        const x = clamp(gx + (random() - .5) * step, 1, W - 1), y = clamp(gy + (random() - .5) * step, 1, H - 1), i = Math.floor(y / k) * w + Math.floor(x / k); if (!region[i]) continue;
        const d = dist[i] * k, R = Math.min(r, Math.max(1.8 * S, d * 1.15)), c = want(i, d, R); if (!c) continue; const C = of(lv, i);
        const ok = (X, Y) => { const j = clamp(Math.floor(Y / k), 0, h - 1) * w + clamp(Math.floor(X / k), 0, w - 1); return region[j] && dist[j] * k > R * .75 && (free || Math.abs(lv[0][j] - C[0]) + Math.abs(lv[1][j] - C[1]) + Math.abs(lv[2][j] - C[2]) < lim); };
        const v = (random() - .5) * 11 * J * vary;
        out.push({ pts: trace(scene, x, y, R, len * (st.len || 1), dir, rest + (random() - .5) * .35, ok, random), r: R, c: c.map(q => q + v + (random() - .5) * 5 * J * J * vary), seed: random() * 1e9 | 0, knife: st.knife?.includes(el.kind), key: y + (random() - .5) * r * 7 });
      }
      out.sort((a, b) => a.key - b.key); strokes.push(...out);
    };
    const L = LENGTH[el.kind] || 5, [big, mid, fine] = sizes;
    if (part === 0) {
      const flat = { free: true, vary: .22 }; lay(big, .85, levels[0], L, (i, d, R) => R > big * .3 && base, flat); lay(fine, 1.05, levels[0], L, (i, d) => d < big * .75 && base, flat); // the second pass fills corners and narrow parts
    } else if (part < 3) {
      const side = c => differ(c, base) > BLOCK && (luma(c) < luma(base)) === (part === 1);
      lay(big * .8, .9, levels[0], L, (i, d, R) => { const c = of(levels[0], i); return R > big * .25 && side(c) && mixed(c); }, { lim: 85, vary: .6 });
      lay(mid, 1, levels[1], L + 1, (i, d) => { const c = of(levels[1], i); return side(c) && (d < big || differ(c, of(levels[0], i)) > 14 || random() < .2) && mixed(c); }, { vary: .6 });
    } else [mid, fine].forEach((r, q) => { // only where the colours are not right yet
      const lv = levels[q + 1]; lay(r, 1.05, lv, L + 2 + q * 2, (i, d) => {
        const c = of(lv, i), was = q ? of(levels[1], i) : differ(c, base) > BLOCK ? mixed(c) : base; return (st.dense && !q && random() < .6) || differ(c, was) > 11 || (d < sizes[q] && random() < .7) || random() < .13 ? c : null;
      });
    });
    return strokes;
  }

  // Compare the painting so far with the photo and add strokes where they differ most.
  function detailStrokes(scene, ctx, r0, cap, threshold, seed, only, fine) { // only: limit the work to one element, or to chosen pixels. fine: closer colour match for faces and subjects
    const { w, W, H, h, k, full, labels } = scene, S = Math.max(W, H) / 1200, r = Math.max(1, r0 * S), random = rng(seed), cur = ctx.getImageData(0, 0, W, H).data, g = Math.max(1.4, r * 1.15), out = [], q = Math.max(1, Math.round(r * .5));
    for (let gy = g / 2; gy < H; gy += g) for (let gx = g / 2; gx < W; gx += g) {
      if (only != null) { const i = Math.min(h - 1, Math.floor(gy / k)) * w + Math.min(w - 1, Math.floor(gx / k)); if (only.call ? !only(i) : labels[i] !== only) continue; }
      let e = 0, R = 0, G = 0, B = 0, c = 0; const cx = Math.floor(gx), cy = Math.floor(gy);
      if (scene.lights[cy * W + cx]) continue; // held back for the highlights step
      for (let v = -q; v <= q; v += q) for (let u = -q; u <= q; u += q) {
        const X = cx + u, Y = cy + v; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const o = (Y * W + X) * 4;
        R += full[o]; G += full[o + 1]; B += full[o + 2]; c++; e += Math.abs(full[o] - cur[o]) + Math.abs(full[o + 1] - cur[o + 1]) + Math.abs(full[o + 2] - cur[o + 2]);
      }
      e /= c; if (e < threshold) continue;
      out.push({ x: gx, y: gy, e, C: [R / c, G / c, B / c] });
    }
    out.sort((a, b) => b.e - a.e); out.length = Math.min(out.length, cap);
    const strokes = out.map(({ x, y, C }) => {
      const i = Math.min(h - 1, Math.floor(y / k)) * w + Math.min(w - 1, Math.floor(x / k)), lab = labels[i];
      const ok = (X, Y) => { const xi = clamp(Math.floor(X), 0, W - 1), yi = clamp(Math.floor(Y), 0, H - 1), o = (yi * W + xi) * 4; return Math.abs(full[o] - C[0]) + Math.abs(full[o + 1] - C[1]) + Math.abs(full[o + 2] - C[2]) < (fine ? 26 : 40); };
      const v = fine ? (random() - .5) * 13 * Math.min(2.4, scene.style.jitter || 1) : 0; // neighbouring strokes differ a little, as mixed paint does
      return { fine, pts: trace(scene, x, y, r, fine ? 5 : 7, scene.fine, REST[scene.elements[lab].kind] ?? .5, ok, random), r, c: C.map(q => q + v), seed: random() * 1e9 | 0, key: lab * 1e4 + y + (random() - .5) * 90 };
    });
    return strokes.sort((a, b) => a.key - b.key);
  }

  // Bright spots that stand out from their surroundings. They are painted last, in slightly thicker, lighter paint.
  function findLights(full, W, H) {
    const n = W * H, l = new Float32Array(n); for (let i = 0; i < n; i++) l[i] = .3 * full[i * 4] + .59 * full[i * 4 + 1] + .11 * full[i * 4 + 2];
    const S = Math.max(W, H) / 1200, fine = blur(l, W, H, 1, 1), wide = blur(l, W, H, 15 * S, 2), d = new Float32Array(n), out = new Uint8Array(n), some = [];
    for (let i = 0; i < n; i++) { d[i] = fine[i] > 105 ? (fine[i] - wide[i]) * (.55 + fine[i] / 400) : 0; if (i % 7 === 0) some.push(d[i]); }
    some.sort((a, b) => a - b); const th = Math.max(9, some[Math.floor(some.length * .955)]);
    for (let i = 0; i < n; i++) if (d[i] > th) out[i] = 1;
    return out;
  }
  function highlightStrokes(scene) {
    const { W, H, w, h, k, full, lights, labels, fine, elements } = scene, S = Math.max(W, H) / 1200, random = rng(909), out = [];
    const Z = scene.style.light || 1, glow = scene.style.glow || 1; for (const r of [2.6 * S * Z, 1.5 * S * Z]) { const g = r * 1.25, layer = [];
      for (let y = g / 2; y < H; y += g) for (let x = g / 2; x < W; x += g) {
        const at = (X, Y) => X >= 0 && Y >= 0 && X < W && Y < H && lights[Math.floor(Y) * W + Math.floor(X)];
        if (!at(x, y) || (r > 2 * S * Z && !(at(x - r, y) || at(x + r, y)) && !(at(x, y - r) || at(x, y + r)))) continue;
        const o = (Math.floor(y) * W + Math.floor(x)) * 4, C = [0, 1, 2].map(c => full[o + c] + (255 - full[o + c]) * [.2, .18, .12][c] * glow), lab = labels[Math.min(h - 1, Math.floor(y / k)) * w + Math.min(w - 1, Math.floor(x / k))];
        layer.push({ pts: trace(scene, x, y, r, 6, fine, REST[elements[lab].kind] ?? .5, at, random), r, c: C, seed: 1, key: lab * 1e4 + y + (random() - .5) * 90 });
      }
      const cap = 9000; if (layer.length > cap) { const q = cap / layer.length; out.push(...layer.filter(() => random() < q)); } else out.push(...layer);
    }
    return out.sort((a, b) => a.key - b.key);
  }

  // Where the tool ends up after a mark: this is where its tip is shown.
  // f: how much of the mark is done. A mark with `back` runs from its last point to its first.
  function tip(s, f = 1) {
    const p = s.pts || s.loops?.[0]; if (!p) return [s.x, s.y]; if (p.length < 2) return p[0]; const n = s.pts ? p.length - 1 : p.length, at = (s.back ? 1 - f : f) * n, i = Math.min(Math.floor(at), n - 1), a = p[i], b = p[(i + 1) % p.length], q = at - i;
    return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q];
  }
  function part(s, f) { // the first part of a stroke, for showing it while it grows
    const n = s.pts.length - 1, end = tip(s, f); return { ...s, pts: s.back ? [end, ...s.pts.slice(Math.floor((1 - f) * n) + 1)] : [...s.pts.slice(0, Math.ceil(f * n)), end] };
  }
  function width(s) { // how wide a mark is. For cut paper, how large the piece is.
    if (s.pencil) return s.S * 2; if (s.crack) return s.lw; if (!s.loops) return s.r ? s.r * 2 : s.size;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const [x, y] of s.loops[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return Math.max(x1 - x0, y1 - y0);
  }
  // How long a mark takes compared with the others of its batch. A big stroke takes longer, so every layer gets its share of the time.
  const effort = s => (s.r || s.size || 1) ** 2;
  const share = (marks, s) => effort(s) / (marks.effort ??= marks.reduce((t, m) => t + effort(m), 0) / marks.length);
  // Put marks in the order a hand would make them: one area after another, and inside it back and forth, band by band, so new paint appears at the tip of the tool.
  // Planners return layers, each sorted by key. A layer stays whole, so what lies on top does not change. Outlines and cut paper keep their own order.
  function sweep(marks, W, H) {
    if (!marks.length || marks[0].key === undefined || marks[0].loops) return marks; const out = []; let from = 0;
    for (let i = 1; i <= marks.length; i++) {
      if (i < marks.length && marks[i].key >= marks[i - 1].key) continue;
      const layer = marks.slice(from, i).map(s => { const p = tip(s, .5), r = s.r || s.size || 0; return { s, x: p[0] + ((s.seed || 0) % 97 / 97 - .5) * r * 3, y: p[1] }; }); from = i;
      // Areas are about a third of the picture wide. The hand goes through a row of them one way, and through the next row the other way.
      const cell = Math.max(W, H) * .3, nx = Math.max(1, Math.round(W / cell)), ny = Math.max(1, Math.round(H / cell)), areas = new Map(); for (const m of layer) { const wave = Math.sin(m.x / cell * 5 + m.y / cell * 3) * .09, a = clamp(Math.floor((m.x / W + wave / nx) * nx), 0, nx - 1), b = clamp(Math.floor((m.y / H - wave / ny) * ny), 0, ny - 1), id = b * nx + (b % 2 ? nx - 1 - a : a); if (!areas.has(id)) areas.set(id, []); areas.get(id).push(m); }
      for (const [, area] of [...areas].sort((p, q) => p[0] - q[0])) {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const m of area) { x0 = Math.min(x0, m.x); x1 = Math.max(x1, m.x); y0 = Math.min(y0, m.y); y1 = Math.max(y1, m.y); }
      const band = Math.max(6, Math.round(area.length * Math.sqrt(.015 * clamp((x1 - x0 + 1) / (y1 - y0 + 1), .2, 5))));
      for (let a = 0, way = 1; a < area.length; a += band, way = -way) for (const m of area.slice(a, a + band).sort((p, q) => (p.x - q.x) * way)) {
        if (m.s.pts) { const p = m.s.pts, dx = p[p.length - 1][0] - p[0][0], dy = p[p.length - 1][1] - p[0][1]; m.s.back = Math.abs(dx) > Math.abs(dy) * .3 ? dx * way < 0 : dy < 0; } // stroke with the sweep; upright strokes go down
        out.push(m.s);
      }
      }
    }
    return out;
  }

  const css = (c, d, a) => `rgba(${clamp(c[0] + d, 0, 255) | 0},${clamp(c[1] + d, 0, 255) | 0},${clamp(c[2] + d, 0, 255) | 0},${a})`;
  function path(ctx, p, ox) {
    const off = i => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1; return [p[i][0] - dy / m * ox, p[i][1] + dx / m * ox]; };
    let q = off(0); ctx.beginPath(); ctx.moveTo(q[0], q[1]);
    for (let i = 1; i < p.length - 1; i++) { const a = off(i), b = off(i + 1); ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    q = off(p.length - 1); ctx.lineTo(q[0], q[1]); ctx.stroke();
  }
  function brush(ctx, s) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (s.r < 3) { ctx.strokeStyle = css(s.c, 0, .88); ctx.lineWidth = s.r * 2; return path(ctx, s.pts, 0); }
    const random = rng(s.seed), n = clamp(Math.round(s.r * .8), 4, 13), wd = 2 * s.r / n;
    ctx.strokeStyle = css(s.c, 0, .82); ctx.lineWidth = s.r * 1.75; path(ctx, s.pts, 0);
    for (let i = 0; i < n; i++) { // individual bristles, each carrying slightly different paint
      const o = (i + .5) / n * 2 - 1, ends = random() < .35 && s.pts.length > 3 ? s.pts.slice(0, -1) : s.pts;
      ctx.strokeStyle = css(s.c, (random() - .5) * 21, .55); ctx.lineWidth = wd * (.7 + random() * .9); path(ctx, ends, o * s.r * .9);
    }
    if (s.r > 5) { ctx.lineWidth = Math.max(.8, wd * .5); ctx.strokeStyle = css(s.c, 34, .22); path(ctx, s.pts, -s.r * .72); ctx.strokeStyle = css(s.c, -36, .18); path(ctx, s.pts, s.r * .8); }
  }

  function pencilStrokes(scene, lines) {
    const random = rng(7), out = [], k = scene.k, S = Math.max(scene.W, scene.H) / 1200;
    for (const l of lines) { // cut long lines into hand-sized strokes with a slight overlap
      const size = 26;
      for (let a = 0; a < l.pts.length - 1; a += size) {
        const j = () => (random() - .5) * .9 * S;
        out.push({ pencil: true, main: l.main, S, pts: l.pts.slice(Math.max(0, a - 2), a + size + 1).map(p => [(p[0] + .5) * k + j(), (p[1] + .5) * k + j()]), a: .7 + random() * .3 });
      }
    }
    return out;
  }
  function pencil(ctx, s) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = `rgba(70,64,76,${(s.main ? .62 : .36) * s.a})`; ctx.lineWidth = (s.main ? 1.9 : 1.2) * s.S; path(ctx, s.pts, 0);
    ctx.strokeStyle = `rgba(70,64,76,${.2 * s.a})`; ctx.lineWidth = (s.main ? 1.4 : .9) * s.S; path(ctx, s.pts, 1.5 * s.S);
  }
  // Marks are designed for a picture 1200 pixels long. Larger canvases scale the whole mark, so texture looks the same but sharper.
  const shrink = (s, u) => { const o = { ...s }, p = q => [q[0] / u, q[1] / u]; if (s.pts) o.pts = s.pts.map(p); if (s.loops) o.loops = s.loops.map(l => l.map(p)); if (s.clip) o.clip = s.clip.map(p); for (const q of ['r', 'x', 'y', 'size', 'lw', 'S']) if (q in s) o[q] = s[q] / u; return o; };
  function draw(ctx, s, style) {
    const u = Math.max(ctx.canvas.width, ctx.canvas.height) / 1200, q = u === 1 ? s : shrink(s, u); ctx.setTransform(u, 0, 0, u, 0, 0);
    if (s.pencil) pencil(ctx, q); else if (s.crack) Styles.crack(ctx, q); else style.mark(ctx, q); ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // Sharpen the picture we paint from, only where people look: a lot on faces, a little on the main subject.
  function sharpen(full, W, H, k, w, amount) {
    const n = W * H, l = new Float32Array(n), S = Math.max(W, H) / 1200; for (let i = 0; i < n; i++) l[i] = .3 * full[i * 4] + .59 * full[i * 4 + 1] + .11 * full[i * 4 + 2]; const b = blur(l, W, H, 1.6 * S, 2);
    for (let i = 0; i < n; i++) { const a = amount[Math.floor(Math.floor(i / W) / k) * w + Math.floor((i % W) / k)]; if (!a) continue; const d = clamp((l[i] - b[i]) * a, -26, 26); for (let c = 0; c < 3; c++) full[i * 4 + c] += d; }
  }

  function paper(ctx, W, H, rgb = [255, 253, 247]) {
    ctx.fillStyle = `rgb(${rgb})`; ctx.fillRect(0, 0, W, H);
    const im = ctx.getImageData(0, 0, W, H), random = rng(3);
    for (let i = 0; i < im.data.length; i += 4) { const v = (random() - .5) * 9; im.data[i] += v; im.data[i + 1] += v; im.data[i + 2] += v; }
    ctx.putImageData(im, 0, 0);
  }
  return { directions, sharpen, tones, luma, differ, elementStrokes, detailStrokes, findLights, highlightStrokes, pencilStrokes, draw, tip, part, width, sweep, share, paper, rng, trace, path, css, brush, REST };
})();
