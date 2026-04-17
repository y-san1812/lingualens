/**
 * server.js — LinguaLens AI Backend
 *
 * Express server that:
 *  - Serves static frontend files from the parent directory
 *  - Accepts multipart file uploads via POST /api/ocr
 *  - Routes to Tesseract.js OCR (images) or pdf-parse (PDFs)
 *  - Returns structured JSON with blocks, translations, bboxes
 *
 * Processing pipeline powered by CodeStrom logic:
 *  Tesseract.js → spatial clustering → franc language detection → MyMemory translation
 */

'use strict';

require('dotenv').config();

const express = require('express');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const { processImage, processPdf } = require('./utils/ocrEngine');

// ─── App setup ───────────────────────────────────────────────────────────────
const app = express();
const PORT = parseInt(process.env.PORT || '3001', 10);

app.use(cors());
app.use(express.json());

// Serve the frontend (index.html, styles.css, app.js) from the parent dir
const FRONTEND_DIR = path.join(__dirname, '..');
app.use(express.static(FRONTEND_DIR));

// ─── Upload config ────────────────────────────────────────────────────────────
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/tiff',
  'image/webp',
  'image/bmp',
  'image/heic',
  'application/pdf',
]);

const upload = multer({
  dest: UPLOADS_DIR,
  limits: {
    fileSize: 20 * 1024 * 1024, // 20 MB max
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(
        new Error(
          `Unsupported file type: "${file.mimetype}". ` +
          'Please upload a PNG, JPG, TIFF, WEBP, BMP, HEIC image or a PDF.'
        )
      );
    }
  },
});

// ─── Helper: clean up temp file ───────────────────────────────────────────────
function cleanupFile(filePath) {
  if (filePath) {
    fs.unlink(filePath, (err) => {
      if (err && err.code !== 'ENOENT') {
        console.warn(`[server] Could not delete temp file ${filePath}: ${err.message}`);
      }
    });
  }
}

// ─── POST /api/ocr ────────────────────────────────────────────────────────────
app.post('/api/ocr', upload.single('file'), async (req, res) => {
  const file = req.file;
  const targetLang = req.body.targetLang || 'en';
  const sourcePreset = req.body.sourcePreset || 'auto';

  if (!file) {
    return res.status(400).json({
      error: 'No file received. Send a multipart/form-data request with a "file" field.',
    });
  }

  console.log(
    `\n[server] New request — file: "${file.originalname}" | mime: ${file.mimetype} | size: ${(file.size / 1024).toFixed(1)} KB | source: ${sourcePreset} | target: ${targetLang}`
  );

  try {
    let result;

    if (file.mimetype === 'application/pdf') {
      result = await processPdf(file.path, targetLang);
    } else {
      result = await processImage(file.path, targetLang, sourcePreset);
    }

    console.log(
      `[server] ✅ Done — ${result.blocks.length} blocks in ${result.processingTimeMs}ms`
    );

    res.json(result);
  } catch (err) {
    console.error('[server] ❌ Processing error:', err.message);
    res.status(500).json({
      error: err.message || 'An unexpected error occurred during OCR processing.',
    });
  } finally {
    cleanupFile(file?.path);
  }
});

// ─── GET /api/health ─────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    version: '2.0.0',
    engine: 'tesseract.js',
    languageDetection: 'franc + unicode',
    translation: 'mymemory',
    pipeline: 'codestrom',
    timestamp: new Date().toISOString(),
  });
});

// ─── Multer error handler ─────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'File too large. Maximum allowed size is 20 MB.' });
  }
  res.status(400).json({ error: err.message || 'Bad request' });
});

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log('\n' + '═'.repeat(55));
  console.log('  🌐  LinguaLens AI — OCR & Translation Backend');
  console.log('  ⚡  Pipeline: CodeStrom (Tesseract.js + franc)');
  console.log('═'.repeat(55));
  console.log(`  ✅  Server  : http://localhost:${PORT}`);
  console.log(`  📄  Frontend: http://localhost:${PORT}`);
  console.log(`  🔌  API     : http://localhost:${PORT}/api/ocr`);
  console.log(`  🏥  Health  : http://localhost:${PORT}/api/health`);
  console.log('═'.repeat(55) + '\n');
});
