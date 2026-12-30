// The ending: the finished painting goes into a frame on the easel, with a title card and a slider to the original.
const Finale = (() => {
  const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let hint = 0;
  // The gallery's easel, drawn again. Its gradients need names of their own.
  $('finArt').insertAdjacentHTML('afterbegin', document.querySelector('.easel').outerHTML.replace(/\bwood(B?)\b/g, 'oak$1'));

  const cut = v => { v = Vision.clamp(v, 0, 100); $('compare').style.setProperty('--cut', v + '%'); $('cut').value = v; };
  const follow = e => { const r = $('compare').getBoundingClientRect(); cut((e.clientX - r.left) / r.width * 100); };
  const quiet = () => cancelAnimationFrame(hint);
  $('compare').onpointerdown = e => { if (e.button) return; quiet(); $('compare').setPointerCapture(e.pointerId); follow(e); };
  $('compare').onpointermove = e => { if ($('compare').hasPointerCapture(e.pointerId)) follow(e); };
  $('cut').oninput = e => { quiet(); cut(+e.target.value); };
  function show({ canvas, photo, title, style, steps }) {
    const from = $('window').getBoundingClientRect(), after = $('finAfter'); after.width = canvas.width; after.height = canvas.height; after.getContext('2d').drawImage(canvas, 0, 0);
    $('finBefore').src = photo; $('hung').style.setProperty('--ar', canvas.width / canvas.height); $('finTitle').value = title; $('finStyle').textContent = `Style: ${style}`;
    $('finMade').textContent = `${steps} steps, ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`;
    quiet(); cut(0); document.body.dataset.state = 'done'; $('finale').focus({ preventScroll: true }); if (calm) return;
    // Carry the picture over from the workshop, then sweep the slider once to show that it moves.
    const h = $('hung').getBoundingClientRect(), c = $('compare').getBoundingClientRect(), s = from.width / c.width;
    if (from.width) $('hung').animate([{ transform: `translate(${from.left - h.left - (c.left - h.left) * s}px,${from.top - h.top - (c.top - h.top) * s}px) scale(${s})` }, { transform: 'none' }], { duration: 1000, easing: 'cubic-bezier(.5, 0, .2, 1)' });
    const t0 = performance.now() + 1500, sweep = t => { const p = (t - t0) / 2600; if (p >= 1) return cut(0); if (p > 0) cut(55 * Math.sin(Math.PI * p) ** 2); hint = requestAnimationFrame(sweep); }; hint = requestAnimationFrame(sweep);
  }
  return { show };
})();
