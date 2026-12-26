export type Locale = 'et' | 'en';

export const supportedLocales = ['et', 'en'] as const satisfies readonly Locale[];

/** An explicitly bilingual value: how all translatable trip content is authored. */
export interface Localized {
  et: string;
  en: string;
}

/**
 * A user-facing text value in trip data: an explicit `{ et, en }` pair, or a
 * bare string for values that read the same in both languages - times, prices,
 * proper nouns. Render either through `t()`.
 */
export type Text = string | Localized;

export function isLocale(value: string | null | undefined): value is Locale {
  return value === 'et' || value === 'en';
}

export interface ChromeStrings {
  siteHomeAria: string;
  languageLabel: string;
}

export const chromeCopy: Record<Locale, ChromeStrings> = {
  en: {
    siteHomeAria: 'KHE.ee home',
    languageLabel: 'Language',
  },
  et: {
    siteHomeAria: 'KHE.ee avaleht',
    languageLabel: 'Keel',
  },
};
