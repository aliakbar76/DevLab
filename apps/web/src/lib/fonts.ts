// Twin of apps/admin/src/lib/fonts.ts. next/font has to run inside each Next.js app.
import { Geist, Geist_Mono, Vazirmatn } from 'next/font/google';

const fontSans = Geist({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const fontMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

const fontFa = Vazirmatn({
  subsets: ['arabic', 'latin'],
  variable: '--font-fa',
  display: 'swap',
});

export const fontVariables = `${fontSans.variable} ${fontMono.variable} ${fontFa.variable}`;
