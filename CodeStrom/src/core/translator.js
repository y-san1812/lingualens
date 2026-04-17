/**
 * LinguaLens — Translator
 * MyMemory Translation API with chunking, rate limiting, and fallback
 */

const MYMEMORY_API = 'https://api.mymemory.translated.net/get';
const MAX_CHUNK_LENGTH = 450; // MyMemory limit per request
const REQUEST_DELAY = 300; // ms between requests to avoid rate limiting

/** Target languages available for back-translation */
export const TARGET_LANGUAGES = {
  'en': 'English',
  'ar': 'Arabic',
  'zh-CN': 'Chinese (Simplified)',
  'zh-TW': 'Chinese (Traditional)',
  'ja': 'Japanese',
  'ko': 'Korean',
  'hi': 'Hindi',
  'ru': 'Russian',
  'fr': 'French',
  'de': 'German',
  'es': 'Spanish',
  'pt': 'Portuguese',
  'it': 'Italian',
  'th': 'Thai',
  'vi': 'Vietnamese',
  'tr': 'Turkish',
  'bn': 'Bengali',
  'ta': 'Tamil',
  'te': 'Telugu',
  'mr': 'Marathi',
  'gu': 'Gujarati',
  'ur': 'Urdu',
  'uk': 'Ukrainian',
  'nl': 'Dutch',
  'pl': 'Polish',
  'sv': 'Swedish',
};

/**
 * Sleep utility for rate limiting
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Split text into chunks respecting sentence boundaries where possible.
 */
function chunkText(text, maxLength = MAX_CHUNK_LENGTH) {
  if (text.length <= maxLength) return [text];

  const chunks = [];
  let remaining = text;

  while (remaining.length > 0) {
    if (remaining.length <= maxLength) {
      chunks.push(remaining);
      break;
    }

    // Try to split at sentence boundary
    let splitIdx = -1;
    const sentenceEnders = ['. ', '。', '? ', '! ', '؟ ', '। ', '\n'];

    for (const ender of sentenceEnders) {
      const idx = remaining.lastIndexOf(ender, maxLength);
      if (idx > maxLength * 0.3) {
        splitIdx = idx + ender.length;
        break;
      }
    }

    // Fallback to space
    if (splitIdx === -1) {
      splitIdx = remaining.lastIndexOf(' ', maxLength);
    }

    // Fallback to hard cut
    if (splitIdx <= 0) {
      splitIdx = maxLength;
    }

    chunks.push(remaining.substring(0, splitIdx));
    remaining = remaining.substring(splitIdx);
  }

  return chunks;
}

/**
 * Translate a single text chunk using MyMemory API.
 * @param {string} text
 * @param {string} sourceLang - ISO language code (e.g., 'ar', 'zh-CN')
 * @param {string} targetLang - ISO language code (e.g., 'en')
 * @returns {Promise<{translatedText: string, match: number}>}
 */
async function translateChunk(text, sourceLang, targetLang) {
  if (!text.trim()) return { translatedText: '', match: 0 };

  // Don't translate if source and target are the same
  if (sourceLang === targetLang) {
    return { translatedText: text, match: 1 };
  }

  const langPair = `${sourceLang}|${targetLang}`;
  const url = `${MYMEMORY_API}?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(langPair)}&de=lingualens@ocr.app`;

  try {
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Translation API error: ${response.status}`);
    }

    const data = await response.json();

    if (data.responseStatus === 200 && data.responseData) {
      return {
        translatedText: data.responseData.translatedText,
        match: data.responseData.match || 0,
      };
    }

    // Check for quota exceeded
    if (data.responseStatus === 429 || (data.responseData && data.responseData.translatedText.includes('MYMEMORY WARNING'))) {
      throw new Error('Translation quota exceeded. Try again tomorrow.');
    }

    throw new Error(data.responseDetails || 'Translation failed');
  } catch (error) {
    if (error.message.includes('quota')) throw error;

    // Fallback: return original text with error note
    console.warn('Translation failed for chunk:', error.message);
    return {
      translatedText: `[Translation unavailable] ${text}`,
      match: 0,
      error: error.message,
    };
  }
}

/**
 * Translate full text with automatic chunking and rate limiting.
 * @param {string} text - Text to translate
 * @param {string} sourceLang - Source language code
 * @param {string} targetLang - Target language code (default 'en')
 * @param {function} onProgress - Progress callback (translated, total)
 * @returns {Promise<{translatedText: string, avgMatch: number}>}
 */
export async function translateText(text, sourceLang, targetLang = 'en', onProgress = () => {}) {
  if (!text || !text.trim()) {
    return { translatedText: '', avgMatch: 0 };
  }

  // Skip translation if source is already the target
  if (sourceLang === targetLang) {
    return { translatedText: text, avgMatch: 1 };
  }

  const chunks = chunkText(text);
  const results = [];
  let totalMatch = 0;

  for (let i = 0; i < chunks.length; i++) {
    onProgress(i, chunks.length);

    const result = await translateChunk(chunks[i], sourceLang, targetLang);
    results.push(result);
    totalMatch += result.match;

    // Rate limiting between requests
    if (i < chunks.length - 1) {
      await sleep(REQUEST_DELAY);
    }
  }

  onProgress(chunks.length, chunks.length);

  return {
    translatedText: results.map(r => r.translatedText).join(' '),
    avgMatch: totalMatch / results.length,
  };
}

/**
 * Translate all blocks in the document.
 * @param {Array} blocks - Array of text blocks with detection info
 * @param {string} targetLang - Target language code (default 'en')
 * @param {string|null} backTranslationLang - Optional back-translation target
 * @param {function} onProgress - Progress callback
 * @returns {Promise<Array>} Blocks with translations added
 */
export async function translateBlocks(blocks, targetLang = 'en', backTranslationLang = null, onProgress = () => {}) {
  const total = blocks.length * (backTranslationLang ? 2 : 1);
  let completed = 0;

  const translatedBlocks = [];

  for (const block of blocks) {
    const sourceLang = block.detection?.translateCode || 'auto';

    // Primary translation to target (English by default)
    onProgress(completed, total, `Translating block ${block.id}...`);
    const primary = await translateText(block.text, sourceLang, targetLang);

    let backTranslation = null;
    completed++;

    // Optional back-translation
    if (backTranslationLang && backTranslationLang !== sourceLang) {
      onProgress(completed, total, `Back-translating block ${block.id}...`);
      backTranslation = await translateText(
        primary.translatedText,
        targetLang,
        backTranslationLang
      );
      completed++;
    }

    translatedBlocks.push({
      ...block,
      translation: {
        text: primary.translatedText,
        targetLang,
        match: primary.avgMatch,
      },
      backTranslation: backTranslation ? {
        text: backTranslation.translatedText,
        targetLang: backTranslationLang,
        match: backTranslation.avgMatch,
      } : null,
    });
  }

  onProgress(total, total, 'Translation complete');
  return translatedBlocks;
}
