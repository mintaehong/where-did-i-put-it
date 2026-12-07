import { File, Paths } from 'expo-file-system';
import { createContext, useContext, useState, type PropsWithChildren } from 'react';

import en from './locales/en.json';
import ko from './locales/ko.json';

export type MessageKey = keyof typeof ko;
type Catalog = Record<MessageKey, string>;
const languages = {
  ko: { name: '한국어', messages: ko },
  en: { name: 'English', messages: en },
} satisfies Record<string, { name: string; messages: Catalog }>;
type Language = keyof typeof languages;
export type LanguagePreference = Language | 'system';
export type Translate = (key: MessageKey, ...values: (string | number | undefined)[]) => string;

function isLanguage(value: string | undefined): value is Language {
  return value !== undefined && Object.prototype.hasOwnProperty.call(languages, value);
}

export const languageOptions: LanguagePreference[] = ['system', ...Object.keys(languages).filter(isLanguage)];

export function languageLabel(option: LanguagePreference, t: Translate) {
  return option === 'system' ? t('system_default') : languages[option].name;
}

export function translator(language: Language): Translate {
  const catalog: Catalog = languages[language].messages;
  return (key, ...values) => catalog[key].replace(/\{(\d+)\}/g, (_, index: string) => String(values[Number(index)] ?? ''));
}

function languageFile() {
  return new File(Paths.document, 'app-language.txt');
}

function readPreference(): LanguagePreference {
  try {
    const file = languageFile();
    const saved = file.exists ? file.textSync() : undefined;
    if (isLanguage(saved)) return saved;
  } catch {
    // Use the device language if the preference cannot be read.
  }
  return 'system';
}

function resolveLanguage(preference: LanguagePreference): Language {
  if (preference !== 'system') return preference;
  const device = Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase().split(/[-_]/)[0];
  return isLanguage(device) ? device : 'ko';
}

const LanguageContext = createContext({
  preference: 'system' as LanguagePreference,
  language: 'ko' as Language,
  t: translator('ko'),
  setPreference: (_preference: LanguagePreference) => {},
});

export function useAppLanguage() {
  return useContext(LanguageContext);
}

export function AppLanguageProvider({ children }: PropsWithChildren) {
  const [preference, setPreference] = useState(readPreference);

  function chooseLanguage(next: LanguagePreference) {
    try {
      const file = languageFile();
      if (!file.exists) file.create();
      file.writeSync(next);
    } catch {
      // Apply the choice for this session if storage is unavailable.
    }
    setPreference(next);
  }

  const language = resolveLanguage(preference);
  return (
    <LanguageContext.Provider value={{ preference, language, t: translator(language), setPreference: chooseLanguage }}>
      {children}
    </LanguageContext.Provider>
  );
}
