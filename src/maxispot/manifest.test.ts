import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(file, 'utf8');
const manifest = JSON.parse(read('public/manifest.webmanifest')) as {
  background_color: string;
  theme_color: string;
  icons: { src: string; sizes: string }[];
};

/** Width and height, from the start of a PNG file. */
const sizeOf = (file: string) => {
  const png = readFileSync(file);
  return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
};

describe('installing the app', () => {
  it('every icon is there, in the size it says', () => {
    for (const { src, sizes } of manifest.icons) expect(sizeOf(`public/${src}`), src).toBe(sizes);
    expect(sizeOf('public/icons/apple-touch-icon.png')).toBe('180x180');
  });

  it('the colours around the page are those of the theme', () => {
    const [light, dark] = [...read('src/shared/ui/kit/theme.css').matchAll(/--ui-canvas: (#\w+);/g)].map((m) => m[1]);
    const page = [...read('index.html').matchAll(/name="theme-color" content="(#\w+)"/g)].map((m) => m[1]);
    expect(page).toEqual([light, dark]);
    expect([manifest.background_color, manifest.theme_color]).toEqual([dark, dark]);
  });
});
