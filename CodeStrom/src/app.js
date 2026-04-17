/**
 * LinguaLens — Main Application Orchestrator
 * Wires up all components and manages the full OCR pipeline
 */
import { el, showToast } from './utils/helpers.js';
import { createUploadZone } from './components/upload-zone.js';
import { createLanguageSelector } from './components/language-selector.js';
import { createProgressPanel } from './components/progress-panel.js';
import { createResultsViewer } from './components/results-viewer.js';
import { processImage } from './core/ocr-engine.js';
import { detectBlockLanguages } from './core/language-detector.js';
import { translateBlocks } from './core/translator.js';
import { pdfToImages, isPDF, canvasToDataURL } from './core/pdf-parser.js';

export function createApp() {
  const app = document.getElementById('app');
  if (!app) return;

  // State
  let currentFile = null;
  let langConfig = { sourcePreset: 'auto', backTranslationTarget: null };
  let isProcessing = false;

  // ====== HEADER ======
  const header = el('header', { className: 'header' },
    el('div', { className: 'container header-inner' },
      el('div', { className: 'header-brand' },
        el('div', { className: 'header-logo' }, '🔍'),
        el('div', {},
          el('div', { className: 'header-title gradient-text' }, 'LinguaLens'),
          el('div', { className: 'header-subtitle' }, 'AI-Powered Multilingual OCR')
        )
      ),
      el('div', { className: 'header-actions' },
        el('button', {
          className: 'btn btn-ghost',
          id: 'new-scan-btn',
          onClick: resetApp,
          style: { display: 'none' },
        }, '✨ New Scan')
      )
    )
  );

  // ====== UPLOAD ZONE ======
  const uploadZone = createUploadZone((file) => {
    currentFile = file;
    if (file) {
      langSelector.element.style.display = '';
      processBtn.style.display = '';
    } else {
      langSelector.element.style.display = 'none';
      processBtn.style.display = 'none';
    }
  });

  // ====== LANGUAGE SELECTOR ======
  const langSelector = createLanguageSelector((config) => {
    langConfig = config;
  });
  langSelector.element.style.display = 'none';

  // ====== PROCESS BUTTON ======
  const processBtn = el('button', {
    className: 'btn btn-primary',
    id: 'process-btn',
    style: {
      display: 'none',
      margin: '24px auto 0',
      padding: '14px 48px',
      fontSize: 'var(--text-base)',
      maxWidth: '700px',
    },
    onClick: startProcessing,
  }, '🚀 Extract & Translate');

  const processBtnWrapper = el('div', { style: { textAlign: 'center' } }, processBtn);

  // ====== PROGRESS PANEL ======
  const progressPanel = createProgressPanel();

  // ====== RESULTS VIEWER ======
  const resultsViewer = createResultsViewer();

  // ====== FEATURES GRID ======
  const features = [
    { icon: '🌍', title: 'Multi-Script OCR', desc: 'Extract text from Arabic, Chinese, Japanese, Korean, Devanagari, Cyrillic, and Latin scripts.' },
    { icon: '🔍', title: 'Language Detection', desc: 'Automatically identify languages using Unicode analysis and trigram matching.' },
    { icon: '🔄', title: 'Auto Translation', desc: 'Translate extracted text to English with optional back-translation to 25+ languages.' },
    { icon: '📊', title: 'Confidence Scoring', desc: 'Per-block confidence scores with color-coded quality indicators.' },
    { icon: '📐', title: 'Layout Preservation', desc: 'Maintain paragraph structure, headings, and spatial relationships from the original.' },
    { icon: '📥', title: 'Multi-Format Export', desc: 'Download results as JSON, plain text, or a translated PDF preserving layout.' },
  ];

  const featuresGrid = el('div', { className: 'features-grid stagger', id: 'features-grid' },
    ...features.map(f =>
      el('div', { className: 'feature-card' },
        el('div', { className: 'feature-card-icon' }, f.icon),
        el('div', { className: 'feature-card-title' }, f.title),
        el('div', { className: 'feature-card-desc' }, f.desc),
      )
    )
  );

  // ====== ASSEMBLE ======
  const mainContent = el('main', { className: 'container' },
    uploadZone.element,
    langSelector.element,
    processBtnWrapper,
    progressPanel.element,
    featuresGrid,
  );

  app.appendChild(header);
  app.appendChild(mainContent);
  app.appendChild(resultsViewer.element);

  // ====== PIPELINE ======
  async function startProcessing() {
    if (!currentFile || isProcessing) return;

    isProcessing = true;
    processBtn.disabled = true;
    processBtn.innerHTML = '<span class="spinner"></span> Processing...';

    const newScanBtn = document.getElementById('new-scan-btn');
    if (newScanBtn) newScanBtn.style.display = 'none';

    // Hide features and show progress
    featuresGrid.style.display = 'none';
    progressPanel.show();
    resultsViewer.hide();

    try {
      let imageSrc, imageForOCR, imageWidth, imageHeight;

      // STEP 1: Load image (or convert PDF)
      progressPanel.setStep('upload', 50, 'Loading file...');

      if (isPDF(currentFile)) {
        progressPanel.setStep('upload', 30, 'Converting PDF pages...');
        const pdfResult = await pdfToImages(currentFile, {
          onProgress: (done, total, msg) => {
            progressPanel.setStep('upload', Math.round((done / total) * 100), msg);
          }
        });

        if (pdfResult.pages.length === 0) {
          throw new Error('Could not extract any pages from the PDF.');
        }

        // Use first page for now (multi-page support can be added)
        const firstPage = pdfResult.pages[0];
        imageSrc = canvasToDataURL(firstPage.canvas);
        imageForOCR = firstPage.canvas;
        imageWidth = firstPage.width;
        imageHeight = firstPage.height;

        if (pdfResult.truncated) {
          showToast(`PDF has ${pdfResult.totalPages} pages. Processing first ${pdfResult.renderedPages} for performance.`, 'info');
        }
      } else {
        // Load image file
        imageSrc = URL.createObjectURL(currentFile);
        const img = new Image();
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = () => reject(new Error('Failed to load image.'));
          img.src = imageSrc;
        });

        imageForOCR = img;
        imageWidth = img.naturalWidth;
        imageHeight = img.naturalHeight;
      }

      progressPanel.setStep('upload', 100, 'File loaded');

      // STEP 2: OCR Processing
      progressPanel.setStep('ocr', 0, 'Starting OCR engine...');

      const ocrResult = await processImage(imageForOCR, langConfig.sourcePreset, (step, progress, msg) => {
        progressPanel.setStep('ocr', progress, msg);
      });

      if (!ocrResult.blocks || ocrResult.blocks.length === 0) {
        // If no blocks detected from spatial grouping, create a single block from raw text
        if (ocrResult.rawText && ocrResult.rawText.trim().length > 0) {
          ocrResult.blocks = [{
            id: 1,
            text: ocrResult.rawText.trim(),
            confidence: ocrResult.words && ocrResult.words.length > 0
              ? ocrResult.words.reduce((s, w) => s + w.confidence, 0) / ocrResult.words.length
              : 70,
            bbox: { x0: 0, y0: 0, x1: imageWidth, y1: imageHeight },
            words: ocrResult.words || [],
            lineCount: ocrResult.rawText.split('\n').length,
            type: 'paragraph',
          }];
        } else {
          throw new Error('No text detected in the image. Please try a clearer image.');
        }
      }

      progressPanel.setStep('ocr', 100, `Found ${ocrResult.blocks.length} text blocks`);

      // STEP 3: Language Detection
      progressPanel.setStep('detect', 0, 'Analyzing scripts...');

      const blocksWithLang = detectBlockLanguages(ocrResult.blocks);

      progressPanel.setStep('detect', 100, 'Languages identified');

      // STEP 4: Translation
      progressPanel.setStep('translate', 0, 'Starting translation...');

      const translatedBlocks = await translateBlocks(
        blocksWithLang,
        'en',
        langConfig.backTranslationTarget,
        (done, total, msg) => {
          progressPanel.setStep('translate', Math.round((done / total) * 100), msg);
        }
      );

      progressPanel.setStep('translate', 100, 'Translation complete');
      progressPanel.complete();

      // STEP 5: Show results
      resultsViewer.setData(
        translatedBlocks,
        imageSrc,
        ocrResult.imageWidth || imageWidth,
        ocrResult.imageHeight || imageHeight
      );

      // Show new scan button
      if (newScanBtn) newScanBtn.style.display = '';

      // Scroll to results
      setTimeout(() => {
        resultsViewer.element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 500);

      showToast(`✅ Done! ${translatedBlocks.length} blocks extracted and translated.`, 'success');

    } catch (error) {
      console.error('Processing error:', error);
      progressPanel.hide();
      showToast(`Error: ${error.message}`, 'error', 6000);
    } finally {
      isProcessing = false;
      processBtn.disabled = false;
      processBtn.innerHTML = '🚀 Extract & Translate';
    }
  }

  function resetApp() {
    // Reset state
    currentFile = null;
    isProcessing = false;

    // Reset UI
    uploadZone.reset();
    langSelector.element.style.display = 'none';
    processBtn.style.display = 'none';
    processBtn.disabled = false;
    processBtn.innerHTML = '🚀 Extract & Translate';
    progressPanel.hide();
    resultsViewer.hide();
    featuresGrid.style.display = '';

    const newScanBtn = document.getElementById('new-scan-btn');
    if (newScanBtn) newScanBtn.style.display = 'none';

    // Scroll to top
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
