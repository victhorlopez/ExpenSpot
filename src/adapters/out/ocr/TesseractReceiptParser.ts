import type { ReceiptParser } from '../../../application/ports/out';
import type { ParsedReceipt } from '../../../domain/receipt';
import { parseReceiptText } from '../../../domain/receiptText';
import { preprocessReceipt } from './preprocess';

/**
 * Free OCR in the browser with Tesseract.js (German model). The library and
 * the language data are loaded only when the first ticket is scanned and then
 * cached by the browser. Photos never leave the device.
 */
export class TesseractReceiptParser implements ReceiptParser {
  private worker?: Promise<import('tesseract.js').Worker>;
  private progress?: (fraction: number) => void;

  async parse(image: Blob, onProgress?: (fraction: number) => void): Promise<ParsedReceipt> {
    this.progress = onProgress;
    try {
      const [worker, cleaned] = await Promise.all([this.getWorker(), preprocessReceipt(image)]);
      const { data } = await worker.recognize(cleaned);
      return parseReceiptText(data.text);
    } finally {
      this.progress = undefined;
    }
  }

  private getWorker() {
    this.worker ??= import('tesseract.js').then(async ({ createWorker, PSM }) => {
      const w = await createWorker('deu', 1, {
        logger: (m) => {
          if (m.status === 'recognizing text') this.progress?.(m.progress);
        },
      });
      // A ticket is one uniform block of text; keep column spacing so prices stay at line ends.
      await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: '1' });
      return w;
    });
    this.worker.catch(() => (this.worker = undefined));
    return this.worker;
  }
}
