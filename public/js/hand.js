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
  const ELBOW = 262; // from the wrist
  const SCREW = [0, -54, 0], AJAR = .16; // the scissors turn around their screw. AJAR: how far they are open in GRIP.
  let ready = null;
  const load = () => ready ||= Render.model().then(({ rest }) => {
    K.load(rest); for (const [name, G] of Object.entries(GRIP)) { // where each pad is, seen from the tool: how far along it, and on which side
      const t = G.tilt * deg, J = K.pose(G.a); G.way = [0, -Math.cos(t), Math.sin(t)]; G.up = [0, Math.sin(t), Math.cos(t)]; G.turn = K.axis(1, 0, 0, -t); G.pads = (name === 'knife' ? [0, 1, 2, 3, 4] : [0, 1, 2]).map(f => { const p = K.pad(J, f), s = dot(p, G.way), r = add(p, G.way, -s), l = Math.hypot(...r); return { f, p, s, side: r.map(v => v / l) }; });
    }
  }).catch(e => { ready = null; throw e; });

  // Pixels for each millimetre, on a picture of w by h. The figure has the size he would have in front of a real picture, hung at the height of an easel: its lower edge is LOW above the floor, so his legs may go past it. From above, the picture lies on a table. He is so big that his arm reaches past the middle from every edge.
  const TALL = 1250, LOW = 600, size = (w, h, figure) => figure ? h / TALL : Math.min(w, h) / 680;
  // The other hand, for a right hand that is then mirrored. Angles as in GRIP.
  // HOLDING: the palette lies on the palm and the thumb comes up through the hole. RESTING: at the table the palette lies flat, and the hand lies on its edge.
  const HOLDING = [0, 0, 0, 0, 0, 0, .1, .55, 0, .1, .1, .08, -.06, .12, .02, -.08, .1, -.04, -.06, .12, -.12, -.02, .16], RESTING = [0, 0, 0, 0, 0, 0, .1, .2, 0, .22, .25, .1, .2, .3, .02, .22, .34, -.05, .2, .34, -.14, .18, .36], other = {};
  function holding(p) { // p: where that wrist is, which way the forearm goes, and where up is
    const way = p.above ? 'rest' : 'hold', o = other[way] ||= { J: K.pose(p.above ? RESTING : HOLDING), flex: Array(25).fill(.2) }, up = p.above ? [0, 0, 1] : K.add(p.up.map(v => v * .8), [0, 0, 1], .75), n = up.map(v => v / Math.hypot(...up)), fore = K.add(p.arm.map(v => v / 250), p.fwd, .25);
    const q = Figure.between(Figure.frame([0, 0, p.above ? 1 : -1], [0, 1, 0]), Figure.frame(n, fore)), at = (x, y, z) => K.add(p.hand, K.rot(q, [-x, y, z])), h = o.J[3].p, flat = Figure.between(Figure.frame([0, 0, 1], [0, 1, 0]), Figure.frame(n, p.above ? p.fwd : fore)), turn = K.mul(flat, K.axis(0, 0, 1, p.above ? .1 : 0)), spot = p.above ? K.add(at(0, 148, 0), K.rot(turn, [96, 26, 0])) : at(h[0], h[1], -24); if (p.above) spot[2] = p.table + 5;
    const brush = (tool, end, x, spread, long) => { const d = K.mul(turn, K.axis(0, 0, 1, spread)); return { tool, end, scale: .95, q: d, p: K.add(spot, K.rot(d, [x, long, p.above ? 11 : -9])) }; };
    return { q, p: p.hand, joints: o.J, flex: o.flex, plate: { q: turn, p: spot }, brushes: p.above ? [brush('round', 216, -40, -1.05, 30)] : [brush('flat', 216, -6, .5, 150), brush('round', 216, 4, .36, 168), brush('liner', 216, 14, .2, 140)] };
  }
  // s: what the hand remembers between moments. x, y: the tip. w, h: size of the view. scale: size of the tool. All in pixels, dt in seconds.
  // person: who paints, when his body is known. above: he is seen from above, at a table.
  // side: where the arm comes from: 0 below, 1 left, 2 above, 3 right. Everything is worked out as if it came from below, and then turned.
  function move(s, { x, y, w, h, dt, tool, scale, side = 0, person: B, above }) {
    [x, y, w, h] = [[x, y, w, h], [y, w - x, h, w], [w - x, h - y, w, h], [h - y, x, h, w]][side];
    const T = HOLD[tool], G = GRIP[T.how], U = size(w, h, B && !above), fresh = s.x === undefined, ease = t => fresh ? 1 : 1 - Math.exp(-dt / t), cut = T.how === 'cut'; scale = Math.min(scale, U * 1.9); if (cut) scale = U; // the loops have to fit the fingers
    const dx = fresh ? 0 : x - s.x, dy = fresh ? 0 : y - s.y, far = Math.hypot(dx, dy);
    s.vx ??= 0; s.vy ??= 0; if (far > .2 && far < 90 * U) { const k = ease(.12), q = Math.min(1, far / (1.5 * U)); s.vx += (dx / far * q - s.vx) * k; s.vy += (dy / far * q - s.vy) * k; }
    // His body comes along, and his elbow says how the arm lies. Without a body there is only an arm from below the picture.
    let arm, shoulder; const tip = [x / U, (h - y) / U + (B && !above ? LOW : 0), 0], face = v => K.rot(K.axis(0, 0, 1, -v * deg), s.wrist || [0, -120, 55]), body = s.body ||= {};
    if (B) { let to = s.arm ?? 20; for (let i = 0; i < (fresh ? 6 : 1); i++) { if (i === 0) Figure.place(body, B, { tip, wide: w / U, wrist: face(to), dt: fresh ? 9 : dt, above }); const k = Figure.pose(fresh ? { ...body, feet: {} } : { ...body, feet: { ...body.feet } }, B, { tip, wrist: face(to), dt: 0, above }), W = add(tip, face(to)), dx = k.elbow[0] - W[0], dy = k.elbow[1] - W[1], flat = Math.hypot(dx, dy); let a = -Math.atan2(dx, -dy) / deg; a += Math.round((to - a) / 360) * 360; to += (a - to) * clamp(flat / 120, 0, 1) * (fresh ? .7 : 1); } arm = clamp(to, above ? -75 : -60, above ? 60 : 150); }
    else { shoulder = [Math.min(x * .6 + w * .4 + 60 * U, w - 60 * U), Math.max(h + 270 * U, y + 640 * U)]; const sx = shoulder[0] - x, sy = shoulder[1] - y, d = Math.max(200 * U, Math.hypot(sx, sy) - 150 * U), a = ELBOW * U, b = Math.max(300 * U, d - a * .72); arm = clamp((-Math.atan2(sx, sy) - Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -.2, 1))) / deg, -62 + 20 * clamp(((h - y) / U - 330) / 270, 0, 1), -8); arm = Math.max(arm, -Math.asin(clamp((w - 10 * U - x) / (430 * U), -.12, 1)) / deg); }
    let lean = arm + T.lean - s.vx * T.swing + s.vy * T.swing * .6;
    if (cut && Math.hypot(s.vx, s.vy) > .15) { let to = Math.atan2(s.vx, -s.vy) / deg - arm; to = clamp(((to + 540) % 360) - 180, -48, 48); lean = arm + to; arm += to * .5; } // scissors point where they cut
    s.arm = fresh ? arm : s.arm + (arm - s.arm) * ease(B ? .14 : .3); s.angle = fresh ? lean : s.angle + (lean - s.angle) * ease(.16);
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
    const line = K.axis(0, 0, 1, -s.angle * deg); s.wrist = J[0].p; let person = null, bend = 0;
    if (B) { const wrist = K.rot(line, J[0].p), k = Figure.seen(Figure.pose(body, B, { tip, wrist, dt, above }), tip, side); person = { B, Q: k.Q, P: k.P, above, other: holding({ ...k, above, table: 0 }) }; }
    else { // from the elbow the upper arm goes to the shoulder. hinge: the axis it turns around, seen from the sleeve
      const out = K.rot(line, K.rot(sleeve, [0, -1, 0])), wrist = K.rot(line, J[0].p), ex = x + (wrist[0] + out[0] * ELBOW) * U, ey = y - (wrist[1] + out[1] * ELBOW) * U; bend = clamp(-Math.atan2(shoulder[0] - ex, Math.max(60 * U, shoulder[1] - ey)) / deg + Math.atan2(out[0], -out[1]) / deg, 8, 105); s.bend = fresh ? bend : s.bend + (bend - s.bend) * ease(.12); }
    const end = Shapes.long(tool, (grip + T.tail) / thick), parts = cut ? [1, -1].map(side => { const q = K.axis(0, 0, 1, side * open); return { q: K.mul(G.turn, q), p: K.rot(G.turn, add(SCREW, K.rot(q, SCREW), -1)) }; }) : [{ q: G.turn, p: [0, 0, 0] }];
    return { person, angle: s.angle + side * 90, joints: J, flex, tool, end, scale: thick, size: U, parts, shaft: half ? [G.way.map(v => v * Math.min(20, end * thick * .3)), G.way.map(v => v * end * thick), half * .9] : null, arm: { q: sleeve, p: J[0].p, bend: (s.bend || 0) * deg, fore: ELBOW, hinge: K.rot(K.inv(sleeve), [0, 0, 1]) } };
  }

  // Where the hand comes from. s: what it remembers. ahead(): where the tip will be in the next seconds.
  // With the figure, the arm is always his. A hand alone comes from the nearest side, so its arm is never long. To change sides it slides out of the picture and comes back in.
  function enter(s, { x, y, w, h, dt, figure, ahead }) {
    if (!figure !== !s.figure || s.side === undefined) { s.figure = figure; s.side = undefined; s.out = 0; s.fresh = true; } if (figure) { s.side = 0; return { side: 0, figure, out: 0, fresh: take(s) }; }
    const away = (a, b) => [h - b, a, b, w - a], now = away(x, y), next = (ahead?.() || []).map(p => away(...p)), cost = now.map((v, i) => (v + Math.max(v, ...next.map(n => n[i]))) * [1, 1.08, 1.2, 1.04][i]), best = Math.min(...now) < Math.min(w, h) * .16 ? now.indexOf(Math.min(...now)) : cost.indexOf(Math.min(...cost));
    if (s.side === undefined) s.side = best; s.stay = (s.stay || 0) + dt; // it stays on one side for a while, unless the brush works there for long
    s.miss = best !== s.side && now[s.side] > now[best] + Math.min(w, h) * .35 ? (s.miss || 0) + dt : 0; const near = now.indexOf(Math.min(...now)), lost = now[s.side] > Math.min(w, h) * .76 && near !== s.side; // out of reach: he goes to the nearest edge at once, and never climbs over the picture
    if (s.to === undefined && (lost ? s.stay > 1 : s.miss > .3 && s.stay > 3)) { s.to = lost ? near : best; s.stay = s.miss = 0; }
    if (s.to !== undefined) { s.out += dt / .24; if (s.out >= 1) { s.out = 1; s.side = s.to; s.to = undefined; s.fresh = true; } } else s.out = Math.max(0, s.out - dt / .3);
    return { side: s.side, figure, out: s.out * s.out * (3 - 2 * s.out), fresh: take(s) };
  }
  const take = s => { const f = s.fresh; s.fresh = false; return f; };

  // Draw the hand on a canvas as large as the picture, so it never leaves it.
  async function draw(canvas) {
    await load(); const v = await Render.view(canvas); let people = {};
    // now: the tip, the size of the picture (w, h), dt, the tool and its scale, figure, and ahead(). sharp: pixels of the canvas for each pixel of the picture. view: a canvas larger or smaller than the picture, { W, H } in pixels, with the corner of the picture at x, y.
    return { ready: name => Figure.load(name).then(b => { people[name] = b; }, () => {}), show(s, now, colour, sharp, view) { const { w, h } = now, W = view?.W ?? Math.round(w * sharp), H = view?.H ?? Math.round(h * sharp), x0 = view?.x ?? 0, y0 = view?.y ?? 0; if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      const from = enter(s.from ??= {}, now); if (from.fresh) for (const k of Object.keys(s)) if (k !== 'way' && k !== 'from') delete s[k];
      const name = now.person || 'gogh'; if (people[name] === undefined) { people[name] = null; Figure.load(name).then(b => people[name] = b, e => console.warn('The figure is not shown', e.message)); } const B = people[name]; if (s.B !== B) { for (const k of Object.keys(s)) if (k !== 'way' && k !== 'from') delete s[k]; s.B = B; } const pose = move(s, { ...now, side: from.side, person: B, above: !from.figure });
      const gone = from.out * ([h - now.y, now.x, now.y, w - now.x][from.side] + 520 * pose.size), [gx, gy] = [[0, gone], [-gone, 0], [0, -gone], [gone, 0]][from.side]; v.draw(pose, colour, pose.size * sharp, [x0 + (now.x + gx) * sharp, y0 + (now.y + gy) * sharp]); }, close: v.close };
  }
  // The hand on the page. Until the model is there, and in a browser without WebGL, the picture is painted without a hand. A slow device gets a less sharp hand.
  function mount(canvas) {
    let hand = null, pace = .016, slow = false; draw(canvas).then(h => hand = h, e => console.warn('The hand is not shown', e.message));
    return { ready: () => !!hand, show(s, now, colour) { pace += (now.dt - pace) * .03; slow ||= pace > .024; hand.show(s, now, colour, slow ? 1 : clamp(devicePixelRatio || 1, 1.25, 1.75)); } };
  }
  return { move, mount, draw, FLOOR: LOW / TALL };
})();
