// The sound of the tool at work. Everything is made here from noise and short tones, so there are no audio files.
// The same marks play live while painting, and are rendered into the soundtrack of the video.
const Sound = (() => {
  const between = ([a, b]) => a + Math.random() * (b - a), near = (v, by) => v * (1 + (Math.random() - .5) * by);
  // gap: seconds between two marks. len: how long one lasts. from, to: the pitch it slides between. rough: broken up by the tooth of the paper.
  const RUBS = {
    wide: { gap: [.3, .55], len: [.3, .55], from: 700, to: 1300, q: .7, gain: .3 },
    fine: { gap: [.16, .34], len: [.12, .26], from: 1500, to: 2300, q: .9, gain: .2 },
    knife: { gap: [.35, .6], len: [.22, .4], from: 1900, to: 1000, q: 1.6, gain: .34, rough: true },
    pencil: { gap: [.13, .24], len: [.09, .2], from: 3000, to: 4200, q: 1, gain: .3, rough: true },
    pastel: { gap: [.2, .38], len: [.16, .32], from: 1100, to: 1700, q: .8, gain: .42, rough: true },
    rub: { gap: [.22, .36], len: [.16, .26], from: 480, to: 760, q: 1, gain: .4 }
  };
  const GAPS = { scissors: [.42, .75], tile: [.14, .3] };
  const gap = name => between(GAPS[name] || RUBS[name].gap);

  const noises = new WeakMap();
  function noise(ac, rough) { // two seconds of noise, plain or broken into grains
    if (!noises.has(ac)) {
      const n = ac.sampleRate * 2, grain = Math.round(ac.sampleRate / 140);
      noises.set(ac, [false, true].map(r => { const b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let a = 0, z = Math.random();
        for (let i = 0; i < n; i++) { if (i % grain === 0) { a = z; z = Math.random() ** 2 * 1.5; } d[i] = (Math.random() * 2 - 1) * (r ? a + (z - a) * (i % grain) / grain : 1); } return b; }));
    }
    return noises.get(ac)[+rough];
  }
  function rub(ac, out, t, { len, from, to, q, gain, rough = false }) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), shift = near(1, .3), peak = near(gain, .5);
    s.buffer = noise(ac, rough); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(from * shift, t); f.frequency.linearRampToValueAtTime(to * shift, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + len * .3); g.gain.linearRampToValueAtTime(0, t + len);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random(), len + .02);
  }
  function ping(ac, out, t, pitch, len, gain) {
    const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = pitch; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .002); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + .01);
  }
  function mark(ac, out, t, name) {
    if (name === 'scissors') { // the blades slide through the paper, then close
      const len = near(.24, .4); rub(ac, out, t, { len, from: 2400, to: 5200, q: .9, gain: .3, rough: true });
      rub(ac, out, t + len, { len: .035, from: 5200, to: 3600, q: .8, gain: .5 }); return ping(ac, out, t + len, near(3900, .1), .06, .035);
    }
    if (name === 'tile') { // a small stone set down on the board
      const p = near(2300, .5); ping(ac, out, t, p, .07, .1); ping(ac, out, t, p * 1.52, .045, .05); ping(ac, out, t, near(260, .3), .05, .16); return rub(ac, out, t, { len: .02, from: 3000, to: 1800, q: .7, gain: .3 });
    }
    const r = RUBS[name]; rub(ac, out, t, { ...r, len: between(r.len) });
  }

  let on = true, live = null, master, next = 0; try { on = localStorage.getItem('rangde-sound') !== 'off'; } catch { /* storage is blocked, so the choice lasts for this visit */ }
  function wake() { // browsers allow sound only after a click or key press
    if (!on || !self.AudioContext) return; if (!live) { live = new AudioContext(); master = live.createGain(); master.connect(live.destination); } if (live.state !== 'running') live.resume().catch(() => {});
  }
  addEventListener('click', wake, true); addEventListener('keydown', wake, true);
  function set(v) { on = v; try { localStorage.setItem('rangde-sound', v ? 'on' : 'off'); } catch { /* as above */ } if (v) wake(); if (master) master.gain.setTargetAtTime(v ? 1 : 0, live.currentTime, .02); }
  function work(name) { // called for every frame in which paint goes down
    if (!on || live?.state !== 'running' || live.currentTime < next) return; mark(live, master, live.currentTime + .01, name); next = live.currentTime + gap(name);
  }
  // cues: [seconds, name] for every mark in the film
  function render(cues, seconds, rate) { const ac = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate); for (const [t, name] of cues) mark(ac, ac.destination, t, name); return ac.startRendering(); }
  return { work, render, gap, set, get on() { return on; } };
})();
