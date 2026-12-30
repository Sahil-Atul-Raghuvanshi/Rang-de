// What to tell the painter at each step, and how to mix each colour from common acrylic tubes.
const Lessons = (() => {
  const T = {
    sketch: ['HB pencil, light pressure', 'Copy only the big shapes first. Keep the lines faint, because dark pencil can show through pale paint.'],
    sky: ['Large flat brush, 1 inch', 'Paint side to side with long strokes. Go darker at the top and add white as you near the horizon. Blend while it is wet.'],
    cloud: ['Round brush or a dry sponge', 'Dab, do not drag. Keep the tops bright and the undersides a little grey, and soften the lower edges.'],
    mountain: ['Medium flat brush', 'Block in one mid tone, then add light on the sunny side only. Paler and bluer mountains look further away.'],
    sea: ['Large flat brush', 'Use level, horizontal strokes. Make them thinner and closer together towards the horizon.'],
    water: ['Medium flat brush', 'Pull the colours above straight down for reflections, then drag a clean damp brush across them.'],
    river: ['Medium flat brush', 'Follow the flow with curved strokes. Narrow far away, wide up close. Save white ripples for later.'],
    building: ['Small flat brush', 'Paint the lit walls first, then the shaded walls. Leave windows until the walls are dry.'],
    tree: ['Old round or fan brush', 'Start with the dark leaves, then dab lighter greens on top. Leave a few gaps for the sky.'],
    grass: ['Fan brush, or a flat brush on its edge', 'Flick upwards from the base. Use short strokes far away and longer ones up close.'],
    sand: ['Medium flat brush', 'Lay a thin, warm base and add a few soft shadows. Sand near water is darker.'],
    snow: ['Medium flat brush', 'Shadows in snow are blue or lilac, not grey. Keep pure white for the brightest spots.'],
    road: ['Medium flat brush', 'Make it narrower as it goes back. Add cooler, lighter colour in the distance.'],
    rock: ['Small flat brush', 'Use firm, angular strokes: one dark side, one middle tone and one light top.'],
    ground: ['Medium flat brush', 'Scrub in a warm base colour, then break it up with darker and lighter patches.'],
    wall: ['Large flat brush', 'Keep it soft and simple, so the main subject stands out.'],
    floor: ['Large flat brush', 'Paint the base tone first, then add the shadow under each object.'],
    furniture: ['Medium flat brush', 'Paint it as simple boxes: light top, middle side, dark side.'],
    flower: ['Small round brush', 'Press and lift for each petal. Paint the dark centres last.'],
    person: ['Small round brush', 'Block in light and shadow as big shapes. Leave the eyes and mouth for the details step.'],
    animal: ['Small round brush', 'Start with the body colour, then follow the direction of the fur or feathers.'],
    object: ['Medium round brush', 'Paint the middle tone first, then the shadow side, then the light side.'],
    shape: ['Medium flat brush', 'Fill the shape with its main colour first, then add the lighter and darker parts.'],
    face: ['Fine round brush, size 0 to 2', 'Place the eyes first and check that they are level. Then the shadow under the nose, the line between the lips, and last the soft edge of the cheeks.'],
    details: ['Small round brush, size 2 to 4', 'Let the paint dry first. Sharpen the important edges and leave the rest loose.'],
    finish: ['Liner brush, size 0', 'Always last. Use thick, almost pure white paint and place it only where light really hits. Fewer touches look brighter.']
  };
  // Advice that holds for any medium, used with the styles that are not painted with a brush.
  const HINT = { sky: 'Work side to side, darker at the top and paler near the horizon.', cloud: 'Keep the tops bright and the undersides soft and grey.', mountain: 'Keep far mountains pale and blue. Put light on one side only.', sea: 'Keep every mark level.', water: 'Keep marks level, with darker reflections straight below things.', river: 'Follow the flow: narrow far away, wide up close.', building: 'Keep the edges straight. One side is light, the other is in shade.', tree: 'Dark shapes first, then lighter leaves on top.', grass: 'Point upwards: short marks far away, longer ones up close.', rock: 'One dark side, one middle tone, one light top.', snow: 'Shadows in snow are blue, not grey.', person: 'Think in big shapes of light and shadow. Leave the eyes and mouth for details.', animal: 'Follow the direction of the fur or feathers.', flower: 'Simple petals first, dark centres last.', wall: 'Keep it plain, so the main subject stands out.' };
  const OTHER = {
    colourpencil: { tool: 'Sharp coloured pencils', el: 'Build up light layers instead of pressing hard.', details: ['Your sharpest pencils', 'Press a little harder on edges and dark spots.'], finish: ['White pencil or a white gel pen', 'Always last. Add tiny bright marks where light hits.'] },
    pencil: { tool: 'HB for light tones, 2B and 4B for dark', el: 'Shade with even lines. Cross them in the dark areas.', details: ['Sharp 2B pencil', 'Darken the deepest shadows and sharpen the main edges.'], finish: ['Kneaded eraser', 'Always last. Lift out the brightest spots with a pinched corner of the eraser.'] },
    oilpastel: { tool: 'Oil pastel sticks', el: 'Press firmly and lay colours side by side. Light over dark works well.', details: ['The edge of an oil pastel', 'Draw over the main edges. Keep it bold, not tiny.'], finish: ['White or cream oil pastel', 'Always last. Press hard for thick, waxy bright spots.'] },
    softpastel: { tool: 'Side of a soft pastel stick, and a fingertip', el: 'Skim the paper lightly, then smudge with a finger. Dark to light.', details: ['Pastel pencils', 'Sharpen a few edges. Leave the rest soft.'], finish: ['White soft pastel', 'Always last. Touch once and do not smudge.'] },
    collage: { tool: 'Scissors, coloured paper and a glue stick', el: 'Cut the largest shape first, then layer smaller pieces on top.', details: ['Small scissors or a craft knife', 'Add the small pieces. Leave some edges unglued for real shadows.'], finish: ['White and cream paper scraps', 'Always last. Stick on tiny pale pieces where light hits.'] },
    mosaic: { tool: 'Tiles, tile nippers and glue', el: 'Lay the edge tiles first, then fill the middle. Leave even gaps for grout.', details: ['Quarter tiles', 'Use small pieces along curves and edges.'], finish: ['Glossy white or glass tiles', 'Always last. A few shiny tiles make the picture sparkle.'] },
    caricature: { tool: 'Black brush pen, or a 0.8 fineliner', el: 'Go around the whole shape in one steady line. Close every line: end it where it meets another.', face: ['Black fineliner, 0.5', 'Find the one or two things that stand out most in this face and draw them bigger. Make the small things smaller.'], details: ['Black fineliner, 0.3', 'Draw the hair, folds and seams with thinner lines. Leave everything else white.'] }
  };
  const PAINT = { oil: 'Oil dries slowly, so blend on the canvas and start thin, then go thicker.', gogh: 'Van Gogh style: thick, short strokes that swirl. Put different colours side by side and leave them unblended.', mona: 'Leonardo style: many thin, see-through layers with no hard edges. This soft blending is called sfumato.' };
  function advice(style, kind, own) {
    const [tool, tip] = words(style, kind, own); return [style.knife?.includes(kind) ? 'Palette knife' : tool, tip];
  }
  function words(style, kind, own) { // own: a tip written for this part of a gallery painting
    if (kind === 'sketch') return T.sketch;
    if (kind === 'varnish') return ['Crackle medium and a thin brown glaze', 'Optional. Brush it on when the paint is fully dry to make the picture look centuries old.'];
    const o = OTHER[style.id]; if (o) return kind === 'face' && !o.face ? [o.details[0], ['collage', 'mosaic'].includes(style.id) ? 'Use your smallest pieces here. Place the eyes first, then the nose and mouth.' : T.face[1]] : o[kind] || [o.tool, o.el + ' ' + (own && !['collage', 'mosaic', 'caricature'].includes(style.id) ? own : ['collage', 'mosaic', 'caricature'].includes(style.id) ? '' : HINT[kind] || '')];
    if (kind === 'face') return T.face;
    if (own) return [T[kind][0], own];
    return PAINT[style.id] && kind !== 'finish' ? [T[kind][0], PAINT[style.id] + (kind === 'details' ? '' : ' ' + (HINT[kind] || ''))] : T[kind];
  }
  // Every area is painted in the same layers, in every style. tip: what to do in this layer.
  const LAYERS = [
    { name: 'Base', tip: 'Fill the whole area with one flat colour, the one it has most of. No details yet.' },
    { name: 'Shading', tip: 'Add the darker colour where the shadows are. Look for big shapes.' },
    { name: 'Light', tip: 'Add the lighter colour where the light falls.' },
    { name: 'Blend', tip: 'Soften the edges between the colours with smaller strokes.' },
    { name: 'Details', tip: 'Now the small shapes, with your smallest brush.' }
  ];
  const OWN = { // where a material works differently
    colourpencil: ['Fill the whole area with its main colour. Press lightly and keep the lines even.', 'Go over the shadows again with darker pencils, crossing the lines.', 'Add the lighter and brighter colours in between.'],
    pencil: ['Shade the whole area in one light, even grey.', 'Go over the shadows again with 2B, then 4B, crossing the lines.', 'Even out the light parts with an HB. Leave the brightest paper alone.'],
    collage: ['Cut the whole shape from one colour of paper and stick it down.', 'Cut the darker pieces and stick them on top.', 'Cut the lighter pieces and stick them on top.'],
    mosaic: ['Lay the tiles in the main colour. Leave gaps for the other colours.', 'Fill the gaps in the shadows with darker tiles.', 'Fill the gaps that are left with lighter tiles.']
  };
  const DETAIL = { colourpencil: 'your sharpest pencil', pencil: 'a sharp 2B', oilpastel: 'the edge of the pastel', softpastel: 'a pastel pencil', collage: 'small scissors', mosaic: 'quarter tiles' };
  const layer = (style, i) => ({ name: LAYERS[i].name, tip: OWN[style.id]?.[i] || (i === 4 && DETAIL[style.id] ? `Now the small shapes, with ${DETAIL[style.id]}.` : i === 3 && style.id === 'softpastel' ? 'Smudge the edges between the colours with a fingertip.' : LAYERS[i].tip) });
  function colourName([r, g, b]) {
    const l = [0, 0, 0]; Vision.toLab(r, g, b, l, 0); const C = Math.hypot(l[1], l[2]), h = (Math.atan2(l[2], l[1]) * 180 / Math.PI + 360) % 360, L = l[0], tone = L > 78 ? 'Pale ' : L > 58 ? 'Light ' : L < 32 ? 'Dark ' : '';
    if (C < 8) return L > 90 ? 'White' : L < 18 ? 'Black' : (tone + 'grey').replace(/^g/, 'G');
    const n = h < 20 || h > 345 ? 'pink-red' : h < 48 ? (L < 50 ? 'red-brown' : 'coral') : h < 75 ? (L < 60 ? 'brown' : 'orange') : h < 100 ? (L < 60 ? 'olive' : 'yellow') : h < 128 ? 'yellow-green' : h < 175 ? 'green' : h < 225 ? 'teal' : h < 285 ? 'blue' : h < 320 ? 'violet' : 'purple'; const s = tone + n; return s[0].toUpperCase() + s.slice(1);
  }
  const TUBES = { 'Titanium white': [250, 250, 246], 'Primary yellow': [253, 214, 24], 'Yellow ochre': [201, 146, 52], 'Cadmium red': [214, 44, 36], 'Magenta': [190, 28, 104], 'Burnt umber': [92, 56, 38], 'Ultramarine blue': [38, 48, 148], 'Phthalo blue': [8, 88, 160], 'Sap green': [62, 104, 44], 'Black': [30, 29, 32] };
  let mixes;
  function build() {
    mixes = []; const names = Object.keys(TUBES), refl = names.map(n => TUBES[n].map(v => Math.max(.012, Math.pow(v / 255, 2.2)))), strength = names.map(n => n === 'Titanium white' ? .8 : n === 'Black' ? 1.8 : n === 'Phthalo blue' ? 1.6 : 1);
    const push = parts => { // Kubelka-Munk style: pigments absorb light, so blue and yellow make green
      let tot = 0; const ks = [0, 0, 0]; for (const [i, p] of parts) { const m = p * strength[i]; tot += m; for (let c = 0; c < 3; c++) ks[c] += m * (1 - refl[i][c]) ** 2 / (2 * refl[i][c]); }
      const rgb = ks.map(v => { v /= tot; return 255 * Math.pow(1 + v - Math.sqrt(v * v + 2 * v), 1 / 2.2); }), lab = [0, 0, 0]; Vision.toLab(...rgb, lab, 0); mixes.push({ parts: parts.map(([i, p]) => [names[i], p]), lab });
    };
    for (let a = 0; a < names.length; a++) {
      push([[a, 1]]);
      for (let b = a + 1; b < names.length; b++) {
        for (const [p, q] of [[1, 1], [2, 1], [1, 2], [3, 1], [1, 3], [5, 1], [1, 5], [10, 1], [20, 1]]) push([[a, p], [b, q]]);
        for (let c = b + 1; c < names.length; c++) for (const p of [[1, 1, 1], [2, 1, 1], [1, 2, 1], [1, 1, 2], [4, 1, 1], [4, 2, 1], [4, 1, 2], [8, 1, 1], [8, 2, 1], [8, 1, 2], [16, 1, 1], [16, 2, 1], [16, 1, 2]]) push([[a, p[0]], [b, p[1]], [c, p[2]]]);
      }
    }
  }
  function recipe(rgb) {
    if (!mixes) build(); const l = [0, 0, 0]; Vision.toLab(...rgb, l, 0); let best, bd = Infinity;
    for (const m of mixes) { const d = Math.hypot(m.lab[0] - l[0], m.lab[1] - l[1], m.lab[2] - l[2]) + (m.parts.length - 1) * .9; if (d < bd) { bd = d; best = m; } }
    return { mix: [...best.parts].sort((a, b) => b[1] - a[1]).map(([n, p]) => best.parts.length === 1 ? n : `${p} ${n.toLowerCase()}`).join(' + '), buy: best.parts.map(([name]) => ({ name, rgb: TUBES[name] })) };
  }
  function colours(scene, id) { // main colours of one element, of chosen pixels, or of the whole picture
    const f = [], { planes, labels } = scene, n = labels.length, on = i => id == null || (id.call ? id(i) : labels[i] === id); let c = 0; for (let i = 0; i < n; i++) if (on(i)) c++;
    const every = Math.max(1, Math.floor(c / 2500)); let q = 0;
    for (let i = 0; i < n; i++) if (on(i) && q++ % every === 0) { const l = [0, 0, 0]; Vision.toLab(planes[0][i], planes[1][i], planes[2][i], l, 0); f.push([...l, planes[0][i], planes[1][i], planes[2][i]]); }
    f.sort((a, b) => a[0] - b[0]); const { as } = Vision.kmeans(Float32Array.from(f.flatMap(v => v.slice(0, 3))), 3, 4), g = [0, 1, 2, 3].map(() => ({ n: 0, s: [0, 0, 0, 0, 0, 0] }));
    f.forEach((v, i) => { const t = g[as[i]]; t.n++; v.forEach((x, k) => t.s[k] += x); });
    const out = []; for (const t of g.filter(t => t.n > f.length * .04).sort((a, b) => b.n - a.n)) { const m = t.s.map(v => v / t.n); if (out.every(o => Math.hypot(o[0] - m[0], o[1] - m[1], o[2] - m[2]) > 9)) out.push(m); }
    return out.slice(0, 3).map(m => named(scene, m.slice(3)));
  }
  function named(scene, c) { const rgb = c.map(v => Math.round(Vision.clamp(v, 0, 255))); if (scene.style.mix === 'paint') return { rgb, ...recipe(rgb) }; const name = colourName(rgb); return { rgb, mix: name, buy: [{ name, rgb }] }; } // buy: what the shopping list needs
  // One colour for each layer of an area.
  function layerColours(scene, el) { const t = Painter.tones(scene, el); return [t.base, t.dark, t.light].map((c, i) => c && { layer: i, role: LAYERS[i].name, ...named(scene, c) }).filter(Boolean); }
  return { advice, colours, layer, layerColours, TUBES };
})();
