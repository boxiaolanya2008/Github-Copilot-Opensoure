export interface DocumentStatistics {
  words: number;
  characters: number;
  charactersWithoutSpaces: number;
  paragraphs: number;
  readingMinutes: number;
}

const WORD_TOKEN_PATTERN =
  /[\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]|[A-Za-z0-9\u00c0-\u024f]+(?:['’-][A-Za-z0-9\u00c0-\u024f]+)*/g;

const WORDS_PER_MINUTE = 200;

export function countWords(text: string): number {
  const matches = text.match(WORD_TOKEN_PATTERN);
  return matches ? matches.length : 0;
}

export function countCharacters(text: string): number {
  return Array.from(text).length;
}

export function countCharactersWithoutSpaces(text: string): number {
  return Array.from(text.replace(/\s+/g, '')).length;
}

export function estimateReadingMinutes(words: number): number {
  if (words <= 0) {
    return 0;
  }
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

export function collectDocumentStatistics(paragraphs: Array<{ text: string }>): DocumentStatistics {
  let words = 0;
  let characters = 0;
  let charactersWithoutSpaces = 0;
  let nonEmptyParagraphs = 0;

  for (const paragraph of paragraphs) {
    const text = paragraph.text;
    if (text.trim() !== '') {
      nonEmptyParagraphs += 1;
    }
    words += countWords(text);
    characters += countCharacters(text);
    charactersWithoutSpaces += countCharactersWithoutSpaces(text);
  }

  return {
    words,
    characters,
    charactersWithoutSpaces,
    paragraphs: nonEmptyParagraphs,
    readingMinutes: estimateReadingMinutes(words),
  };
}
