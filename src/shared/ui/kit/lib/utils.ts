import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/** Tells the merger about our own names from kit.css, so they replace shadcn's defaults instead of losing to them. */
const twMerge = extendTailwindMerge({
  extend: { theme: { radius: ['card'], shadow: ['card', 'raised', 'accent'] } },
});

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
