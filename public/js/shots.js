// The camera. Normally it stands still and shows the whole picture with the painter in it. With close-ups on, it films like a painting video: it cuts between the whole picture and closer crops, and slides along with the hand. The picture always stays straight.
// The arm comes in from the nearest side, so it is never long. It changes sides only when the camera cuts.
const Shots = (() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, REACH = 330, EDGE = .07, { clamp } = Vision; // REACH: how much hand and arm may show before the camera looks for a better side, in millimetres. EDGE: how near the tip may come to the edge of the shot.
  const LIST = [1, 2.1, 1.5, 1, 2.5, 1.7]; // how close each shot is. 1 is the whole picture.
  const HEAD = .6; // the painter himself is in the shot of the whole picture, but only while the hand works above this height. Lower down he would cover too much, so there the camera crops.
  // s: what the camera remembers. x, y: where the tip is in the whole picture of w by h. step: which step is painted, because a new one starts with a new shot. every: seconds for a shot. ahead(): where the tip will be in the next seconds.
  // out: show the whole picture. still: no crops and no cuts, and the painter is always there. Returns `m`, which puts the picture on the screen (as in CSS), and for the hand: how close the shot is, where the tip is in it and which side the arm comes from.
  function film(s, { x, y, w, h, dt, step = 0, every = 4.5, out, still, ahead }) {
    const next = (!out && ahead?.()) || [], X = clamp(x / w, 0, 1), Y = clamp(y / h, 0, 1), ease = t => 1 - Math.exp(-dt / t), from = (a, b) => [h * (1 - b), w * a, h * b, w * (1 - a)], away = from(X, Y), unit = Hand.size(w, h) * (s.z || 1); // away: from the tip to the bottom, left, top and right
    const short = Math.min(...away);
    // The best side has the shortest arm, now and for the strokes that come next. A hand at an edge always comes from that edge. Otherwise the bottom is the most natural, the top the least.
    const best = () => { if (short < Math.min(w, h) * .16) return away.indexOf(short); const d1 = next.map(([a, b]) => from(clamp(a / w, 0, 1), clamp(b / h, 0, 1))), d = away.map((v, i) => (Math.max(v, ...d1.map(n => n[i])) + v) * [1, 1.1, 1.2, 1.05][i]); return d.indexOf(Math.min(...d)); };
    s.t = (s.t || 0) + dt; let cut = false; const plain = still || calm, fits = () => Math.max(y, ...next.map(p => p[1])) < h * HEAD, pick = i => { s.i = i % LIST.length; s.painter = plain || (fits() && LIST[s.i] === 1); if (!s.painter && LIST[s.i] === 1) s.i = (s.i + 1) % LIST.length; s.side = s.painter ? 0 : best(); };
    if (s.z === undefined) { Object.assign(s, { z: 1, x: X, y: Y, step }); pick(0); }
    if (!out && !plain) {
      const arm = s.painter ? 0 : away[s.side], low = s.painter && y > h * (HEAD + .1), long = arm > REACH * unit && short < arm * .6, extreme = arm > REACH * 1.3 * unit && short < arm * .4; // extreme: the hand is at one edge, and its arm comes from another
      if (s.t > every || (extreme && s.t > 1.5) || (low && s.t > .8) || (s.t > every * .55 && (long || step !== s.step))) { cut = true; s.t = 0; s.x = X; s.y = Y; pick(s.i + 1); if (extreme && !s.painter) s.side = away.indexOf(short); }
      else if (extreme) { cut = true; s.side = away.indexOf(short); } // too soon for a new shot: only the arm changes sides
      s.step = step; s.x += (X - s.x) * ease(.4); s.y += (Y - s.y) * ease(.4);
    }
    const goal = out || plain ? 1 : LIST[s.i]; s.z = cut && !s.t ? goal : s.z + (goal - s.z) * ease(out ? .3 : .7); const z = s.z * (goal > 1 ? 1 + .04 * Math.min(1, s.t / every) : 1), spare = 1 - 1 / z; // a slow push in keeps a crop alive
    // The camera stands at the same share of the picture as the hand, so the picture slides less than the hand moves. It goes further only to keep the tip in the shot.
    const see = (at, tip) => spare < .001 ? at : clamp(clamp(at * spare, tip - (1 - EDGE) / z, tip - EDGE / z) / spare, 0, 1); if (!out) { s.x = see(s.x, X); s.y = see(s.y, Y); }
    const e = -w * s.x * spare * z, f = -h * s.y * spare * z; return { m: [z, 0, 0, z, e, f], zoom: z, tip: [x * z + e, y * z + f], side: s.side, painter: s.painter, cut };
  }
  return { film };
})();
