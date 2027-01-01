// Makes an MP4 of the painting being painted, in the exact shape of a YouTube video (1920 x 1080) or an Instagram Reel (1080 x 1920).
// Frames are drawn and encoded one by one in the browser, so the film has exactly the length that was asked for, however fast or slow the device is.
const Film = (() => {
  const FPS = 30, SHAPE = { youtube: [1920, 1080], reel: [1080, 1920] }, RATE = 48000, LAST = 2.5; // LAST: seconds of the finished painting at the end
  const rest = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); }); // not slowed down in a background tab
  const rate = seconds => seconds > 900 ? 4e6 : seconds > 180 ? 6e6 : 9e6, size = (seconds, sound) => seconds * (rate(seconds) * .8 + (sound ? 96000 : 0)) / 8;

  async function codec(width, height, seconds) {
    if (!('VideoEncoder' in self)) return null;
    for (const [c, name] of [['avc1.640033', 'avc'], ['avc1.4d0033', 'avc'], ['avc1.42e033', 'avc'], ['avc1.640028', 'avc'], ['avc1.4d0028', 'avc'], ['avc1.42e028', 'avc'], ['vp09.00.51.08', 'vp9']]) {
      const config = { codec: c, width, height, bitrate: rate(seconds), framerate: FPS }; try { if ((await VideoEncoder.isConfigSupported(config)).supported) return { config, name }; } catch { /* try the next one */ }
    }
    return null;
  }
  async function voice() { // AAC plays everywhere. Opus is for browsers that cannot make AAC.
    if (!('AudioEncoder' in self)) return null;
    for (const [codec, name] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) { const config = { codec, sampleRate: RATE, numberOfChannels: 1, bitrate: 96000 }; try { if ((await AudioEncoder.isConfigSupported(config)).supported) return { config, name }; } catch { /* try the next one */ } }
    return null;
  }
  // The sound is made in pieces of 20 seconds, so an hour of it never has to be in memory. A mark at the end of a piece may ring on into the next one.
  function track(config, add) {
    const PIECE = 20, TAIL = 2, size = 4800; let failed = null, done = 0, cues = [], tail = new Float32Array(0); const enc = new AudioEncoder({ output: add, error: e => failed = e }); enc.configure(config);
    async function piece(length) { const now = cues.filter(c => c[0] < done + length), wave = (await Sound.render(now.map(([t, n]) => [t - done, n]), length + TAIL, RATE)).getChannelData(0), count = Math.round(length * RATE); cues = cues.filter(c => c[0] >= done + length); for (let i = 0; i < tail.length && i < wave.length; i++) wave[i] += tail[i]; tail = wave.slice(count);
      for (let i = 0; i < count; i += size) { const data = wave.slice(i, Math.min(count, i + size)), d = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: data.length, numberOfChannels: 1, timestamp: Math.round((done + i / RATE) * 1e6), data }); enc.encode(d); d.close(); } done += length; if (failed) throw failed; }
    return { cue: (t, name) => cues.push([t, name]), upTo: async t => { while (t - done >= PIECE) await piece(PIECE); }, finish: async t => { while (t - done > PIECE) await piece(PIECE); if (t > done) await piece(t - done); await enc.flush(); if (failed) throw failed; }, close: () => { if (enc.state !== 'closed') enc.close(); } };
  }
  // A long film is written to the browser's own storage while it is made. A short one stays in memory.
  const SHELF = 'rang-de-film.mp4';
  async function shelf(seconds) {
    if (seconds <= 180) return null; try { const dir = await navigator.storage.getDirectory(); await dir.removeEntry(SHELF).catch(() => {}); const file = await dir.getFileHandle(SHELF, { create: true }), stream = await file.createWritable(), { quota = 0, usage = 0 } = await navigator.storage.estimate(); if (quota - usage < size(seconds, true) * 1.3) { await stream.abort(); throw Object.assign(new Error('Not enough space'), { name: 'NoSpace' }); } return { file, stream, clear: () => dir.removeEntry(SHELF).catch(() => {}) }; }
    catch (e) { if (e.name === 'NoSpace' || e.name === 'QuotaExceededError') throw Object.assign(e, { name: 'NoSpace' }); return null; }
  }
  navigator.storage?.getDirectory?.().then(d => d.removeEntry(SHELF)).catch(() => {}); // the film of an earlier visit

  // What is around the painting: a studio wall and floor, or the table on which it lies.
  function room(W, H, box, table) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), { px, py, pw, ph } = box, rnd = Painter.rng(7);
    if (table) { const gap = Math.min(W, H) * .07, tx = px > gap * 1.8 ? px - gap : -gap, ty = py > gap * 1.8 ? py - gap : -gap, tw = W - tx * 2, th = H - ty * 2; // the table ends a little beside the picture, and he stands on the floor there
      x.fillStyle = '#cfc8bd'; x.fillRect(0, 0, W, H); for (let n = 0; n < 9000; n++) { x.fillStyle = `rgba(${rnd() > .5 ? '90,80,70' : '255,250,240'},.1)`; x.fillRect(rnd() * W, rnd() * H, 2, 2); } x.save(); x.shadowColor = 'rgba(30,20,12,.6)'; x.shadowBlur = gap * .9; x.fillStyle = '#6b4729'; x.fillRect(tx, ty, tw, th); x.restore(); x.save(); x.beginPath(); x.rect(tx, ty, tw, th); x.clip();
      const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#8d6442'); g.addColorStop(1, '#6b4729'); x.fillStyle = g; x.fillRect(0, 0, W, H); for (let y = 0; y < H; y += 2) { x.fillStyle = `rgba(${rnd() > .5 ? '40,20,8' : '214,160,110'},${.02 + rnd() * .06})`; x.fillRect(0, y + Math.sin(y * .05) * 2, W, 1 + rnd() * 2); } for (let y = 180; y < H; y += 260) { x.fillStyle = 'rgba(30,14,5,.5)'; x.fillRect(0, y, W, 3); } x.restore(); }
    else { const floor = Math.min(H, py + ph * (1 + Hand.FLOOR)), g = x.createRadialGradient(W * .32, H * .2, 0, W * .32, H * .2, Math.max(W, H)); g.addColorStop(0, '#e9e3d8'); g.addColorStop(.6, '#cfc7b9'); g.addColorStop(1, '#a89f90'); x.fillStyle = g; x.fillRect(0, 0, W, H); const f = x.createLinearGradient(0, floor, 0, H); f.addColorStop(0, '#6f5038'); f.addColorStop(1, '#936c4b'); x.fillStyle = f; x.fillRect(0, floor, W, H); x.fillStyle = 'rgba(30,18,10,.28)'; x.fillRect(0, floor, W, 3); let y = floor + 12; for (let d = 14; y < H; y += d, d *= 1.5) { x.fillStyle = 'rgba(40,22,10,.3)'; x.fillRect(0, y, W, 2); } }
    x.save(); x.shadowColor = 'rgba(25,16,10,.55)'; x.shadowBlur = Math.max(W, H) * .018; x.shadowOffsetX = W * .004; x.shadowOffsetY = H * .006; const e = Math.max(4, Math.min(pw, ph) * .008); x.fillStyle = '#f7f3ea'; x.fillRect(px - e, py - e, pw + 2 * e, ph + 2 * e); x.restore(); return c;
  }

  // source: the canvas being painted. over: the stroke being made, on top of it. shape: youtube or reel. who: figure, hand or none. person: whose body it is.
  // play(frame, frames): paints everything and calls frame({ point, width, style, kind, colour, sound, ahead, crop, dirty }) for every moment. crop: show only this part of the painting, [x, y, w, h].
  async function make({ source, over, shape, seconds, sound, who, person, play, progress, stopped }) {
    const [W, H] = SHAPE[shape], pw0 = source.width, ph0 = source.height, found = await codec(W, H, seconds); if (!found) throw Object.assign(new Error('No video encoder'), { name: 'NoEncoder' });
    const speech = sound ? await voice() : null, disk = await shelf(seconds), { Muxer, ArrayBufferTarget, FileSystemWritableFileStreamTarget: FileTarget } = Mp4Muxer, target = disk ? new FileTarget(disk.stream) : new ArrayBufferTarget(), muxer = new Muxer({ target, video: { codec: found.name, width: W, height: H, frameRate: FPS }, ...(speech && { audio: { codec: speech.name, numberOfChannels: 1, sampleRate: RATE } }), fastStart: disk ? false : 'in-memory' });
    let failed = null, quiet = 0; const enc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => failed = e }); enc.configure(found.config); const tune = speech && track(speech.config, (c, m) => muxer.addAudioChunk(c, m));
    const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, cv = canvas(W, H), x = cv.getContext('2d'), copy = canvas(pw0, ph0), y = copy.getContext('2d'), from = source.getContext('2d'); shade = canvas(W / 10, H / 10), z = shade.getContext('2d'); z.imageSmoothingQuality = 'high';
    const total = Math.round(seconds * FPS), hold = Math.min(Math.round(FPS * LAST), total >> 2), unit = 860 / Math.max(pw0, ph0), layer = document.createElement('canvas'), table = who === 'hand', hand = who === 'none' ? null : await Hand.draw(layer).catch(() => null); await hand?.ready(person); let memory = {}, n = 0, held = {}, was = '';
    // The whole painting in the frame. A figure needs a floor to stand on.
    const k = Math.min(W * (table ? .965 : .9) / pw0, H * (table ? .94 : shape === 'reel' ? .8 : .86) / ph0), whole = { px: (W - pw0 * k) / 2, pw: pw0 * k, ph: ph0 * k, k }; whole.py = table ? (H - whole.ph) / 2 : (H - whole.ph) * (shape === 'reel' ? .42 : .5); const scene = room(W, H, whole, table);
    async function frame(now) {
      if (stopped()) throw Object.assign(new Error('Stopped'), { name: 'AbortError' }); if (failed) throw failed;
      const d = now?.dirty; if (!d || n % 45 === 0) y.drawImage(source, 0, 0); else if (d.length) { const a = Math.max(0, Math.floor(d[0])), b = Math.max(0, Math.floor(d[1])), w = Math.min(pw0, Math.ceil(d[2])) - a, h = Math.min(ph0, Math.ceil(d[3])) - b; if (w > 0 && h > 0) y.putImageData(from.getImageData(a, b, w, h), a, b); } // only what changed is copied
      let view = whole; if (now?.crop) { const [cx, cy, cw] = now.crop, q = W / cw; view = { px: -cx * q, py: -cy * q, pw: pw0 * q, ph: ph0 * q, k: q }; } else x.drawImage(scene, 0, 0); x.drawImage(copy, view.px, view.py, view.pw, view.ph); if (now) x.drawImage(over, view.px, view.py, view.pw, view.ph);
      if (now && hand) { // the tip is exactly where the newest stroke ends
        const cut = now.crop ? now.crop.join() : ''; if (cut !== was) { was = cut; memory = {}; held = {}; } // a new shot: nothing has to move there first
        const fit = Tools.fit(now.style, now.kind, now.width * unit, held.name); if (fit.name === held.name) fit.scale = held.scale + (fit.scale - held.scale) * .5; held = fit; const s = view.k / unit;
        hand.show(memory, { x: now.point[0] * unit, y: now.point[1] * unit, w: pw0 * unit, h: ph0 * unit, dt: 1 / FPS, tool: fit.name, scale: fit.scale, figure: who === 'figure', person, ahead: () => now.ahead().map(p => [p[0] * unit, p[1] * unit]) }, now.colour, s, { W, H, x: view.px, y: view.py });
        const q = Math.min(W, H) / 1080 * (now.crop ? 1.5 : 1); z.globalCompositeOperation = 'copy'; z.drawImage(layer, 0, 0, shade.width, shade.height); z.globalCompositeOperation = 'source-in'; z.fillStyle = '#14121e'; z.fillRect(0, 0, W, H); // his shadow, soft because it is drawn small and enlarged
        x.globalAlpha = .2; x.drawImage(shade, 9 * q, 12 * q, W, H); x.drawImage(shade, 15 * q, 20 * q, W, H); x.globalAlpha = 1; x.drawImage(layer, 0, 0);
      }
      if (now?.sound && tune && n / FPS >= quiet) { tune.cue(n / FPS, now.sound); quiet = n / FPS + Sound.gap(now.sound); }
      const f = new VideoFrame(cv, { timestamp: Math.round(n * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); enc.encode(f, { keyFrame: n % (FPS * 2) === 0 }); f.close(); n++;
      if (n % 6 === 0) { progress(n / total); await rest(); if (tune && n % 300 === 0) await tune.upTo(n / FPS - 1); } while (enc.encodeQueueSize > 12 && !failed) await rest();
    }
    let good = false;
    try { await play(frame, total - hold); while (n < total) await frame(null); await enc.flush(); if (failed) throw failed; if (tune) await tune.finish(seconds); if (stopped()) throw Object.assign(new Error('Stopped'), { name: 'AbortError' });
      muxer.finalize(); good = true; if (!disk) return new Blob([target.buffer], { type: 'video/mp4' }); await disk.stream.close(); return disk.file.getFile(); }
    finally { hand?.close(); tune?.close(); if (enc.state !== 'closed') enc.close(); if (disk && !good) { await disk.stream.abort().catch(() => {}); disk.clear(); } }
  }
  return { make, size, FPS, SHAPE };
})();
