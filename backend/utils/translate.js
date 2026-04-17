/**
 * translate.js
 * Translation engine using MyMemory API with intelligent chunking,
 * rate limiting, and optional back-translation support.
 * Ported from CodeStrom's translator.js for server-side use.
 */

'use strict';

const MYMEMORY_API = 'https://api.mymemory.translated.net/get';
const MAX_CHUNK_LENGTH = 450;   // MyMemory limit per request
const REQUEST_DELAY_MS  = 300;  // ms between requests to avoid rate limiting

// ─── Target languages available for translation ─────────────────────────────
const TARGET_LANGUAGES = {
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

// ─── Utility ────────────────────────────────────────────────────────────────
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ─── Text Chunking ──────────────────────────────────────────────────────────
/**
 * Split text into chunks respecting sentence boundaries where possible.
 * Unlike the old translate.js which truncated at 500 chars, this preserves
 * all text by splitting at sentence boundaries.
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

    // Try to split at a sentence boundary
    let splitIdx = -1;
    const sentenceEnders = ['. ', '。', '? ', '! ', '؟ ', '। ', '\n'];

    for (const ender of sentenceEnders) {
      const idx = remaining.lastIndexOf(ender, maxLength);
      if (idx > maxLength * 0.3) {
        splitIdx = idx + ender.length;
        break;
      }
    }

    // Fallback: split at last space
    if (splitIdx === -1) {
      splitIdx = remaining.lastIndexOf(' ', maxLength);
    }

    // Fallback: hard cut
    if (splitIdx <= 0) {
      splitIdx = maxLength;
    }

    chunks.push(remaining.substring(0, splitIdx));
    remaining = remaining.substring(splitIdx);
  }

  return chunks;
}

// ─── Single Chunk Translation ───────────────────────────────────────────────
/**
 * Translate a single text chunk via MyMemory API.
 * Uses Node.js built-in fetch (Node 18+).
 */
async function translateChunk(text, sourceLang, targetLang) {
  if (!text.trim()) return { translatedText: '', match: 0 };

  if (sourceLang === targetLang) {
    return { translatedText: text, match: 1 };
  }

  const langPair = `${sourceLang}|${targetLang}`;
  const url = `${MYMEMORY_API}?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(langPair)}&de=lingualens@ocr.app`;

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });

    if (!response.ok) {
      throw new Error(`Translation API error: ${response.status}`);
    }

    const data = await response.json();

    if (data.responseStatus === 200 && data.responseData) {
      const translated = data.responseData.translatedText;

      // Handle quota / garbage responses
      if (
        translated.includes('QUERY LENGTH LIMIT') ||
        translated.includes('TOO MANY REQUESTS') ||
        translated.includes('MYMEMORY WARNING')
      ) {
        console.warn('[translate] MyMemory quota hit or warning');
        return { translatedText: text, match: 0 };
      }

      return {
        translatedText: translated,
        match: data.responseData.match || 0,
      };
    }

    // Non-200 responseStatus
    if (data.responseStatus === 429) {
      throw new Error('Translation quota exceeded. Try again later.');
    }

    return { translatedText: text, match: 0 };
  } catch (err) {
    console.warn(`[translate] chunk error: ${err.message}`);
    return { translatedText: text, match: 0, error: err.message };
  }
}

// ─── Full Text Translation (with chunking) ──────────────────────────────────
/**
 * Translate text with automatic chunking and rate limiting.
 * @param {string} text       Text to translate
 * @param {string} sourceLang Source language code (ISO 639-1, e.g. 'ar', 'zh-CN')
 * @param {string} targetLang Target language code (default 'en')
 * @returns {Promise<{translatedText: string, avgMatch: number}>}
 */
async function translateText(text, sourceLang, targetLang = 'en') {
  if (!text || !text.trim()) {
    return { translatedText: '', avgMatch: 0 };
  }

  if (sourceLang === targetLang) {
    return { translatedText: text, avgMatch: 1 };
  }

  const chunks = chunkText(text);
  const results = [];
  let totalMatch = 0;

  for (let i = 0; i < chunks.length; i++) {
    const result = await translateChunk(chunks[i], sourceLang, targetLang);
    results.push(result);
    totalMatch += result.match;

    // Rate limiting between requests
    if (i < chunks.length - 1) {
      await sleep(REQUEST_DELAY_MS);
    }
  }

  return {
    translatedText: results.map((r) => r.translatedText).join(' '),
    avgMatch: results.length > 0 ? totalMatch / results.length : 0,
  };
}

// ─── Batch: Translate All Blocks ────────────────────────────────────────────
/**
 * Translate all text blocks, with optional back-translation.
 * @param {Array}       blocks              Array of block objects with {text, lang/translateCode}
 * @param {string}      targetLang          Primary translation target (default 'en')
 * @param {string|null} backTranslationLang Optional back-translation target language
 * @returns {Promise<Array>} Blocks with .translation (string) and optional .backTranslation added
 */
async function translateBlocks(blocks, targetLang = 'en', backTranslationLang = null) {
  const results = [];

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const sourceLang = block.translateCode || block.lang || 'auto';

    // Skip translation for very short text or same-language blocks
    if (block.text.trim().length < 3 || sourceLang === targetLang) {
      results.push({
        ...block,
        translation: block.text,
        backTranslation: null,
      });
      continue;
    }

    console.log(`[translate] Block ${i + 1}/${blocks.length}: ${sourceLang} → ${targetLang}`);

    // Primary translation
    const primary = await translateText(block.text, sourceLang, targetLang);

    let backTranslation = null;

    // Optional back-translation
    if (backTranslationLang && backTranslationLang !== sourceLang) {
      const back = await translateText(primary.translatedText, targetLang, backTranslationLang);
      backTranslation = back.translatedText;
    }

    results.push({
      ...block,
      translation: primary.translatedText,
      backTranslation,
    });

    // Rate limit between blocks
    await sleep(REQUEST_DELAY_MS);
  }

  return results;
}

module.exports = {
  translateText,
  translateBlocks,
  chunkText,
  TARGET_LANGUAGES,
};