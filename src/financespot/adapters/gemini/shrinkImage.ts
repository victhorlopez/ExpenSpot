import { ExpenseError } from '../../domain/expenseError';

/**
 * Scales a phone photo down before upload: Gemini reads a 1600 px ticket as well
 * as a 4000 px one, and the smaller file is faster to send and to keep on the device.
 */
export const shrinkImage = async (image: Blob, maxSide = 1600, quality = 0.85): Promise<Blob> => {
  const bitmap = await createImageBitmap(image);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height, 1));
  if (scale === 1 && image.type === 'image/jpeg') {
    bitmap.close();
    return image;
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new ExpenseError('photoPrepare'))), 'image/jpeg', quality),
  );
};
