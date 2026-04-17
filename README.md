# LinguaLens AI — Setup & Run Guide

## Prerequisites

- **Node.js** v18 or later → [nodejs.org](https://nodejs.org)
- **npm** (bundled with Node)
- Internet connection (first run downloads Tesseract language packs ~20–150 MB, cached after)

---

## Quick Start

```bash
# 1. Navigate to the backend directory
cd "d:\New folder\backend"

# 2. Install dependencies
npm install

# 3. Start the server
npm start
```

Then open → **http://localhost:3001**

The server serves the entire frontend automatically — no second process needed.

---

## Directory Structure

```
New folder/
├── index.html          ← Frontend UI
├── styles.css          ← Styling
├── app.js              ← Frontend logic (real API calls)
└── backend/
    ├── server.js       ← Express server (port 3001)
    ├── package.json
    ├── .env.example    ← Copy to .env for config
    ├── tessdata/       ← Auto-created: Tesseract language pack cache
    ├── uploads/        ← Auto-created: temporary file storage (auto-cleaned)
    └── utils/
        ├── langDetect.js   ← Unicode-range language detection
        ├── translate.js    ← MyMemory / Google Translate API
        └── ocrEngine.js    ← Two-pass Tesseract OCR + block parsing
```

---

## Supported File Types

| Format | OCR Method | Bounding Boxes |
|--------|-----------|----------------|
| PNG, JPG, JPEG | Tesseract.js | ✅ Yes |
| TIFF, WEBP, BMP | Tesseract.js | ✅ Yes |
| HEIC | Tesseract.js | ✅ Yes |
| PDF (digital/text) | pdf-parse | ❌ No (text-only) |
| PDF (scanned) | Not supported — export as image | — |

---

## Supported Languages / Scripts

| Script | Languages | Accuracy |
|--------|-----------|---------|
| Arabic / RTL | Arabic, Persian, Urdu | ~97% |
| CJK | Chinese, Japanese, Korean | ~96% |
| Devanagari | Hindi, Marathi, Sanskrit | ~95% |
| Cyrillic | Russian, Bulgarian, Serbian | ~98% |
| Latin Extended | English, French, German, Spanish… | ~99% |
| Greek, Hebrew, Thai | Respective languages | ~96% |

> **First run note:** Tesseract downloads language packs on-demand and caches them in `backend/tessdata/`. The first request may take 30–120 seconds depending on your internet speed. Subsequent requests are fast.

---

## Configuration (Optional)

Copy `.env.example` to `.env` in the backend directory:

```bash
copy .env.example .env
```

### Upgrade to Google Translate

Add your key to `.env`:
```
GOOGLE_TRANSLATE_API_KEY=your_key_here
```

Get one at: https://console.cloud.google.com/apis/library/translate.googleapis.com

### Upgrade to Google Vision OCR

```
GOOGLE_VISION_API_KEY=your_key_here
```

Get one at: https://console.cloud.google.com/apis/library/vision.googleapis.com

---

## API Reference

### `POST /api/ocr`

Upload a file for OCR + language detection + translation.

**Request:** `multipart/form-data`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `file` | File | ✅ | Image or PDF (max 20 MB) |
| `targetLang` | string | Optional | ISO 639-1 target language (default: `en`) |

**Response:**
```json
{
  "blocks": [
    {
      "block_id": "blk_001",
      "type": "heading",
      "language": "ar",
      "language_name": "Arabic",
      "direction": "rtl",
      "confidence": 0.97,
      "bbox": { "x": 42, "y": 58, "width": 310, "height": 34 },
      "text": "مرحباً بالعالم",
      "translation": "Hello World"
    }
  ],
  "processingTimeMs": 2340,
  "source": "tesseract",
  "imageWidth": 1240,
  "imageHeight": 1754
}
```

### `GET /api/health`

Check server status and configuration.

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `Cannot reach backend server` | Run `npm start` in the `backend/` folder |
| First OCR takes very long | Language packs downloading — wait once, then cached |
| Arabic/Hindi not OCR'd correctly | Ensure second pass ran; check console for `[ocr] Required packs` |
| PDF shows "scanned PDF" error | Export page as PNG/JPG and upload the image |
| MyMemory quota exceeded | Add `GOOGLE_TRANSLATE_API_KEY` to `.env` |
| Port 3001 in use | Set `PORT=3002` in `.env` |

---

## Development Mode (hot reload)

```bash
npm run dev
```

Requires nodemon (already in devDependencies).
