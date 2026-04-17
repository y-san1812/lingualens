/**
 * langDetect.js
 * Hybrid language detection: Unicode script ranges + franc trigram analysis.
 * Ported from CodeStrom's language-detector.js for server-side use.
 *
 * Strategy:
 *  - Non-Latin scripts (Arabic, CJK, Devanagari, Cyrillic…) → Unicode range detection
 *  - Latin scripts (English, French, German, Spanish…) → franc trigram analysis
 *  - Returns language code, human name, script, confidence, and translation code
 */

'use strict';

// franc is ESM-only in v6+, so we dynamically import it
let _franc = null;
let _francAll = null;

async function loadFranc() {
  if (_franc) return;
  const mod = await import('franc');
  _franc = mod.franc;
  _francAll = mod.francAll;
}

// ─── Unicode Script Ranges ──────────────────────────────────────────────────
const SCRIPT_RANGES = [
  // East Asian
  { name: 'Japanese Hiragana', regex: /[\u3040-\u309F]/, lang: 'jpn', iso3: 'jpn' },
  { name: 'Japanese Katakana', regex: /[\u30A0-\u30FF]/, lang: 'jpn', iso3: 'jpn' },
  { name: 'Korean',  regex: /[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/, lang: 'kor', iso3: 'kor' },
  { name: 'Chinese', regex: /[\u4E00-\u9FFF\u3400-\u4DBF]/, lang: 'chi_sim', iso3: 'cmn' },

  // Arabic / RTL
  { name: 'Arabic',  regex: /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/, lang: 'ara', iso3: 'arb' },
  { name: 'Hebrew',  regex: /[\u0590-\u05FF\uFB1D-\uFB4F]/, lang: 'heb', iso3: 'heb' },

  // Indic
  { name: 'Devanagari', regex: /[\u0900-\u097F]/, lang: 'hin', iso3: 'hin' },
  { name: 'Bengali',    regex: /[\u0980-\u09FF]/, lang: 'ben', iso3: 'ben' },
  { name: 'Gujarati',   regex: /[\u0A80-\u0AFF]/, lang: 'guj', iso3: 'guj' },
  { name: 'Tamil',      regex: /[\u0B80-\u0BFF]/, lang: 'tam', iso3: 'tam' },
  { name: 'Telugu',     regex: /[\u0C00-\u0C7F]/, lang: 'tel', iso3: 'tel' },
  { name: 'Kannada',    regex: /[\u0C80-\u0CFF]/, lang: 'kan', iso3: 'kan' },
  { name: 'Malayalam',  regex: /[\u0D00-\u0D7F]/, lang: 'mal', iso3: 'mal' },

  // Southeast Asian
  { name: 'Thai',    regex: /[\u0E00-\u0E7F]/, lang: 'tha', iso3: 'tha' },
  { name: 'Burmese', regex: /[\u1000-\u109F]/, lang: 'mya', iso3: 'mya' },

  // European non-Latin
  { name: 'Cyrillic', regex: /[\u0400-\u04FF\u0500-\u052F]/, lang: 'rus', iso3: 'rus' },
  { name: 'Greek',    regex: /[\u0370-\u03FF\u1F00-\u1FFF]/, lang: 'ell', iso3: 'ell' },

  // Latin (last — fallback)
  { name: 'Latin', regex: /[A-Za-z\u00C0-\u024F]/, lang: 'eng', iso3: 'eng' },
];

// ─── Language name lookup ───────────────────────────────────────────────────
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
  kan: 'Kannada',
  mal: 'Malayalam',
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
  mya: 'Burmese',
  und: 'Unknown',
};

// ─── Tesseract code to ISO 639-1 (for translation APIs) ────────────────────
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
  kan: 'kn',
  mal: 'ml',
  ell: 'el',
  heb: 'he',
  mya: 'my',
};

// ─── franc ISO-639-3 to Tesseract codes ─────────────────────────────────────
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
  kan: 'kan',
  mal: 'mal',
  ell: 'ell',
  heb: 'heb',
};

// ─── Direction lookup ───────────────────────────────────────────────────────
const RTL_SCRIPTS = new Set(['Arabic', 'Hebrew']);

function getDirection(scriptName) {
  return RTL_SCRIPTS.has(scriptName) ? 'rtl' : 'ltr';
}

// ─── Core: detect scripts via Unicode character counting ────────────────────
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

  return Object.values(scriptCounts).sort((a, b) => b.count - a.count);
}

// ─── Main: detect language of a text block ──────────────────────────────────
/**
 * Detect language using hybrid Unicode + franc approach.
 * @param {string} text
 * @returns {{ lang: string, name: string, dir: string, script: string,
 *             confidence: number, tessLang: string, translateCode: string }}
 */
async function detectLanguage(text) {
  const fallback = {
    lang: 'en', name: 'English', dir: 'ltr', script: 'Latin',
    confidence: 0, tessLang: 'eng', translateCode: 'en',
  };

  if (!text || text.trim().length === 0) return fallback;

  const cleanText = text.trim();
  const scripts = detectScripts(cleanText);
  const totalScriptChars = scripts.reduce((s, sc) => s + sc.count, 0);
  const dominantScript = scripts.length > 0 ? scripts[0] : null;

  // ── Non-Latin scripts: use Unicode detection (franc is unreliable for CJK/Arabic)
  if (dominantScript && dominantScript.name !== 'Latin' && dominantScript.count > 2) {
    const scriptConfidence = dominantScript.count / Math.max(totalScriptChars, 1);
    const tessLang = dominantScript.lang;
    const translateCode = TESSERACT_TO_TRANSLATE[tessLang] || 'en';
    const dir = getDirection(dominantScript.name);

    return {
      lang: translateCode,
      name: LANG_NAMES[dominantScript.iso3] || dominantScript.name,
      dir,
      script: dominantScript.name,
      confidence: Math.min(Math.round(scriptConfidence * 100), 99),
      tessLang,
      translateCode,
    };
  }

  // ── Latin scripts: use franc trigram analysis for finer-grained detection
  try {
    await loadFranc();
    const francResult = _francAll(cleanText, { minLength: 3 });

    if (francResult.length > 0 && francResult[0][0] !== 'und') {
      const topLang = francResult[0][0];
      const topScore = francResult[0][1];
      const confidence = Math.min(Math.round(topScore * 95), 99);

      const tessLang = ISO3_TO_TESSERACT[topLang] || 'eng';
      const translateCode = TESSERACT_TO_TRANSLATE[tessLang] || 'en';

      return {
        lang: translateCode,
        name: LANG_NAMES[topLang] || topLang,
        dir: 'ltr',
        script: dominantScript ? dominantScript.name : 'Latin',
        confidence,
        tessLang,
        translateCode,
      };
    }
  } catch {
    // franc can throw on very short text — fall through
  }

  // ── Fallback: use whatever script we detected
  if (dominantScript) {
    const tessLang = dominantScript.lang;
    const translateCode = TESSERACT_TO_TRANSLATE[tessLang] || 'en';
    return {
      lang: translateCode,
      name: LANG_NAMES[dominantScript.iso3] || 'Unknown',
      dir: getDirection(dominantScript.name),
      script: dominantScript.name,
      confidence: 50,
      tessLang,
      translateCode,
    };
  }

  return fallback;
}

/**
 * Synchronous language detection using Unicode only (no franc).
 * Used as a fast fallback when async isn't possible.
 */
function detectLanguageSync(text) {
  if (!text || text.trim().length === 0) {
    return { lang: 'en', name: 'English', dir: 'ltr', tessLang: 'eng' };
  }

  for (const entry of SCRIPT_RANGES) {
    if (entry.name === 'Latin') continue; // skip Latin fallback initially
    if (entry.regex.test(text)) {
      const translateCode = TESSERACT_TO_TRANSLATE[entry.lang] || 'en';
      return {
        lang: translateCode,
        name: LANG_NAMES[entry.iso3] || entry.name,
        dir: getDirection(entry.name),
        tessLang: entry.lang,
      };
    }
  }

  return { lang: 'en', name: 'English', dir: 'ltr', tessLang: 'eng' };
}

/**
 * Detect which Tesseract language packs are needed for a text sample.
 * Always includes 'eng'. De-duplicates.
 */
function detectRequiredPacks(text) {
  const packs = new Set(['eng']);
  if (!text) return Array.from(packs);

  for (const entry of SCRIPT_RANGES) {
    if (entry.name === 'Latin') continue;
    if (entry.regex.test(text)) {
      packs.add(entry.lang);
    }
  }
  return Array.from(packs);
}

module.exports = {
  detectLanguage,
  detectLanguageSync,
  detectRequiredPacks,
  detectScripts,
  LANG_NAMES,
  TESSERACT_TO_TRANSLATE,
  ISO3_TO_TESSERACT,
};
