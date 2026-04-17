/**
 * LinguaLens — OCR Engine
 * Tesseract.js wrapper with multi-language support, bounding boxes, and block grouping
 */
import Tesseract from 'tesseract.js';
const { createWorker } = Tesseract;

/** Map of language codes for Tesseract */
const TESSERACT_LANGS = {
  'auto': 'eng+ara+chi_sim+jpn+kor+hin+rus+fra+deu+spa+por+ita',
  'arabic': 'ara',
  'chinese': 'chi_sim+chi_tra',
  'japanese': 'jpn',
  'korean': 'kor',
  'hindi': 'hin',
  'russian': 'rus',
  'english': 'eng',
  'french': 'fra',
  'german': 'deu',
  'spanish': 'spa',
  'portuguese': 'por',
  'italian': 'ita',
  'thai': 'tha',
  'vietnamese': 'vie',
  'turkish': 'tur',
  'bengali': 'ben',
  'tamil': 'tam',
  'telugu': 'tel',
  'marathi': 'mar',
  'gujarati': 'guj',
  'urdu': 'urd',
};

/**
 * Group words into logical text blocks using spatial clustering.
 * Words on the same line (similar Y) are grouped, then nearby lines form paragraphs.
 */
function groupWordsIntoBlocks(words, imageWidth, imageHeight) {
  if (!words || words.length === 0) return [];

  // Sort words by vertical position, then horizontal
  const sorted = [...words].sort((a, b) => {
    const yDiff = a.bbox.y0 - b.bbox.y0;
    if (Math.abs(yDiff) < 8) return a.bbox.x0 - b.bbox.x0;
    return yDiff;
  });

  // Group into lines (words with similar Y coordinates)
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

  // Group lines into paragraphs/blocks based on spatial proximity
  const blocks = [];
  let currentBlock = { lines: [lines[0]] };

  for (let i = 1; i < lines.length; i++) {
    const prevLine = currentBlock.lines[currentBlock.lines.length - 1];
    const currLine = lines[i];

    const prevLineBottom = Math.max(...prevLine.map(w => w.bbox.y1));
    const currLineTop = Math.min(...currLine.map(w => w.bbox.y0));
    const prevLineHeight = Math.max(...prevLine.map(w => w.bbox.y1 - w.bbox.y0));
    const gap = currLineTop - prevLineBottom;

    // Check if lines are in the same horizontal region
    const prevLineLeft = Math.min(...prevLine.map(w => w.bbox.x0));
    const currLineLeft = Math.min(...currLine.map(w => w.bbox.x0));
    const horizontalShift = Math.abs(prevLineLeft - currLineLeft);

    // If large vertical gap or significant horizontal shift, start new block
    if (gap > prevLineHeight * 1.8 || horizontalShift > imageWidth * 0.3) {
      blocks.push(currentBlock);
      currentBlock = { lines: [currLine] };
    } else {
      currentBlock.lines.push(currLine);
    }
  }
  blocks.push(currentBlock);

  // Convert blocks to structured output
  return blocks.map((block, idx) => {
    const allWords = block.lines.flat();
    const text = block.lines.map(line =>
      line.map(w => w.text).join(' ')
    ).join('\n');

    const avgConfidence = allWords.reduce((sum, w) => sum + w.confidence, 0) / allWords.length;

    const bbox = {
      x0: Math.min(...allWords.map(w => w.bbox.x0)),
      y0: Math.min(...allWords.map(w => w.bbox.y0)),
      x1: Math.max(...allWords.map(w => w.bbox.x1)),
      y1: Math.max(...allWords.map(w => w.bbox.y1)),
    };

    // Heuristic: detect headings (short text + larger font size)
    const avgCharWidth = allWords.reduce((sum, w) => {
      return sum + (w.bbox.x1 - w.bbox.x0) / Math.max(w.text.length, 1);
    }, 0) / allWords.length;
    const lineCount = block.lines.length;
    const isHeading = lineCount <= 2 && avgCharWidth > 12 && text.length < 100;

    return {
      id: idx + 1,
      text: text.trim(),
      confidence: Math.round(avgConfidence * 100) / 100,
      bbox,
      words: allWords,
      lineCount,
      type: isHeading ? 'heading' : 'paragraph',
    };
  }).filter(b => b.text.length > 0);
}

/**
 * Main OCR processing function.
 * @param {string|HTMLImageElement|HTMLCanvasElement|File|Blob} image
 * @param {string} langPreset - key from TESSERACT_LANGS or comma-separated codes
 * @param {function} onProgress - callback(step, progress, message)
 * @returns {Promise<{blocks: Array, rawText: string, imageWidth: number, imageHeight: number}>}
 */
export async function processImage(image, langPreset = 'auto', onProgress = () => {}) {
  const langCodes = TESSERACT_LANGS[langPreset] || langPreset || TESSERACT_LANGS['auto'];

  onProgress('ocr', 0, 'Initializing OCR engine...');

  let worker;
  try {
    worker = await createWorker(langCodes, 1, {
      logger: (m) => {
        if (m.status === 'recognizing text') {
          onProgress('ocr', Math.round(m.progress * 100), 'Recognizing text...');
        }
      }
    });

    onProgress('ocr', 10, 'Processing image...');

    const result = await worker.recognize(image);
    const { data } = result;

    onProgress('ocr', 100, 'OCR complete');

    // Get image dimensions
    let imageWidth = data.imageWidth || 800;
    let imageHeight = data.imageHeight || 600;

    // Try getting from the image element itself
    if (image instanceof HTMLImageElement) {
      imageWidth = image.naturalWidth || image.width;
      imageHeight = image.naturalHeight || image.height;
    } else if (image instanceof HTMLCanvasElement) {
      imageWidth = image.width;
      imageHeight = image.height;
    }

    // Group words into logical blocks
    const blocks = groupWordsIntoBlocks(data.words, imageWidth, imageHeight);

    return {
      blocks,
      rawText: data.text,
      imageWidth,
      imageHeight,
      words: data.words,
    };
  } finally {
    if (worker) {
      await worker.terminate();
    }
  }
}

/**
 * Re-run OCR on a cropped region with a specific language for higher accuracy.
 */
export async function refineBlock(image, bbox, langCode, onProgress = () => {}) {
  // Create a canvas to crop the region
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const padding = 10;

  canvas.width = (bbox.x1 - bbox.x0) + padding * 2;
  canvas.height = (bbox.y1 - bbox.y0) + padding * 2;

  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(
    image,
    bbox.x0 - padding, bbox.y0 - padding,
    canvas.width, canvas.height,
    0, 0,
    canvas.width, canvas.height
  );

  const result = await processImage(canvas, langCode, onProgress);
  return result;
}

export { TESSERACT_LANGS };
