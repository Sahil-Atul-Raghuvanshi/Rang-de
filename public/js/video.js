// Makes an MP4 of the painting being painted, brush included. Frames are drawn and encoded one by one in the browser,
// so the film is exactly as large as the canvas and has exactly the length that was asked for, however fast or slow the device is.
const Film = (() => {
  const FPS = 30, TIP = [20, 2], BOX = [64, 176], PAD = 12; // drawing size of a tool, with room for its outline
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
  // A tool drawn once with black paint and once with white. Any paint colour lies between the two.
  async function tool(markup, scale) {
    const w = Math.round(BOX[0] * scale), h = Math.round(BOX[1] * scale), shots = [];
    for (const c of ['#000', '#fff']) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${-PAD} ${-PAD / 2} ${BOX[0]} ${BOX[1]}">${markup.replaceAll('var(--c,#888)', c)}</svg>`, im = new Image(); im.src = 'data:image/svg+xml,' + encodeURIComponent(svg); await im.decode();
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h); shots.push(x.getImageData(0, 0, w, h));
    }
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d'), out = x.createImageData(w, h), [a, b] = shots.map(s => s.data);
    return rgb => { for (let i = 0; i < a.length; i += 4) { for (let c = 0; c < 3; c++) out.data[i + c] = a[i + c] + (b[i + c] - a[i + c]) * rgb[c] / 255; out.data[i + 3] = a[i + 3]; } x.putImageData(out, 0, 0); return cv; };
  }

  // source: the canvas being painted. over: the stroke being made, on top of it. play(frame): paints everything and calls frame({ point, width, style, kind, colour, sound }) as often as `frames` says.
  async function make({ source, over, seconds, sound, play, progress, stopped }) {
    const W = source.width, H = source.height;
    const found = await codec(W, H, seconds); if (!found) throw Object.assign(new Error('No video encoder'), { name: 'NoEncoder' });
    const speech = sound ? await voice() : null, { Muxer, ArrayBufferTarget } = Mp4Muxer, target = new ArrayBufferTarget(), muxer = new Muxer({ target, video: { codec: found.name, width: W, height: H, frameRate: FPS }, ...(speech && { audio: { codec: speech.name, numberOfChannels: 1, sampleRate: RATE } }), fastStart: 'in-memory' });
    const chunks = [], cues = []; let failed = null, quiet = 0; const enc = new VideoEncoder({ output: (c, m) => chunks.push([c.timestamp, () => muxer.addVideoChunk(c, m)]), error: e => failed = e }); enc.configure(found.config);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
    const total = seconds * FPS, hold = Math.round(FPS * 2), size = Math.max(W, H) / 860, tools = new Map(), CRISP = 1.6; let n = 0, held = {};
    x.imageSmoothingQuality = 'high';
    async function frame(now) {
      if (stopped()) throw Object.assign(new Error('Stopped'), { name: 'AbortError' }); if (failed) throw failed;
      x.drawImage(source, 0, 0); x.drawImage(over, 0, 0);
      if (now) { // the tip is exactly where the newest stroke ends
        const fit = Tools.fit(now.style, now.kind, now.width / size, held.name); if (fit.name === held.name) fit.scale = held.scale + (fit.scale - held.scale) * .5; held = fit;
        if (!tools.has(fit.name)) tools.set(fit.name, await tool(Tools.art(fit.name), size * CRISP)); const im = tools.get(fit.name)(now.colour), z = fit.scale / CRISP;
        x.save(); x.translate(...now.point); x.rotate(-34 * Math.PI / 180); x.scale(z, z); x.shadowColor = 'rgba(20,24,40,.35)'; x.shadowBlur = 12; x.shadowOffsetX = 10; x.shadowOffsetY = 14; x.drawImage(im, -(TIP[0] + PAD) * size * CRISP, -(TIP[1] + PAD / 2) * size * CRISP); x.restore();
      }
      if (now?.sound && n / FPS >= quiet) { cues.push([n / FPS, now.sound]); quiet = n / FPS + Sound.gap(now.sound); }
      const f = new VideoFrame(cv, { timestamp: Math.round(n * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); enc.encode(f, { keyFrame: n % (FPS * 2) === 0 }); f.close(); n++;
      if (n % 6 === 0) { progress(n / total); await rest(); } while (enc.encodeQueueSize > 12 && !failed) await rest();
    }
    try { await play(frame, total - hold); while (n < total) await frame(null); await enc.flush(); if (failed) throw failed;
      if (speech) await soundtrack(speech.config, cues, seconds, (c, m) => chunks.push([c.timestamp, () => muxer.addAudioChunk(c, m)])); if (stopped()) throw Object.assign(new Error('Stopped'), { name: 'AbortError' });
      chunks.sort((a, b) => a[0] - b[0]).forEach(c => c[1]()); muxer.finalize(); return new Blob([target.buffer], { type: 'video/mp4' }); }
    finally { if (enc.state !== 'closed') enc.close(); }
  }
  return { make };
})();
