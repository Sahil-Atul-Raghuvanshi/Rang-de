// The tool that follows the painting. It changes with the style and the step, and carries the colour in use (--c).
// Every drawing has its working tip at the top, at (20, 2): the point that touches the picture. Tweezers hold the middle of a tile there.
const Tools = (() => {
  const INK = 'stroke="#2b2119" stroke-width="1.4" stroke-linejoin="round"', C = 'fill="var(--c,#888)"';
  const handle = (y, w, col) => `<path d="M${20 - w} ${y}c-2 30-1 60 ${w - 1} 106 1 5 3 5 4 0 ${w - 1}-46 ${w} -76 ${w - 2}-106z" fill="${col}" ${INK}/><path d="M${20 - w / 3} ${y + 6}c-1 26 0 50 1 74" stroke="#fff5" stroke-width="1.6" fill="none"/>`;
  const brush = (w, len, col) => `${handle(len + 20, w * .62 + 1.5, col)}<path d="M${20 - w} ${len}h${w * 2}l-${w * .3} 21h-${w * 1.4}z" fill="#d9b565" ${INK}/><path d="M${20 - w} ${len + 6}h${w * 2}M${20 - w * .9} ${len + 11}h${w * 1.8}" stroke="#7a5a1e" stroke-width="1"/>`;
  const DRAW = {
    flat: () => `${brush(10, 34, '#6b3d20')}<path d="M10 34C7 22 8 12 9 4c7-3 15-3 22 0 1 8 2 18-1 30z" fill="#8a6a48" ${INK}/><path d="M8.300 20C8 13 8.500 8 9 4c7-3 15-3 22 0 .6 5 1 10 .8 15-4 5-7-1-11 3-4 3-8-4-12.500-2z" ${C} ${INK}/><path d="M13 6v9M18 5v12M24 5v9" stroke="#fff6" stroke-width="1.300"/>`,
    round: () => `${brush(6, 32, '#23382f')}<path d="M14 32C11 20 16 10 20 2c4 8 9 18 6 30z" fill="#8a6a48" ${INK}/><path d="M13.600 19C15 12 18 7 20 2c2 5 5 10 6.400 17-4 4-9-2-12.800 0z" ${C} ${INK}/>`,
    liner: () => `${brush(3.500, 30, '#5c1a1d')}<path d="M17 30C16 20 19 10 20 2c1 8 4 18 3 30z" ${C} ${INK}/>`,
    knife: () => `<path d="M20 2c9 8 13 24 9 44l-6 12h-6l-6-12C7 26 11 10 20 2z" fill="#cfd3d4" ${INK}/><path d="M20 2c7 7 11 17 10.500 29-5 6-8-2-13 2-3 2-6 1-7.800-1C9.500 19 13 9 20 2z" ${C} ${INK}/><path d="M15 12c-2 5-3 9-3 14" stroke="#fff8" stroke-width="2" fill="none"/><path d="M17 58h6l1 16h-8z" fill="#a9aeb0" ${INK}/><path d="M14 74h12c4 24 4 52 0 74-3 5-9 5-12 0-4-22-4-50 0-74z" fill="#7a4524" ${INK}/><path d="M14 80h12" stroke="#d9b565" stroke-width="3"/>`,
    pencil: (body = '#26252b', tip = '#4c4a52', band = '#c9a24b') => `<path d="M10 30h20v118H10z" fill="${body}" ${INK}/><path d="M17 30v118M23 30v118" stroke="#0004" stroke-width="1.200"/><path d="M12.500 32v114" stroke="#fff5" stroke-width="2"/><path d="M10 30 17 9h6l7 21c-2 3-4 3-5 0-2 3-7 3-9 0-2 3-4 3-6 0z" fill="#e3bd8b" ${INK}/><path d="M17 9 20 2l3 7c-2 1.500-4 1.500-6 0z" fill="${tip}" ${INK}/><path d="M10 136h20v6H10z" fill="${band}"/>`,
    colour: () => DRAW.pencil('var(--c,#888)', 'var(--c,#888)', '#f2e2b4'),
    oilpastel: () => `<path d="M10 14C11 6 16 2 20 2s9 4 10 12v19H10z" ${C} ${INK}/><path d="M13.500 13c1-4 3-6.500 6-7.500" stroke="#fff8" stroke-width="2.500" fill="none"/><path d="M9 27h22v84H9z" fill="#efe3c4" ${INK}/><path d="M9 36h22v9H9zM9 95h22v6H9z" ${C}/><path d="M9 27l4 4 4-4 4 4 4-4 6 4" stroke="#2b2119" fill="none"/><path d="M10 111h20v8H10z" ${C} ${INK}/>`,
    softpastel: () => `<path d="M10 13 20 2l11 8v75H10z" ${C} ${INK}/><path d="M10 13 20 2l11 8-15 8z" fill="#fff6"/><path d="M16 18v67" stroke="#0003" stroke-width="1.500"/><g ${C} opacity=".6"><circle cx="5" cy="12" r="1.800"/><circle cx="35" cy="14" r="1.500"/><circle cx="7" cy="22" r="1.200"/></g>`,
    brushpen: () => `<path d="M16 30C14 20 18 10 20 2c2 8 6 18 4 28z" fill="#221b26" ${INK}/><path d="M14 30h12l3 14H11z" fill="#cfd3d4" ${INK}/><path d="M11 44h18v92c-4 5-14 5-18 0z" fill="#2c2833" ${INK}/><path d="M15 50v80" stroke="#fff4" stroke-width="2"/><path d="M11 54h18v5H11z" fill="#c9a24b"/>`,
    eraser: () => `<g transform="translate(-3.500 -.500)"><path d="M12 10c2-6 10-10 14-6 8 3 10 16 8 26-1 9-18 12-24 4-5-7-2-17 2-24z" fill="#b9b6b0" ${INK}/><path d="M15 12c4 3 7 2 10-2M13 24c6 4 12 3 18-2" stroke="#8a867f" stroke-width="1.600" fill="none"/></g>`,
    gelpen: () => `<path d="M18 9h4l5 21H13z" fill="#ddd" ${INK}/><path d="M18.500 9 20 2l1.500 7z" fill="#fff" ${INK}/><path d="M12 30h16v112c-4 5-12 5-16 0z" fill="#f6f2e8" ${INK}/><path d="M12 38h16v10H12z" fill="#2b2119"/>`,
    scissors: () => `<path d="M18 2 23.500 56l-5 3-5.500-46zM22 2 16.500 56l5 3 5.500-46z" fill="#cfd3d4" ${INK}/><circle cx="20" cy="54" r="2.600" fill="#7a5a1e" ${INK}/><path d="M18 58c-14 8-16 34-7 38s13-16 9-38zM22 58c14 8 16 34 7 38s-13-16-9-38z" fill="none" stroke="#2b2119" stroke-width="7.500"/><path d="M18 58c-14 8-16 34-7 38s13-16 9-38zM22 58c14 8 16 34 7 38s-13-16-9-38z" fill="none" stroke="var(--c,#888)" stroke-width="5"/>`,
    tweezers: () => `<path d="M11 -5h18V9H11z" ${C} ${INK}/><path d="M13 -3h14" stroke="#fff9" stroke-width="2"/><path d="M8 0c-4 40 2 90 10 138h2C16 90 12 40 11 0zM32 0c4 40-2 90-10 138h-2c4-48 8-98 9-138z" fill="#c4c8c9" ${INK}/>`
  };
  function pick(style, kind) {
    if (kind === 'sketch') return 'pencil';
    const last = kind === 'finish', fine = kind === 'details' || kind === 'face';
    switch (style.id) {
      case 'colourpencil': return last ? 'gelpen' : 'colour';
      case 'pencil': return last ? 'eraser' : 'pencil';
      case 'oilpastel': return 'oilpastel';
      case 'softpastel': return fine ? 'colour' : 'softpastel';
      case 'collage': return 'scissors';
      case 'mosaic': return 'tweezers';
      case 'caricature': return 'brushpen';
    }
    if (last) return 'liner'; if (style.knife?.includes(kind)) return 'knife';
    if (kind === 'face') return 'liner';
    return fine || ['person', 'animal', 'flower', 'cloud', 'tree', 'object'].includes(kind) ? 'round' : 'flat';
  }
  const SOUND = { flat: 'wide', round: 'fine', liner: 'fine', knife: 'knife', pencil: 'pencil', colour: 'pencil', gelpen: 'pencil', oilpastel: 'pastel', softpastel: 'pastel', eraser: 'rub', brushpen: 'fine', scissors: 'scissors', tweezers: 'tile' };
  // Match the tool to the stroke. SIZE: how wide its working end is drawn, then the smallest and largest scale that still looks like the tool.
  const SIZE = { flat: [22, .4, 1.8], round: [10, .45, 1.4], liner: [5, .42, 1.2], knife: [20, .35, 1.8], pencil: [5, .5, 1.3], colour: [5, .5, 1.5], gelpen: [4, .5, 1.2], oilpastel: [20, .3, 1.7], softpastel: [20, .3, 1.7], eraser: [18, .35, 1.3], scissors: [110, .45, 1.2], tweezers: [18, .3, 1.8], brushpen: [6, .5, 1.3] };
  // width: of the stroke, in the units of the drawings. held: the tool in use, which is kept when the width is close to a border.
  function fit(style, kind, width, held) {
    let name = kind === 'varnish' ? 'liner' : pick(style, kind);
    if (['flat', 'round', 'liner'].includes(name)) { const edge = (at, big) => width > at * (big.includes(held) ? .8 : 1.2); name = edge(13, ['flat']) ? 'flat' : edge(5, ['flat', 'round']) ? 'round' : 'liner'; }
    const [end, min, max] = SIZE[name]; return { name, scale: Vision.clamp(width / end, min, max) };
  }
  return { fit, art: name => DRAW[name](), draw: (style, kind) => DRAW[pick(style, kind)](), sound: (style, kind) => SOUND[pick(style, kind)] };
})();
