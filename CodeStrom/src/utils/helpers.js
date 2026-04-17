/**
 * LinguaLens — Helpers & Utilities
 */

/** Format file size to human readable string */
export function formatFileSize(bytes) {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

/** Get confidence level class */
export function getConfidenceClass(confidence) {
  if (confidence >= 75) return 'confidence-high';
  if (confidence >= 50) return 'confidence-medium';
  return 'confidence-low';
}

/** Get confidence level label */
export function getConfidenceLabel(confidence) {
  if (confidence >= 90) return 'Excellent';
  if (confidence >= 75) return 'Good';
  if (confidence >= 50) return 'Fair';
  return 'Low';
}

/** Language-specific color for bounding boxes */
const LANG_COLORS = {
  Arabic: '#06b6d4',
  Chinese: '#8b5cf6',
  'Chinese (Mandarin)': '#8b5cf6',
  Japanese: '#f43f5e',
  'Japanese Hiragana': '#f43f5e',
  'Japanese Katakana': '#f43f5e',
  Korean: '#f59e0b',
  Devanagari: '#10b981',
  Hindi: '#10b981',
  Russian: '#3b82f6',
  Cyrillic: '#3b82f6',
  English: '#64748b',
  French: '#ec4899',
  German: '#eab308',
  Spanish: '#ef4444',
  default: '#06b6d4',
};

export function getLangColor(langName) {
  return LANG_COLORS[langName] || LANG_COLORS.default;
}

/** Create an HTML element helper */
export function el(tag, attrs = {}, ...children) {
  const element = document.createElement(tag);

  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'className') {
      element.className = value;
    } else if (key === 'style' && typeof value === 'object') {
      Object.assign(element.style, value);
    } else if (key.startsWith('on')) {
      element.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'innerHTML') {
      element.innerHTML = value;
    } else {
      element.setAttribute(key, value);
    }
  }

  for (const child of children) {
    if (typeof child === 'string') {
      element.appendChild(document.createTextNode(child));
    } else if (child instanceof Node) {
      element.appendChild(child);
    }
  }

  return element;
}

/** Debounce function */
export function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

/** Generate unique ID */
let idCounter = 0;
export function uniqueId(prefix = 'id') {
  return `${prefix}_${++idCounter}_${Date.now()}`;
}

/** Preprocess image on canvas for better OCR (grayscale + contrast) */
export function preprocessImage(imageElement) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  canvas.width = imageElement.naturalWidth || imageElement.width;
  canvas.height = imageElement.naturalHeight || imageElement.height;

  ctx.drawImage(imageElement, 0, 0);

  // Apply grayscale and slight contrast enhancement
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  for (let i = 0; i < data.length; i += 4) {
    // Convert to grayscale
    const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];

    // Slight contrast enhancement
    const contrast = 1.2;
    const factor = (259 * (contrast * 100 + 255)) / (255 * (259 - contrast * 100));
    const enhanced = Math.max(0, Math.min(255, factor * (gray - 128) + 128));

    data[i] = enhanced;
    data[i + 1] = enhanced;
    data[i + 2] = enhanced;
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

/** Syntax-highlighted JSON */
export function syntaxHighlightJSON(json) {
  if (typeof json !== 'string') {
    json = JSON.stringify(json, null, 2);
  }
  return json.replace(/("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g,
    (match) => {
      let cls = 'json-number';
      if (/^"/.test(match)) {
        if (/:$/.test(match)) {
          cls = 'json-key';
        } else {
          cls = 'json-string';
        }
      } else if (/true|false/.test(match)) {
        cls = 'json-boolean';
      } else if (/null/.test(match)) {
        cls = 'json-null';
      }
      return `<span class="${cls}">${match}</span>`;
    }
  );
}

/** Show a toast notification */
export function showToast(message, type = 'info', duration = 4000) {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = el('div', { className: 'toast-container' });
    document.body.appendChild(container);
  }

  const icons = { success: '✓', error: '✗', info: 'ℹ' };
  const toast = el('div', { className: `toast toast-${type}` },
    el('span', {}, icons[type] || ''),
    el('span', {}, message)
  );

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    toast.style.transition = 'all 0.3s ease-out';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}
