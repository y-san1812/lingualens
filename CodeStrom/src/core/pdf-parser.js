/**
 * LinguaLens — PDF Parser
 * Converts PDF pages to images using PDF.js for OCR processing
 * PDF.js is lazy-loaded only when a PDF file is actually uploaded
 */

let pdfjsLib = null;

const MAX_PAGES = 20;
const DEFAULT_SCALE = 2.0;

/**
 * Lazy-load PDF.js only when needed
 */
async function loadPdfJs() {
  if (pdfjsLib) return pdfjsLib;

  pdfjsLib = await import('pdfjs-dist');

  // Use inline worker to avoid CDN issues
  if (typeof window !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
  }

  return pdfjsLib;
}

/**
 * Convert a PDF file to an array of canvas images (one per page).
 */
export async function pdfToImages(file, options = {}) {
  const {
    scale = DEFAULT_SCALE,
    maxPages = MAX_PAGES,
    onProgress = () => {},
  } = options;

  const pdfjs = await loadPdfJs();

  const arrayBuffer = await file.arrayBuffer();

  const pdf = await pdfjs.getDocument({
    data: arrayBuffer,
    useSystemFonts: true,
  }).promise;

  const totalPages = Math.min(pdf.numPages, maxPages);
  const pages = [];

  onProgress(0, totalPages, 'Loading PDF...');

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    onProgress(pageNum - 1, totalPages, `Rendering page ${pageNum} of ${totalPages}...`);

    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = viewport.width;
    canvas.height = viewport.height;

    await page.render({
      canvasContext: ctx,
      viewport: viewport,
    }).promise;

    pages.push({
      canvas,
      pageNum,
      width: viewport.width,
      height: viewport.height,
    });
  }

  onProgress(totalPages, totalPages, 'PDF loaded');

  return {
    pages,
    totalPages: pdf.numPages,
    renderedPages: totalPages,
    truncated: pdf.numPages > maxPages,
  };
}

/**
 * Convert a canvas to a data URL for preview.
 */
export function canvasToDataURL(canvas, format = 'image/png', quality = 0.92) {
  return canvas.toDataURL(format, quality);
}

/**
 * Check if a file is a PDF.
 */
export function isPDF(file) {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}
