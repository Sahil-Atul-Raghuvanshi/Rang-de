// Which tool a style uses in each step, how large it is for a stroke, and how it sounds. Its shape is in shapes.js.
const Tools = (() => {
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
  // Match the tool to the stroke. SIZE: how wide its working end is in shapes.js, then the smallest and largest scale that still looks like the tool.
  const SIZE = { flat: [22, .36, 1.4], round: [10, .34, 1.1], liner: [5, .32, .9], knife: [20, .35, 1.8], pencil: [5, .32, .7], colour: [5, .32, .75], gelpen: [4, .32, .75], oilpastel: [20, .3, 1.7], softpastel: [20, .3, 1.7], eraser: [18, .35, 1.3], scissors: [110, .45, 1.2], tweezers: [18, .3, 1.8], brushpen: [6, .34, .8] };
  // width: of the stroke, in the units of the drawings. held: the tool in use, which is kept when the width is close to a border.
  function fit(style, kind, width, held) {
    let name = kind === 'varnish' ? 'liner' : pick(style, kind);
    if (['flat', 'round', 'liner'].includes(name)) { const edge = (at, big) => width > at * (big.includes(held) ? .8 : 1.2); name = edge(13, ['flat']) ? 'flat' : edge(5, ['flat', 'round']) ? 'round' : 'liner'; }
    const [end, min, max] = SIZE[name]; return { name, scale: Vision.clamp(width / end, min, max) };
  }
  return { fit, sound: (style, kind) => SOUND[pick(style, kind)] };
})();
