// Moves the hand. Each moment it works out where the arm comes from, which way the tool leans and how every finger bends to stay on it.
// The screen and the video both use it, so they always show the same hand. Sizes are millimetres of a real hand, angles are degrees.
const Hand = (() => {
  const K = Skeleton, { clamp } = Vision, deg = Math.PI / 180, { add, dot } = K;
  // Four ways to hold a tool: the angles of the hand (see skeleton.js) for a tool that rises from the picture by `tilt` and is `half` as thick at `grip` from its tip.
  // They were found by a search for angles that people can make, where the soft pads touch the tool and nothing runs through anything else.
  const GRIP = {
    pen: { tilt: 50, grip: 52, half: 4, a: [0.275, 0.785, -0.187, 22.355, -150.915, 57.239, 0.244, 0.639, 0.482, 0.152, 0.016, -0.247, 0.678, 0.904, -0.069, 0.782, 1.35, 0, 0.842, 1.47, 0, 0.902, 1.589] },
    brush: { tilt: 46, grip: 66, half: 4.5, a: [0.343, 0.774, -0.122, 26.341, -162.186, 55.489, 0.273, 0.642, 0.506, 0.15, -0.002, -0.249, 0.703, 0.86, -0.07, 0.795, 1.403, 0, 0.855, 1.522, 0, 0.915, 1.642] },
    knife: { tilt: 20, grip: 86, half: 7.5, a: [0.277, -0.25, -0.229, -24.98, -199.179, 75.601, 0.315, 0.538, -0.299, 0.117, -0.07, -0.036, 1.01, 0.123, -0.23, 1.093, 0.824, -0.21, 1.267, 0.938, -0.236, 1.419, 0.897] },
    cut: { tilt: 14, grip: 98, half: 0, a: [0.072, -0.799, 0.104, -17.365, -198.955, 79.603, -0.058, 0.465, -0.054, 0.147, 0.139, -0.216, 1.234, 0.049, 0.052, 1.175, 0.855, 0, 1.235, 0.975, 0, 1.295, 1.095] }
  };
  // How each tool is held. grip: distance from the tip to the fingers, and at least `clear` units of the drawing so they never hold bristles or a blade.
  // half: half its width there, in units. lean: its angle to the arm. swing: how far it tilts with a stroke. tail: how much of it shows behind the fingers.
  const HOLD = {
    flat: { how: 'brush', grip: 86, clear: 64, half: 7.6, lean: -10, swing: 17, tail: 150 },
    round: { how: 'brush', grip: 74, clear: 60, half: 5.2, lean: -3, swing: 14, tail: 145 },
    liner: { how: 'pen', grip: 62, clear: 56, half: 3.8, lean: 10, swing: 9, tail: 140 },
    pencil: { how: 'pen', grip: 60, clear: 40, half: 9.4, lean: -6, swing: 10, tail: 125 },
    colour: { how: 'pen', grip: 57, clear: 40, half: 9.4, lean: -12, swing: 12, tail: 120 },
    gelpen: { how: 'pen', grip: 56, clear: 42, half: 7.8, lean: 13, swing: 6, tail: 105 },
    brushpen: { how: 'pen', grip: 64, clear: 56, half: 8.8, lean: 6, swing: 13, tail: 110 },
    tweezers: { how: 'pen', grip: 70, clear: 66, half: 11, lean: 3, swing: 8, tail: 0 },
    knife: { how: 'knife', grip: 88, clear: 92, half: 7.4, lean: -24, swing: 20, tail: 0 },
    oilpastel: { how: 'pen', grip: 50, clear: 26, half: 10.4, lean: -10, swing: 15, tail: 0 },
    softpastel: { how: 'pen', grip: 44, clear: 24, half: 10, lean: -18, swing: 19, tail: 0 },
    eraser: { how: 'pen', grip: 26, clear: 22, half: 11, lean: -6, swing: 22, tail: 0 },
    scissors: { how: 'cut', grip: 98, clear: 0, half: 0, lean: 0, swing: 0, tail: 0 }
  };
  const ELBOW = 262; // from the wrist, at least. A hand far away gets a slightly longer arm.
  const SCREW = [0, -54, 0], AJAR = .16; // the scissors turn around their screw. AJAR: how far they are open in GRIP.
  let ready = null;
  const load = () => ready ||= Render.model().then(({ rest }) => {
    K.load(rest); for (const [name, G] of Object.entries(GRIP)) { // where each pad is, seen from the tool: how far along it, and on which side
      const t = G.tilt * deg, J = K.pose(G.a); G.way = [0, -Math.cos(t), Math.sin(t)]; G.up = [0, Math.sin(t), Math.cos(t)]; G.turn = K.axis(1, 0, 0, -t); G.pads = (name === 'knife' ? [0, 1, 2, 3, 4] : [0, 1, 2]).map(f => { const p = K.pad(J, f), s = dot(p, G.way), r = add(p, G.way, -s), l = Math.hypot(...r); return { f, p, s, side: r.map(v => v / l) }; });
    }
  }).catch(e => { ready = null; throw e; });

  const size = (w, h) => clamp(Math.max(w, h) / 1200, .29, .72); // pixels for each millimetre, on a picture of w by h
  // s: what the hand remembers between moments. x, y: the tip. w, h: size of the view. scale: size of the tool. All in pixels, dt in seconds. zoom: how much closer the view is.
  // painter: he is in the picture too, so the arm starts at his shoulder.
  // side: where the arm comes from: 0 below, 1 left, 2 above, 3 right. Everything is worked out as if it came from below, and then turned.
  function move(s, { x, y, w, h, dt, tool, scale, zoom = 1, side = 0, painter }) {
    [x, y, w, h] = [[x, y, w, h], [y, w - x, h, w], [w - x, h - y, w, h], [h - y, x, h, w]][side];
    const T = HOLD[tool], G = GRIP[T.how], U = size(w, h) * zoom * (painter ? .64 : 1), fresh = s.x === undefined, ease = t => fresh ? 1 : 1 - Math.exp(-dt / t), cut = T.how === 'cut'; scale = Math.min(scale, U * 1.9); if (cut) scale = U; // the loops have to fit the fingers
    const dx = fresh ? 0 : x - s.x, dy = fresh ? 0 : y - s.y, far = Math.hypot(dx, dy);
    s.vx ??= 0; s.vy ??= 0; if (far > .2 && far < 90 * U) { const k = ease(.12), q = Math.min(1, far / (1.5 * U)); s.vx += (dx / far * q - s.vx) * k; s.vy += (dy / far * q - s.vy) * k; }
    // The shoulder is below the picture. The elbow points out to the right, and opens and closes as the hand moves away and back. Near the right edge it is tucked in, so the arm stays in the picture.
    if (painter) { // he steps along with the hand, and never stands farther away than his arm can reach
      const to = [x * .72 + w * .14 + 80 * U, Math.max(h * .66, y + 440 * U)]; s.sx = fresh ? to[0] : s.sx + (to[0] - s.sx) * ease(.9); s.sy = fresh ? to[1] : s.sy + (to[1] - s.sy) * ease(.9); const ax = clamp(s.sx - x, -290 * U, 230 * U), ay = Math.max(s.sy - y, 330 * U), d = Math.hypot(ax, ay) || 1, // his shoulder stays below the hand, so the arm always reaches it
        k = clamp(d, 400 * U, 640 * U) / d; s.sx = x + ax * k; s.sy = y + ay * k; }
    const shoulder = painter ? [s.sx, s.sy] : [Math.min(x * .6 + w * .4 + 60 * U, w - 60 * U), Math.max(h + 270 * U, y + 640 * U)]; let arm, fore; { const sx = shoulder[0] - x, sy = shoulder[1] - y, d = Math.max(200 * U, Math.hypot(sx, sy) - 150 * U), a = (fore = painter ? ELBOW : clamp(d / U * .4, ELBOW, 335)) * U, b = painter ? 300 * U : Math.max(300 * U, d - a * .72); arm = clamp((-Math.atan2(sx, sy) - Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -.2, 1))) / deg, -62 + 20 * clamp(((h - y) / U - 330) / 270, 0, 1), -8); if (!painter) arm = Math.max(arm, -Math.asin(clamp((w - 10 * U - x) / (430 * U), -.12, 1)) / deg); s.fore = fresh ? fore : s.fore + (fore - s.fore) * ease(.3); }
    let lean = arm + T.lean - s.vx * T.swing + s.vy * T.swing * .6;
    if (cut && Math.hypot(s.vx, s.vy) > .15) { let to = Math.atan2(s.vx, -s.vy) / deg - arm; to = clamp(((to + 540) % 360) - 180, -48, 48); lean = arm + to; arm += to * .5; } // scissors point where they cut
    s.arm = fresh ? arm : s.arm + (arm - s.arm) * ease(painter ? .1 : .3); s.angle = fresh ? lean : s.angle + (lean - s.angle) * ease(.16);
    s.hx = fresh ? x : s.hx + (x - s.hx) * ease(.09); s.hy = fresh ? y : s.hy + (y - s.hy) * ease(.09); // the wrist comes after the fingers
    s.way = (s.way || 0) + Math.min(far, 14 * U) / U; s.x = x; s.y = y;
    let lag = [(s.hx - x) / U, (y - s.hy) / U]; const m = Math.hypot(...lag), most = 9; if (m > most) lag = lag.map(v => v * most / m); const turned = K.rot(K.axis(0, 0, 1, s.angle * deg), [...lag, 0]);

    const thick = scale / U, grip = Math.max(T.grip, T.clear * thick), half = T.half * thick, slide = grip - G.grip, open = cut ? .1 + .15 * (.5 + .5 * Math.sin(s.way / 11)) : 0, a = [...G.a];
    // Turn the hand a little around the fingers, the rest of the way to the arm is made by the wrist.
    const off = clamp(s.angle - s.arm, -34, 34), hand = clamp(off * .3, -8, 8), z = K.axis(0, 0, 1, hand * deg), pivot = G.way.map(v => v * G.grip), root = K.mul(z, K.spin(a.slice(0, 3)));
    let at = add(pivot, K.rot(z, add(a.slice(3, 6), pivot, -1))); at = add(add(add(at, G.way, slide), G.up, G.half ? -(half - G.half) : 0), turned); { const w = Math.min(1, Math.abs(root[3])), q = 2 * Math.acos(w), k = Math.sin(q / 2), sign = root[3] < 0 ? -1 : 1; a.splice(0, 6, ...root.slice(0, 3).map(v => k < 1e-6 ? 0 : v * sign / k * q), ...at); }
    for (const k of [17, 20]) { a[k + 1] += .05 * Math.sin(s.way / 26 + k) - turned[1] * .008; a[k + 2] += .06 * Math.sin(s.way / 21 + k * 2); } // the free fingers are never quite still
    const like = [...a]; if (s.how === T.how) for (let i = 6; i < K.COUNT; i++) a[i] = s.a[i]; for (const k of [17, 20]) if (T.how !== 'knife') { a[k + 1] = like[k + 1]; a[k + 2] = like[k + 2]; }
    const J = K.pose(a), loop = (p, side) => { const back = K.rot(K.inv(G.turn), p), q = K.axis(0, 0, 1, side * (open - AJAR)); return K.rot(G.turn, add(SCREW, K.rot(q, add(back, SCREW, -1)))); };
    for (const { f, p, s: along, side } of G.pads) K.reach(a, like, f, cut ? loop(p, f ? 1 : -1) : add(G.way.map(v => v * (along + slide)), side, half), J, s.how === T.how ? 2 : 6);
    s.how = T.how; s.a = a;
    const flex = Array(25).fill(0); flex[2] = clamp(a[9], 0, 1); flex[3] = clamp(a[10], 0, 1); for (let f = 0; f < 4; f++) { const k = 11 + f * 3, i = 6 + f * 5; flex[i] = clamp(a[k + 1], 0, 1); flex[i + 1] = clamp(a[k + 2], 0, 1); flex[i + 2] = clamp(a[k + 2] * .55, 0, 1); }
    // The forearm bends at the wrist until it points to the elbow.
    let sleeve = K.mul(J[0].q, K.axis(1, 0, 0, -Math.PI / 2)); const dir = K.rot(sleeve, [0, -1, 0]), now = Math.atan2(dir[0], -dir[1]) / deg, want = s.angle - s.arm; sleeve = K.mul(K.axis(0, 0, 1, clamp(want - now, -24, 24) * deg), sleeve);
    // From the elbow the upper arm goes to the shoulder. hinge: the axis it turns around, seen from the sleeve.
    const line = K.axis(0, 0, 1, -s.angle * deg), out = K.rot(line, K.rot(sleeve, [0, -1, 0])), wrist = K.rot(line, J[0].p), ex = x + (wrist[0] + out[0] * s.fore) * U, ey = y - (wrist[1] + out[1] * s.fore) * U, bend = clamp(-Math.atan2(shoulder[0] - ex, painter ? shoulder[1] - ey : Math.max(60 * U, shoulder[1] - ey)) / deg + Math.atan2(out[0], -out[1]) / deg, painter ? 0 : 8, painter ? 150 : 105); s.bend = fresh ? bend : s.bend + (bend - s.bend) * (painter ? 1 : ease(.12));
    const end = Shapes.long(tool, (grip + T.tail) / thick), parts = cut ? [1, -1].map(side => { const q = K.axis(0, 0, 1, side * open); return { q: K.mul(G.turn, q), p: K.rot(G.turn, add(SCREW, K.rot(q, SCREW), -1)) }; }) : [{ q: G.turn, p: [0, 0, 0] }];
    return { painter: painter && { at: [(s.sx - x) / U, (y - s.sy) / U, 0], look: clamp((s.sx - 205 * U - x) / U * .0006, -.2, .2) }, angle: s.angle + side * 90, joints: J, flex, tool, end, scale: thick, size: U, parts, shaft: half ? [G.way.map(v => v * Math.min(20, end * thick * .3)), G.way.map(v => v * end * thick), half * .9] : null, arm: { q: sleeve, p: J[0].p, bend: s.bend * deg, fore: s.fore, stop: painter ? s.fore + Math.hypot(shoulder[0] - ex, shoulder[1] - ey) / U + 20 : 0, hinge: K.rot(K.inv(sleeve), [0, 0, 1]) } };
  }

  // Draw the hand on a canvas as large as the shot, so it never leaves the picture. Where and how it is seen comes from shots.js.
  async function draw(canvas) {
    await load(); const v = await Render.view(canvas);
    // now: the tip in the whole picture, its size (w, h), dt, the tool and its scale. shot: from Shots.film. sharp: pixels of the canvas for each pixel of the picture.
    return { show(s, now, shot, colour, sharp) { const { w, h } = now, W = Math.round(w * sharp), H = Math.round(h * sharp); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      if (shot.cut) for (const k of Object.keys(s)) if (k !== 'way') delete s[k]; const pose = move(s, { ...now, x: shot.tip[0], y: shot.tip[1], scale: now.scale * shot.zoom, zoom: shot.zoom, side: shot.side, painter: shot.painter }); v.draw(pose, colour, pose.size * sharp, shot.tip.map(v => v * sharp)); }, close: v.close };
  }
  // The hand on the page. Until the model is there, and in a browser without WebGL, the picture is painted without a hand. A slow device gets a less sharp hand.
  function mount(canvas) {
    let hand = null, pace = .016, slow = false; draw(canvas).then(h => hand = h, e => console.warn('The hand is not shown', e.message));
    return { ready: () => !!hand, show(s, now, shot, colour) { pace += (now.dt - pace) * .03; slow ||= pace > .024; hand.show(s, now, shot, colour, slow ? 1 : clamp(devicePixelRatio || 1, 1.25, 1.75)); } };
  }
  return { size, move, mount, draw };
})();
