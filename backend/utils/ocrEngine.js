/**
 * ocrEngine.js
 * Core OCR processing pipeline using Tesseract.js (server-side).
 * Ported from CodeStrom's ocr-engine.js + language-detector.js + translator.js.
 *
 * Pipeline:
 *  1. Tesseract.js OCR → raw words with bounding boxes
 *  2. Spatial clustering (groupWordsIntoBlocks) → logical text blocks
 *  3. Hybrid language detection (Unicode + franc) per block
 *  4. MyMemory translation with smart chunking per block
 *  5. Return structured output with bbox, language, confidence, translation
 */

'use strict';

const Tesseract = require('tesseract.js');
const fs = require('fs');
const path = require('path');

const { detectLanguage, detectLanguageSync, detectRequiredPacks } = require('./langDetect');
const { translateBlocks } = require('./translate');

// ─── Tesseract Language Pack Map (from CodeStrom) ───────────────────────────
const TESSERACT_LANGS = {
  auto: 'eng+ara+chi_sim+jpn+kor+hin+rus+fra+deu+spa+por+ita',
  arabic: 'ara',
  chinese: 'chi_sim+chi_tra',
  japanese: 'jpn',
  korean: 'kor',
  hindi: 'hin',
  russian: 'rus',
  english: 'eng',
  french: 'fra',
  german: 'deu',
  spanish: 'spa',
  portuguese: 'por',
  italian: 'ita',
  thai: 'tha',
  vietnamese: 'vie',
  turkish: 'tur',
  bengali: 'ben',
  tamil: 'tam',
  telugu: 'tel',
  marathi: 'mar',
  gujarati: 'guj',
  urdu: 'urd',
};

// ─── Color palette for bounding-box overlays ────────────────────────────────
const BLOCK_COLORS = [
  '#6366f1', '#8b5cf6', '#ec4899', '#06b6d4',
  '#f59e0b', '#10b981', '#ef4444', '#3b82f6',
];

// ─── Spatial Clustering: Group Words into Blocks (from CodeStrom) ───────────
/**
 * Group Tesseract words into logical text blocks using spatial proximity.
 * Words on the same line (similar Y) are grouped, then nearby lines form paragraphs.
 */
function groupWordsIntoBlocks(words, imageWidth, imageHeight) {
  if (!words || words.length === 0) return [];

  // Filter out low-confidence noise
  const validWords = words.filter((w) => w.text && w.text.trim().length > 0 && w.confidence > 20);
  if (validWords.length === 0) return [];

  // Sort words by vertical position, then horizontal
  const sorted = [...validWords].sort((a, b) => {
    const yDiff = a.bbox.y0 - b.bbox.y0;
    if (Math.abs(yDiff) < 8) return a.bbox.x0 - b.bbox.x0;
    return yDiff;
  });

  // Step 1: Group into lines (words with similar Y coordinates)
  const lines = [];
  let currentLine = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const word = sorted[i];
    const prevWord = currentLine[currentLine.length - 1];
    const lineHeight = prevWord.bbox.y1 - prevWord.bbox.y0;
    const yThreshold = Math.max(lineHeight * 0.5, 10);

    if (Math.abs(word.bbox.y0 - prevWord.bbox.y0) < yThreshold) {
      currentLine.push(word);
    } else {
      lines.push(currentLine);
      currentLine = [word];
    }
  }
  lines.push(currentLine);

  // Step 2: Group lines into paragraphs/blocks based on spatial proximity
  const blocks = [];
  let currentBlock = { lines: [lines[0]] };

  for (let i = 1; i < lines.length; i++) {
    const prevLine = currentBlock.lines[currentBlock.lines.length - 1];
    const currLine = lines[i];

    const prevLineBottom = Math.max(...prevLine.map((w) => w.bbox.y1));
    const currLineTop = Math.min(...currLine.map((w) => w.bbox.y0));
    const prevLineHeight = Math.max(...prevLine.map((w) => w.bbox.y1 - w.bbox.y0));
    const gap = currLineTop - prevLineBottom;

    // Check horizontal alignment shift
    const prevLineLeft = Math.min(...prevLine.map((w) => w.bbox.x0));
    const currLineLeft = Math.min(...currLine.map((w) => w.bbox.x0));
    const horizontalShift = Math.abs(prevLineLeft - currLineLeft);

    // If large vertical gap or significant horizontal shift → new block
    if (gap > prevLineHeight * 1.8 || horizontalShift > imageWidth * 0.3) {
      blocks.push(currentBlock);
      currentBlock = { lines: [currLine] };
    } else {
      currentBlock.lines.push(currLine);
    }
  }
  blocks.push(currentBlock);

  // Step 3: Convert blocks to structured output
  return blocks
    .map((block, idx) => {
      const allWords = block.lines.flat();
      const text = block.lines
        .map((line) => line.map((w) => w.text).join(' '))
        .join('\n');

      const avgConfidence =
        allWords.reduce((sum, w) => sum + w.confidence, 0) / allWords.length;

      // Compute bounding box (x0/y0/x1/y1 format from Tesseract)
      const x0 = Math.min(...allWords.map((w) => w.bbox.x0));
      const y0 = Math.min(...allWords.map((w) => w.bbox.y0));
      const x1 = Math.max(...allWords.map((w) => w.bbox.x1));
      const y1 = Math.max(...allWords.map((w) => w.bbox.y1));

      // Heading heuristic: short text with larger font
      const avgCharWidth =
        allWords.reduce((sum, w) => {
          return sum + (w.bbox.x1 - w.bbox.x0) / Math.max(w.text.length, 1);
        }, 0) / allWords.length;
      const lineCount = block.lines.length;
      const isHeading = lineCount <= 2 && avgCharWidth > 12 && text.length < 100;

      return {
        id: idx + 1,
        text: text.trim(),
        confidence: avgConfidence,
        bbox: { x0, y0, x1, y1 },
        lineCount,
        type: isHeading ? 'heading' : 'paragraph',
      };
    })
    .filter((b) => b.text.length > 1);
}

// ─── Normalize Block to Frontend Format ─────────────────────────────────────
/**
 * Convert internal block format to the response format the LinguaLens frontend expects.
 * Converts bbox from {x0,y0,x1,y1} → {x,y,width,height} and adds language info.
 */
function normalizeBlock(block, index) {
  // Convert bbox format
  let bbox = null;
  if (block.bbox) {
    bbox = {
      x: block.bbox.x0 || block.bbox.x || 0,
      y: block.bbox.y0 || block.bbox.y || 0,
      width: (block.bbox.x1 != null)
        ? Math.max(1, block.bbox.x1 - block.bbox.x0)
        : (block.bbox.width || 1),
      height: (block.bbox.y1 != null)
        ? Math.max(1, block.bbox.y1 - block.bbox.y0)
        : (block.bbox.height || 1),
    };
  }

  return {
    block_id: `blk_${String(index + 1).padStart(3, '0')}`,
    text: block.text,
    language: block.lang || block.language || 'en',
    language_name: block.name || block.language_name || 'English',
    direction: block.dir || block.direction || 'ltr',
    confidence: typeof block.confidence === 'number'
      ? (block.confidence > 1 ? block.confidence / 100 : block.confidence)
      : 0.5,
    bbox,
    type: block.type || 'paragraph',
    color: BLOCK_COLORS[index % BLOCK_COLORS.length],
    translation: block.translation || null,
    backTranslation: block.backTranslation || null,
  };
}

// ─── Public: Process an Image File ──────────────────────────────────────────
/**
 * Full pipeline: Tesseract.js OCR → spatial clustering → language detection → translation.
 * @param {string} imagePath     Absolute path to the uploaded image
 * @param {string} targetLang    ISO 639-1 translation target (default 'en')
 * @param {string} sourcePreset  Language preset key from TESSERACT_LANGS (default 'auto')
 * @returns {Promise<Object>} { blocks, imageWidth, imageHeight, processingTimeMs, source }
 */
async function processImage(imagePath, targetLang = 'en', sourcePreset = 'auto') {
  const startTime = Date.now();

  const langCodes = TESSERACT_LANGS[sourcePreset] || TESSERACT_LANGS['auto'];

  console.log(`[ocr] Starting Tesseract.js OCR with langs: ${langCodes}`);

  let worker;
  try {
    // Create and initialize Tesseract worker
    worker = await Tesseract.createWorker(langCodes, 1, {
      logger: (m) => {
        if (m.status === 'recognizing text' && m.progress) {
          const pct = Math.round(m.progress * 100);
          if (pct % 20 === 0) console.log(`[ocr]   recognition: ${pct}%`);
        }
      },
    });

    console.log('[ocr] Tesseract worker initialized, recognizing...');

    const result = await worker.recognize(imagePath);
    const { data } = result;

    console.log(`[ocr] Raw OCR done — ${data.words?.length || 0} words, ${(data.text || '').length} chars`);

    // Get image dimensions from Tesseract data or fallback
    const imageWidth = data.imageWidth || 800;
    const imageHeight = data.imageHeight || 600;

    // ── Spatial clustering → logical blocks
    let blocks = groupWordsIntoBlocks(data.words || [], imageWidth, imageHeight);

    if (blocks.length === 0) {
      // Fallback: if spatial grouping found nothing, try using raw text
      if (data.text && data.text.trim().length > 2) {
        blocks = [{
          id: 1,
          text: data.text.trim(),
          confidence: data.words?.length > 0
            ? data.words.reduce((s, w) => s + w.confidence, 0) / data.words.length
            : 50,
          bbox: { x0: 0, y0: 0, x1: imageWidth, y1: imageHeight },
          lineCount: data.text.split('\n').length,
          type: 'paragraph',
        }];
      } else {
        return {
          blocks: [],
          message: 'No readable text detected. Try a higher-resolution image.',
          imageWidth,
          imageHeight,
          processingTimeMs: Date.now() - startTime,
          source: 'tesseract.js',
        };
      }
    }

    console.log(`[ocr] Clustered into ${blocks.length} blocks`);

    // ── Language detection per block (async, uses franc)
    console.log('[ocr] Detecting languages...');
    for (const block of blocks) {
      const langInfo = await detectLanguage(block.text);
      block.lang = langInfo.lang;
      block.name = langInfo.name;
      block.dir = langInfo.dir;
      block.script = langInfo.script;
      block.translateCode = langInfo.translateCode;
      block.tessLang = langInfo.tessLang;
    }

    // ── Translation
    console.log(`[ocr] Translating ${blocks.length} blocks to "${targetLang}"...`);
    blocks = await translateBlocks(blocks, targetLang);

    // ── Normalize to frontend format
    const normalizedBlocks = blocks.map((b, i) => normalizeBlock(b, i));

    console.log(`[ocr] ✅ Pipeline complete — ${normalizedBlocks.length} blocks in ${Date.now() - startTime}ms`);

    return {
      blocks: normalizedBlocks,
      imageWidth,
      imageHeight,
      processingTimeMs: Date.now() - startTime,
      source: 'tesseract.js',
    };
  } catch (err) {
    console.error('[ocr] Process image error:', err);
    throw err;
  } finally {
    if (worker) {
      await worker.terminate();
    }
  }
}

// ─── Public: Process a PDF File ─────────────────────────────────────────────
/**
 * Extract text from a digital PDF using pdf-parse.
 * For scanned PDFs, convert to image first and use processImage().
 * @param {string} pdfPath     Absolute path to the uploaded PDF
 * @param {string} targetLang  ISO 639-1 translation target
 * @returns {Promise<Object>}
 */
async function processPdf(pdfPath, targetLang = 'en') {
  const startTime = Date.now();

  let pdfParse;
  try {
    pdfParse = require('pdf-parse');
  } catch {
    throw new Error(
      'pdf-parse is not installed. Run: npm install pdf-parse'
    );
  }

  const buffer = fs.readFileSync(pdfPath);
  const data = await pdfParse(buffer);

  if (!data.text || data.text.trim().length < 5) {
    throw new Error(
      'This PDF appears to be scanned (image-only). Please export the image page and upload it directly.'
    );
  }

  // Split on blank lines to get paragraphs
  const rawParagraphs = data.text
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n/g, ' ').trim())
    .filter((p) => p.length >= 4);

  // Build blocks with language detection
  const blocks = [];
  for (let i = 0; i < rawParagraphs.length; i++) {
    const text = rawParagraphs[i];
    const langInfo = await detectLanguage(text);
    const type = text.length < 80 ? 'heading' : 'paragraph';

    blocks.push({
      id: i + 1,
      text,
      confidence: 95, // PDF text extraction is deterministic
      bbox: null,
      type,
      lang: langInfo.lang,
      name: langInfo.name,
      dir: langInfo.dir,
      translateCode: langInfo.translateCode,
    });
  }

  console.log(`[ocr] PDF parsed — ${blocks.length} blocks, ${data.numpages} pages`);
  console.log(`[ocr] Translating ${blocks.length} blocks to "${targetLang}"...`);

  const translatedBlocks = await translateBlocks(blocks, targetLang);

  // Normalize to frontend format
  const normalizedBlocks = translatedBlocks.map((b, i) => normalizeBlock(b, i));

  return {
    blocks: normalizedBlocks,
    isPdf: true,
    pageCount: data.numpages,
    processingTimeMs: Date.now() - startTime,
    source: 'tesseract.js',
  };
}

module.exports = { processImage, processPdf, TESSERACT_LANGS };
