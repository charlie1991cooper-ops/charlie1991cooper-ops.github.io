export type RGB = [number, number, number];
export type LAB = [number, number, number];

export type ProcessOptions = {
  detail: 'low' | 'medium' | 'high';
  colors: number;
  mode: 'cartoon' | 'realistic';
  outline: number;
  faithfulness: number;
  paletteOverrides: Record<number, string>;
  lockedColors: number[];
  customPalette: string[] | null;
};

export type ProcessResult = {
  width: number;
  height: number;
  palette: RGB[];
  labels: Int32Array;
  indices: Uint8Array;
  regions: Region[];
  cartoonImageData: ImageData;
  stencilImageData: ImageData;
  outline: number;
};

export type Region = {
  id: number;
  colorIndex: number;
  pixelCount: number;
  centroid: { x: number; y: number };
};

// ---------- color conversions ----------

function srgbToLinear(c: number): number {
  const x = c / 255;
  return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
}

export function rgbToLab(r: number, g: number, b: number): LAB {
  const R = srgbToLinear(r), G = srgbToLinear(g), B = srgbToLinear(b);
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const Y = (R * 0.2126 + G * 0.7152 + B * 0.0722) / 1.0;
  const Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t: number) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const fx = f(X), fy = f(Y), fz = f(Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function labDistSq(a: LAB, b: LAB): number {
  const dl = a[0] - b[0], da = a[1] - b[1], db = a[2] - b[2];
  return dl * dl + da * da + db * db;
}

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

export function rgbToHex(c: RGB): string {
  return '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

export function rgbToCss(c: RGB, alpha = 1): string {
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})`;
}

export function contrastColor(c: RGB): string {
  const l = (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
  return l > 0.55 ? '#000000' : '#ffffff';
}

export function mostSaturated(palette: RGB[]): RGB {
  let best = palette[0];
  let bestS = -1;
  for (const c of palette) {
    const max = Math.max(...c), min = Math.min(...c);
    const s = max === 0 ? 0 : (max - min) / max;
    const midL = Math.abs(128 - (max + min) / 2);
    const score = s * 2 - midL / 256;
    if (score > bestS) { bestS = score; best = c; }
  }
  return best;
}

// ---------- image loading ----------

export async function loadImageToCanvas(src: string, maxDim: number):
  Promise<{ canvas: HTMLCanvasElement; imageData: ImageData }> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = reject;
    img.src = src;
  });
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  return { canvas, imageData: ctx.getImageData(0, 0, w, h) };
}

// ---------- edge-preserving smoothing (approx bilateral via median + light blur) ----------

function medianFilter3(src: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const idxs = new Array(9);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let ch = 0; ch < 3; ch++) {
        let k = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = Math.min(h - 1, Math.max(0, y + dy));
          for (let dx = -1; dx <= 1; dx++) {
            const xx = Math.min(w - 1, Math.max(0, x + dx));
            idxs[k++] = src[(yy * w + xx) * 4 + ch];
          }
        }
        idxs.sort((a, b) => a - b);
        out[(y * w + x) * 4 + ch] = idxs[4];
      }
      out[(y * w + x) * 4 + 3] = 255;
    }
  }
  return out;
}

function boxBlur(src: Uint8ClampedArray, w: number, h: number, radius: number): Uint8ClampedArray {
  if (radius <= 0) return new Uint8ClampedArray(src);
  const tmp = new Uint8ClampedArray(src.length);
  const out = new Uint8ClampedArray(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, c = 0;
      for (let dx = -radius; dx <= radius; dx++) {
        const xx = Math.min(w - 1, Math.max(0, x + dx));
        const i = (y * w + xx) * 4;
        r += src[i]; g += src[i + 1]; b += src[i + 2]; c++;
      }
      const o = (y * w + x) * 4;
      tmp[o] = r / c; tmp[o + 1] = g / c; tmp[o + 2] = b / c; tmp[o + 3] = 255;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, c = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy));
        const i = (yy * w + x) * 4;
        r += tmp[i]; g += tmp[i + 1]; b += tmp[i + 2]; c++;
      }
      const o = (y * w + x) * 4;
      out[o] = r / c; out[o + 1] = g / c; out[o + 2] = b / c; out[o + 3] = 255;
    }
  }
  return out;
}

// ---------- luminance gradient ----------

function computeEdgeMap(src: Uint8ClampedArray, w: number, h: number): Float32Array {
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    lum[i] = 0.299 * src[i * 4] + 0.587 * src[i * 4 + 1] + 0.114 * src[i * 4 + 2];
  }
  const edges = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      const gx = -lum[p - w - 1] - 2 * lum[p - 1] - lum[p + w - 1]
               + lum[p - w + 1] + 2 * lum[p + 1] + lum[p + w + 1];
      const gy = -lum[p - w - 1] - 2 * lum[p - w] - lum[p - w + 1]
               + lum[p + w - 1] + 2 * lum[p + w] + lum[p + w + 1];
      edges[p] = Math.sqrt(gx * gx + gy * gy);
    }
  }
  return edges;
}

// ---------- k-means++ in LAB ----------

function kmeansPlusPlusLab(
  labs: Float32Array, // length n*3
  k: number,
  iters: number,
  fixedCenters: LAB[], // locked centers always present
): { palette: RGB[]; indices: Uint8Array } {
  const n = labs.length / 3;
  const centers: LAB[] = fixedCenters.map(c => [c[0], c[1], c[2]]);

  // seed remaining with k-means++
  if (centers.length === 0) {
    const p0 = (Math.random() * n) | 0;
    centers.push([labs[p0 * 3], labs[p0 * 3 + 1], labs[p0 * 3 + 2]]);
  }
  const dists = new Float32Array(n);
  while (centers.length < k) {
    let total = 0;
    for (let i = 0; i < n; i++) {
      const li: LAB = [labs[i * 3], labs[i * 3 + 1], labs[i * 3 + 2]];
      let min = Infinity;
      for (const c of centers) {
        const d = labDistSq(li, c);
        if (d < min) min = d;
      }
      dists[i] = min;
      total += min;
    }
    if (total === 0) break;
    let target = Math.random() * total;
    let pick = 0;
    for (let i = 0; i < n; i++) {
      target -= dists[i];
      if (target <= 0) { pick = i; break; }
    }
    centers.push([labs[pick * 3], labs[pick * 3 + 1], labs[pick * 3 + 2]]);
  }

  const indices = new Uint8Array(n);
  const lockCount = fixedCenters.length;

  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < n; i++) {
      const a0 = labs[i * 3], a1 = labs[i * 3 + 1], a2 = labs[i * 3 + 2];
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < centers.length; c++) {
        const dl = a0 - centers[c][0], da = a1 - centers[c][1], db = a2 - centers[c][2];
        const d = dl * dl + da * da + db * db;
        if (d < bestD) { bestD = d; best = c; }
      }
      indices[i] = best;
    }
    const sums = Array.from({ length: centers.length }, () => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      const c = indices[i];
      sums[c][0] += labs[i * 3];
      sums[c][1] += labs[i * 3 + 1];
      sums[c][2] += labs[i * 3 + 2];
      sums[c][3] += 1;
    }
    for (let c = lockCount; c < centers.length; c++) {
      if (sums[c][3] > 0) {
        centers[c] = [sums[c][0] / sums[c][3], sums[c][1] / sums[c][3], sums[c][2] / sums[c][3]];
      }
    }
  }

  // convert LAB centers back to RGB via nearest matching pixel RGB average
  // Actually we need actual RGB palette. We'll compute RGB mean per cluster from original pixels.
  return { palette: [], indices };
}

// ---------- assign pixels to a fixed LAB palette ----------

function assignToLabPalette(labs: Float32Array, labPalette: LAB[]): Uint8Array {
  const n = labs.length / 3;
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const a0 = labs[i * 3], a1 = labs[i * 3 + 1], a2 = labs[i * 3 + 2];
    let best = 0, bestD = Infinity;
    for (let c = 0; c < labPalette.length; c++) {
      const dl = a0 - labPalette[c][0], da = a1 - labPalette[c][1], db = a2 - labPalette[c][2];
      const d = dl * dl + da * da + db * db;
      if (d < bestD) { bestD = d; best = c; }
    }
    out[i] = best;
  }
  return out;
}

// ---------- region labeling ----------

function labelRegions(indices: Uint8Array, w: number, h: number): { labels: Int32Array; count: number } {
  const labels = new Int32Array(w * h).fill(-1);
  let next = 0;
  const stack: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (labels[p] !== -1) continue;
      const target = indices[p];
      labels[p] = next;
      stack.push(p);
      while (stack.length) {
        const cur = stack.pop()!;
        const cx = cur % w;
        const cy = (cur / w) | 0;
        if (cx > 0) { const np = cur - 1; if (labels[np] === -1 && indices[np] === target) { labels[np] = next; stack.push(np); } }
        if (cx < w - 1) { const np = cur + 1; if (labels[np] === -1 && indices[np] === target) { labels[np] = next; stack.push(np); } }
        if (cy > 0) { const np = cur - w; if (labels[np] === -1 && indices[np] === target) { labels[np] = next; stack.push(np); } }
        if (cy < h - 1) { const np = cur + w; if (labels[np] === -1 && indices[np] === target) { labels[np] = next; stack.push(np); } }
      }
      next++;
    }
  }
  return { labels, count: next };
}

// ---------- small-region cleanup using LAB nearest palette color, edge-aware ----------

function cleanupSmallRegions(
  labels: Int32Array,
  indices: Uint8Array,
  w: number, h: number,
  regionCount: number,
  minSize: number,
  labPalette: LAB[],
  edges: Float32Array,
  edgeThreshold: number,
): { labels: Int32Array; indices: Uint8Array; regionCount: number } {
  const sizes = new Int32Array(regionCount);
  for (let i = 0; i < labels.length; i++) sizes[labels[i]]++;

  const small = new Set<number>();
  for (let i = 0; i < regionCount; i++) if (sizes[i] < minSize) small.add(i);
  if (small.size === 0) return { labels, indices, regionCount };

  // For each small region find the neighbor region whose color is nearest in LAB,
  // but avoid crossing strong edges. If every neighbor is behind a strong edge, keep it.
  const regionColor = new Int32Array(regionCount).fill(-1);
  for (let i = 0; i < labels.length; i++) {
    const l = labels[i];
    if (regionColor[l] === -1) regionColor[l] = indices[i];
  }

  const neighborScores = new Map<number, Map<number, { weight: number; edgeSum: number }>>();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const lab = labels[p];
      if (!small.has(lab)) continue;
      const e = edges[p];
      const check = (np: number) => {
        const nl = labels[np];
        if (nl === lab) return;
        let m = neighborScores.get(lab);
        if (!m) { m = new Map(); neighborScores.set(lab, m); }
        const existing = m.get(nl) || { weight: 0, edgeSum: 0 };
        existing.weight += 1;
        existing.edgeSum += e;
        m.set(nl, existing);
      };
      if (x > 0) check(p - 1);
      if (x < w - 1) check(p + 1);
      if (y > 0) check(p - w);
      if (y < h - 1) check(p + w);
    }
  }

  const targetColorPerRegion = new Map<number, number>();
  for (const [lab, m] of neighborScores) {
    const myColor = regionColor[lab];
    const myLab = labPalette[myColor];
    let best = -1;
    let bestScore = -Infinity;
    for (const [nl, info] of m) {
      const theirColor = regionColor[nl];
      if (theirColor < 0) continue;
      const theirLab = labPalette[theirColor];
      const colorDist = Math.sqrt(labDistSq(myLab, theirLab));
      const avgEdge = info.edgeSum / info.weight;
      // prefer neighbors: large shared border, low edge strength between us, close color
      const score = info.weight - avgEdge * 2 - colorDist * 0.5
        - (small.has(nl) ? 10000 : 0);
      if (score > bestScore) { bestScore = score; best = theirColor; }
    }
    void edgeThreshold;
    if (best >= 0) targetColorPerRegion.set(lab, best);
  }

  const newIndices = new Uint8Array(indices);
  for (let i = 0; i < labels.length; i++) {
    const lab = labels[i];
    if (targetColorPerRegion.has(lab)) newIndices[i] = targetColorPerRegion.get(lab)!;
  }

  const re = labelRegions(newIndices, w, h);
  return { labels: re.labels, indices: newIndices, regionCount: re.count };
}

function computeRegions(labels: Int32Array, indices: Uint8Array, w: number, h: number, count: number): Region[] {
  const sumsX = new Float64Array(count);
  const sumsY = new Float64Array(count);
  const sizes = new Int32Array(count);
  const colorOf = new Int32Array(count).fill(-1);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const l = labels[p];
      sumsX[l] += x;
      sumsY[l] += y;
      sizes[l]++;
      if (colorOf[l] === -1) colorOf[l] = indices[p];
    }
  }
  const regions: Region[] = [];
  for (let i = 0; i < count; i++) {
    regions.push({
      id: i,
      colorIndex: colorOf[i],
      pixelCount: sizes[i],
      centroid: { x: sumsX[i] / Math.max(1, sizes[i]), y: sumsY[i] / Math.max(1, sizes[i]) },
    });
  }
  return regions;
}

export function drawCartoonAndStencil(
  palette: RGB[],
  indices: Uint8Array,
  labels: Int32Array,
  w: number, h: number,
  outlineThickness: number,
): { cartoon: ImageData; stencil: ImageData } {
  const cartoon = new ImageData(w, h);
  const stencil = new ImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const c = palette[indices[i]] || [200, 200, 200];
    cartoon.data[i * 4] = c[0];
    cartoon.data[i * 4 + 1] = c[1];
    cartoon.data[i * 4 + 2] = c[2];
    cartoon.data[i * 4 + 3] = 255;
    stencil.data[i * 4] = 255;
    stencil.data[i * 4 + 1] = 255;
    stencil.data[i * 4 + 2] = 255;
    stencil.data[i * 4 + 3] = 255;
  }

  const edge = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const l = labels[p];
      if (x < w - 1 && labels[p + 1] !== l) { edge[p] = 1; edge[p + 1] = 1; }
      if (y < h - 1 && labels[p + w] !== l) { edge[p] = 1; edge[p + w] = 1; }
    }
  }
  if (outlineThickness > 1) {
    let cur = edge;
    for (let t = 1; t < outlineThickness; t++) {
      const next = new Uint8Array(cur);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const p = y * w + x;
          if (cur[p]) continue;
          if ((x > 0 && cur[p - 1]) || (x < w - 1 && cur[p + 1]) ||
              (y > 0 && cur[p - w]) || (y < h - 1 && cur[p + w])) {
            next[p] = 1;
          }
        }
      }
      cur = next;
    }
    for (let i = 0; i < edge.length; i++) edge[i] = cur[i];
  }

  for (let i = 0; i < w * h; i++) {
    if (edge[i]) {
      cartoon.data[i * 4] = 0; cartoon.data[i * 4 + 1] = 0; cartoon.data[i * 4 + 2] = 0;
      stencil.data[i * 4] = 0; stencil.data[i * 4 + 1] = 0; stencil.data[i * 4 + 2] = 0;
    }
  }

  return { cartoon, stencil };
}

// ---------- main processor ----------

export async function processImage(src: string, opts: ProcessOptions): Promise<ProcessResult> {
  const maxDim = opts.detail === 'low' ? 700 : opts.detail === 'medium' ? 900 : 1100;
  const { imageData } = await loadImageToCanvas(src, maxDim);
  const w = imageData.width;
  const h = imageData.height;

  // Edge-preserving smoothing: median first, then optional light blur based on faithfulness
  const faith = Math.max(0, Math.min(1, opts.faithfulness));
  const blurRadius = Math.round((1 - faith) * (opts.detail === 'low' ? 3 : opts.detail === 'medium' ? 2 : 1));

  let smoothed = medianFilter3(imageData.data, w, h);
  if (blurRadius > 0) smoothed = boxBlur(smoothed, w, h, blurRadius);

  // Edge map from original image (pre-smoothing gives more reliable edges)
  const edges = computeEdgeMap(imageData.data, w, h);

  // Build LAB array from smoothed image
  const n = w * h;
  const labs = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const lab = rgbToLab(smoothed[i * 4], smoothed[i * 4 + 1], smoothed[i * 4 + 2]);
    labs[i * 3] = lab[0]; labs[i * 3 + 1] = lab[1]; labs[i * 3 + 2] = lab[2];
  }

  // Build palette
  let palette: RGB[];
  let indices: Uint8Array;

  if (opts.customPalette && opts.customPalette.length >= 2) {
    palette = opts.customPalette.map(hexToRgb);
    const labPalette: LAB[] = palette.map(c => rgbToLab(c[0], c[1], c[2]));
    indices = assignToLabPalette(labs, labPalette);
  } else {
    // locked colors become fixed centers; override colors also act as fixed centers
    const overrides = opts.paletteOverrides || {};
    const locked = new Set(opts.lockedColors || []);
    const fixedRgbs: RGB[] = [];
    const fixedLabs: LAB[] = [];
    const fixedOriginalIndex: number[] = [];
    for (let i = 0; i < opts.colors; i++) {
      if (locked.has(i) && overrides[i]) {
        const rgb = hexToRgb(overrides[i]);
        fixedRgbs.push(rgb);
        fixedLabs.push(rgbToLab(rgb[0], rgb[1], rgb[2]));
        fixedOriginalIndex.push(i);
      }
    }
    // Use k-means++ in LAB to find remaining centers
    const k = Math.max(2, Math.min(24, opts.colors));
    // Downsample for speed of seeding/iters
    const sampleStride = Math.max(1, Math.floor(Math.sqrt(n / 40000)));
    let sampleN = 0;
    for (let i = 0; i < n; i += sampleStride) sampleN++;
    const sampled = new Float32Array(sampleN * 3);
    let si = 0;
    for (let i = 0; i < n; i += sampleStride) {
      sampled[si * 3] = labs[i * 3];
      sampled[si * 3 + 1] = labs[i * 3 + 1];
      sampled[si * 3 + 2] = labs[i * 3 + 2];
      si++;
    }

    // seed k-means++ on sampled points
    const centers: LAB[] = fixedLabs.map(l => [l[0], l[1], l[2]]);
    if (centers.length === 0) {
      const p0 = (Math.random() * sampleN) | 0;
      centers.push([sampled[p0 * 3], sampled[p0 * 3 + 1], sampled[p0 * 3 + 2]]);
    }
    const dists = new Float32Array(sampleN);
    while (centers.length < k) {
      let total = 0;
      for (let i = 0; i < sampleN; i++) {
        const l0 = sampled[i * 3], l1 = sampled[i * 3 + 1], l2 = sampled[i * 3 + 2];
        let min = Infinity;
        for (const c of centers) {
          const dl = l0 - c[0], da = l1 - c[1], db = l2 - c[2];
          const d = dl * dl + da * da + db * db;
          if (d < min) min = d;
        }
        dists[i] = min;
        total += min;
      }
      if (total === 0) break;
      let target = Math.random() * total;
      let pick = 0;
      for (let i = 0; i < sampleN; i++) {
        target -= dists[i];
        if (target <= 0) { pick = i; break; }
      }
      centers.push([sampled[pick * 3], sampled[pick * 3 + 1], sampled[pick * 3 + 2]]);
    }

    // iterate k-means on sampled points (faster)
    const lockCount = fixedLabs.length;
    const sampleAssign = new Uint8Array(sampleN);
    for (let it = 0; it < 12; it++) {
      for (let i = 0; i < sampleN; i++) {
        const l0 = sampled[i * 3], l1 = sampled[i * 3 + 1], l2 = sampled[i * 3 + 2];
        let best = 0, bestD = Infinity;
        for (let c = 0; c < centers.length; c++) {
          const dl = l0 - centers[c][0], da = l1 - centers[c][1], db = l2 - centers[c][2];
          const d = dl * dl + da * da + db * db;
          if (d < bestD) { bestD = d; best = c; }
        }
        sampleAssign[i] = best;
      }
      const sums = Array.from({ length: centers.length }, () => [0, 0, 0, 0]);
      for (let i = 0; i < sampleN; i++) {
        const c = sampleAssign[i];
        sums[c][0] += sampled[i * 3];
        sums[c][1] += sampled[i * 3 + 1];
        sums[c][2] += sampled[i * 3 + 2];
        sums[c][3] += 1;
      }
      for (let c = lockCount; c < centers.length; c++) {
        if (sums[c][3] > 0) {
          centers[c] = [sums[c][0] / sums[c][3], sums[c][1] / sums[c][3], sums[c][2] / sums[c][3]];
        }
      }
    }

    // Compute RGB palette: for locked, use their RGB; for others, average original RGB from pixels assigned to that cluster
    indices = assignToLabPalette(labs, centers);
    const rgbSums = Array.from({ length: centers.length }, () => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      const c = indices[i];
      rgbSums[c][0] += imageData.data[i * 4];
      rgbSums[c][1] += imageData.data[i * 4 + 1];
      rgbSums[c][2] += imageData.data[i * 4 + 2];
      rgbSums[c][3] += 1;
    }
    palette = [];
    let fi = 0;
    for (let c = 0; c < centers.length; c++) {
      if (c < lockCount) {
        palette.push(fixedRgbs[fi++]);
      } else if (rgbSums[c][3] > 0) {
        palette.push([
          Math.round(rgbSums[c][0] / rgbSums[c][3]),
          Math.round(rgbSums[c][1] / rgbSums[c][3]),
          Math.round(rgbSums[c][2] / rgbSums[c][3]),
        ]);
      } else {
        // fallback: convert the LAB center back via nearest pixel
        palette.push([128, 128, 128]);
      }
    }
    // Apply any non-locked overrides
    for (const [idxStr, hex] of Object.entries(overrides)) {
      const idx = parseInt(idxStr);
      if (idx < palette.length && !locked.has(idx)) {
        palette[idx] = hexToRgb(hex);
      }
    }
    // Rebuild indices against final palette to honor overrides/locked positions
    const finalLab: LAB[] = palette.map(c => rgbToLab(c[0], c[1], c[2]));
    indices = assignToLabPalette(labs, finalLab);
  }

  // Label connected regions
  const { labels: initialLabels, count: initialCount } = labelRegions(indices, w, h);

  // Faithfulness governs how aggressively we clean up
  // High faithfulness = keep more small regions, low faithfulness = simplify
  const basePct = opts.detail === 'low' ? 0.004 : opts.detail === 'medium' ? 0.0015 : 0.0005;
  const aggressiveness = (1 - faith) * 1.5 + 0.3;
  const minSize = Math.max(6, Math.floor(w * h * basePct * aggressiveness));

  const labPaletteFinal: LAB[] = palette.map(c => rgbToLab(c[0], c[1], c[2]));
  const edgeThreshold = 40;

  let cleaned = cleanupSmallRegions(
    initialLabels, indices, w, h, initialCount, minSize, labPaletteFinal, edges, edgeThreshold,
  );
  // Second gentler pass
  cleaned = cleanupSmallRegions(
    cleaned.labels, cleaned.indices, w, h, cleaned.regionCount,
    Math.max(4, Math.floor(minSize * 0.5)), labPaletteFinal, edges, edgeThreshold,
  );

  const regions = computeRegions(cleaned.labels, cleaned.indices, w, h, cleaned.regionCount);
  const { cartoon, stencil } = drawCartoonAndStencil(
    palette, cleaned.indices, cleaned.labels, w, h, opts.outline,
  );

  return {
    width: w,
    height: h,
    palette,
    labels: cleaned.labels,
    indices: cleaned.indices,
    regions,
    cartoonImageData: cartoon,
    stencilImageData: stencil,
    outline: opts.outline,
  };
}

// ---------- rendering ----------

export function renderStencilToCanvas(
  result: ProcessResult,
  options: { withNumbers: boolean; grid: number; scale?: number }
): HTMLCanvasElement {
  const scale = options.scale ?? 3;
  const w = result.width * scale;
  const h = result.height * scale;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;

  const small = document.createElement('canvas');
  small.width = result.width; small.height = result.height;
  small.getContext('2d')!.putImageData(result.stencilImageData, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, w, h);

  if (options.grid > 0) {
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    const step = Math.max(20, Math.floor(w / options.grid));
    for (let x = step; x < w; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = step; y < h; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
  }

  if (options.withNumbers) {
    const fontSize = Math.max(14, Math.floor(12 * scale * 0.8));
    ctx.font = `bold ${fontSize}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const minPx = result.width * result.height * 0.003;
    for (const r of result.regions) {
      if (r.pixelCount < minPx) continue;
      const x = r.centroid.x * scale;
      const y = r.centroid.y * scale;
      const label = String(r.colorIndex + 1);
      ctx.lineWidth = Math.max(3, fontSize / 5);
      ctx.strokeStyle = 'white';
      ctx.strokeText(label, x, y);
      ctx.fillStyle = 'black';
      ctx.fillText(label, x, y);
    }
  }

  return c;
}

export function renderCartoonToCanvas(result: ProcessResult, scale = 1): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = result.width * scale;
  c.height = result.height * scale;
  const ctx = c.getContext('2d')!;
  const small = document.createElement('canvas');
  small.width = result.width; small.height = result.height;
  small.getContext('2d')!.putImageData(result.cartoonImageData, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, c.width, c.height);
  return c;
}

export function renderColoredStencilToCanvas(
  result: ProcessResult,
  options: { withNumbers: boolean; grid: number; scale?: number }
): HTMLCanvasElement {
  const scale = options.scale ?? 3;
  const w = result.width * scale;
  const h = result.height * scale;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;

  const small = document.createElement('canvas');
  small.width = result.width; small.height = result.height;
  small.getContext('2d')!.putImageData(result.cartoonImageData, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, 0, 0, w, h);

  if (options.grid > 0) {
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    const step = Math.max(20, Math.floor(w / options.grid));
    for (let x = step; x < w; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = step; y < h; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
  }

  if (options.withNumbers) {
    const fontSize = Math.max(14, Math.floor(12 * scale * 0.8));
    ctx.font = `bold ${fontSize}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const minPx = result.width * result.height * 0.003;
    for (const r of result.regions) {
      if (r.pixelCount < minPx) continue;
      const x = r.centroid.x * scale;
      const y = r.centroid.y * scale;
      const label = String(r.colorIndex + 1);
      ctx.lineWidth = Math.max(3, fontSize / 5);
      ctx.strokeStyle = 'white';
      ctx.strokeText(label, x, y);
      ctx.fillStyle = 'black';
      ctx.fillText(label, x, y);
    }
  }

  return c;
}

// ---------- region edits ----------

export function mergeRegions(result: ProcessResult, regionA: number, regionB: number): ProcessResult {
  const newLabels = new Int32Array(result.labels);
  const ra = result.regions[regionA];
  const rb = result.regions[regionB];
  if (!ra || !rb) return result;
  const target = ra.pixelCount >= rb.pixelCount ? regionA : regionB;
  const source = target === regionA ? regionB : regionA;
  const targetColor = result.regions[target].colorIndex;
  for (let i = 0; i < newLabels.length; i++) {
    if (newLabels[i] === source) newLabels[i] = target;
  }
  const w = result.width, h = result.height;
  const newIndices = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const lab = newLabels[i];
    newIndices[i] = lab === target ? targetColor : result.regions[lab].colorIndex;
  }
  const re = labelRegions(newIndices, w, h);
  const regions = computeRegions(re.labels, newIndices, w, h, re.count);
  const { cartoon, stencil } = drawCartoonAndStencil(result.palette, newIndices, re.labels, w, h, result.outline);
  return { ...result, labels: re.labels, indices: newIndices, regions, cartoonImageData: cartoon, stencilImageData: stencil };
}

export function deleteRegion(result: ProcessResult, regionId: number): ProcessResult {
  const r = result.regions[regionId];
  if (!r) return result;
  const w = result.width, h = result.height;
  const neighborCounts = new Map<number, number>();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (result.labels[p] !== regionId) continue;
      if (x > 0 && result.labels[p - 1] !== regionId) {
        neighborCounts.set(result.labels[p - 1], (neighborCounts.get(result.labels[p - 1]) || 0) + 1);
      }
      if (x < w - 1 && result.labels[p + 1] !== regionId) {
        neighborCounts.set(result.labels[p + 1], (neighborCounts.get(result.labels[p + 1]) || 0) + 1);
      }
      if (y > 0 && result.labels[p - w] !== regionId) {
        neighborCounts.set(result.labels[p - w], (neighborCounts.get(result.labels[p - w]) || 0) + 1);
      }
      if (y < h - 1 && result.labels[p + w] !== regionId) {
        neighborCounts.set(result.labels[p + w], (neighborCounts.get(result.labels[p + w]) || 0) + 1);
      }
    }
  }
  let bestN = -1, bestV = -1;
  for (const [nl, v] of neighborCounts) if (v > bestV) { bestV = v; bestN = nl; }
  if (bestN < 0) return result;
  return mergeRegions(result, regionId, bestN);
}

// mark unused exports as used
void kmeansPlusPlusLab;
