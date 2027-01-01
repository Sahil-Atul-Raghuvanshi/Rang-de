(() => {
  const $ = id => document.getElementById(id), cv = $('paint'), ctx = cv.getContext('2d', { willReadFrequently: true });
  const wet = $('wet'), wetCtx = wet.getContext('2d'); let damp = false, held = {}, hand = {}; const painter = Hand.mount($('brush')); // the stroke that is being made lies on its own layer until it is finished
  const PACE = [180, 90, 45, 20, 8];
  let who = 'hand', person = 'gogh', scene, base, length = 1, funny = .5, trying = false, style = Styles.get('gogh'), steps = [], snaps = [], cur = 0, ops = [], pos = 0, batch = 0, playing = false, raf = 0, last = 0, budget = 0, job = 0, ratio = 1.5, jumping = false, tint;

  // ---------- recognition models ----------
  let waitText = null;
  function model(query) {
    const m = { state: 'loading', pct: 0 }; let worker, done = null;
    const settle = v => { const f = done; done = null; if (f) f(v); };
    const giveUp = e => { console.warn('Model unavailable', query, e?.message || ''); m.state = 'failed'; settle(null); };
    function start() {
      m.state = 'loading';
      try {
        const w = worker = new Worker('js/worker.js' + query, { type: 'module' }); w.onerror = e => w === worker && giveUp(e);
        w.onmessage = ({ data: d }) => {
          if (w !== worker) return;
          if (d.type === 'progress') m.pct = d.value; else if (d.type === 'ready') m.state = 'ready'; else if (d.type === 'failed') giveUp(d);
          else { if (d.type === 'error') console.warn(d.message); settle(d.result || null); restart(); }
          if (waitText) busy(waitText());
        };
      } catch (e) { giveUp(e); }
    }
    // Model memory never shrinks, so a fresh worker after each photo keeps long sessions light.
    const restart = () => { worker.terminate(); start(); };
    m.run = im => {
      if (m.state === 'failed') return Promise.resolve(null);
      if (done) { settle(null); restart(); } // a newer photo replaces the one being read
      return new Promise(res => {
        const buf = im.data.slice().buffer, t = setTimeout(() => { settle(null); restart(); }, 120000);
        done = v => { clearTimeout(t); res(v); }; worker.postMessage({ id: 1, pixels: buf, w: im.width, h: im.height }, [buf]);
      });
    };
    start(); return m;
  }
  const namer = model('?seg'), ranger = model('?depth'), finder = model('?face');

  // ---------- small helpers ----------
  const label = (id, t) => $(id).querySelector('span').textContent = t;
  const busy = t => { $('busy').hidden = !t; $('busyText').textContent = t || ''; };
  const breathe = () => new Promise(r => setTimeout(r, 30));
  let toastT; const toast = t => { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => $('toast').hidden = true, 5000); };
  function fit() {
    const s = $('stage'), edge = innerWidth > 860 ? 10 : 6, W = s.clientWidth - edge * 2, H = s.clientHeight - edge * 2, r = ratio, w = Math.max(60, Math.min(W, H * r));
    $('frame').style.width = w + 'px'; $('frame').style.height = w / r + 'px';
  }
  new ResizeObserver(fit).observe($('stage'));

  // ---------- load a picture ----------
  async function begin(source, sw, sh, known) {
    const my = ++job; jumping = false; stop(); $('brush').classList.remove('on'); showPhoto(false);
    ratio = Vision.clamp(sw / sh, .4, 2.6); document.body.dataset.state = 'busy';
    const even = v => Math.round(v / 2) * 2; let w = 600, h = even(600 / ratio); if (ratio < 1) { h = 600; w = even(600 * ratio); } // video needs even sizes
    const k = innerWidth <= 860 || navigator.deviceMemory < 4 ? 2 : 3, W = w * k, H = h * k; cv.width = wet.width = W; cv.height = wet.height = H; Painter.paper(ctx, W, H); fit(); steps = []; $('steps').replaceChildren();
    busy('Getting the paper ready');
    const pic = document.createElement('canvas'); pic.width = W; pic.height = H; const p = pic.getContext('2d', { willReadFrequently: true });
    const cw = Math.min(sw, sh * ratio), ch = cw / ratio; p.fillStyle = '#fff'; p.fillRect(0, 0, W, H); p.imageSmoothingQuality = 'high'; p.drawImage(source, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, W, H);
    $('peek').src = pic.toDataURL('image/jpeg', .9); if (!known) $('peek').hidden = false;
    const sm = document.createElement('canvas'); sm.width = w; sm.height = h; const q = sm.getContext('2d', { willReadFrequently: true }); q.imageSmoothingQuality = 'high'; q.drawImage(pic, 0, 0, w, h);
    const full = p.getImageData(0, 0, W, H), small = q.getImageData(0, 0, w, h);
    let found = null, depth = null, seen = null; const looking = finder.run(full);
    if (!known) {
      waitText = () => namer.state === 'loading' ? `Opening the paint box ${namer.pct ? Math.round(namer.pct) + '%' : ''} (first time only)` : 'Finding each object and how far away it is'; busy(waitText());
      [found, depth, seen] = await Promise.all([namer.run(full), ranger.run(small), looking]); if (my !== job) return; waitText = null;
    } else { busy('Looking closely'); seen = await Promise.race([looking, new Promise(r => setTimeout(r, 12000))]); if (my !== job) return; }
    busy('Drawing the outline'); await breathe();
    const a = known ? Vision.fromLabels(small.data, w, h, known.labels, known.meta) : Vision.analyse(small.data, w, h, found, depth), faces = seen || [], face = Vision.faceMap(faces, w, h);
    if (!known) { const s = Palette.shifts(small.data, a, w, h, face); Palette.apply(full.data, W, H, s, w, h); Palette.apply(small.data, w, h, s, w, h); Gallery.tint(tint = Palette.tint(a.lab)); } else tint = Gallery.current().tint;
    base = { face, faces, known, w, h, W, H, k, full, small, a, lines: Vision.outline(a, w, h, face), dir: Painter.directions(a.luma, w, h, 7), fine: Painter.directions(a.luma, w, h, 2),
      title: known ? Gallery.current().name : '',
      note: !known && !found ? "The recognition model couldn't load, so these names are guesses from colour. Click a name to change it." : '' };
    hand = {}; await setStyle();
  }

  // The caricature is painted from a bent copy of the photo. Every other style uses the photo as it is.
  async function bent() {
    if (!style.funny) return base; const my = job, from = base; jumping = true; busy('Looking for what makes this face special');
    try {
      const found = await Caricature.landmarks(from); if (my !== job) return null; busy('Exaggerating it'); await breathe(); if (my !== job) return null;
      return Caricature.view(from, found, funny);
    } catch (e) { if (my !== job) return null; console.error(e); toast("The face couldn't be exaggerated, so this is a plain line drawing."); return { ...from, marks: [] }; }
    finally { if (my === job) jumping = false; }
  }

  // Plan the steps for the chosen style. The photo is only analysed once, so changing style is quick.
  async function setStyle() {
    stop(); showPhoto(false); Sheet.clear(); const view = await bent(); if (!view) return; trying = false; $('funny').hidden = !(style.funny && view.marks.length);
    const { w, h, W, H, k } = base, a = Vision.sequence(view.a, base.known, style.layered), lines = view.lines.map(l => ({ ...l, el: a.map[l.el] })).sort((x, y) => (y.main - x.main) || x.el - y.el || y.len - x.len), n = w * h, full = view.full.data.slice(), small = view.small.data.slice(); style.grade(full, W, H); style.grade(small, w, h);
    const planes = [0, 1, 2].map(c => { const f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = small[i * 4 + c]; return f; });
    scene = { w, h, W, H, k, planes, full, labels: a.labels, elements: a.elements, dir: view.dir, fine: view.fine, lines, marks: view.marks || [], exact: !!base.known, style, rest: kind => Painter.REST[kind] ?? .5, note: base.note };
    const { face, faces } = view, subject = new Set(a.elements.filter(e => e.focus).map(e => e.id)); scene.face = face; scene.faceSize = faces.length ? Math.min(...faces.map(f => f.w)) : 0;
    if (face || subject.size) Painter.sharpen(full, W, H, k, w, Float32Array.from({ length: n }, (_, i) => Math.max(face ? face[i] * .8 : 0, subject.has(a.labels[i]) ? .35 : 0)));
    scene.lights = Painter.findLights(full, W, H); if (face) for (let i = 0; i < W * H; i++) if (scene.lights[i] && face[Math.floor(Math.floor(i / W) / k) * w + Math.floor((i % W) / k)] > .2) scene.lights[i] = 0; // a face is finished with its own brush
    if (style.dir) scene.dir = scene.fine = style.dir(scene);
    Painter.paper(ctx, W, H, style.paper);
    // The face brush grows with the face, so strokes stay visible on a portrait and a small face stays recognisable.
    // On a large face the finest brush is kept for the eyes, nose and mouth.
    const grow = Vision.clamp(scene.faceSize * W / (Math.max(W, H) / 1200) / 95, 1, 2.8), care = style.care.map(([r, th], i) => [r * (i === 2 ? Math.sqrt(grow) : grow), th * (1 + (grow - 1) * .3)]);
    const T = style.secs || 1, plan = style.plan || Painter.elementStrokes, details = (style.detail || style.details.map(([r, cap, th], i) => s => Painter.detailStrokes(s, ctx, r, cap, th, 11 + i))).map(f => () => f(scene));
    const near = face && subject.size && !style.layered ? { ...scene, face: face.map((v, i) => subject.has(a.labels[i]) ? v : 0) } : scene; // face work stays off the background
    const likenessOf = sc => !face ? [] : style.faces ? [() => style.faces(sc)] : care.map(([r, th], i) => () => Painter.detailStrokes(sc, ctx, r, 26000, th, 51 + i, q => sc.face[q] > (i === 2 && grow > 1.3 ? .8 : .1), true)), likeness = likenessOf(near);
    const closer = e => style.own ? [() => style.own(scene, e)] : style.faces ? [] : [...style.details.slice(1).map(([r, cap, th], i) => () => Painter.detailStrokes(scene, ctx, r, cap, th, 31 + i, e.id)), () => Painter.detailStrokes(scene, ctx, care[1][0], 14000, care[0][1], 41, e.id, true)];
    // Every area in layers: one flat colour, the shading, the light and the blending. The main subject gets its details right after that.
    const count = style.plan ? 3 : 4, layered = e => { const more = e.focus ? closer(e) : []; return { batches: [...Array.from({ length: count }, (_, i) => () => plan(scene, e, i)), ...more], layers: [...Array(count).keys(), ...more.map(() => 4)] }; };
    details.push(...likeness); // repair anything the wider passes blurred
    steps = style.steps ? style.steps(scene) : [
      { name: 'Pencil outline', kind: 'sketch', secs: 4, batches: [() => Painter.pencilStrokes(scene, lines)] },
      ...a.elements.map(e => ({ name: e.name, kind: e.kind, el: e, secs: (3 + Math.min(5, e.area * 14) + (e.focus ? 3 : 0)) * T, ...layered(e) })),
      { name: 'Small details', kind: 'details', secs: 10 * T, batches: details },
      ...(style.cracks ? [{ name: 'Old varnish', kind: 'varnish', secs: 3, batches: [() => style.cracks(scene)] }] : []),
      { name: 'Highlights', kind: 'finish', secs: 5 * T, batches: [() => (style.lights || Painter.highlightStrokes)(scene)] }
    ];
    if (likeness.length && !style.steps) { let at = 1; steps.forEach((s, i) => { if (s.el?.focus) at = i + 1; else if (!subject.size && s.kind === 'details') at = i; }); steps.splice(at, 0, { name: faces.length > 1 ? 'Faces' : 'Face details', kind: 'face', secs: 6 * T, batches: likeness }); }
    base.title ||= faces.length ? 'Portrait' : a.elements.find(e => e.focus)?.name || 'Untitled'; for (const s of steps) s.batches = s.batches.map(f => () => Painter.sweep(f(), W, H));
    length = steps.reduce((t, s) => t + s.secs, 0);
    $('order').textContent = a.subject ? 'Main subject first, then back to the background' : 'From the farthest to the nearest';
    snaps = [ctx.getImageData(0, 0, scene.W, scene.H)];
    $('steps').replaceChildren(...steps.map((s, i) => { const li = document.createElement('li'), b = document.createElement('button'), d = document.createElement('i'), t = document.createElement('span'); b.type = 'button'; t.textContent = s.name; d.textContent = i + 1; b.append(d, t); b.onclick = () => jump(i, true); li.append(b); s.btn = b; s.label = t; return li; }));
    document.body.dataset.state = 'ready'; busy(''); fit(); enter(0); play();
  }

  // ---------- stepping ----------
  function enter(i) {
    cur = i; const s = steps[i];
    dryUp(); held = {}; ctx.putImageData(snaps[i], 0, 0); batch = 0; pos = 0; budget = 0; ops = s.batches[0](); $('panel').style.setProperty('--done', i / steps.length);
    steps.forEach((t, j) => { t.btn.style.setProperty('--p', j < i ? 1 : 0); j === i ? t.btn.setAttribute('aria-current', 'step') : t.btn.removeAttribute('aria-current'); });
    if ($('stepsMenu').open) s.btn.scrollIntoView({ block: 'nearest' }); showLesson(s, i); controls(); 
  }
  const mixOf = s => s.mix ??= style.steps || s.kind === 'sketch' || s.kind === 'finish' ? [] : s.layers ? Lessons.layerColours(scene, s.el) : Lessons.colours(scene, s.el ? s.el.id : s.kind === 'face' ? i => scene.face[i] > .3 && (!scene.elements.some(e => e.focus) || scene.elements[scene.labels[i]].focus) : null);
  function showLesson(s, i) {
    const [tool, tip] = Lessons.advice(style, s.kind, s.el?.tip); $('count').textContent = `Step ${i + 1} of ${steps.length}`; $('name').value = s.name; $('name').readOnly = !s.el; $('tip').textContent = tip; $('tool').textContent = tool;
    mixOf(s); $('dots').replaceChildren(...s.mix.map(m => { const d = document.createElement('i'); d.style.background = `rgb(${m.rgb})`; return d; }));
    $('mixes').replaceChildren(...s.mix.map(m => { const li = document.createElement('li'), d = document.createElement('i'), t = document.createElement('span'); d.style.background = `rgb(${m.rgb})`; t.textContent = m.mix; if (m.role) { const r = document.createElement('b'); r.textContent = m.role; t.prepend(r); li.dataset.layer = m.layer; } li.append(d, t); return li; }));
    $('note').textContent = [s.mix.length && style.mix === 'paint' ? 'Parts are a starting point. Paint brands vary, so test on scrap paper.' : '', s.el ? scene.note : ''].filter(Boolean).join(' '); $('lesson').scrollTop = 0;
    const parts = [...new Set(s.layers || [])]; $('layers').hidden = $('layerTip').hidden = !parts.length; $('layers').replaceChildren(...parts.map(p => { const li = document.createElement('li'); li.textContent = Lessons.layer(style, p).name; li.dataset.layer = p; return li; })); showLayer(); snug();
  }
  function showLayer() { // which layer of the area is being painted
    const at = steps[cur].layers?.[batch]; if (at === undefined) return; $('layerTip').textContent = Lessons.layer(style, at).tip;
    for (const li of $('layers').children) { const p = +li.dataset.layer; li.dataset.done = p < at; p === at ? li.setAttribute('aria-current', 'step') : li.removeAttribute('aria-current'); } for (const li of $('mixes').children) if (li.dataset.layer) li.dataset.on = +li.dataset.layer === at;
  }
  function turn() { const s = steps[cur], was = s.layers?.[batch]; ops = s.batches[++batch](); pos = 0; if (s.layers?.[batch] !== was) { showLayer(); snug(); } }
  // Tighten the lesson one notch at a time until all of it shows without scrolling.
  function snug() { const l = $('lesson'); for (let n = 0; n <= 4; n++) { l.dataset.tight = n; if (l.scrollHeight <= l.clientHeight) break; } }
  new ResizeObserver(snug).observe($('lesson')); $('recipe').addEventListener('toggle', snug); document.fonts.ready.then(snug);
  const stepDone = () => pos >= ops.length && batch >= steps[cur].batches.length - 1;
  const allDone = () => cur === steps.length - 1 && stepDone();
  function upcoming() { while (pos >= ops.length && batch < steps[cur].batches.length - 1) turn(); return ops[pos]; }
  const dryUp = () => { if (damp) wetCtx.clearRect(0, 0, wet.width, wet.height); damp = false; };
  function grow(op, f) { dryUp(); if (op?.pts && f > .03) { Painter.draw(wetCtx, Painter.part(op, f), style); damp = true; } }
  function advance(count) { // draw up to `count` strokes, moving through this step's batches
    let s; while (count > 0 && !stepDone()) { if (pos >= ops.length) { turn(); continue; } s = ops[pos++]; Painter.draw(ctx, s, style); count--; }
    steps[cur].btn.style.setProperty('--p', stepDone() ? 1 : (batch + pos / Math.max(1, ops.length)) / steps[cur].batches.length); return s;
  }
  // Finish this step without animation, in small chunks so the browser can keep up.
  async function complete(my) {
    while (!stepDone()) { const t = performance.now(); while (!stepDone() && performance.now() - t < 60) { advance(150); ctx.getImageData(0, 0, 1, 1); } await new Promise(r => setTimeout(r)); if (my !== job) return; }
    snaps[cur + 1] ??= ctx.getImageData(0, 0, scene.W, scene.H); }
  async function jump(i, start) {
    if (jumping || !scene) return; jumping = true; busy(''); const go = start || playing, my = job; stop();
    if (!snaps[i]) { busy('Painting ahead'); while (!snaps[i] && my === job) { await breathe(); if (my !== job) break; await complete(my); if (my !== job) break; if (!snaps[i]) enter(cur + 1); } if (my === job) busy(''); }
    if (my !== job) return; jumping = false; enter(i); if (go) play();
  }
  function tick(t) {
    if (!playing) return; const dt = Vision.clamp((t - last) / 1000 || .016, 0, .05); last = t;
    const s = steps[cur]; budget += ops.length / (s.secs / s.batches.length) * dt * length / PACE[$('speed').value]; // PACE: seconds for the whole picture, however many steps it has
    // Never let one frame draw for so long that the page stutters.
    const t0 = performance.now(); let op, next; while ((next = upcoming()) && budget >= Painter.share(ops, next) && performance.now() - t0 < 24) { op = advance(1); budget -= Painter.share(ops, op); } budget = Math.min(budget, 400);
    const f = next ? Vision.clamp(budget / Painter.share(ops, next), 0, 1) : 0; grow(next, f); if (next || op) { next ? moveBrush(next, f, dt) : moveBrush(op, 1, dt); Sound.work(Tools.sound(style, s.kind)); }
    if (stepDone()) {
      snaps[cur + 1] ??= ctx.getImageData(0, 0, scene.W, scene.H);
      if (cur === steps.length - 1) { stop(); return finale(); }
      if ($('wait').checked) return stop();
      enter(cur + 1); last = performance.now();
    }
    raf = requestAnimationFrame(tick);
  }
  const ahead = count => Array.from({ length: 12 }, (_, i) => ops[pos + Math.round(count * (i + 1) / 12)]).filter(Boolean).map(op => Painter.tip(op, .5)); // where the tip is during the next strokes
  function moveBrush(op, f, dt) { // the tip follows the stroke, and the tool is as big as the stroke is wide
    const p = Painter.tip(op, f), b = $('brush'), sc = $('frame').clientWidth / scene.W; const fit = Tools.fit(style, steps[cur].kind, Painter.width(op) * sc, held.name); if (fit.name === held.name) fit.scale = held.scale + (fit.scale - held.scale) * .5; held = fit; if (!painter.ready() || who === 'none') return b.classList.remove('on');
    const now = { x: p[0] * sc, y: p[1] * sc, w: scene.W * sc, h: scene.H * sc, dt, tool: fit.name, scale: fit.scale }, s = steps[cur], soon = ops.length / (s.secs / s.batches.length) * length / PACE[$('speed').value] * 2.5; Object.assign(now, { figure: who === 'figure', person, ahead: () => ahead(soon).map(p => [p[0] * sc, p[1] * sc]) });
    painter.show(hand, now, op.pencil ? [91, 86, 99] : op.c.map(v => Vision.clamp(v, 0, 255))); b.classList.add('on');
  }
  // ---------- the ending ----------
  function finale() { showPhoto(false); Finale.show({ canvas: cv, photo: $('peek').src, title: base.title, style: style.name, steps: steps.length }); }
  function finished() { cur = steps.length - 1; batch = steps[cur].batches.length - 1; ops = []; pos = 0; ctx.putImageData(snaps[steps.length], 0, 0); } // put the finished picture back after a video was cancelled
  $('finTitle').oninput = e => base.title = e.target.value.trim() || 'Untitled';
  $('finTitle').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
  $('finBack').onclick = () => { document.body.dataset.state = 'ready'; fit(); controls(); mark(); };
  async function sheet() {
    if (jumping || !['ready', 'done'].includes(document.body.dataset.state)) return;
    $('saver').close(); stop(); let painting = null;
    if (snaps[steps.length]) { const c = document.createElement('canvas'); c.width = scene.W; c.height = scene.H; c.getContext('2d').putImageData(snaps[steps.length], 0, 0); painting = c.toDataURL('image/jpeg', .9); }
    try { await Sheet.print({ title: base.title, style, photo: $('peek').src, painting, w: scene.w, h: scene.h, lines: scene.lines, labels: scene.labels, elements: scene.elements,
      steps: steps.map(s => { const [tool, tip] = Lessons.advice(style, s.kind, s.el?.tip); return { name: s.name, tool, tip, mix: mixOf(s), el: s.el?.id, layers: [...new Set(s.layers || [])].map(i => Lessons.layer(style, i)) }; }) }); }
    catch (e) { console.error(e); toast("The sheet couldn't be made. Please try again."); }
  }
  $('finSheet').onclick = $('saveSheet').onclick = $('workSheet').onclick = sheet;

  function play() {
    showPhoto(false); $('toast').hidden = true;
    if (allDone()) enter(0); else if (stepDone()) enter(cur + 1);
    playing = true; last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); controls();
  }
  function stop() { playing = false; dryUp();  cancelAnimationFrame(raf); $('brush').classList.remove('on'); if (steps.length) controls(); }
  function controls() { label('play', playing ? 'Pause' : allDone() ? 'Paint again' : stepDone() ? 'Continue' : 'Paint'); $('play').dataset.on = playing; $('back').disabled = cur === 0 && pos === 0; $('next').setAttribute('aria-label', allDone() ? 'See it framed' : 'Next'); }
  function showPhoto(on) { $('peek').hidden = !on; $('look').setAttribute('aria-pressed', on); label('look', on ? 'See painting' : 'See original'); }

  // ---------- styles, shown under the canvas. A click starts painting in that style. ----------
  for (const s of [style, ...Styles.list.filter(s => s !== style)]) { const b = document.createElement('button'), im = document.createElement('img'), t = document.createElement('span'); b.type = 'button'; b.className = 'style'; b.dataset.id = s.id; im.src = `assets/thumbs/${s.id}.jpg`; im.alt = ''; t.textContent = s.name; b.append(im, t); b.onclick = () => choose(s); $('styles').append(b); }
  function mark() { document.querySelectorAll('.style').forEach(b => { const on = b.dataset.id === style.id; b.setAttribute('aria-pressed', on); if (on && b.offsetParent) $('styles').scrollTo({ left: b.offsetLeft - ($('styles').clientWidth - b.clientWidth) / 2, behavior: 'smooth' }); }); }
  function choose(s) {
    const same = s === style; style = s; mark(); if (!base || document.body.dataset.state !== 'ready') return;
    if (same) { if (!jumping) { enter(0); play(); } return; }
    const my = ++job; jumping = false; stop(); busy('Changing the style'); setTimeout(() => my === job && setStyle(), 40);
  }
  mark();
  // How far to exaggerate. The bent photo shows while the slider moves, and painting starts again when it is let go.
  const level = $('funny').querySelector('input'); let trial = 0;
  level.oninput = () => {
    if (!base || !style.funny || (jumping && !trying)) return; funny = level.value / 100; if (!trying) { stop(); showPhoto(false); trying = true; } if (trial) return;
    trial = requestAnimationFrame(async () => { trial = 0; const my = job, found = await Caricature.landmarks(base).catch(() => null); if (!found || my !== job || !trying) return; const c = document.createElement('canvas'); c.width = base.w; c.height = base.h; c.getContext('2d').putImageData(Caricature.preview(base, found, funny), 0, 0); ctx.drawImage(c, 0, 0, base.W, base.H); });
  };
  level.onchange = () => { if (!base || !style.funny || document.body.dataset.state !== 'ready') return; funny = level.value / 100; const my = ++job; jumping = false; trying = false; stop(); busy('Exaggerating it'); setTimeout(() => my === job && setStyle(), 40); };

  // Who is seen painting: the whole figure, only a hand, or nobody. The choice is remembered.
  try { who = localStorage.getItem('rangde-view') || who; } catch { /* storage is blocked, so the choice lasts for this visit */ }
  for (const r of document.querySelectorAll('#who input')) { r.checked = r.value === who; r.onchange = () => { who = r.value; hand = {}; if (who === 'none') $('brush').classList.remove('on'); try { localStorage.setItem('rangde-view', who); } catch { /* as above */ } }; }

  // Whose body paints. The choice is made on the first page, and remembered.
  try { const p = localStorage.getItem('rangde-person'); if (Figure.PEOPLE.includes(p)) person = p; } catch { /* as above */ }
  for (const r of document.querySelectorAll('#person input')) { r.checked = r.value === person; r.onchange = () => { person = r.value; hand = {}; try { localStorage.setItem('rangde-person', person); } catch { /* as above */ } }; }

  // ---------- controls ----------
  const menus = [...document.querySelectorAll('.drop')], shut = but => menus.forEach(m => m !== but && (m.open = false));
  addEventListener('click', e => shut(menus.find(m => m.contains(e.target) && !e.target.closest('#steps button, #look'))));
  addEventListener('keydown', e => { if (e.key === 'Escape') { const m = menus.find(m => m.open); if (m) { shut(); m.querySelector('summary').focus(); } } });
  $('stepsMenu').ontoggle = () => $('stepsMenu').open && steps[cur]?.btn.scrollIntoView({ block: 'nearest' });
  $('play').onclick = () => jumping || trying ? 0 : playing ? stop() : play();
  $('next').onclick = () => { if (jumping) return; if (cur < steps.length - 1) return jump(cur + 1); const my = job; stop(); jumping = true; complete(my).then(() => { if (my !== job) return; jumping = false; controls(); finale(); }); };
  $('back').onclick = () => jump(ops.length && (batch || pos > ops.length * .25) ? cur : Math.max(0, cur - 1));
  $('look').onclick = () => { const on = $('peek').hidden; if (on) stop(); showPhoto(on); };
  $('name').oninput = e => { const s = steps[cur]; if (s.el) s.label.textContent = s.name = e.target.value.trim() || 'Untitled'; if (s.el) { s.el.name = s.el.source.name = s.name; s.el.source.renamed = true; } };
  $('name').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
  const give = (b, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 600000); };
  let filming = false, cancelled = false;
  const saving = on => { filming = on; $('saveOptions').hidden = on; $('filming').hidden = !on; };
  $('save').onclick = () => { if (jumping) return; stop(); $('filmSound').checked = Sound.on; surprise(); $('saver').showModal(); };
  const hear = on => { $('sound').dataset.on = on; $('sound').setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on'); }; hear(Sound.on);
  $('sound').onclick = () => { Sound.set(!Sound.on); hear(Sound.on); };
  $('savePicture').onclick = () => cv.toBlob(b => { give(b, `rang-de-${style.id}.png`); $('saver').close(); });
  // The video: what it is for, how it looks and how long it is. It starts with a length of its own choice.
  const picked = name => document.querySelector(`input[name=${name}]:checked`).value, clock = s => s < 60 ? `${s} seconds` : s < 3600 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}` : '1 hour'; let pace = 22; try { pace = +localStorage.getItem('rangde-pace') || pace; } catch { /* as above */ } // pace: frames this device makes in a second
  const reel = () => picked('shape') === 'reel', span = () => reel() ? [15, 180, 5] : [60, 3600, 30];
  function surprise() { const [a, b, by] = span(), from = Math.max(60, a); $('filmLength').min = a; $('filmLength').max = b; $('filmLength').step = by; $('filmLength').value = from + Math.round(Math.random() * (b - from) / by) * by; options(); }
  function options() { const s = +$('filmLength').value, mb = Film.size(s, $('filmSound').checked) / 1e6, wait = Math.max(1, Math.round(s * Film.FPS / pace / 60)); $('looks').dataset.shape = picked('shape'); if (reel() ? picked('look') === 'real' : picked('look') === 'clips') document.querySelector('input[name=look][value=lapse]').checked = true;
    $('filmTime').textContent = clock(s); $('filmLength').setAttribute('aria-valuetext', clock(s)); $('lookTip').textContent = { lapse: 'The whole painting from blank page to last highlight, sped up to fit.', real: 'The brush moves at the pace of a real hand. A video shorter than the work skips ahead between parts.', clips: 'Close-ups of the best moments, cut and cropped for you, with the finished painting at the end.' }[picked('look')];
    $('filmInfo').textContent = `${reel() ? '1080 × 1920' : '1920 × 1080'}, ${who === 'none' ? 'only the painting' : who === 'hand' ? 'seen from above' : 'with the figure'}. About ${mb < 950 ? Math.round(mb / 5) * 5 + ' MB' : (mb / 1000).toFixed(1) + ' GB'}, and ${wait} min to make. Keep this page open.`; }
  document.querySelectorAll('input[name=shape]').forEach(i => i.onchange = surprise); document.querySelectorAll('input[name=look], #filmSound').forEach(i => i.addEventListener('change', options)); $('filmLength').oninput = options;
  $('filmMake').onclick = () => film(+$('filmLength').value, picked('shape'), picked('look'));
  $('filmStop').onclick = () => cancelled = true;
  $('saver').addEventListener('close', () => cancelled = true); $('saver').onclick = e => { if (e.target === $('saver') && !filming) $('saver').close(); };
  // The film is a list of shots. from: where in the work it starts, 0 to 1. frames: how long it is. pace: marks in a second, or none to spread the work evenly up to `to`. close: cropped around the brush.
  function shots(look, frames) {
    if (look === 'lapse') return [{ from: 0, to: 1, frames }]; const all = steps.reduce((t, s) => t + s.secs, 0), parts = []; let at = 0;
    steps.forEach((s, i) => { const big = s.el ? (s.el.focus ? 3 : 0) + s.el.area : 2; s.batches.forEach((_, b) => { const one = s.secs / s.batches.length / all; parts.push({ from: at, one, big, last: i === steps.length - 1 && b === s.batches.length - 1, key: s.layers ? s.layers[b] : s.kind }); at += one; }); });
    const length = (look === 'clips' ? 5 : 14) * Film.FPS, count = Math.max(4, Math.round(frames / length)), list = [];
    if (look === 'clips') { // the same number of moments from each stage: outline, flat colour, shading, light, blending, details, highlights
      const stages = [...new Set(parts.map(p => p.key))].map(k => parts.filter(p => p.key === k).sort((a, b) => b.big - a.big)); for (let n = 0; list.length < count; n++) { const open = stages.filter(s => s.length); if (!open.length) break; for (const s of open) if (list.length < count) s[n % s.length].used = (s[n % s.length].used || 0) + 1, list.push({ part: s[n % s.length], turn: s[n % s.length].used }); }
      for (const l of list) l.from = l.part.from + l.part.one * Math.min(.9, .12 + .74 * (l.turn - 1) / l.part.used); }
    else for (let i = 0; i < count; i++) list.push({ from: i / count });
    list.sort((a, b) => a.from - b.from); return list.map((l, i) => ({ from: l.from, pace: look === 'clips' ? 7 : 2.4, close: look === 'clips', frames: Math.round(frames * (i + 1) / list.length) - Math.round(frames * i / list.length) }));
  }
  const reach = (box, op) => { if (!op.pts) return null; const r = Painter.width(op) * 1.3 + 14; for (const [x, y] of op.pts) { box[0] = Math.min(box[0], x - r); box[1] = Math.min(box[1], y - r); box[2] = Math.max(box[2], x + r); box[3] = Math.max(box[3], y + r); } return box; };
  // Paint everything again from the blank page, and hand each moment to the film.
  async function film(seconds, shape, look) {
    const my = job, started = performance.now(); cancelled = false; jumping = true; saving(true); $('filmBar').value = 0; $('filmText').textContent = 'Starting the video'; const halt = () => cancelled || my !== job;
    try {
      const file = await Film.make({ source: cv, over: wet, shape, seconds, sound: $('filmSound').checked, who, person, stopped: halt, progress: v => { const left = (performance.now() - started) / 1000 * (1 - v) / Math.max(v, .001); $('filmBar').value = v; $('filmText').textContent = `Making your video: ${Math.floor(v * 100)}%${v > .02 && left > 45 ? `, about ${Math.ceil(left / 60)} min left` : ''}`; },
        play: async (frame, frames) => {
          const all = steps.reduce((t, s) => t + s.secs, 0); let start = 0, spent = 0, dirty = null, busySince = performance.now(); enter(0);
          const one = () => steps[cur].secs / steps[cur].batches.length / all, left = () => pos < ops.length, full = () => ops.length || 1, done = () => start + one() * Math.min(1, left() ? spent / full() : 1);
          const mark = op => { Painter.draw(ctx, op, style); pos++; spent += Painter.share(ops, op); dirty &&= reach(dirty, op); };
          async function on() { start += one(); spent = 0; dirty = null; if (batch < steps[cur].batches.length - 1) return turn(), true; steps[cur].btn.style.setProperty('--p', 1); snaps[cur + 1] ??= ctx.getImageData(0, 0, scene.W, scene.H); if (cur === steps.length - 1) return false; enter(cur + 1); return true; }
          const breath = async () => { if (performance.now() - busySince > 80) { await new Promise(r => setTimeout(r)); busySince = performance.now(); if (halt()) throw Object.assign(new Error('Stopped'), { name: 'AbortError' }); } };
          async function skip(goal) { dryUp(); while (start + one() <= goal + 1e-9) { while (left()) { mark(ops[pos]); await breath(); } if (!await on()) return; } const to = (goal - start) / one() * full(); while (left() && spent < to) { mark(ops[pos]); await breath(); } }
          for (const shot of shots(look, frames)) {
            if (shot.from > done()) { dirty = null; await skip(shot.from); } while (!left()) if (!await on()) break; const begin = done(); let crop = null;
            if (shot.close) { // The crop stands still, where most of the coming marks are. Those marks are painted first, so the brush stays in the picture.
              const W = scene.W, H = scene.H, h = Math.min(H * (W > H ? .74 : .56), W * 16 / 9), w = h * 9 / 16, soon = ops.slice(pos, pos + 2500), ends = soon.map(o => [Painter.tip(o, 0), Painter.tip(o, 1)]), want = shot.pace * shot.frames / Film.FPS;
              const inside = ([x, y]) => ends.map(e => e.every(p => p[0] > x + w * .12 && p[0] < x + w * .88 && p[1] > y + h * .2 && p[1] < y + h * .8)); let best = -1, kept = [];
              for (let i = 0; i < ends.length; i += Math.ceil(ends.length / 90)) { const c = [Vision.clamp(ends[i][0][0] - w / 2, 0, W - w), Vision.clamp(ends[i][0][1] - h / 2, 0, H - h)], q = inside(c), n = Math.min(want * 1.3, q.reduce((t, v) => t + v, 0)); if (n > best) { best = n; kept = q; crop = [...c, w, h]; } }
              const first = soon.filter((_, i) => kept[i]), even = ops.effort; if (first.length) { ops = [...ops.slice(0, pos), ...first, ...soon.filter((_, i) => !kept[i]), ...ops.slice(pos + soon.length)]; ops.effort = even; shot.pace = Math.min(shot.pace, Math.max(1.2, first.reduce((t, o) => t + Painter.share(ops, o), 0) / (shot.frames / Film.FPS))); } }
            for (let i = 0; i < shot.frames; i++) {
              let f = 0, last = null; if (shot.pace) { let more = shot.pace / Film.FPS + (shot.rest || 0); while (left() && more >= Painter.share(ops, ops[pos])) { more -= Painter.share(ops, ops[pos]); last = ops[pos]; mark(last); if (!left() && !await on()) break; } shot.rest = more; f = left() ? Vision.clamp(more / Painter.share(ops, ops[pos]), 0, 1) : 1; }
              else { const goal = begin + (shot.to - begin) * (i + 1) / shot.frames; while (start + one() <= goal + 1e-9) { while (left()) { last = ops[pos]; mark(last); await breath(); } if (!await on()) break; } const to = (goal - start) / one() * full(); while (left() && spent + Painter.share(ops, ops[pos]) <= to) { last = ops[pos]; mark(last); await breath(); } f = left() ? Vision.clamp((to - spent) / Painter.share(ops, ops[pos]), 0, 1) : 1; }
              const op = ops[pos] || last || ops[ops.length - 1]; grow(ops[pos], f); const s = steps[cur], speed = shot.pace ? shot.pace * 2 : (shot.to - begin) / shot.frames * 60 / one() * full();
              await frame(op && { crop, dirty: dirty && dirty[2] > dirty[0] ? dirty : dirty ? [] : null, point: Painter.tip(op, f), width: Painter.width(op), style, kind: s.kind, ahead: () => ahead(speed), sound: Tools.sound(style, s.kind), colour: op.pencil ? [91, 86, 99] : op.c.map(v => Vision.clamp(v, 0, 255)) }); dirty = [1e9, 1e9, -1e9, -1e9]; busySince = performance.now();
            }
          }
          dirty = null; await skip(2); dryUp();
        } });
      pace = seconds * Film.FPS / ((performance.now() - started) / 1000); try { localStorage.setItem('rangde-pace', pace.toFixed(1)); } catch { /* as above */ }
      give(file, `rang-de-${style.id}-${shape}.mp4`); saving(false); $('saver').close(); toast('Your video is saved in your downloads.');
    } catch (e) {
      if (e.name !== 'AbortError') { console.error(e); $('saver').close(); toast(e.name === 'NoEncoder' ? "This browser can't make videos of this size. Try the latest Chrome, Edge or Safari." : e.name === 'NoSpace' ? 'There is not enough free space for this video. Choose a shorter one.' : "The video couldn't be made. Please try again, or choose a shorter one."); }
    } finally { saving(false); if (my === job) { jumping = false; if (document.body.dataset.state === 'done') finished(); controls(); } }
  }
  $('new').onclick = () => $('source').showModal();
  $('source').onclick = e => { if (e.target === $('source')) $('source').close(); };
  $('upload').onclick = $('upload2').onclick = () => { $('source').close(); $('file').click(); };
  $('snap').onclick = $('snap2').onclick = async () => { $('source').close(); if (playing) stop(); const c = await Camera.take(); if (c) load(() => c); };
  function home() { $('toast').hidden = true; job++; jumping = false; waitText = null; stop(); showPhoto(false); busy(''); document.body.dataset.state = 'empty'; if (Gallery.current()) Gallery.tint(Gallery.current().tint); }
  $('home').onclick = home;
  Gallery.build(async p => {
    const my = ++job; try { const g = await Gallery.open(p); if (my === job) await begin(g.image, g.image.naturalWidth, g.image.naturalHeight, g.known); } catch (e) { console.error(e); home(); toast('This painting could not be opened. Please try again.'); }
  }).catch(e => { console.error(e); $('gName').textContent = 'The gallery is closed'; $('gParts').textContent = 'The paintings could not be loaded. You can still use your own photo.'; });
  async function open(f) {
    if (!f) return; if (!f.type.startsWith('image/')) return toast('That file is not a picture. Try a JPG or PNG.');
    load(() => createImageBitmap(f, { imageOrientation: 'from-image' }));
  }
  async function load(get) {
    try { const b = await get(); await begin(b, b.width, b.height); }
    catch (e) { console.error(e); busy(''); if (!['ready', 'done'].includes(document.body.dataset.state)) home(); toast("This picture couldn't be opened. Try saving it as a JPG or PNG first."); }
  }
  $('file').onchange = e => { open(e.target.files[0]); e.target.value = ''; };
  addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('drop'); });
  addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
  addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drop'); if (!filming) open(e.dataTransfer.files[0]); });
  addEventListener('paste', e => { const f = [...e.clipboardData.files][0]; if (f && !filming) open(f); });
  addEventListener('keydown', e => { if (!scene || /INPUT|BUTTON|SUMMARY/.test(e.target.tagName) || document.body.dataset.state !== 'ready' || document.querySelector('dialog[open]')) return; if (e.code === 'Space') { e.preventDefault(); $('play').click(); } else if (e.key === 'ArrowRight') $('next').click(); else if (e.key === 'ArrowLeft') $('back').click(); });

  fit();
})();
