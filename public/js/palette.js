// Colour for the user's own photos. Lightness is kept, because it carries the likeness. Hue is enriched the way a
// painter does it: a complementary backdrop, coloured shadows, and small patches of broken colour.
const Palette = (() => {
  const { blur, clamp } = Vision, RAD = Math.PI / 180;
  const step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lum = (r, g, b) => .3 * r + .59 * g + .11 * b;
  const NATURE = 'sky cloud sea water river grass tree mountain sand snow rock ground flower'.split(' ');

  function fromLab(L, a, b) {
    const y = (L + 16) / 116, x = y + a / 500, z = y - b / 200, f = t => t > .2069 ? t * t * t : (t - 16 / 116) / 7.787, g = v => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055);
    const X = f(x) * .95047, Y = f(y), Z = f(z) * 1.08883, c = v => g(clamp(v, 0, 1));
    return [c(3.2406 * X - 1.5372 * Y - .4986 * Z), c(-.9689 * X + 1.8758 * Y + .0415 * Z), c(.0557 * X - .204 * Y + 1.057 * Z)];
  }
  // The hue that stands out most among the chosen pixels, in degrees. Skin alone would make every portrait orange.
  function mainHue(lab, use) {
    const bins = new Float32Array(36); let n = 0;
    for (let i = 0; i < lab.length / 3; i += 3) { const w = use ? use(i) : 1; if (!w) continue; const a = lab[i * 3 + 1], b = lab[i * 3 + 2], C = Math.hypot(a, b); n++; if (C > 7) bins[Math.floor(((Math.atan2(b, a) / RAD + 360) % 360) / 10) % 36] += C * w; }
    let best = 0, top = 0; for (let i = 0; i < 36; i++) { const v = bins[(i + 35) % 36] * .6 + bins[i] + bins[(i + 1) % 36] * .6; if (v > top) { top = v; best = i; } }
    return top > n * .6 ? best * 10 + 5 : null;
  }
  function noise(w, h, r, seed) { // smooth, seeded, roughly even between 0 and 1
    const R = Painter.rng(seed), f = blur(Float32Array.from({ length: w * h }, R), w, h, r, 2); let m = 0, s = 0;
    for (const v of f) m += v; m /= f.length; for (const v of f) s += (v - m) ** 2; s = Math.sqrt(s / f.length) || 1;
    return f.map(v => 1 / (1 + Math.exp(-1.7 * (v - m) / s)));
  }

  // Gives one red, green and blue shift per small pixel, so both picture sizes get exactly the same colours.
  function shifts(rgba, a, w, h, face) {
    const { lab, labels, elements } = a, n = w * h, focus = new Set(Vision.sequence(a).elements.filter(e => e.focus).map(e => e.source.id));
    const isSkin = i => { const L = lab[i * 3], A = lab[i * 3 + 1], B = lab[i * 3 + 2], C = Math.hypot(A, B), H = Math.atan2(B, A) / RAD; return L > 28 && L < 93 && C > 9 && C < 48 && H > 18 && H < 78; };
    const people = new Set(elements.filter(e => e.kind === 'person').map(e => e.id));
    const hero = mainHue(lab, focus.size ? i => focus.has(labels[i]) ? (people.has(labels[i]) && isSkin(i) ? .25 : 1) : 0 : null) ?? 45, comp = hero + 180;
    const own = elements.map(e => mainHue(lab, i => labels[i] === e.id ? 1 : 0)), r = Math.max(w, h) / 600;
    const drift = noise(w, h, 62 * r, 11), warm = noise(w, h, 7 * r, 23), cool = noise(w, h, 6 * r, 37), out = [0, 1, 2].map(() => new Float32Array(n));
    for (let i = 0; i < n; i++) {
      const e = elements[labels[i]], L = lab[i * 3]; let A = lab[i * 3 + 1], B = lab[i * 3 + 2]; const C = Math.hypot(A, B), room = step(2, 30, L) * (1 - step(80, 100, L) * .6);
      const add = (hue, amount) => { A += Math.cos(hue * RAD) * amount; B += Math.sin(hue * RAD) * amount; };
      const skin = Math.max(face && (!people.size || people.has(e.id)) ? face[i] : 0, people.has(e.id) && isSkin(i) ? .8 : 0), free = 1 - skin, plain = 1 - .85 * step(14, 42, C), dark = 1 - step(14, 56, L), light = step(62, 96, L);
      const rich = 1 + .4 * Math.exp(-((C / 34) ** 2)) * free + .12; A *= rich; B *= rich;
      if (free > 0) {
        const home = own[e.id] ?? (focus.has(e.id) ? hero : comp), nature = NATURE.includes(e.kind);
        if (!focus.has(e.id)) { // the backdrop leans to the colour opposite the subject, drifting through its neighbours
          const t = (nature ? .16 : .74) * (1 - .92 * step(14, 42, C)) * free, H = (comp + (drift[i] - .5) * 96) * RAD, D = 27 * room; A += (Math.cos(H) * D - A) * t; B += (Math.sin(H) * D - B) * t;
        }
        add(home + 180, 15 * dark * room * free * plain); add(78, 7 * light * free);
        add(home + 180 + (drift[i] - .5) * 60, 12 * step(.55, .95, warm[i]) * room * free * plain); add(focus.has(e.id) ? home + 55 : hero, (focus.has(e.id) ? 13 : 15) * step(.6, .95, cool[i]) * room * free * plain);
      }
      if (skin > 0) { add(300, 7 * dark * skin); add(28, 4 * step(38, 60, L) * (1 - light) * skin); add(75, 4 * light * skin); } // violet shadows, rosy middle, warm light
      const lift = 7 * (1 - step(3, 26, L)) * free, c = fromLab(L + lift, A, B), o = i * 4, up = lift * 1.6, fix = lum(rgba[o], rgba[o + 1], rgba[o + 2]) + up - lum(...c); // no dead blacks
      for (let q = 0; q < 3; q++) out[q][i] = c[q] + fix - rgba[o + q];
    }
    return out.map(f => blur(f, w, h, 1, 1));
  }
  function apply(d, W, H, s, w, h) {
    const kx = w / W, ky = h / H;
    for (let y = 0; y < H; y++) { const fy = clamp((y + .5) * ky - .5, 0, h - 1), y0 = fy | 0, y1 = Math.min(h - 1, y0 + 1), v = fy - y0; for (let x = 0; x < W; x++) {
      const fx = clamp((x + .5) * kx - .5, 0, w - 1), x0 = fx | 0, x1 = Math.min(w - 1, x0 + 1), u = fx - x0, a = y0 * w + x0, b = y0 * w + x1, c = y1 * w + x0, e = y1 * w + x1, o = (y * W + x) * 4;
      for (let q = 0; q < 3; q++) { const f = s[q]; d[o + q] += (f[a] * (1 - u) + f[b] * u) * (1 - v) + (f[c] * (1 - u) + f[e] * u) * v; }
    } }
  }
  // Two pale washes and one strong shade for the page, taken from the picture.
  function tint(lab) {
    const H = mainHue(lab) ?? 45, hex = (L, C, h) => '#' + fromLab(L, Math.cos(h * RAD) * C, Math.sin(h * RAD) * C).map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
    return [hex(88, 26, H), hex(88, 24, H + 180), hex(40, 46, H)];
  }
  return { shifts, apply, tint };
})();
