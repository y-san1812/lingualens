/**
 * LinguaLens — Language Detector
 * Combines Unicode script detection with franc trigram analysis for robust results
 */
import { franc, francAll } from 'franc';

/** Unicode range-based script detection */
const SCRIPT_RANGES = [
  { name: 'Arabic', regex: /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/, lang: 'ara', iso3: 'arb' },
  { name: 'Chinese', regex: /[\u4E00-\u9FFF\u3400-\u4DBF\u{20000}-\u{2A6DF}]/u, lang: 'chi_sim', iso3: 'cmn' },
  { name: 'Japanese Hiragana', regex: /[\u3040-\u309F]/, lang: 'jpn', iso3: 'jpn' },
  { name: 'Japanese Katakana', regex: /[\u30A0-\u30FF]/, lang: 'jpn', iso3: 'jpn' },
  { name: 'Korean', regex: /[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/, lang: 'kor', iso3: 'kor' },
  { name: 'Devanagari', regex: /[\u0900-\u097F]/, lang: 'hin', iso3: 'hin' },
  { name: 'Cyrillic', regex: /[\u0400-\u04FF\u0500-\u052F]/, lang: 'rus', iso3: 'rus' },
  { name: 'Thai', regex: /[\u0E00-\u0E7F]/, lang: 'tha', iso3: 'tha' },
  { name: 'Bengali', regex: /[\u0980-\u09FF]/, lang: 'ben', iso3: 'ben' },
  { name: 'Tamil', regex: /[\u0B80-\u0BFF]/, lang: 'tam', iso3: 'tam' },
  { name: 'Telugu', regex: /[\u0C00-\u0C7F]/, lang: 'tel', iso3: 'tel' },
  { name: 'Gujarati', regex: /[\u0A80-\u0AFF]/, lang: 'guj', iso3: 'guj' },
  { name: 'Latin', regex: /[A-Za-z\u00C0-\u024F]/, lang: 'eng', iso3: 'eng' },
];

/** ISO 639-3 to human-readable name */
const LANG_NAMES = {
  arb: 'Arabic', ara: 'Arabic',
  cmn: 'Chinese (Mandarin)', zho: 'Chinese',
  jpn: 'Japanese',
  kor: 'Korean',
  hin: 'Hindi',
  rus: 'Russian',
  eng: 'English',
  fra: 'French',
  deu: 'German',
  spa: 'Spanish',
  por: 'Portuguese',
  ita: 'Italian',
  tha: 'Thai',
  vie: 'Vietnamese',
  tur: 'Turkish',
  ben: 'Bengali',
  tam: 'Tamil',
  tel: 'Telugu',
  mar: 'Marathi',
  guj: 'Gujarati',
  urd: 'Urdu',
  nld: 'Dutch',
  pol: 'Polish',
  ukr: 'Ukrainian',
  ron: 'Romanian',
  ell: 'Greek',
  heb: 'Hebrew',
  ind: 'Indonesian',
  msa: 'Malay',
  swe: 'Swedish',
  dan: 'Danish',
  nor: 'Norwegian',
  fin: 'Finnish',
  ces: 'Czech',
  hun: 'Hungarian',
  bul: 'Bulgarian',
  hrv: 'Croatian',
  srp: 'Serbian',
  slk: 'Slovak',
  slv: 'Slovenian',
  cat: 'Catalan',
  und: 'Unknown',
};

/** Map franc ISO-639-3 codes to Tesseract language codes */
const ISO3_TO_TESSERACT = {
  arb: 'ara', ara: 'ara',
  cmn: 'chi_sim', zho: 'chi_sim',
  jpn: 'jpn',
  kor: 'kor',
  hin: 'hin',
  rus: 'rus',
  eng: 'eng',
  fra: 'fra',
  deu: 'deu',
  spa: 'spa',
  por: 'por',
  ita: 'ita',
  tha: 'tha',
  vie: 'vie',
  tur: 'tur',
  ben: 'ben',
  tam: 'tam',
  tel: 'tel',
  mar: 'mar',
  guj: 'guj',
  urd: 'urd',
  ukr: 'ukr',
  bul: 'bul',
};

/** Map Tesseract codes to MyMemory/translation API codes */
const TESSERACT_TO_TRANSLATE = {
  ara: 'ar',
  chi_sim: 'zh-CN',
  chi_tra: 'zh-TW',
  jpn: 'ja',
  kor: 'ko',
  hin: 'hi',
  rus: 'ru',
  eng: 'en',
  fra: 'fr',
  deu: 'de',
  spa: 'es',
  por: 'pt',
  ita: 'it',
  tha: 'th',
  vie: 'vi',
  tur: 'tr',
  ben: 'bn',
  tam: 'ta',
  tel: 'te',
  mar: 'mr',
  guj: 'gu',
  urd: 'ur',
  ukr: 'uk',
  bul: 'bg',
};

/**
 * Detect scripts present in text using Unicode ranges.
 * Returns array of detected scripts with their character counts.
 */
function detectScripts(text) {
  const scriptCounts = {};

  for (const char of text) {
    for (const script of SCRIPT_RANGES) {
      if (script.regex.test(char)) {
        if (!scriptCounts[script.name]) {
          scriptCounts[script.name] = { ...script, count: 0 };
        }
        scriptCounts[script.name].count++;
        break;
      }
    }
  }

  return Object.values(scriptCounts)
    .sort((a, b) => b.count - a.count);
}

/**
 * Detect the language of a text block.
 * Combines Unicode script detection with franc trigram analysis.
 *
 * @param {string} text
 * @returns {{ language: string, languageName: string, script: string, confidence: number, tesseractCode: string, translateCode: string }}
 */
export function detectLanguage(text) {
  if (!text || text.trim().length === 0) {
    return {
      language: 'und',
      languageName: 'Unknown',
      script: 'Unknown',
      confidence: 0,
      tesseractCode: 'eng',
      translateCode: 'en',
    };
  }

  const cleanText = text.trim();

  // Step 1: Detect script using Unicode ranges
  const scripts = detectScripts(cleanText);
  const totalScriptChars = scripts.reduce((s, sc) => s + sc.count, 0);
  const dominantScript = scripts.length > 0 ? scripts[0] : null;

  // Step 2: For non-Latin scripts, use script detection as primary signal
  // (franc is unreliable for short CJK/Arabic text)
  if (dominantScript && dominantScript.name !== 'Latin' && dominantScript.count > 2) {
    const scriptConfidence = dominantScript.count / Math.max(totalScriptChars, 1);
    const tesseractCode = dominantScript.lang;
    const translateCode = TESSERACT_TO_TRANSLATE[tesseractCode] || 'en';

    return {
      language: dominantScript.iso3,
      languageName: LANG_NAMES[dominantScript.iso3] || dominantScript.name,
      script: dominantScript.name,
      confidence: Math.min(Math.round(scriptConfidence * 100), 99),
      tesseractCode,
      translateCode,
    };
  }

  // Step 3: For Latin script, use franc for finer-grained detection
  try {
    const francResult = francAll(cleanText, { minLength: 3 });

    if (francResult.length > 0 && francResult[0][0] !== 'und') {
      const topLang = francResult[0][0];
      const topScore = francResult[0][1];

      // Normalize franc score to 0-100 confidence
      // franc scores are relative, with 1 being the best match
      const confidence = Math.min(Math.round(topScore * 95), 99);

      const tesseractCode = ISO3_TO_TESSERACT[topLang] || 'eng';
      const translateCode = TESSERACT_TO_TRANSLATE[tesseractCode] || 'en';

      return {
        language: topLang,
        languageName: LANG_NAMES[topLang] || topLang,
        script: dominantScript ? dominantScript.name : 'Latin',
        confidence,
        tesseractCode,
        translateCode,
      };
    }
  } catch (e) {
    // franc can throw on very short text
  }

  // Fallback: if we have any script detected, use it
  if (dominantScript) {
    return {
      language: dominantScript.iso3,
      languageName: LANG_NAMES[dominantScript.iso3] || 'Unknown',
      script: dominantScript.name,
      confidence: 50,
      tesseractCode: dominantScript.lang,
      translateCode: TESSERACT_TO_TRANSLATE[dominantScript.lang] || 'en',
    };
  }

  return {
    language: 'und',
    languageName: 'Unknown',
    script: 'Unknown',
    confidence: 0,
    tesseractCode: 'eng',
    translateCode: 'en',
  };
}

/**
 * Detect all languages present in a mixed-language document.
 */
export function detectBlockLanguages(blocks) {
  return blocks.map(block => ({
    ...block,
    detection: detectLanguage(block.text),
  }));
}

export { LANG_NAMES, TESSERACT_TO_TRANSLATE, ISO3_TO_TESSERACT, detectScripts };
