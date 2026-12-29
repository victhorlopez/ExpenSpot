/**
 * Cleans up a phone photo of a thermal ticket before OCR: scales it to a size
 * Tesseract reads well, applies the user's rotation, converts to grayscale,
 * stretches contrast (faded print) and binarises with Otsu's threshold.
 * Runs on a canvas, entirely in the browser.
 */
export const preprocessReceipt = async (image: Blob, rotateQuarterTurns = 0): Promise<Blob> => {
  const bitmap = await createImageBitmap(image);
  const scale = Math.min(2, 1600 / Math.max(bitmap.width, 1));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const turns = ((rotateQuarterTurns % 4) + 4) % 4;
  const canvas = document.createElement('canvas');
  canvas.width = turns % 2 ? h : w;
  canvas.height = turns % 2 ? w : h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((turns * Math.PI) / 2);
  ctx.drawImage(bitmap, -w / 2, -h / 2, w, h);
  bitmap.close();

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = img.data;
  const n = px.length / 4;
  const gray = new Uint8ClampedArray(n);
  const hist = new Array<number>(256).fill(0);
  for (let i = 0, j = 0; j < n; i += 4, j++) {
    gray[j] = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000;
    hist[gray[j]]++;
  }

  // Contrast stretch between the 1st and 99th percentile.
  let lo = 0;
  let hi = 255;
  for (let v = 0, acc = 0; v < 256; v++) if ((acc += hist[v]) >= n * 0.01) { lo = v; break; }
  for (let v = 255, acc = 0; v >= 0; v--) if ((acc += hist[v]) >= n * 0.01) { hi = v; break; }
  const range = Math.max(1, hi - lo);
  const stretched = new Array<number>(256).fill(0);
  for (let j = 0; j < n; j++) {
    gray[j] = ((gray[j] - lo) * 255) / range;
    stretched[gray[j]]++;
  }

  const t = otsu(stretched, n);
  for (let i = 0, j = 0; j < n; i += 4, j++) {
    const v = gray[j] > t ? 255 : 0;
    px[i] = px[i + 1] = px[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process image'))), 'image/png'),
  );
};

const otsu = (hist: number[], total: number): number => {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let threshold = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const between = wB * wF * (sumB / wB - (sum - sumB) / wF) ** 2;
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
};
