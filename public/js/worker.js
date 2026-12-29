// Runs one recognition model on the device. Photos are never uploaded.
// The app starts this file three times: ?seg names every object, ?depth measures how far away things are, ?face finds faces.
import { pipeline, env, AutoModel, RawImage, Tensor } from '../vendor/transformers.min.js';

const isSeg = self.location.search === '?seg', isFace = self.location.search === '?face';
const [task, name] = isSeg ? ['image-segmentation', 'detr-resnet-50-panoptic'] : ['depth-estimation', 'depth-anything-small-hf'];
env.backends.onnx.wasm.wasmPaths = new URL('../vendor/', self.location.href).href;
env.backends.onnx.wasm.numThreads = 1;
env.localModelPath = new URL('../models/', self.location.href).href;

const progress_callback = p => { if (p.status === 'progress' && /onnx$/.test(p.file)) postMessage({ type: 'progress', value: p.progress }); };
const ready = (async () => {
  env.allowLocalModels = true; env.allowRemoteModels = false;
  if (isFace) { const m = await AutoModel.from_pretrained('yunet', { progress_callback }); postMessage({ type: 'ready' }); return m; }
  const m = await pipeline(task, name, { progress_callback });
  // Smaller inputs keep the wait short; outlines are sharpened against the photo afterwards.
  const f = m.processor.feature_extractor;
  f.size = isSeg ? { shortest_edge: 480, longest_edge: 800 } : { width: 392, height: 392 };
  postMessage({ type: 'ready' });
  return m;
})();
ready.catch(e => postMessage({ type: 'failed', message: String(e) }));

// The converted model lists background classes only by number. These are the COCO panoptic names.
const STUFF = { 92: 'banner', 93: 'blanket', 95: 'bridge', 100: 'cardboard', 107: 'counter', 109: 'curtain', 112: 'door-stuff', 118: 'floor-wood', 119: 'flower', 122: 'fruit', 125: 'gravel', 128: 'house', 130: 'light', 133: 'mirror-stuff', 138: 'net', 141: 'pillow', 144: 'platform', 145: 'playingfield', 147: 'railroad', 148: 'river', 149: 'road', 151: 'roof', 154: 'sand', 155: 'sea', 156: 'shelf', 159: 'snow', 161: 'stairs', 166: 'tent', 168: 'towel', 171: 'wall-brick', 175: 'wall-stone', 176: 'wall-tile', 177: 'wall-wood', 178: 'water-other', 180: 'window-blind', 181: 'window-other', 184: 'tree-merged', 185: 'fence-merged', 186: 'ceiling-merged', 187: 'sky-other-merged', 188: 'cabinet-merged', 189: 'table-merged', 190: 'floor-other-merged', 191: 'pavement-merged', 192: 'mountain-merged', 193: 'grass-merged', 194: 'dirt-merged', 195: 'paper-merged', 196: 'food-other-merged', 197: 'building-other-merged', 198: 'rock-merged', 199: 'wall-other-merged', 200: 'rug-merged' };

// Panoptic step from the DETR paper: keep confident finds, then give each pixel to the strongest mask.
async function segment(m, picture) {
  const { logits, pred_masks } = await m.model(await m.processor([picture]));
  const [, queries, classes] = logits.dims, [, , mh, mw] = pred_masks.dims, L = logits.data, M = pred_masks.data, kept = [];
  for (let q = 0; q < queries; q++) {
    let sum = 0, best = 0; const o = q * classes, top = Math.max(...L.subarray(o, o + classes));
    for (let c = 0; c < classes; c++) sum += Math.exp(L[o + c] - top);
    for (let c = 1; c < classes; c++) if (L[o + c] > L[o + best]) best = c;
    const score = 1 / sum; if (best === classes - 1 || score < .55) continue;
    kept.push({ q, score, label: STUFF[best] || m.model.config.id2label[best] });
  }
  const W = mw * 2, H = mh * 2, value = new Float32Array(W * H).fill(-1e9), owner = new Int16Array(W * H).fill(-1);
  kept.forEach(({ q }, n) => {
    const o = q * mw * mh;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const fx = Math.max(0, Math.min(mw - 1, (x + .5) / 2 - .5)), fy = Math.max(0, Math.min(mh - 1, (y + .5) / 2 - .5)), x0 = fx | 0, y0 = fy | 0, x1 = Math.min(mw - 1, x0 + 1), y1 = Math.min(mh - 1, y0 + 1), u = fx - x0, v = fy - y0;
      const z = (M[o + y0 * mw + x0] * (1 - u) + M[o + y0 * mw + x1] * u) * (1 - v) + (M[o + y1 * mw + x0] * (1 - u) + M[o + y1 * mw + x1] * u) * v, i = y * W + x;
      if (z > value[i]) { value[i] = z; owner[i] = n; }
    }
  });
  return kept.map(({ score, label }, n) => { const mask = new Uint8Array(W * H); for (let i = 0; i < mask.length; i++) if (owner[i] === n && value[i] > -2) mask[i] = 1; return { label, score, w: W, h: H, mask }; });
}

// YuNet looks at a 640 pixel square and answers on three grids. Results are fractions of the picture's width and height.
async function faces(m, pixels, w, h) {
  const N = 640, s = N / Math.max(w, h), c = new OffscreenCanvas(N, N), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(await createImageBitmap(new ImageData(new Uint8ClampedArray(pixels), w, h)), 0, 0, w * s, h * s);
  const d = x.getImageData(0, 0, N, N).data, f = new Float32Array(3 * N * N); for (let i = 0; i < N * N; i++) for (let q = 0; q < 3; q++) f[q * N * N + i] = d[i * 4 + 2 - q]; // blue, green, red
  const o = await m({ input: new Tensor('float32', f, [1, 3, N, N]) }), all = [];
  for (const g of [8, 16, 32]) { const n = N / g, [cls, obj, box, kps] = ['cls', 'obj', 'bbox', 'kps'].map(k => o[`${k}_${g}`].data);
    for (let i = 0; i < n * n; i++) { const score = Math.sqrt(Math.min(1, Math.max(0, cls[i])) * Math.min(1, Math.max(0, obj[i]))); if (score < .68) continue;
      const X = i % n, Y = Math.floor(i / n), W = Math.exp(box[i * 4 + 2]) * g, H = Math.exp(box[i * 4 + 3]) * g, px = v => v / s / w, py = v => v / s / h;
      all.push({ score, x: px((X + box[i * 4]) * g), y: py((Y + box[i * 4 + 1]) * g), w: px(W), h: py(H), marks: [0, 1, 2, 3, 4].map(q => [px((kps[i * 10 + q * 2] + X) * g), py((kps[i * 10 + q * 2 + 1] + Y) * g)]) }); } }
  const kept = []; for (const a of all.sort((p, q) => q.score - p.score)) if (kept.every(b => Math.abs(a.x - b.x) > (a.w + b.w) * .3 || Math.abs(a.y - b.y) > (a.h + b.h) * .3)) kept.push(a);
  return kept;
}

onmessage = async ({ data: { id, pixels, w, h } }) => {
  try {
    const model = await ready; if (isFace) return postMessage({ type: 'result', id, result: await faces(model, pixels, w, h) });
    const picture = new RawImage(new Uint8ClampedArray(pixels), w, h, 4).rgb();
    let result;
    if (isSeg) result = await segment(model, picture);
    else { const d = (await model(picture)).depth; result = { w: d.width, h: d.height, data: d.data }; }
    postMessage({ type: 'result', id, result });
  } catch (e) {
    postMessage({ type: 'error', id, message: String(e) });
  }
};
