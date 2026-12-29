import type { ReceiptImageStore } from '../../../application/ports/out';

/** Keeps images as object URLs for the session; replaced by Google Drive later. */
export class InMemoryImageStore implements ReceiptImageStore {
  readonly images = new Map<string, string>();

  async store(image: Blob, fileName: string): Promise<string> {
    const id = `${fileName}#${this.images.size}`;
    this.images.set(id, typeof URL.createObjectURL === 'function' ? URL.createObjectURL(image) : '');
    return id;
  }
}
