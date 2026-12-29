// Takes a photo with the device camera. Camera.take() gives a canvas, or null if the person closes it.
const Camera = (() => {
  const $ = id => document.getElementById(id), wait = ms => new Promise(r => setTimeout(r, ms));
  let stream, shot, finish, facing = 'user', session = 0;
  const PROBLEMS = {
    NotAllowedError: 'Camera access is blocked. Allow it from the icon in the address bar, then try again.',
    NotFoundError: 'No camera was found on this device. You can upload a photo instead.',
    NotReadableError: 'Another app is using the camera. Close it, then try again.'
  };
  const off = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; $('camVideo').srcObject = null; };
  function mode(m) { // 'wait' | 'live' | 'count' | 'shot' | 'error'
    $('camVideo').hidden = m === 'shot' || m === 'error'; $('camShot').hidden = m !== 'shot'; $('camCount').hidden = m !== 'count'; $('camText').hidden = m !== 'wait' && m !== 'error';
    $('camSnap').hidden = m === 'shot' || m === 'error'; $('camSnap').disabled = m !== 'live'; $('camUse').hidden = m !== 'shot'; $('camRetake').hidden = m !== 'shot' && m !== 'error'; $('camRetake').textContent = m === 'error' ? 'Try again' : 'Retake';
    if (m !== 'live') $('camFlip').hidden = true;
  }
  async function on() {
    const my = ++session; off(); $('camText').textContent = 'Opening the camera'; mode('wait');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      if (my !== session) return s.getTracks().forEach(t => t.stop()); // closed or switched while opening
      stream = s; const v = $('camVideo'); v.srcObject = s; await v.play(); if (my !== session) return;
      v.classList.toggle('mirror', mirrored()); mode('live');
      const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); if (my === session) $('camFlip').hidden = cams.length < 2;
    } catch (e) { if (my !== session) return; off(); $('camText').textContent = PROBLEMS[e.name] || "The camera can't be opened here. You can upload a photo instead."; mode('error'); }
  }
  const mirrored = () => (stream?.getVideoTracks()[0].getSettings().facingMode || facing) === 'user';
  async function snap() {
    const my = session; mode('count'); for (const n of [3, 2, 1]) { $('camCount').textContent = n; await wait(800); if (my !== session) return; }
    const v = $('camVideo'), c = shot = $('camShot'), x = c.getContext('2d'); c.width = v.videoWidth; c.height = v.videoHeight;
    if (mirrored()) { x.translate(c.width, 0); x.scale(-1, 1); } x.drawImage(v, 0, 0); off(); mode('shot'); $('camUse').focus();
  }
  function end(result) { session++; off(); const f = finish; finish = null; if ($('camera').open) $('camera').close(); f?.(result); }
  function take() { return new Promise(r => { finish = r; $('camera').showModal(); on(); }); }
  $('camSnap').onclick = snap; $('camRetake').onclick = on; $('camFlip').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; on(); };
  $('camUse').onclick = () => { const c = document.createElement('canvas'); c.width = shot.width; c.height = shot.height; c.getContext('2d').drawImage(shot, 0, 0); end(c); };
  $('camClose').onclick = () => end(null); $('camera').addEventListener('close', () => end(null));
  return { take };
})();
