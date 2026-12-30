// Makes an MP4 of the painting being painted, hand and brush included. Frames are drawn and encoded one by one in the browser,
// so the film is exactly as large as the canvas and has exactly the length that was asked for, however fast or slow the device is.
const Film = (() => {
  const FPS = 30;
  const rest = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); }); // not slowed down in a background tab

  async function codec(width, height, seconds) {
    if (!('VideoEncoder' in self)) return null;
    for (const [c, name] of [['avc1.640033', 'avc'], ['avc1.4d0033', 'avc'], ['avc1.42e033', 'avc'], ['avc1.640028', 'avc'], ['avc1.4d0028', 'avc'], ['avc1.42e028', 'avc'], ['vp09.00.51.08', 'vp9']]) {
      const config = { codec: c, width, height, bitrate: seconds > 30 ? 7e6 : 11e6, framerate: FPS }; try { if ((await VideoEncoder.isConfigSupported(config)).supported) return { config, name }; } catch { /* try the next one */ }
    }
    return null;
  }
  const RATE = 48000;
  async function voice() { // AAC plays everywhere. Opus is for browsers that cannot make AAC.
    if (!('AudioEncoder' in self)) return null;
    for (const [codec, name] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) { const config = { codec, sampleRate: RATE, numberOfChannels: 1, bitrate: 96000 }; try { if ((await AudioEncoder.isConfigSupported(config)).supported) return { config, name }; } catch { /* try the next one */ } }
    return null;
  }
  async function soundtrack(config, cues, seconds, add) {
    const wave = (await Sound.render(cues, seconds, RATE)).getChannelData(0), size = 4800; let failed = null; const enc = new AudioEncoder({ output: add, error: e => failed = e }); enc.configure(config);
    try { for (let i = 0; i < wave.length; i += size) { const data = wave.slice(i, i + size), d = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: data.length, numberOfChannels: 1, timestamp: Math.round(i / RATE * 1e6), data }); enc.encode(d); d.close(); } await enc.flush(); if (failed) throw failed; }
    finally { if (enc.state !== 'closed') enc.close(); }
  }
  // source: the canvas being painted. over: the stroke being made, on top of it. play(frame): paints everything and calls frame({ point, width, style, kind, step, ahead, colour, sound }) as often as `frames` says.
  async function make({ source, over, seconds, sound, still, play, progress, stopped }) {
    const W = source.width, H = source.height;
    const found = await codec(W, H, seconds); if (!found) throw Object.assign(new Error('No video encoder'), { name: 'NoEncoder' });
    const speech = sound ? await voice() : null, { Muxer, ArrayBufferTarget } = Mp4Muxer, target = new ArrayBufferTarget(), muxer = new Muxer({ target, video: { codec: found.name, width: W, height: H, frameRate: FPS }, ...(speech && { audio: { codec: speech.name, numberOfChannels: 1, sampleRate: RATE } }), fastStart: 'in-memory' });
    const chunks = [], cues = []; let failed = null, quiet = 0; const enc = new VideoEncoder({ output: (c, m) => chunks.push([c.timestamp, () => muxer.addVideoChunk(c, m)]), error: e => failed = e }); enc.configure(found.config);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
    const total = seconds * FPS, hold = Math.round(FPS * 2), size = Math.max(W, H) / 860, layer = document.createElement('canvas'), hand = await Hand.draw(layer).catch(() => null), memory = {}, eye = {}; let n = 0, held = {};
    x.imageSmoothingQuality = 'high';
    async function frame(now) {
      if (stopped()) throw Object.assign(new Error('Stopped'), { name: 'AbortError' }); if (failed) throw failed;
      const at = { x: (now?.point[0] ?? 0) / size, y: (now?.point[1] ?? 0) / size, w: W / size, h: H / size, dt: 1 / FPS }, shot = hand && Shots.film(eye, { ...at, step: now?.step, ahead: () => now.ahead().map(p => [p[0] / size, p[1] / size]), every: Vision.clamp(seconds / 7, 2.6, 4.5), out: !now, still }); // at the end the camera shows the whole picture
      if (shot) { const [a, b, c, d, e, f] = shot.m; x.setTransform(a, b, c, d, e * size, f * size); } x.drawImage(source, 0, 0); x.drawImage(over, 0, 0); x.setTransform(1, 0, 0, 1, 0, 0);
      if (now && hand) { // the tip is exactly where the newest stroke ends
        const fit = Tools.fit(now.style, now.kind, now.width / size, held.name); if (fit.name === held.name) fit.scale = held.scale + (fit.scale - held.scale) * .5; held = fit; hand.show(memory, { ...at, tool: fit.name, scale: fit.scale }, shot, now.colour, size);
        x.save(); x.shadowColor = 'rgba(20,24,40,.36)'; x.shadowBlur = 16 * size; x.shadowOffsetX = 9 * size; x.shadowOffsetY = 14 * size; x.drawImage(layer, 0, 0, W, H); x.restore();
      }
      if (now?.sound && n / FPS >= quiet) { cues.push([n / FPS, now.sound]); quiet = n / FPS + Sound.gap(now.sound); }
      const f = new VideoFrame(cv, { timestamp: Math.round(n * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); enc.encode(f, { keyFrame: n % (FPS * 2) === 0 }); f.close(); n++;
      if (n % 6 === 0) { progress(n / total); await rest(); } while (enc.encodeQueueSize > 12 && !failed) await rest();
    }
    try { await play(frame, total - hold); while (n < total) await frame(null); await enc.flush(); if (failed) throw failed;
      if (speech) await soundtrack(speech.config, cues, seconds, (c, m) => chunks.push([c.timestamp, () => muxer.addAudioChunk(c, m)])); if (stopped()) throw Object.assign(new Error('Stopped'), { name: 'AbortError' });
      chunks.sort((a, b) => a[0] - b[0]).forEach(c => c[1]()); muxer.finalize(); return new Blob([target.buffer], { type: 'video/mp4' }); }
    finally { hand?.close(); if (enc.state !== 'closed') enc.close(); }
  }
  return { make };
})();
