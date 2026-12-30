// Finds 478 points on every face, for the caricature style. Runs on the device, and starts only when that style is chosen.
// The library reports usage figures to Google. Rang De sends nothing anywhere, so this worker may only talk to its own address.
const get = self.fetch.bind(self);
self.fetch = (url, options) => new URL(url.url || url, self.location.href).origin === self.location.origin ? get(url, options) : Promise.reject(new TypeError('Blocked: Rang De works offline'));

const ready = (async () => {
  const { FaceLandmarker, FilesetResolver } = await import('../vendor/mediapipe/vision_bundle.js'), at = p => new URL(p, self.location.href).href;
  const [finder, average] = await Promise.all([
    FilesetResolver.forVisionTasks(at('../vendor/mediapipe'), true).then(files => FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: at('../models/face_landmarker/face_landmarker.task'), delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 1, minFaceDetectionConfidence: .3, minFacePresenceConfidence: .3 })),
    get(at('../models/face_landmarker/average.json')).then(r => r.json())
  ]);
  return { finder, average };
})();
ready.catch(() => {}); // reported with the first request

// boxes: the faces already found, as fractions of the picture. Each is looked at up close, so small faces work too.
onmessage = async ({ data: { id, pixels, w, h, boxes } }) => {
  try {
    const { finder, average } = await ready, photo = await createImageBitmap(new ImageData(new Uint8ClampedArray(pixels), w, h)), N = 512;
    const faces = boxes.map(b => {
      const side = Math.max(b.w * w, b.h * h) * 1.9, x0 = b.x * w - side / 2, y0 = b.y * h - side / 2, c = new OffscreenCanvas(N, N), x = c.getContext('2d', { willReadFrequently: true }), s = N / side;
      x.fillStyle = '#808080'; x.fillRect(0, 0, N, N); x.imageSmoothingQuality = 'high'; x.drawImage(photo, -x0 * s, -y0 * s, w * s, h * s);
      const found = finder.detect(x.getImageData(0, 0, N, N)).faceLandmarks[0];
      return found ? found.map(p => [(x0 + p.x * side) / w, (y0 + p.y * side) / h, p.z * side / w]) : null; // depth is measured in picture widths
    });
    postMessage({ id, faces, average });
  } catch (e) { postMessage({ id, error: String(e?.message || e) }); }
};
