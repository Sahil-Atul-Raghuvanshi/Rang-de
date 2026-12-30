// The paint-along sheet: what to buy, a numbered outline and every step with its mixes, laid out for printing.
const Sheet = (() => {
  const $ = id => document.getElementById(id);
  const make = (tag, cls, ...inside) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...inside); return e; };
  const swatch = rgb => { const i = make('i'); i.style.background = `rgb(${rgb})`; return i; };
  const SURFACE = { colourpencil: 'Smooth drawing paper', pencil: 'Smooth drawing paper', oilpastel: 'Textured pastel paper', softpastel: 'Textured pastel paper', collage: 'Thick card as a base', mosaic: 'A rigid board, and grout for the gaps', caricature: 'Smooth white drawing paper' };
  const COLOURS = { colourpencil: 'Pencil colours', oilpastel: 'Pastel colours', softpastel: 'Pastel colours', collage: 'Paper colours', mosaic: 'Tile colours' };

  // Where to write each number: the roomiest spot of every sizeable piece of an area.
  function spots(labels, elements, w, h) {
    const n = w * h, d = new Float32Array(n), out = [], room = 24;
    const same = (i, j) => labels[i] === labels[j];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; d[i] = x && y && x < w - 1 && y < h - 1 ? Math.min(same(i, i - 1) ? d[i - 1] + 1 : 1, same(i, i - w) ? d[i - w] + 1 : 1) : 1; }
    for (let y = h - 2; y > 0; y--) for (let x = w - 2; x > 0; x--) { const i = y * w + x; d[i] = Math.min(d[i], same(i, i + 1) ? d[i + 1] + 1 : 1, same(i, i + w) ? d[i + w] + 1 : 1); }
    const seen = new Uint8Array(n), pieces = elements.map(() => []);
    for (let s = 0; s < n; s++) if (!seen[s]) { const px = [s]; seen[s] = 1; for (let q = 0; q < px.length; q++) { const i = px[q], x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !seen[j] && same(i, j)) { seen[j] = 1; px.push(j); } } pieces[labels[s]].push(px); }
    const put = (el, px, must) => {
      let best = -1, far = -1, any = px[0]; for (const i of px) { if (d[i] > d[any]) any = i; if (d[i] > far && out.every(o => Math.hypot(o.x - i % w, o.y - Math.floor(i / w)) > room)) { far = d[i]; best = i; } }
      if (best < 0 && must) best = any; if (best >= 0) out.push({ el, x: Vision.clamp(best % w, 12, w - 12), y: Vision.clamp(Math.floor(best / w), 12, h - 12) });
    };
    pieces.forEach(p => p.sort((a, b) => b.length - a.length)); elements.map(e => e.id).sort((a, b) => elements[a].area - elements[b].area).forEach(id => pieces[id][0] && put(id, pieces[id][0], true)); // small areas choose first
    pieces.forEach((p, id) => p.slice(1, 4).forEach(px => px.length > n * .006 && put(id, px)));
    return out;
  }
  function outline({ lines, labels, elements, w, h, numbers }) {
    const wide = w > h, k = Math.min((wide ? 250 : 184) / w, (wide ? 160 : 228) / h), f = v => v.toFixed(1);
    const draw = main => lines.filter(l => l.main === main).map(l => 'M' + l.pts.map(p => f(p[0] + .5) + ' ' + f(p[1] + .5)).join('L')).join('');
    const marks = spots(labels, elements, w, h).filter(s => numbers[s.el]).map(s => `<circle cx="${s.x}" cy="${s.y}" r="10"/><text x="${s.x}" y="${s.y + 4.3}">${numbers[s.el]}</text>`).join('');
    const box = make('div', 'drawing'); box.style.width = w * k + 'mm'; box.innerHTML = `<svg viewBox="0 0 ${w} ${h}"><path class="inner" d="${draw(false)}"/><path class="edge" d="${draw(true)}"/><rect x=".5" y=".5" width="${w - 1}" height="${h - 1}"/>${marks}</svg>`; return box;
  }

  function layers(steps) { // the layers are the same for every area, so they are explained once
    const all = steps.map(s => s.layers || []).sort((a, b) => b.length - a.length)[0]; return all?.length ? [make('p', '', 'Paint every area in layers:'), make('ul', 'layers', ...all.map(l => make('li', '', make('b', '', l.name + '. '), l.tip)))] : [];
  }
  // steps: [{ name, tool, tip, mix, el }], where el is the id of the area it paints
  async function print({ title, style, photo, painting, steps, ...picture }) {
    const paint = style.mix === 'paint', buy = new Map(), numbers = {}; steps.forEach((s, i) => { if (s.el != null) numbers[s.el] = i + 1; for (const m of s.mix) for (const b of m.buy) if (!buy.has(b.name)) buy.set(b.name, b); });
    if (paint) buy.set('Titanium white', { name: 'Titanium white', rgb: Lessons.TUBES['Titanium white'] }); else if (![...buy.keys()].includes('White')) buy.set('White', { name: 'White', rgb: [255, 255, 255] });
    const list = (items, cls) => make('ul', cls, ...items.map(t => make('li', '', ...[t].flat()))), figure = (src, text) => { const im = make('img'); im.src = src; im.alt = ''; return make('figure', '', im, make('figcaption', '', text)); };
    const tools = [...new Set(steps.map(s => s.tool)), SURFACE[style.id] || 'Canvas, or thick paper made for paint', ...(paint ? ['Palette, rag and scrap paper for testing colours'] : [])];
    const colours = ['pencil', 'caricature'].includes(style.id) ? [] : [make('h2', '', paint ? 'Paints to buy' : COLOURS[style.id]), list([...buy.values()].map(b => [swatch(b.rgb), b.name]), 'colours')];
    const first = make('section', 'shop', make('h1', '', title), make('p', 'lead', `A paint-along sheet. Style: ${style.name}.`), make('div', 'pictures', ...(painting ? [figure(painting, 'What you are making')] : []), figure(photo, 'The original')),
      make('div', 'lists', make('div', '', ...colours), make('div', '', make('h2', '', 'Tools'), list(tools, 'kit'))));
    const second = make('section', 'trace' + (picture.w > picture.h ? ' wide' : ''), make('h2', '', 'Outline'), make('p', '', 'Copy or trace this. Each number is the step that paints the area.'), outline({ ...picture, numbers }));
    const third = make('section', 'steps', make('h2', '', 'Steps'), ...(paint ? [make('p', '', 'Mixes are in parts and are a starting point. Paint brands vary, so test on scrap paper.')] : []), ...layers(steps),
      make('ol', '', ...steps.map((s, i) => make('li', '', make('b', '', String(i + 1)), make('div', '', make('h3', '', s.name), make('p', 'tool', s.tool), make('p', '', s.tip), ...(s.mix.length ? [list(s.mix.map(m => [swatch(m.rgb), m.role ? `${m.role}: ${m.mix}` : m.mix]), 'colours')] : []))))));
    $('sheet').replaceChildren(first, second, third); await Promise.all([...$('sheet').querySelectorAll('img')].map(i => i.decode().catch(() => {})));
    const was = document.title; document.title = `${title} paint-along sheet`; addEventListener('afterprint', () => document.title = was, { once: true }); // the browser suggests this as the name of the PDF
    document.body.classList.add('printing'); window.print();
  }
  const clear = () => { document.body.classList.remove('printing'); $('sheet').replaceChildren(); };
  return { print, clear };
})();
