// The gallery: one painting per screen, moving on by itself. Each painting has its parts and steps already worked out.
const Gallery = (() => {
  const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let list = [], slides = [], thumbs = [], at = -1, moving = !calm;
  const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Missing ' + src)); i.src = src; });
  const make = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; parent?.append(e); return e; };
  const load = i => { const im = slides[(i + list.length) % list.length].querySelector('img'); if (!im.src) im.src = im.dataset.src; };

  function show(i, byHand) {
    i = (i + list.length) % list.length; if (i === at) return; const p = list[i];
    slides.forEach((s, j) => { s.classList.toggle('was', j === at); s.classList.toggle('on', j === i); }); at = i; load(i); load(i + 1); if (byHand) load(i - 1);
    thumbs.forEach((t, j) => j === i ? t.setAttribute('aria-current', 'true') : t.removeAttribute('aria-current'));
    const t = thumbs[i], r = $('thumbs'); r.scrollTo({ left: t.offsetLeft - (r.clientWidth - t.clientWidth) / 2, behavior: calm ? 'auto' : 'smooth' });
    $('about').setAttribute('aria-live', moving ? 'off' : 'polite'); $('gName').textContent = p.name;
    const parts = p.steps.map((s, q) => q ? s.name[0].toLowerCase() + s.name.slice(1) : s.name); $('gParts').textContent = `${parts.length} parts to paint: ${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}.`.replace(/: ./, m => m.toLowerCase());
    $('about').classList.remove('in'); void $('about').offsetWidth; $('about').classList.add('in'); tint(p.tint);
  }
  const tint = ([a, b, c]) => { const s = document.documentElement.style; s.setProperty('--wash-a', a); s.setProperty('--wash-b', b); s.setProperty('--shade', c); };
  function run(on) { moving = on; $('salon').classList.toggle('still', !on); $('gPause').setAttribute('aria-label', on ? 'Stop the slideshow' : 'Play the slideshow'); $('gPause').dataset.on = on; }

  async function build(choose) {
    list = await (await fetch('assets/gallery/gallery.json')).json();
    list.forEach((p, i) => {
      const s = make('figure', 'slide', $('art')), im = make('img', '', s), t = make('button', 'thumb', $('thumbs')), ti = make('img', '', t), small = `assets/gallery/${p.id}-small.jpg`;
      s.style.setProperty('--ar', p.w / p.h); s.style.setProperty('--img', `url(../${small})`); im.dataset.src = `assets/gallery/${p.id}.jpg`; im.alt = p.title; im.draggable = false; slides.push(s);
      t.type = 'button'; t.setAttribute('aria-label', p.name); ti.src = small; ti.alt = ''; make('i', '', t).onanimationend = () => show(at + 1); t.onclick = () => show(i, true); thumbs.push(t);
    });
    $('gPrev').onclick = () => show(at - 1, true); $('gNext').onclick = () => show(at + 1, true); $('gPause').onclick = () => run(!moving);
    $('gPaint').onclick = () => choose(list[at]);
    let x0 = null; $('art').onpointerdown = e => x0 = e.clientX; addEventListener('pointerup', e => { if (x0 === null) return; const d = e.clientX - x0; x0 = null; if (Math.abs(d) > 40) show(at + (d < 0 ? 1 : -1), true); });
    addEventListener('keydown', e => { if (document.body.dataset.state !== 'empty' || document.querySelector('dialog[open]')) return; if (e.key === 'ArrowRight') show(at + 1, true); else if (e.key === 'ArrowLeft') show(at - 1, true); });
    run(moving); show(0);
  }
  // The steps file is a small picture in which every part of the painting has its own grey value.
  async function open(p) {
    const [image, steps] = await Promise.all([picture(`assets/gallery/${p.id}.jpg`), picture(`assets/gallery/${p.id}-steps.png`)]);
    const c = document.createElement('canvas'); c.width = Math.round(steps.naturalWidth / 2) * 2; c.height = Math.round(steps.naturalHeight / 2) * 2; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; x.drawImage(steps, 0, 0, c.width, c.height); // even sizes, like the canvas
    const d = x.getImageData(0, 0, c.width, c.height).data, labels = new Uint8Array(c.width * c.height); for (let i = 0; i < labels.length; i++) labels[i] = Math.min(p.steps.length - 1, Math.round(d[i * 4] / 12));
    return { image, known: { labels, meta: p.steps.map(s => ({ ...s })), order: p.order || [], focus: p.focus || 0 } };
  }
  return { build, open, tint, current: () => list[at] };
})();
