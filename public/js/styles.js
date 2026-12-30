// The eleven art styles. Each one sets its paper, colours, stroke shapes and working method.
const Styles = (() => {
  const { blur, clamp } = Vision, { rng, trace, path, css, brush, tones, luma, differ } = Painter;
  const lum = (d, i) => .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2];
  const sat = v => d => { for (let i = 0; i < d.length; i += 4) { const g = lum(d, i); for (let c = 0; c < 3; c++) d[i + c] = g + (d[i + c] - g) * v; } };
  const grades = {
    pastel: d => { for (let i = 0; i < d.length; i += 4) { const g = lum(d, i); for (let c = 0; c < 3; c++) d[i + c] = 34 + (g + (d[i + c] - g) * 1.12) * .87; } },
    wax: d => { for (let i = 0; i < d.length; i += 4) { const g = lum(d, i); for (let c = 0; c < 3; c++) { const v = g + (d[i + c] - g) * 1.4; d[i + c] = 128 + (v - 128) * 1.08 + 8; } } },
    grey: d => { for (let i = 0; i < d.length; i += 4) { const g = clamp(128 + (lum(d, i) - 118) * 1.16, 26, 255); d[i] = g; d[i + 1] = g * .995; d[i + 2] = g; } },
    gogh: d => { for (let i = 0; i < d.length; i += 4) { const g = lum(d, i), t = (g - 128) / 128 * .72; for (let c = 0; c < 3; c++) d[i + c] = 128 + (g + (d[i + c] - g) * 1.38 - 128) * 1.08 - 6 + [t > 0 ? 20 * t : 6 * t, t > 0 ? 10 * t : 0, t > 0 ? -30 * t : -24 * t][c]; } },
    master: (d, W, H) => { for (let i = 0; i < d.length; i += 4) { const p = i / 4, x = (p % W) / W - .5, y = Math.floor(p / W) / H - .5, v = 1 - .75 * (x * x + y * y), g = lum(d, i), s = 255 * Math.pow(g / 255, 1.18); const tone = [s * .98 + 14, s * .84 + 9, s * .55 + 6]; for (let c = 0; c < 3; c++) d[i + c] = (tone[c] * .62 + (d[i + c] * [.98, .9, .68][c]) * .38) * v; } }
  };

  // Paper tooth: flecks of paper that show through dry media. Fixed to the page, like real paper.
  const cache = {};
  function grain(ctx, key, rgb, cover, size, alpha) {
    if (cache[key]) return cache[key];
    const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), im = x.createImageData(N, N), R = rng(size * 100 + 5), f = new Float32Array(N * N);
    for (let i = 0; i < f.length; i++) f[i] = R(); const b = size > 1 ? blur(f, N, N, size - 1, 2) : f, s = Float32Array.from(b).sort(), th = s[Math.floor(N * N * (1 - cover))], top = s[N * N - 1];
    for (let i = 0; i < f.length; i++) { im.data.set(rgb, i * 4); im.data[i * 4 + 3] = b[i] > th ? 255 * alpha * Math.min(1, .45 + 2 * (b[i] - th) / (top - th + 1e-6)) : 0; }
    x.putImageData(im, 0, 0); return cache[key] = ctx.createPattern(c, 'repeat');
  }

  // ---------- marks ----------
  // Pencils and pastels: broken lines that skip over the tooth of the paper.
  const dry = o => function (ctx, s) {
    const R = rng(s.seed), gap = o.gap; ctx.lineJoin = 'round';
    if (s.fine && s.r < 2.4) { ctx.lineCap = 'round'; ctx.strokeStyle = css(s.c, 0, .86); ctx.lineWidth = s.r * 2; return path(ctx, s.pts, 0); } // no gaps where a likeness is at stake
    if (s.r < 2.4) {
      ctx.lineCap = 'butt'; ctx.setLineDash([3 + R() * 9, gap * R(), 2 + R() * 5, gap * R()]); ctx.lineDashOffset = R() * 12;
      ctx.strokeStyle = css(s.c, 0, o.alpha); ctx.lineWidth = s.r * 2; path(ctx, s.pts, 0); ctx.setLineDash([]); return;
    }
    ctx.lineCap = 'round'; ctx.strokeStyle = css(s.c, 0, o.base); ctx.lineWidth = s.r * 1.9; path(ctx, s.pts, 0); ctx.lineCap = 'butt';
    const n = Math.round(s.r * o.fibres); for (let i = 0; i < n; i++) {
      const u = R() * 2 - 1, edge = 1 - Math.abs(u) * .45; ctx.setLineDash([2 + R() * 11 * edge, gap * (.4 + R()), 1 + R() * 5, gap * R() * 1.4]); ctx.lineDashOffset = R() * 20;
      ctx.strokeStyle = css(s.c, (R() - .5) * o.vary, o.alpha); ctx.lineWidth = o.thick * (.6 + R() * .8); path(ctx, s.pts, u * s.r);
    }
    ctx.setLineDash([]);
  };
  function oil(ctx, s) {
    if (s.knife && s.r > 3) return knife(ctx, s);
    if (s.r < 2.4) return brush(ctx, s); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; const R = rng(s.seed), n = clamp(Math.round(s.r * .8), 3, 13);
    ctx.strokeStyle = css(s.c, 0, .94); ctx.lineWidth = s.r * 1.9; path(ctx, s.pts, 0);
    for (let i = 0; i < n; i++) { const o = ((i + .5) / n * 2 - 1) * s.r * .92, v = (R() - .5) * 26; ctx.strokeStyle = css(s.c, v, .7); ctx.lineWidth = 2 * s.r / n * 1.15; path(ctx, s.pts, o); if (i % 2) { ctx.strokeStyle = css(s.c, v > 0 ? 46 : -40, .26); ctx.lineWidth = Math.max(.7, s.r / n * .7); path(ctx, s.pts, o + s.r / n); } }
    ctx.lineWidth = Math.max(1, s.r * .14); ctx.strokeStyle = css(s.c, 62, .32); path(ctx, s.pts, -s.r * .84); ctx.strokeStyle = css(s.c, -58, .32); path(ctx, s.pts, s.r * .9);
  }
  function knife(ctx, s) { // palette knife: one flat, square-ended smear with a raised ridge of paint on the edge
    const R = rng(s.seed), r = s.r * 1.08; ctx.lineCap = 'butt'; ctx.lineJoin = 'bevel'; ctx.strokeStyle = css(s.c, 0, .96); ctx.lineWidth = r * 2; path(ctx, s.pts, 0);
    for (let i = 0; i < 3; i++) { ctx.strokeStyle = css(s.c, (R() - .5) * 34, .45); ctx.lineWidth = r * (.25 + R() * .5); path(ctx, s.pts, (R() * 1.5 - .75) * r); }
    ctx.lineWidth = Math.max(1, r * .16); ctx.strokeStyle = css(s.c, 66, .5); path(ctx, s.pts, -r * .92); ctx.strokeStyle = css(s.c, -62, .42); path(ctx, s.pts, r * .95);
  }
  function sfumato(ctx, s) { ctx.lineCap = 'round'; ctx.lineJoin = 'round'; for (const [w, a] of s.r < 2.5 ? [[2, .6]] : [[2.5, .14], [2, .28], [1.4, .42], [.8, .4]]) { ctx.strokeStyle = css(s.c, 0, a); ctx.lineWidth = s.r * w; path(ctx, s.pts, 0); } }
  function tile(ctx, s) {
    const tiny = s.size < 6, g = tiny ? s.size * .05 : Math.max(.45, s.size * .055), a = s.size / 2 - g, r = Math.min(2.4, a * .28);
    if (s.clear) { ctx.fillStyle = tiny ? css(s.c, -26, 1) : '#8f877d'; ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size); }
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot);
    const box = () => { ctx.beginPath(); ctx.roundRect(-a, -a, a * 2, a * 2, r); };
    ctx.fillStyle = css(s.c, 0, 1); box(); ctx.fill(); if (tiny) return ctx.restore(); ctx.lineWidth = Math.max(.6, a * .13); const e = a - ctx.lineWidth / 2;
    ctx.strokeStyle = 'rgba(255,255,255,.42)'; ctx.beginPath(); ctx.moveTo(-e, e); ctx.lineTo(-e, -e); ctx.lineTo(e, -e); ctx.stroke();
    ctx.strokeStyle = 'rgba(30,24,34,.3)'; ctx.beginPath(); ctx.moveTo(e, -e); ctx.lineTo(e, e); ctx.lineTo(-e, e); ctx.stroke();
    if (s.shine) { ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.ellipse(-a * .3, -a * .35, a * .4, a * .2, -.6, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  function cut(ctx, s) {
    ctx.save(); ctx.beginPath();
    for (const l of s.loops) { const m = i => [(l[i][0] + l[(i + 1) % l.length][0]) / 2, (l[i][1] + l[(i + 1) % l.length][1]) / 2]; let p = m(l.length - 1); ctx.moveTo(p[0], p[1]); for (let i = 0; i < l.length; i++) { p = m(i); ctx.quadraticCurveTo(l[i][0], l[i][1], p[0], p[1]); } ctx.closePath(); }
    const u = ctx.getTransform().a; ctx.shadowColor = 'rgba(48,38,58,.5)'; ctx.shadowBlur = s.lift * 2.2 * u; ctx.shadowOffsetX = s.lift * .7 * u; ctx.shadowOffsetY = s.lift * u; ctx.fillStyle = css(s.c, 0, 1); ctx.fill('evenodd');
    ctx.shadowColor = 'transparent'; ctx.fillStyle = grain(ctx, 'fibreL', [255, 255, 255], .3, 1, .12); ctx.fill('evenodd'); ctx.fillStyle = grain(ctx, 'fibreD', [40, 30, 40], .25, 2, .05); ctx.fill('evenodd');
    ctx.strokeStyle = css(s.c, 48, .6); ctx.lineWidth = 1.1; ctx.stroke(); ctx.restore();
  }
  function crack(ctx, s) { ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(34,24,12,.2)'; ctx.lineWidth = s.lw; path(ctx, s.pts, 0); ctx.strokeStyle = 'rgba(255,236,190,.12)'; path(ctx, s.pts, s.lw); }

  // ---------- planners ----------
  function hatch(scene, el, part) { // pencil: parallel lines. First an even, light layer of the main colour, then darker areas get extra crossing layers, then the lighter colours
    const { w, h, W, H, k, planes, labels, dir } = scene, S = Math.max(W, H) / 1200, R = rng(55 + el.id * 31 + part * 7), base = tones(scene, el).base.map(v => v + (255 - v) * .35), src = scene.soft ??= planes.map(p => blur(p, w, h, 1, 2)), out = [], rest = scene.rest(el.kind);
    const at = (X, Y) => clamp(Math.floor(Y / k), 0, h - 1) * w + clamp(Math.floor(X / k), 0, w - 1);
    [[0, 5.2, 9, 1.75, 256], [.45, 5.2, 8, 1.5, 246], [-.6, 6, 6, 1.3, 165], [1.1, 6, 5, 1.2, 95]].slice(0, part === 1 ? 4 : 2).forEach(([turn, gap, len, wd, dark], layer) => {
      const cell = Math.sqrt(gap * len * 4.5) * S, L = [];
      for (let y0 = 0; y0 < H; y0 += cell) for (let x0 = 0; x0 < W; x0 += cell) for (let q = 0; q < 2; q++) {
        const x = Math.min(W - 1, x0 + R() * cell), y = Math.min(H - 1, y0 + R() * cell), i = at(x, y); if (labels[i] !== el.id) continue;
        const C = [src[0][i], src[1][i], src[2][i]], g = .3 * C[0] + .59 * C[1] + .11 * C[2]; if (part ? g > dark || g > 248 || differ(C, base) < 18 || (g < luma(base)) !== (part === 1) : g > 252) continue;
        const ok = (X, Y) => { const j = at(X, Y); return labels[j] === el.id && (!part || Math.abs(src[0][j] - C[0]) + Math.abs(src[1][j] - C[1]) + Math.abs(src[2][j] - C[2]) < 52); };
        const v = (R() - .5) * (part ? 16 : 6) - (layer && part ? 8 : 0);
        L.push({ pts: trace(scene, x, y, 5 * S, len * 1.5, dir, rest + turn + (R() - .5) * .12, ok, R), r: wd * S, c: (part ? C : base).map(z => z + v), seed: R() * 1e9 | 0, key: y + (R() - .5) * 110 });
      }
      L.sort((a, b) => a.key - b.key); out.push(...L);
    });
    return out;
  }

  function tiles(scene) { // small tiles where the picture is busy, large ones where it is calm
    if (scene.tiles) return scene.tiles; const { w, h, W, H, k, planes, labels, elements } = scene, R = rng(77), big = Math.max(W, H) / 48, coarse = elements.map(() => []), fine = [];
    const stat = (x, y, s) => { const x0 = Math.floor(x / k), y0 = Math.floor(y / k), x1 = Math.min(w, Math.max(x0 + 1, Math.round((x + s) / k))), y1 = Math.min(h, Math.max(y0 + 1, Math.round((y + s) / k))), votes = new Uint16Array(elements.length), m = [0, 0, 0]; let n = 0, sq = 0, sl = 0; for (let Y = y0; Y < y1; Y++) for (let X = x0; X < x1; X++) { const i = Y * w + X; votes[labels[i]]++; n++; for (let c = 0; c < 3; c++) m[c] += planes[c][i]; const l = (planes[0][i] + planes[1][i] + planes[2][i]) / 3; sl += l; sq += l * l; } let el = 0; votes.forEach((v, q) => { if (v > votes[el]) el = q; }); return { el, pure: votes[el] / n, sd: Math.sqrt(Math.max(0, sq / n - (sl / n) ** 2)), c: m.map(v => v / n) }; };
    const mk = (x, y, s, t, clear) => { const v = (R() - .5) * 15; return { x: x + s / 2, y: y + s / 2, size: s, c: t.c.map(z => z + v + (R() - .5) * 5), rot: (R() - .5) * .07, clear, key: y + (R() - .5) * big * 3 }; };
    const visit = (x, y, s, depth) => { if (x >= W - 1 || y >= H - 1) return; const t = stat(x, y, s); if (depth < 1 && (t.pure < .93 || t.sd > 13)) { for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) visit(x + a * s / 2, y + b * s / 2, s / 2, depth + 1); return; } coarse[t.el].push(mk(x, y, s, t)); if (depth === 1 && (t.sd > 9 || t.pure < .85)) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const X = x + a * s / 2, Y = y + b * s / 2; if (X < W && Y < H) { const q = mk(X, Y, s / 2, stat(X, Y, s / 2), true); q.el = t.el; q.key += t.el * 1e4; fine.push(q); } } };
    for (let y = 0; y < H; y += big) for (let x = 0; x < W; x += big) visit(x, y, big, 0);
    coarse.forEach(a => a.sort((p, q) => p.key - q.key)); fine.sort((p, q) => p.key - q.key); return scene.tiles = { coarse, fine, big };
  }
  function tileLayer(scene, el, part) { // tiles cannot lie on top of each other, so the main colour goes down first with gaps, then the dark tiles, then the light ones
    const { base } = tones(scene, el), out = []; for (const t of tiles(scene).coarse[el.id]) { const near = differ(t.c, base) < 40; if ((near ? 0 : luma(t.c) < luma(base) ? 1 : 2) === part) out.push(near ? { ...t, c: t.c.map((v, q) => v * .4 + base[q] * .6) } : t); } return out;
  }
  function tileLights(scene) {
    const { W, H, full, lights } = scene, { big } = tiles(scene), s = big / 4, out = [];
    for (let y = 0; y < H - 1; y += s) for (let x = 0; x < W - 1; x += s) { let n = 0, c = 0; const m = [0, 0, 0]; for (let Y = Math.floor(y); Y < Math.min(H, y + s); Y++) for (let X = Math.floor(x); X < Math.min(W, x + s); X++) { n++; const i = Y * W + X; if (lights[i]) { c++; for (let q = 0; q < 3; q++) m[q] += full[i * 4 + q]; } } if (c / n > .42) out.push({ x: x + s / 2, y: y + s / 2, size: s, rot: 0, clear: true, shine: true, c: m.map(v => v / c + (255 - v / c) * .35) }); }
    return out;
  }

  function tileFaces(scene) { // faces need far smaller tiles than the rest of the picture
    const { w, h, W, H, k, full, face, faceSize } = scene, { big } = tiles(scene), s = clamp(faceSize * W / 46, 3.2, big / 4), R = rng(271), out = [];
    for (let y = 0; y < H - 1; y += s) for (let x = 0; x < W - 1; x += s) { const X = Math.min(W - 1, x + s / 2 | 0), Y = Math.min(H - 1, y + s / 2 | 0); if (face[Math.floor(Y / k) * w + Math.floor(X / k)] < .35) continue; const m = [0, 0, 0]; let n = 0; for (let b = Math.floor(y); b < Math.min(H, y + s); b++) for (let a = Math.floor(x); a < Math.min(W, x + s); a++) { n++; for (let q = 0; q < 3; q++) m[q] += full[(b * W + a) * 4 + q]; } out.push({ x: x + s / 2, y: y + s / 2, size: s, rot: (R() - .5) * .05, clear: true, c: m.map(v => v / n), key: y + (R() - .5) * big }); }
    return out.sort((a, b) => a.key - b.key);
  }

  function pieces(mask, w, h, min) { // connected areas, largest first
    const seen = new Uint8Array(w * h), out = [];
    for (let s = 0; s < w * h; s++) if (mask[s] && !seen[s]) { const px = [s]; seen[s] = 1; for (let q = 0; q < px.length; q++) { const i = px[q], x = i % w; if (x && mask[i - 1] && !seen[i - 1]) { seen[i - 1] = 1; px.push(i - 1); } if (x < w - 1 && mask[i + 1] && !seen[i + 1]) { seen[i + 1] = 1; px.push(i + 1); } if (i >= w && mask[i - w] && !seen[i - w]) { seen[i - w] = 1; px.push(i - w); } if (i + w < w * h && mask[i + w] && !seen[i + w]) { seen[i + w] = 1; px.push(i + w); } } if (px.length >= min) out.push(px); }
    return out.sort((a, b) => b.length - a.length);
  }
  function contour(px, w, h, k, soft) { // smooth scissor-cut outline (marching squares)
    let x0 = w, y0 = h, x1 = 0, y1 = 0; for (const i of px) { const x = i % w, y = i / w | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const P = 5, W = x1 - x0 + 1 + 2 * P, H = y1 - y0 + 1 + 2 * P; let f = new Float32Array(W * H); const own = new Uint8Array(w * h); for (const i of px) own[i] = 1;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) f[y * W + x] = own[clamp(y + y0 - P, 0, h - 1) * w + clamp(x + x0 - P, 0, w - 1)];
    f = blur(f, W, H, soft, 2); for (let x = 0; x < W; x++) f[x] = f[(H - 1) * W + x] = 0; for (let y = 0; y < H; y++) f[y * W] = f[y * W + W - 1] = 0;
    const next = new Map(), pt = new Map(), T = [[], [3, 0], [0, 1], [3, 1], [1, 2], [3, 0, 1, 2], [0, 2], [3, 2], [2, 3], [2, 0], [0, 1, 2, 3], [2, 1], [1, 3], [1, 0], [0, 3], []];
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
      const i = y * W + x, a = f[i], b = f[i + 1], c = f[i + W + 1], d = f[i + W], t = T[(a > .5) + 2 * (b > .5) + 4 * (c > .5) + 8 * (d > .5)]; if (!t.length) continue;
      const id = [2 * i, 2 * (i + 1) + 1, 2 * (i + W), 2 * i + 1], pos = [() => [x + (.5 - a) / (b - a), y], () => [x + 1, y + (.5 - b) / (c - b)], () => [x + (.5 - d) / (c - d), y + 1], () => [x, y + (.5 - a) / (d - a)]];
      for (let q = 0; q < t.length; q += 2) { next.set(id[t[q]], id[t[q + 1]]); for (const e of [t[q], t[q + 1]]) if (!pt.has(id[e])) pt.set(id[e], pos[e]()); }
    }
    const loops = []; while (next.size) { let s = next.keys().next().value; const l = []; while (next.has(s)) { const n = next.get(s); next.delete(s); const p = pt.get(s); l.push([(p[0] + x0 - P + .5) * k, (p[1] + y0 - P + .5) * k]); s = n; } if (l.length > 7) loops.push(l.filter((_, i) => i % 2 === 0)); } return loops;
  }
  const mean = (px, planes) => { const m = [0, 0, 0]; for (const i of px) for (let c = 0; c < 3; c++) m[c] += planes[c][i]; return m.map(v => v / px.length); };
  function groups(scene, el, soft, k) {
    const { w, h, planes, labels } = scene, bl = planes.map(p => blur(p, w, h, soft, 2)), idx = []; for (let i = 0; i < w * h; i++) if (labels[i] === el.id) idx.push(i);
    const mid = i => bl[0][i] + bl[1][i] + bl[2][i]; idx.sort((a, b) => mid(a) - mid(b)); const f = new Float32Array(idx.length * 3); idx.forEach((i, q) => { for (let c = 0; c < 3; c++) f[q * 3 + c] = bl[c][i]; });
    const { as } = Vision.kmeans(f, 3, k, 9), g = Array.from({ length: k }, () => []); idx.forEach((i, q) => g[as[q]].push(i)); return g.filter(a => a.length).sort((a, b) => b.length - a.length);
  }
  function paperPieces(scene, el, part) { // 0 the whole shape in its main colour, 1 the darker pieces, 2 the lighter ones
    if (scene.cut?.id !== el.id) scene.cut = { id: el.id, all: cutPieces(scene, el) }; const { base } = tones(scene, el); return scene.cut.all.filter(p => (p.whole ? 0 : luma(p.c) < luma(base) ? 1 : 2) === part);
  }
  function cutPieces(scene, el) {
    const { w, h, k, planes, labels, elements } = scene, n = w * h, own = new Float32Array(n), cloud = elements.find(e => e.kind === 'cloud'); for (let i = 0; i < n; i++) own[i] = labels[i] === el.id ? 1 : 0; const reach = blur(own, w, h, 9, 2), base = new Uint8Array(n); for (let i = 0; i < n; i++) base[i] = own[i] || (labels[i] > el.id && (reach[i] > .04 || (el.kind === 'sky' && cloud && labels[i] === cloud.id))) ? 1 : 0;
    const g = groups(scene, el, 4, el.area > .1 ? 5 : 3), out = [], lift = 5 + 5 * Math.min(1, el.area * 4), first = tones(scene, el).base;
    for (const px of pieces(base, w, h, 14)) { const loops = contour(px, w, h, k, 1.6); if (loops.length) out.push({ loops, c: first, lift, whole: true }); }
    for (const q of g.slice(1)) { const m = new Uint8Array(n); for (const i of q) m[i] = 1; for (const px of pieces(m, w, h, 45).slice(0, 26)) { const loops = contour(px, w, h, k, 2); if (loops.length) out.push({ loops, c: mean(px, planes), lift: 4 }); } } return out;
  }
  function paperDetails(scene) {
    const { w, h, k, planes, elements } = scene, out = []; for (const el of elements) { const all = []; for (const q of groups(scene, el, 1, 6)) { const m = new Uint8Array(w * h); for (const i of q) m[i] = 1; all.push(...pieces(m, w, h, 12).filter(p => p.length < w * h * .012)); } for (const px of all.sort((a, b) => b.length - a.length).slice(0, 40 + 260 * el.area | 0)) { const loops = contour(px, w, h, k, 1); if (loops.length) out.push({ loops, c: mean(px, planes), lift: 2.2 }); } } return out;
  }
  function paperFaces(scene) { // a face in ten paper tones, cut from the large picture so that eyes and mouth keep their shape
    const { w, h, W, H, k, full, face } = scene, on = Uint8Array.from(face, v => v > .3 ? 1 : 0), out = [];
    for (const area of pieces(on, w, h, 30)) {
      let x0 = w, y0 = h, x1 = 0, y1 = 0; for (const i of area) { const x = i % w, y = i / w | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
      const q = Math.max(1, Math.round((x1 - x0) * k / 300)), cw = Math.floor((x1 - x0) * k / q), ch = Math.floor((y1 - y0) * k / q), labels = new Uint8Array(cw * ch), planes = [0, 1, 2].map(() => new Float32Array(cw * ch)), mine = new Set(area), all = [];
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const X = Math.min(W - 1, x0 * k + x * q), Y = Math.min(H - 1, y0 * k + y * q), i = y * cw + x, o = (Y * W + X) * 4; labels[i] = mine.has(Math.floor(Y / k) * w + Math.floor(X / k)) ? 1 : 0; for (let c = 0; c < 3; c++) planes[c][i] = full[o + c]; }
      for (const tone of groups({ w: cw, h: ch, planes, labels }, { id: 1 }, 1, 10)) { const m = new Uint8Array(cw * ch); for (const i of tone) m[i] = 1; for (const px of pieces(m, cw, ch, 9)) { const loops = contour(px, cw, ch, q, 1).map(l => l.map(([x, y]) => [x + x0 * k, y + y0 * k])); if (loops.length) all.push({ loops, c: mean(px, planes), lift: .5, n: px.length }); } }
      out.push(...all.sort((a, b) => b.n - a.n));
    }
    return out;
  }
  function paperLights(scene) {
    const { w, h, k, W, lights, planes } = scene, m = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * k * W + x * k; if (lights[i] + lights[i + 1] + lights[i + W] + lights[i + W + 1] > 1) m[y * w + x] = 1; }
    return pieces(m, w, h, 7).slice(0, 420).map(px => ({ loops: contour(px, w, h, k, 1), c: mean(px, planes).map(v => v + (255 - v) * .5), lift: 1.8 })).filter(p => p.loops.length);
  }

  function cracks(scene) {
    const { W, H } = scene, S = Math.max(W, H) / 1200, R = rng(1503), out = [];
    for (let i = 0; i < 620; i++) { let x = R() * W, y = R() * H, a = (R() < .6 ? 0 : 1.57) + (R() - .5) * .9; const pts = [[x, y]], n = 4 + R() * 11 | 0; for (let q = 0; q < n; q++) { a += (R() - .5) * .75; x += Math.cos(a) * 7 * S; y += Math.sin(a) * 7 * S; pts.push([x, y]); } out.push({ crack: true, pts, lw: (.5 + R() * .7) * S, c: [70, 50, 30], key: y }); } return out.sort((a, b) => a.key - b.key);
  }
  function swirls(scene) { // flowing direction field with a few large whirls in calm areas
    const { w, h, dir, labels, elements } = scene, n = w * h, R = rng(1889), noise = blur(Float32Array.from({ length: n }, () => R()), w, h, Math.round(Math.max(w, h) / 15), 2); let lo = 1, hi = 0; for (const v of noise) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const sky = elements.find(e => e.kind === 'sky'), c = [[.25, .16, .15], [.6, .22, .19], [.87, .11, .11]].map(q => [q[0] * w, q[1] * h, q[2] * w]), o = { cos: new Float32Array(n), sin: new Float32Array(n), str: new Float32Array(n).fill(1) };
    for (let i = 0; i < n; i++) { const x = i % w, y = i / w | 0, e = elements[labels[i]], calm = e === sky || e.kind === 'cloud' || e.kind === 'wall'; let t = Painter.REST[e.kind] ?? .5; t += ((noise[i] - lo) / (hi - lo) - .5) * (calm ? 3 : 1.9); let C = Math.cos(2 * t), Z = Math.sin(2 * t); if (calm) for (const [X, Y, r] of c) { const d = Math.hypot(x - X, y - Y), m = Math.exp(-((d / r) ** 2)) * 5, a = Math.atan2(y - Y, x - X) + 1.42; C += m * Math.cos(2 * a); Z += m * Math.sin(2 * a); } const m = Math.hypot(C, Z) || 1, q = Math.min(1, dir.str[i] * (calm ? .7 : 1.25)); o.cos[i] = dir.cos[i] / (Math.hypot(dir.cos[i], dir.sin[i]) || 1) * q + C / m * (1 - q); o.sin[i] = dir.sin[i] / (Math.hypot(dir.cos[i], dir.sin[i]) || 1) * q + Z / m * (1 - q); } return o;
  }

  // ---------- the styles ----------
  const CREAM = [240, 228, 208];
  const CARE = [[2.2, 30], [1.3, 22], [.8, 17]]; // brush size and how small a difference to correct, for faces
  const FULL = [[6.5, 4500, 40], [3.6, 9000, 40], [2, 15000, 42], [1.3, 17000, 50]];
  const list = [
    { id: 'acrylic', name: 'Acrylic', grade: sat(1.13), mark: brush, details: FULL, mix: 'paint' },
    { id: 'caricature', name: 'Caricature', funny: true, layered: true, grade: () => {}, steps: s => Caricature.steps(s), mark: (ctx, s) => Caricature.mark(ctx, s), details: [], mix: 'pick', paper: [255, 255, 255] },
    { id: 'oil', name: 'Oil painting', knife: ['mountain', 'rock', 'building', 'wall', 'snow', 'road', 'furniture', 'sea', 'floor'], grade: sat(1.2), mark: oil, size: 1.15, len: 1.25, jitter: 1.3, details: [[7, 5000, 42], [4.2, 8000, 44], [2.6, 11000, 50]], mix: 'paint', paper: [246, 236, 218] },
    { id: 'gogh', name: 'Van Gogh', grade: grades.gogh, mark: oil, size: .74, len: 1.5, jitter: 3.4, dense: true, dir: swirls, care: [[3.4, 54], [2.2, 50], [1.3, 40]], details: [[4.6, 7000, 66], [3, 9000, 74]], light: 1.5, mix: 'paint', paper: [226, 206, 160] },
    { id: 'mona', name: 'Mona Lisa', grade: grades.master, mark: sfumato, size: .9, jitter: .35, details: [[5, 6000, 26], [2.8, 12000, 28], [1.7, 16000, 30], [1.1, 15000, 38]], cracks, mix: 'paint', paper: [176, 146, 100], glow: .5 },
    { id: 'colourpencil', name: 'Colour pencils', grade: sat(1.3), plan: hatch, mark: dry({ gap: 2.2, alpha: .72, base: .3, fibres: .8, vary: 18, thick: 1.6 }), details: [[1.7, 8000, 84], [1.2, 13000, 80]], mix: 'pick', light: .9 },
    { id: 'pencil', name: 'Pencil sketch', grade: grades.grey, plan: hatch, mark: dry({ gap: 2.4, alpha: .66, base: .25, fibres: .8, vary: 16, thick: 1.5 }), details: [[1.7, 8000, 84], [1.1, 14000, 78]], mix: 'pick', light: .9 },
    { id: 'oilpastel', name: 'Oil pastels', grade: grades.wax, mark: dry({ gap: 3.4, alpha: .9, base: .62, fibres: .95, vary: 46, thick: 2.6 }), size: .72, len: .9, jitter: 2, solo: true, details: [[5, 5000, 74], [3.2, 7000, 80]], light: 1.7, mix: 'pick', paper: CREAM },
    { id: 'softpastel', name: 'Soft pastels', grade: grades.pastel, mark: dry({ gap: 3, alpha: .42, base: .42, fibres: 1, vary: 24, thick: 2 }), size: .8, jitter: 1.2, solo: true, details: [[4.5, 7000, 46], [2.6, 12000, 50], [1.6, 9000, 60]], light: 1.3, mix: 'pick', paper: [236, 222, 212] },
    { id: 'collage', name: 'Paper cutout', layered: true, grade: sat(1.28), plan: paperPieces, mark: cut, detail: [paperDetails], faces: paperFaces, lights: paperLights, mix: 'pick', secs: .75, paper: [244, 234, 220] },
    { id: 'mosaic', name: 'Mosaic tiles', grade: sat(1.32), plan: tileLayer, mark: tile, detail: [s => tiles(s).fine.filter(t => !s.elements[t.el].focus)], own: (s, e) => tiles(s).fine.filter(t => t.el === e.id), faces: tileFaces, lights: tileLights, mix: 'pick', paper: [143, 135, 125] }
  ];
  for (const s of list) s.care ??= CARE;
  return { list, get: id => list.find(s => s.id === id) || list[0], crack };
})();
