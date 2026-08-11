export interface SynonymAntonymItem {
  word: string;
  translation: string;
}

export interface ExampleSentence {
  source: string;
  target: string;
}

export interface TranslationResponse {
  translatedText: string;
  partOfSpeech?: string;
  synonyms: SynonymAntonymItem[];
  antonyms: SynonymAntonymItem[];
  exampleSentences?: ExampleSentence[];
}

export interface HistoryItem {
  id: string;
  userId?: string;
  sourceText: string;
  translatedText: string;
  sourceLang: string;
  targetLang: string;
  synonyms?: SynonymAntonymItem[];
  antonyms?: SynonymAntonymItem[];
  partOfSpeech?: string;
  timestamp: string;
  isSaved?: boolean;
}

export interface Language {
  code: string;
  name: string;
  native: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  createdAt: string;
}
