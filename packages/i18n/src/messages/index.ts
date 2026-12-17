import type { Locale } from '../config';
import { en, type Messages } from './en';
import { fa } from './fa';

const catalogs: Record<Locale, Messages> = {
  fa,
  en,
};

export function getMessages(locale: Locale): Messages {
  return catalogs[locale];
}

export const messages = catalogs;

export type { Messages };
export { en, fa };
