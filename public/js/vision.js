// Turns a photo into ordered, named elements plus a pencil outline.
const Vision = (() => {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // kind: which lesson to show. depth: 0 = far away, 1 = close to the viewer.
  const KINDS = {
    sky: ['Sky', 0], cloud: ['Clouds', .02], mountain: ['Mountains', .12], sea: ['Sea', .3], water: ['Water', .4], river: ['River', .4],
    building: ['Buildings', .42], tree: ['Trees', .48], sand: ['Sand', .55], snow: ['Snow', .3], road: ['Path', .55], rock: ['Rocks', .55],
    grass: ['Grass', .6], ground: ['Ground', .55], wall: ['Background', .02], floor: ['Floor', .4], furniture: ['Furniture', .55],
    flower: ['Flowers', .85], person: ['People', .95], animal: ['Animals', .93], object: ['Objects', .85], shape: ['Shapes', .5]
  };
  const ANIMALS = 'bird cat dog horse sheep cow elephant bear zebra giraffe'.split(' ');
  function kindOf(label) {
    const l = label.toLowerCase();
    const has = (...w) => w.some(x => l.includes(x));
    if (l.startsWith('sky')) return 'sky';
    if (l === 'person') return 'person';
    if (ANIMALS.includes(l)) return 'animal';
    if (l.startsWith('mountain')) return 'mountain';
    if (l === 'sea') return 'sea';
    if (l === 'river') return 'river';
    if (l.startsWith('water')) return 'water';
    if (l.startsWith('tree')) return 'tree';
    if (l.startsWith('grass') || l === 'playingfield') return 'grass';
    if (l === 'flower' || l === 'potted plant') return 'flower';
    if (l === 'sand') return 'sand';
    if (l === 'snow') return 'snow';
    if (l.startsWith('rock')) return 'rock';
    if (l.startsWith('dirt') || l === 'gravel') return 'ground';
    if (has('road', 'pavement', 'railroad', 'platform')) return 'road';
    if (has('building', 'house', 'roof', 'bridge', 'fence', 'tent')) return 'building';
    if (has('wall', 'ceiling', 'window', 'curtain', 'mirror')) return 'wall';
    if (has('floor', 'rug', 'stairs')) return 'floor';
    if (has('table', 'cabinet', 'counter', 'shelf', 'door', 'chair', 'couch', 'bed', 'bench')) return 'furniture';
    return 'object';
  }

  function toLab(r, g, b, out, o) {
    const f = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
    r = f(r); g = f(g); b = f(b);
    const t = v => v > .008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
    const x = t((.4124 * r + .3576 * g + .1805 * b) / .95047), y = t(.2126 * r + .7152 * g + .0722 * b), z = t((.0193 * r + .1192 * g + .9505 * b) / 1.08883);
    out[o] = 116 * y - 16; out[o + 1] = 500 * (x - y); out[o + 2] = 200 * (y - z);
  }
  function labImage(rgba, n) {
    const L = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) toLab(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2], L, i * 3);
    return L;
  }

  // Box blur, repeated for a near-Gaussian result. Works on one channel.
  function blur(src, w, h, r, passes = 2) {
    let a = Float32Array.from(src), b = new Float32Array(src.length);
    r = Math.max(1, Math.round(r));
    for (let p = 0; p < passes; p++) {
      for (let y = 0; y < h; y++) {
        const o = y * w; let s = 0;
        for (let x = -r; x <= r; x++) s += a[o + clamp(x, 0, w - 1)];
        for (let x = 0; x < w; x++) { b[o + x] = s / (2 * r + 1); s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; }
      }
      for (let x = 0; x < w; x++) {
        let s = 0;
        for (let y = -r; y <= r; y++) s += b[clamp(y, 0, h - 1) * w + x];
        for (let y = 0; y < h; y++) { a[y * w + x] = s / (2 * r + 1); s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; }
      }
    }
    return a;
  }

  function kmeans(feats, dim, k, iters = 12) {
    const n = feats.length / dim, c = new Float32Array(k * dim), as = new Uint8Array(n);
    for (let j = 0; j < k; j++) { const s = Math.floor((j + .5) / k * n); for (let d = 0; d < dim; d++) c[j * dim + d] = feats[s * dim + d]; }
    for (let t = 0; t < iters; t++) {
      const sum = new Float64Array(k * dim), cnt = new Uint32Array(k);
      for (let i = 0; i < n; i++) {
        let best = 0, bd = Infinity;
        for (let j = 0; j < k; j++) { let q = 0; for (let d = 0; d < dim; d++) { const e = feats[i * dim + d] - c[j * dim + d]; q += e * e; } if (q < bd) { bd = q; best = j; } }
        as[i] = best; cnt[best]++;
        for (let d = 0; d < dim; d++) sum[best * dim + d] += feats[i * dim + d];
      }
      for (let j = 0; j < k; j++) if (cnt[j]) for (let d = 0; d < dim; d++) c[j * dim + d] = sum[j * dim + d] / cnt[j];
    }
    return { as, c };
  }

  // Snap rough masks to real edges in the photo (guided filter), then give each pixel to its strongest element.
  function refine(labels, count, luma, w, h) {
    const n = w * h, r = Math.max(3, Math.round(w / 90)), eps = 4e-4;
    const I = new Float32Array(n); for (let i = 0; i < n; i++) I[i] = luma[i] / 100;
    const mI = blur(I, w, h, r, 1), II = blur(I.map(v => v * v), w, h, r, 1);
    const best = new Float32Array(n).fill(-1), out = new Uint8Array(n);
    for (let c = 0; c < count; c++) {
      const p = new Float32Array(n), Ip = new Float32Array(n);
      for (let i = 0; i < n; i++) if (labels[i] === c) { p[i] = 1; Ip[i] = I[i]; }
      const mp = blur(p, w, h, r, 1), mIp = blur(Ip, w, h, r, 1), a = new Float32Array(n), b = new Float32Array(n);
      for (let i = 0; i < n; i++) { a[i] = (mIp[i] - mI[i] * mp[i]) / (II[i] - mI[i] * mI[i] + eps); b[i] = mp[i] - a[i] * mI[i]; }
      const ma = blur(a, w, h, r, 1), mb = blur(b, w, h, r, 1);
      for (let i = 0; i < n; i++) { const q = ma[i] * I[i] + mb[i]; if (q > best[i]) { best[i] = q; out[i] = c; } }
    }
    return out;
  }

  // Remove specks: any connected blob smaller than minArea takes the label of its surroundings.
  function despeckle(labels, w, h, minArea) {
    const n = w * h, seen = new Uint8Array(n), stack = new Int32Array(n);
    for (let s = 0; s < n; s++) {
      if (seen[s]) continue;
      const lab = labels[s], px = []; let top = 0, votes = {};
      stack[top++] = s; seen[s] = 1;
      while (top) {
        const i = stack[--top], x = i % w; px.push(i);
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
          if (j < 0 || j >= n) continue;
          if (labels[j] !== lab) votes[labels[j]] = (votes[labels[j]] || 0) + 1;
          else if (!seen[j]) { seen[j] = 1; stack[top++] = j; }
        }
      }
      if (px.length < minArea) { const v = Object.entries(votes).sort((a, b) => b[1] - a[1])[0]; if (v) for (const i of px) labels[i] = +v[0]; }
    }
  }

  const hueName = (L, a, b) => {
    const C = Math.hypot(a, b), h = (Math.atan2(b, a) * 180 / Math.PI + 360) % 360;
    if (L < 20) return 'Dark'; if (C < 9) return L > 78 ? 'White' : L > 45 ? 'Grey' : 'Charcoal';
    if (h < 25 || h > 335) return L > 65 ? 'Pink' : 'Red'; if (h < 62) return L < 55 ? 'Brown' : 'Orange'; if (h < 100) return L < 50 ? 'Olive' : 'Golden';
    if (h < 190) return 'Green'; if (h < 290) return 'Blue'; return 'Purple';
  };

  // Colour-and-position grouping. Used for areas the model leaves blank, or for everything if it cannot load.
  function colourGroups(lab, w, h, pixels, k, hasSky) {
    const f = new Float32Array(pixels.length * 4);
    pixels.forEach((i, q) => { f[q * 4] = lab[i * 3] * .8; f[q * 4 + 1] = lab[i * 3 + 1] * 1.3; f[q * 4 + 2] = lab[i * 3 + 2] * 1.3; f[q * 4 + 3] = Math.floor(i / w) / h * 55; });
    const { as } = kmeans(f, 4, k), groups = [];
    for (let j = 0; j < k; j++) {
      const px = pixels.filter((_, q) => as[q] === j); if (!px.length) continue;
      let L = 0, a = 0, b = 0, y = 0, top = 0;
      for (const i of px) { L += lab[i * 3]; a += lab[i * 3 + 1]; b += lab[i * 3 + 2]; const yy = Math.floor(i / w); y += yy / h; if (yy < h * .06) top++; }
      const n = px.length; L /= n; a /= n; b /= n; y /= n;
      const C = Math.hypot(a, b), hue = (Math.atan2(b, a) * 180 / Math.PI + 360) % 360, blue = hue > 200 && hue < 300 && C > 8, green = hue > 95 && hue < 185 && C > 10;
      groups.push({ px, L, a, b, y, blue, green, top: top / (w * h * .06) });
    }
    let sky = hasSky;
    for (const g of groups) if (!hasSky && g.top > .25 && g.y < .4 && (g.blue || g.L > 72)) { g.kind = 'sky'; sky = true; }
    for (const g of groups) {
      if (g.kind) continue;
      if (sky && g.green) g.kind = g.y > .62 ? 'grass' : 'tree';
      else if (sky && g.blue && g.y > .6) g.kind = 'water';
      else if (sky && g.y < .55) g.kind = 'mountain';
      else if (sky && g.y > .6 && g.L < 75) g.kind = 'ground';
      else { g.kind = 'shape'; g.name = hueName(g.L, g.a, g.b) + ' shapes'; }
    }
    return groups;
  }

  // Clouds are the paler, less colourful part of the sky.
  function findClouds(labels, skyId, cloudId, lab, w, h) {
    const n = w * h, f = new Float32Array(n), hist = new Uint32Array(256); let total = 0;
    for (let i = 0; i < n; i++) if (labels[i] === skyId) {
      f[i] = clamp(lab[i * 3] - 1.3 * Math.max(0, -lab[i * 3 + 2]) + 60, 0, 170); hist[Math.floor(f[i] * 1.5)]++; total++;
    }
    if (total < n * .04) return false;
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let wB = 0, sB = 0, best = 0, th = 0, diff = 0, frac = 0;
    for (let i = 0; i < 256; i++) {
      wB += hist[i]; if (!wB) continue; const wF = total - wB; if (!wF) break; sB += i * hist[i];
      const d = (sum - sB) / wF - sB / wB, v = wB * wF * d * d; if (v > best) { best = v; th = i / 1.5; diff = d / 1.5; frac = wF / total; }
    }
    if (diff < 17 || frac < .03 || frac > .88) return false;
    const m = new Float32Array(n); for (let i = 0; i < n; i++) if (labels[i] === skyId && f[i] > th) m[i] = 1;
    const s = blur(m, w, h, 2, 2); let c = 0;
    for (let i = 0; i < n; i++) if (labels[i] === skyId && s[i] > .5) { labels[i] = cloudId; c++; }
    return c > total * .02;
  }

  function finish(labels, meta, w, h, depth, fixed) {
    const n = w * h, cnt = meta.map(() => 0), rows = meta.map(() => new Uint32Array(h)), cols = meta.map(() => 0);
    for (let i = 0; i < n; i++) { cnt[labels[i]]++; rows[labels[i]][Math.floor(i / w)]++; cols[labels[i]] += i % w; }
    const els = meta.map((m, id) => {
      let acc = 0, p90 = 0, sy = 0; for (let y = 0; y < h; y++) sy += y * rows[id][y]; for (let y = 0; y < h; y++) { acc += rows[id][y]; if (acc >= cnt[id] * .9) { p90 = y / h; break; } }
      let d = m.kind === 'sky' ? -2 : m.kind === 'cloud' ? -1 : .6 * KINDS[m.kind][1] + .4 * p90;
      if (depth && d >= 0) { // measured distance decides; the usual order of things only settles close calls
        const v = []; for (let i = id % 5; i < n; i += 5) if (labels[i] === id) v.push(depth.data[Math.floor(Math.floor(i / w) / h * depth.h) * depth.w + Math.floor((i % w) / w * depth.w)]);
        v.sort((a, b) => a - b); const solid = ['person', 'animal', 'object', 'flower', 'furniture'].includes(m.kind);
        if (v.length) d = .8 * v[Math.floor(v.length * (solid ? .6 : .5))] / 255 + .2 * d + (solid ? .08 : 0);
      }
      return { ...m, id, area: cnt[id] / n, depth: d, cx: cnt[id] ? cols[id] / cnt[id] / w : .5, cy: cnt[id] ? sy / cnt[id] / h : .5 };
    }).map(e => ['floor', 'ground', 'furniture', 'road'].includes(e.kind) && !fixed && rows[e.id].slice(0, Math.ceil(h * .05)).reduce((a, b) => a + b, 0) > w * h * .05 * .3 ? { ...e, kind: 'wall', name: 'Background', depth: Math.min(e.depth, .01) } : e).map(e => fixed ? { ...e, depth: e.id } : e).filter(e => e.area > 0).sort((a, b) => a.depth - b.depth);
    const nth = {}; for (const e of els) if (e.group) e.name = `${e.group} ${nth[e.group] = (nth[e.group] || 0) + 1}`; // number in painting order
    const map = new Uint8Array(meta.length); els.forEach((e, i) => { map[e.id] = i; e.id = i; });
    const out = new Uint8Array(n); for (let i = 0; i < n; i++) out[i] = map[labels[i]];
    return { labels: out, elements: els };
  }

  function analyse(rgba, w, h, segments, depth) {
    const n = w * h, lab = labImage(rgba, n), luma = new Float32Array(n);
    for (let i = 0; i < n; i++) luma[i] = lab[i * 3];
    const meta = [], byName = {}, NONE = 255; let labels = new Uint8Array(n).fill(NONE);
    const add = (kind, name) => { const nm = name || KINDS[kind][0]; if (!(nm in byName)) { byName[nm] = meta.length; meta.push({ kind, name: nm }); } return byName[nm]; };

    if (segments) {
      const items = segments.map(s => { let c = 0; for (const v of s.mask) if (v) c++; const kind = kindOf(s.label), t = s.label.replace(/-(other-)?merged|-stuff|-other/g, ''); return { ...s, kind, share: c / s.mask.length, title: kind === 'person' ? 'Person' : t[0].toUpperCase() + t.slice(1), single: ['person', 'animal', 'object', 'furniture'].includes(kind) }; }).filter(s => s.share > .0022);
      // Every separate thing gets its own step. In a crowd, only the largest four of a kind do and the rest share one.
      const same = {}; for (const s of [...items].sort((a, b) => b.share - a.share)) if (s.single) (same[s.title] ??= []).push(s);
      for (const [t, l] of Object.entries(same)) l.forEach((s, i) => { s.name = l.length === 1 ? t : i < 4 ? `${t} ${i + 1}` : t === 'Person' ? 'More people' : `More: ${t.toLowerCase()}`; if (l.length > 1 && i < 4) s.group = t; });
      for (const s of items.sort((a, b) => a.single - b.single || a.score - b.score)) {
        const id = add(s.kind, s.name); if (s.group) meta[id].group = s.group;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (s.mask[Math.floor(y / h * s.h) * s.w + Math.floor(x / w * s.w)]) labels[y * w + x] = id;
      }
    }
    // Large blank areas become colour groups; small gaps are filled by the refining step.
    const blank = []; for (let i = 0; i < n; i++) if (labels[i] === NONE) blank.push(i);
    if (blank.length > n * .05) {
      const k = blank.length > n * .8 ? 6 : blank.length > n * .3 ? 3 : 2;
      for (const g of colourGroups(lab, w, h, blank, k, 'Sky' in byName)) { const id = add(g.kind, g.name); for (const i of g.px) labels[i] = id; }
    }
    if (!meta.length) add('shape', 'Whole picture');
    labels = refine(labels, meta.length, luma, w, h);
    despeckle(labels, w, h, n * .0012);
    if ('Sky' in byName) { const c = add('cloud'); findClouds(labels, byName.Sky, c, lab, w, h); despeckle(labels, w, h, n * .0006); }
    return { ...finish(labels, meta, w, h, depth), lab, luma };
  }

  // For the built-in sample, whose elements are already known.
  function fromLabels(rgba, w, h, labels, meta) {
    const n = w * h, lab = labImage(rgba, n), luma = new Float32Array(n); for (let i = 0; i < n; i++) luma[i] = lab[i * 3];
    return { ...finish(labels, meta, w, h, null, true), lab, luma };
  }

  // How much care each pixel needs, from 0 to 1: the face itself, and most of all the eyes, nose and mouth.
  function faceMap(faces, w, h) {
    if (!faces?.length) return null; const out = new Float32Array(w * h);
    for (const f of faces) { const cx = f.x * w, cy = f.y * h, rx = f.w * w * .66, ry = f.h * h * .68, [e1, e2, nose, m1, m2] = f.marks.map(([x, y]) => [x * w, y * h]), mouth = [(m1[0] + m2[0]) / 2, (m1[1] + m2[1]) / 2], s = f.w * w * .16;
      for (let y = Math.max(0, cy - ry * 1.3 | 0); y < Math.min(h, cy + ry * 1.3); y++) for (let x = Math.max(0, cx - rx * 1.3 | 0); x < Math.min(w, cx + rx * 1.3); x++) {
        const v = .75 * clamp((1.25 - Math.hypot((x - cx) / rx, (y - cy) / ry)) / .3, 0, 1); let d = 9; for (const [X, Y] of [e1, e2, nose, mouth]) d = Math.min(d, Math.hypot((x - X) / 1.4, y - Y) / s); const i = y * w + x; out[i] = Math.max(out[i], v, clamp(1.8 - d, 0, 1)); } }
    return out;
  }

  function gradients(g, w, h) {
    const gx = new Float32Array(w * h), gy = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      gx[i] = g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1];
      gy[i] = g[i + w - 1] + 2 * g[i + w] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - w] - g[i - w + 1];
    }
    return [gx, gy];
  }

  // Pencil outline: element borders plus clear inner edges, traced into continuous lines.
  function outline({ labels, luma }, w, h, face) {
    const n = w * h, [gx, gy] = gradients(blur(luma, w, h, 1, 3), w, h), mag = new Float32Array(n), edge = new Uint8Array(n);
    for (let i = 0; i < n; i++) mag[i] = Math.hypot(gx[i], gy[i]) * (face ? 1 + .9 * face[i] : 1);
    const s = Float32Array.from(mag).sort(), hi = Math.max(26, s[Math.floor(n * .93)]), lo = hi * .45, near = new Uint8Array(n);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (labels[i] !== labels[i + 1] || labels[i] !== labels[i + w]) { edge[i] = 3; for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) { const j = i + v * w + u; if (j >= 0 && j < n) near[j] = 1; } }
    }
    const strong = [];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x; if (edge[i] || near[i] || mag[i] < lo) continue;
      const a = Math.abs(gx[i]), b = Math.abs(gy[i]);
      const o = a > 2.4 * b ? 1 : b > 2.4 * a ? w : gx[i] * gy[i] > 0 ? w + 1 : w - 1;
      if (mag[i] >= mag[i - o] && mag[i] > mag[i + o]) { edge[i] = 1; if (mag[i] > hi) { edge[i] = 2; strong.push(i); } }
    }
    while (strong.length) { const i = strong.pop(); for (const d of [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1]) if (edge[i + d] === 1) { edge[i + d] = 2; strong.push(i + d); } }
    const D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], lines = [], used = new Uint8Array(n);
    const walk = (i, level) => {
      const pts = []; let x = i % w, y = Math.floor(i / w), dir = -1;
      for (;;) {
        used[y * w + x] = 1; pts.push([x, y]); let best = -1, bs = 9;
        for (let d = 0; d < 8; d++) {
          const X = x + D[d][0], Y = y + D[d][1]; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X;
          if (edge[j] !== level || used[j]) continue; let t = dir < 0 ? d % 2 * .5 : Math.min((d - dir + 8) % 8, (dir - d + 8) % 8) + d % 2 * .1; if (t < bs) { bs = t; best = d; }
        }
        if (best < 0) return pts; dir = best; x += D[best][0]; y += D[best][1];
      }
    };
    for (const level of [3, 2]) for (let i = 0; i < n; i++) {
      if (edge[i] !== level || used[i]) continue;
      const a = walk(i, level), b = walk(i, level); const p = b.slice(1).reverse().concat(a);
      if (p.length < (level === 3 ? 7 : 13)) continue;
      const sm = p.map((_, q) => { let X = 0, Y = 0, c = 0; for (let k = -3; k <= 3; k++) { const v = p[q + k]; if (v) { X += v[0]; Y += v[1]; c++; } } return [X / c, Y / c]; }).filter((_, q, arr) => q % 2 === 0 || q === arr.length - 1);
      const m = p[p.length >> 1]; lines.push({ pts: sm, main: level === 3, el: labels[m[1] * w + m[0]], len: p.length });
    }
    return lines.filter(l => l.main).concat(lines.filter(l => !l.main).sort((a, b) => b.len - a.len).slice(0, 700)).sort((a, b) => (b.main - a.main) || a.el - b.el || b.len - a.len);
  }

  // The order of work. With a main subject: the subject first, then whatever is nearest, back to the background.
  // Without one, as in a landscape: from the farthest thing to the nearest. `known` holds a ready-made order by name.
  function sequence(a, known, layered) {
    const els = a.elements, centre = e => 1 - Math.min(1, Math.hypot(e.cx - .5, e.cy - .5) * 1.3), weight = e => e.area * (.35 + centre(e)) * (e.kind === 'person' ? 3 : e.kind === 'animal' ? 2.5 : 1) * (/^More/.test(e.name) ? .01 : 1);
    let focus = [], order = els;
    if (known?.order) { if (known.focus && !layered) { order = known.order.map(n => els.find(e => e.name === n)).filter(Boolean); focus = order.filter(e => known.order.indexOf(e.name) < known.focus); } }
    else if (!layered) {
      focus = els.filter(e => (e.kind === 'person' && e.area > .006) || (e.kind === 'animal' && e.area > .003) || (['object', 'flower'].includes(e.kind) && e.area > .05 && centre(e) > .55)).sort((x, y) => weight(y) - weight(x));
      if (focus.length) order = [...focus, ...els.filter(e => !focus.includes(e)).reverse()];
    }
    const map = new Uint8Array(els.length); order.forEach((e, i) => { map[e.id] = i; });
    const nth = {}, elements = order.map((e, i) => ({ ...e, id: i, source: e, focus: focus.includes(e), name: e.group && !e.renamed ? `${e.group} ${nth[e.group] = (nth[e.group] || 0) + 1}` : e.name }));
    return { labels: a.labels.map(v => map[v]), elements, map, subject: focus.length > 0 };
  }

  return { sequence, analyse, fromLabels, outline, faceMap, gradients, blur, kmeans, toLab, clamp, KINDS };
})();
