/* ═══════════════════════════════════════════
   app.js — LinguaLens AI
   Real OCR + Translation integration
   ═══════════════════════════════════════════ */

// Backend base URL — automatically points to the Express server.
// Works whether you open via file:// (falls back to localhost) or via the server.
const API_BASE =
  window.location.protocol === 'file:'
    ? 'http://localhost:3001'
    : '';        // same-origin when served by Express

/* ─── Navbar scroll behavior ─── */
const navbar = document.getElementById('navbar');
window.addEventListener('scroll', () => {
  navbar.classList.toggle('scrolled', window.scrollY > 40);
});

/* ─── Mobile hamburger ─── */
const hamburger = document.getElementById('nav-hamburger');
const navLinks = document.getElementById('nav-links');
hamburger?.addEventListener('click', () => {
  navLinks.classList.toggle('mobile-open');
});
navLinks?.querySelectorAll('a').forEach((a) => {
  a.addEventListener('click', () => navLinks.classList.remove('mobile-open'));
});

/* ─── Particle Canvas ─── */
(function initParticles() {
  const canvas = document.getElementById('particles-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const COUNT = 60;
  let particles = [];

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  function rand(min, max) { return Math.random() * (max - min) + min; }

  function createParticle() {
    return {
      x: rand(0, canvas.width),
      y: rand(0, canvas.height),
      r: rand(0.5, 2.5),
      vx: rand(-0.4, 0.4),
      vy: rand(-0.4, 0.4),
      alpha: rand(0.1, 0.5),
    };
  }

  for (let i = 0; i < COUNT; i++) particles.push(createParticle());

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach((p) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(99,102,241,${p.alpha})`;
      ctx.fill();
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0 || p.x > canvas.width) p.vx *= -1;
      if (p.y < 0 || p.y > canvas.height) p.vy *= -1;
    });
    // Connections
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const dx = particles[i].x - particles[j].x;
        const dy = particles[i].y - particles[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 120) {
          ctx.beginPath();
          ctx.moveTo(particles[i].x, particles[i].y);
          ctx.lineTo(particles[j].x, particles[j].y);
          ctx.strokeStyle = `rgba(99,102,241,${0.08 * (1 - dist / 120)})`;
          ctx.lineWidth = 0.5;
          ctx.stroke();
        }
      }
    }
    requestAnimationFrame(draw);
  }
  draw();
})();

/* ─── Counter animation ─── */
function animateCounter(el, target, duration = 1600) {
  let start = 0;
  const step = (timestamp) => {
    if (!start) start = timestamp;
    const progress = Math.min((timestamp - start) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 4);
    el.textContent = Math.floor(eased * target);
    if (progress < 1) requestAnimationFrame(step);
    else el.textContent = target;
  };
  requestAnimationFrame(step);
}

/* ─── Scroll reveal + counter trigger ─── */
let countersTriggered = false;
function onScroll() {
  document.querySelectorAll('[data-reveal]').forEach((el) => {
    if (el.getBoundingClientRect().top < window.innerHeight - 60) {
      el.classList.add('revealed');
    }
  });
  if (!countersTriggered) {
    const statsEl = document.getElementById('hero-stats');
    if (statsEl && statsEl.getBoundingClientRect().top < window.innerHeight) {
      countersTriggered = true;
      document.querySelectorAll('.stat-num').forEach((el) => {
        animateCounter(el, parseInt(el.dataset.target, 10));
      });
    }
  }
}

/* ─── DOMContentLoaded init ─── */
document.addEventListener('DOMContentLoaded', () => {
  // Wire up scroll-reveal on key card elements
  ['.problem-card', '.feature-card', '.step-item', '.script-card', '.output-desc', '.output-code-wrap', '.cta-card']
    .forEach((sel) => {
      document.querySelectorAll(sel).forEach((el, i) => {
        el.setAttribute('data-reveal', '');
        el.style.transitionDelay = `${i * 80}ms`;
      });
    });

  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  renderSampleJSON();
  setupDemo();
  setupToggleViews();
  setupCopyBtns();
});

/* ═══════════════════════════════════════════
   STATIC SAMPLE JSON (output section)
   ═══════════════════════════════════════════ */
const sampleData = {
  document: 'contract_2024.pdf',
  page: 1,
  source: 'tesseract',
  blocks: [
    {
      block_id: 'blk_001', type: 'heading',
      language: 'zh', language_name: 'Chinese', direction: 'ltr',
      confidence: 0.978,
      bbox: { x: 42, y: 58, width: 310, height: 34 },
      text: '合同条款与条件',
      translation: 'Contract Terms and Conditions',
    },
    {
      block_id: 'blk_002', type: 'paragraph',
      language: 'ar', language_name: 'Arabic', direction: 'rtl',
      confidence: 0.961,
      bbox: { x: 42, y: 108, width: 480, height: 72 },
      text: 'يُعدّ هذا العقد اتفاقاً ملزماً بين الطرفين المذكورين.',
      translation: 'This contract is a binding agreement between the two parties mentioned.',
    },
    {
      block_id: 'blk_003', type: 'paragraph',
      language: 'hi', language_name: 'Hindi', direction: 'ltr',
      confidence: 0.944,
      bbox: { x: 42, y: 198, width: 480, height: 54 },
      text: 'इस अनुबंध की शर्तें दोनों पक्षों पर बाध्यकारी हैं।',
      translation: 'The terms of this contract are binding on both parties.',
    },
    {
      block_id: 'blk_004', type: 'table_cell',
      language: 'ja', language_name: 'Japanese', direction: 'ltr',
      confidence: 0.987,
      bbox: { x: 42, y: 280, width: 220, height: 26 },
      text: '契約期間：2年間',
      translation: 'Contract period: 2 years',
    },
  ],
  processingTimeMs: 487,
};

function syntaxHighlight(json) {
  return json.replace(
    /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g,
    (match) => {
      let cls = 'json-num';
      if (/^"/.test(match))      cls = /:$/.test(match) ? 'json-key' : 'json-str';
      else if (/true|false/.test(match)) cls = 'json-bool';
      else if (/null/.test(match))       cls = 'json-null';
      return `<span class="${cls}">${match}</span>`;
    }
  );
}

function renderSampleJSON() {
  const el = document.getElementById('sample-json-output');
  if (el) el.innerHTML = syntaxHighlight(JSON.stringify(sampleData, null, 2));
}

/* ═══════════════════════════════════════════
   CANVAS HELPERS
   ═══════════════════════════════════════════ */

const BLOCK_COLORS = [
  '#6366f1', '#8b5cf6', '#ec4899', '#06b6d4',
  '#f59e0b', '#10b981', '#ef4444', '#3b82f6',
];

/**
 * Draw the uploaded image on the OCR canvas and overlay real bounding boxes.
 * Scales image to fit the viewer pane while keeping bbox coordinates aligned.
 */
function drawRealOcrCanvas(fileURL, blocks) {
  const canvas = document.getElementById('ocr-canvas');
  const ctx = canvas.getContext('2d');
  const img = new Image();

  img.onload = () => {
    const MAX_W = 520;
    const scale = img.naturalWidth > MAX_W ? MAX_W / img.naturalWidth : 1;

    canvas.width  = Math.round(img.naturalWidth  * scale);
    canvas.height = Math.round(img.naturalHeight * scale);

    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    blocks.forEach((block, i) => {
      if (!block.bbox) return;

      const color = block.color || BLOCK_COLORS[i % BLOCK_COLORS.length];
      const { x, y, width, height } = block.bbox;
      const bx = x * scale, by = y * scale, bw = width * scale, bh = height * scale;

      // Glow
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.shadowBlur = 0;

      // Fill tint
      ctx.fillStyle = color + '22';
      ctx.fillRect(bx, by, bw, bh);

      // Language label pill
      const label = block.language_name || block.language || '';
      const labelW = label.length * 6 + 14;
      const labelH = 16;
      const labelY = by > 20 ? by - labelH - 2 : by + 2;

      ctx.fillStyle = color;
      if (ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(bx, labelY, labelW, labelH, 4);
        ctx.fill();
      } else {
        ctx.fillRect(bx, labelY, labelW, labelH);
      }

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px Outfit, sans-serif';
      ctx.fillText(label, bx + 5, labelY + 11);
    });

    URL.revokeObjectURL(fileURL);
  };

  img.onerror = () => {
    console.warn('[canvas] Could not load image for annotation overlay');
  };

  img.src = fileURL;
}

/**
 * Draw a placeholder canvas for PDF files (no image available).
 */
function drawPdfPlaceholder(data) {
  const canvas = document.getElementById('ocr-canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = 520;
  canvas.height = 380;

  // Background
  ctx.fillStyle = '#12152a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Paper card
  const cx = canvas.width / 2;
  ctx.fillStyle = '#1e2140';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(cx - 90, 60, 180, 240, 12);
  else ctx.rect(cx - 90, 60, 180, 240);
  ctx.fill();

  // PDF header stripe
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(cx - 90, 60, 180, 48, [12, 12, 0, 0]);
  else ctx.rect(cx - 90, 60, 180, 48);
  ctx.fill();

  // PDF label
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PDF', cx, 94);

  // Lines (simulate text rows)
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  [132, 148, 164, 182, 198, 214, 232, 248].forEach((y, i) => {
    ctx.fillRect(cx - 70, y, i % 3 === 2 ? 100 : 140, 6);
  });

  // Info text
  ctx.fillStyle = '#94a3b8';
  ctx.font = '13px Outfit, sans-serif';
  ctx.fillText(`${data.pageCount ?? '?'} page(s) — text extracted`, cx, 330);
  ctx.fillStyle = '#6366f1';
  ctx.font = '600 12px Outfit, sans-serif';
  ctx.fillText('No image preview for digital PDFs', cx, 352);
}

/* ═══════════════════════════════════════════
   EXTRACTED BLOCKS RENDERER
   ═══════════════════════════════════════════ */
function renderExtractedBlocks(blocks) {
  const container = document.getElementById('extracted-blocks');
  if (!container) return;
  container.innerHTML = '';

  if (!blocks || blocks.length === 0) {
    container.innerHTML = `
      <div style="text-align:center;padding:40px 20px;color:#94a3b8;font-size:0.9rem;">
        <div style="font-size:2rem;margin-bottom:12px;">🔍</div>
        No text blocks were detected.<br>Try a clearer or higher-resolution image.
      </div>`;
    return;
  }

  blocks.forEach((block, i) => {
    const color = block.color || BLOCK_COLORS[i % BLOCK_COLORS.length];
    const confidence = typeof block.confidence === 'number'
      ? `${Math.round(block.confidence * 100)}%`
      : '—';
    const typeLabel = (block.type || 'paragraph').replace('_', ' ');
    const original = escapeHtml(block.text || '');
    const translated = escapeHtml(block.translation || block.text || '');
    const langName = block.language_name || block.language || 'Unknown';
    const isAlreadyEnglish = block.language === 'en' && !block.translation;

    const div = document.createElement('div');
    div.className = 'extracted-block';
    div.style.setProperty('--block-color', color);
    div.style.animationDelay = `${i * 80}ms`;

    div.innerHTML = `
      <div class="eb-header">
        <span class="eb-lang">${escapeHtml(langName)}</span>
        <span class="eb-type">${typeLabel}</span>
        <span class="eb-confidence">✓ ${confidence}</span>
      </div>
      <div class="eb-original" dir="${block.direction || 'ltr'}">${original}</div>
      ${isAlreadyEnglish
        ? ''
        : `<div class="eb-translated"><em>→ EN:</em> ${translated}</div>`
      }`;

    container.appendChild(div);
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ═══════════════════════════════════════════
   PROCESSING STATE MANAGER
   ═══════════════════════════════════════════ */
const STEP_LABELS = [
  'Uploading file…',
  'Preprocessing image…',
  'Running OCR engine…',
  'Detecting languages…',
  'Translating blocks…',
  'Structuring output…',
];

function setProcessingStep(steps, activeIndex) {
  steps.forEach((el, i) => {
    el.classList.remove('active', 'done');
    if (i < activeIndex)       el.classList.add('done');
    else if (i === activeIndex) el.classList.add('active');
  });
}

function showProcessingError(msg) {
  const overlay = document.getElementById('processing-overlay');
  if (!overlay) return;

  overlay.innerHTML = `
    <div class="po-inner">
      <div style="font-size:2.5rem;margin-bottom:16px;">⚠️</div>
      <p style="color:#f87171;font-weight:700;font-size:1rem;text-align:center;max-width:340px;margin-bottom:20px;">
        ${escapeHtml(msg)}
      </p>
      <button
        id="po-dismiss-btn"
        class="btn btn-ghost"
        style="font-size:0.85rem;padding:8px 20px;">
        ← Try Again
      </button>
    </div>`;

  document.getElementById('po-dismiss-btn')?.addEventListener('click', resetDemo);
}

/* ═══════════════════════════════════════════
   DEMO SETUP — REAL API INTEGRATION
   ═══════════════════════════════════════════ */

// Module-level state (accessible to export handlers)
let _lastOcrResult = null;
let _lastFileName  = 'document';

function resetDemo() {
  const uploadPanel   = document.getElementById('demo-upload-panel');
  const resultsPanel  = document.getElementById('demo-results');
  const processingOverlay = document.getElementById('processing-overlay');
  const fileInput     = document.getElementById('file-input');

  if (resultsPanel)  resultsPanel.style.display = 'none';
  if (uploadPanel)   uploadPanel.style.display  = 'flex';
  if (processingOverlay) {
    // Reset overlay HTML back to its original spinner state
    processingOverlay.style.display = 'none';
    processingOverlay.innerHTML = `
      <div class="po-inner">
        <div class="po-spinner"></div>
        <div class="po-steps" id="po-steps">
          ${STEP_LABELS.map((label, i) => `
            <div class="po-step" id="po-step-${i + 1}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
              ${label}
            </div>`).join('')}
        </div>
      </div>`;
  }

  if (fileInput) fileInput.value = '';

  const extracted = document.getElementById('extracted-blocks');
  const jsonOut   = document.getElementById('json-output');
  if (extracted) extracted.innerHTML = '';
  if (jsonOut)   jsonOut.textContent = '';

  // Reset view toggle
  document.getElementById('demo-viewer-sidebyside')?.style && (
    document.getElementById('demo-viewer-sidebyside').style.display = ''
  );
  document.getElementById('demo-viewer-json')?.style && (
    document.getElementById('demo-viewer-json').style.display = 'none'
  );
  document.getElementById('tg-sidebyside')?.classList.add('active');
  document.getElementById('tg-json')?.classList.remove('active');

  _lastOcrResult = null;
  _lastFileName  = 'document';
}

function setupDemo() {
  const dropZone        = document.getElementById('demo-drop-zone');
  const fileInput       = document.getElementById('file-input');
  const uploadPanel     = document.getElementById('demo-upload-panel');
  const resultsPanel    = document.getElementById('demo-results');
  const processingOverlay = document.getElementById('processing-overlay');
  const resetBtn        = document.getElementById('reset-demo-btn');
  const exportJsonBtn   = document.getElementById('export-json-btn');
  const exportPdfBtn    = document.getElementById('export-pdf-btn');

  /* ── Core upload + OCR handler ───────────────────────────────────────── */
  async function handleFile(file) {
    // Validate on client before sending
    const MAX_MB = 20;
    if (file.size > MAX_MB * 1024 * 1024) {
      showToast(`File too large. Maximum size is ${MAX_MB} MB.`, 'error');
      return;
    }

    _lastFileName = file.name;
    document.getElementById('demo-filename').textContent = file.name;

    // Show results panel with processing overlay
    uploadPanel.style.display        = 'none';
    resultsPanel.style.display       = 'flex';
    processingOverlay.style.display  = 'flex';

    const steps = Array.from(document.querySelectorAll('.po-step'));
    steps.forEach((s) => s.classList.remove('active', 'done'));
    setProcessingStep(steps, 0); // Step 0: Uploading

    const targetLang = document.getElementById('target-language')?.value || 'en';

    try {
      // Build FormData
      const formData = new FormData();
      formData.append('file', file);
      formData.append('targetLang', targetLang);

      // Advance steps while waiting for response
      setProcessingStep(steps, 1); // Preprocessing
      await sleep(400);
      setProcessingStep(steps, 2); // OCR

      const response = await fetch(`${API_BASE}/api/ocr`, {
        method: 'POST',
        body: formData,
      });

      setProcessingStep(steps, 3); // Language detection

      if (!response.ok) {
        let errMsg = `Server error ${response.status}`;
        try {
          const errBody = await response.json();
          errMsg = errBody.error || errMsg;
        } catch { /* ignore */ }
        throw new Error(errMsg);
      }

      const data = await response.json();
      _lastOcrResult = data;

      setProcessingStep(steps, 4); // Translating
      await sleep(300);
      setProcessingStep(steps, 5); // Structuring
      await sleep(250);

      // ── Render results ───────────────────────────────────────────────
      processingOverlay.style.display = 'none';

      if (data.isPdf) {
        drawPdfPlaceholder(data);
      } else {
        const imgURL = URL.createObjectURL(file);
        drawRealOcrCanvas(imgURL, data.blocks);
      }

      renderExtractedBlocks(data.blocks);

      // Populate JSON view
      const jsonOut = document.getElementById('json-output');
      if (jsonOut) {
        const display = buildExportPayload(data);
        jsonOut.innerHTML = syntaxHighlight(JSON.stringify(display, null, 2));
      }

    } catch (err) {
      console.error('[demo] handleFile error:', err);
      showProcessingError(
        err.message.includes('Failed to fetch')
          ? '⚡ Cannot reach the backend server.\n\nRun: cd backend && npm start\nThen reload this page.'
          : err.message
      );
    }
  }

  /* ── File input handlers ─────────────────────────────────────────────── */
  fileInput?.addEventListener('change', (e) => {
    if (e.target.files.length) handleFile(e.target.files[0]);
  });

  dropZone?.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });
  dropZone?.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
  dropZone?.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  });

  /* ── Reset ───────────────────────────────────────────────────────────── */
  resetBtn?.addEventListener('click', resetDemo);

  /* ── Export JSON ─────────────────────────────────────────────────────── */
  exportJsonBtn?.addEventListener('click', () => {
    if (!_lastOcrResult) {
      showToast('Process a file first to export JSON.', 'info');
      return;
    }
    const payload = buildExportPayload(_lastOcrResult);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href  = URL.createObjectURL(blob);
    a.download = `${_lastFileName.replace(/\.[^.]+$/, '')}_ocr.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('JSON exported successfully!', 'success');
  });

  /* ── Export PDF ─────────────────────────────────────────────────────── */
  exportPdfBtn?.addEventListener('click', async () => {
    if (!_lastOcrResult || !_lastOcrResult.blocks || _lastOcrResult.blocks.length === 0) {
      showToast('Process a document first to export PDF.', 'info');
      return;
    }
    showToast('Generating PDF... This may take a few seconds.', 'info');
    
    try {
      if (!window.jspdf || !window.html2canvas) {
        throw new Error('PDF libraries are still loading. Please try again in a moment.');
      }
      
      const { jsPDF } = window.jspdf;
      
      const pdfContent = document.createElement('div');
      pdfContent.style.position = 'absolute';
      pdfContent.style.left = '-9999px';
      pdfContent.style.top = '0';
      pdfContent.style.width = '595px';
      pdfContent.style.background = 'white';
      pdfContent.style.color = 'black';
      pdfContent.style.fontFamily = 'Outfit, Arial, sans-serif';
      pdfContent.style.padding = '40px';
      pdfContent.style.lineHeight = '1.6';
      
      const title = document.createElement('h1');
      title.style.fontSize = '20px';
      title.style.marginBottom = '6px';
      title.style.color = '#111';
      title.style.fontWeight = '700';
      title.textContent = 'LinguaLens — Translated Document';
      pdfContent.appendChild(title);
      
      const metadata = document.createElement('p');
      metadata.style.fontSize = '11px';
      metadata.style.color = '#666';
      metadata.style.marginBottom = '24px';
      metadata.textContent = `Processed: ${new Date().toLocaleString()} · ${_lastOcrResult.blocks.length} blocks`;
      pdfContent.appendChild(metadata);
      
      _lastOcrResult.blocks.forEach(block => {
        const blockDiv = document.createElement('div');
        blockDiv.style.marginBottom = '20px';
        blockDiv.style.padding = '12px';
        blockDiv.style.border = '1px solid #e0e0e0';
        blockDiv.style.borderRadius = '6px';
        blockDiv.style.borderLeft = `3px solid ${block.color || '#6366f1'}`;
        
        const blockMeta = document.createElement('div');
        blockMeta.style.fontSize = '10px';
        blockMeta.style.color = '#888';
        blockMeta.style.marginBottom = '4px';
        blockMeta.style.fontWeight = '600';
        blockMeta.textContent = `Block #${block.block_id || ''} · ${block.language_name || 'Unknown'} · ${Math.round((block.confidence || 0) * 100)}% confidence`;
        blockDiv.appendChild(blockMeta);
        
        const mainText = document.createElement('div');
        mainText.style.fontSize = block.type === 'heading' ? '16px' : '12px';
        mainText.style.fontWeight = block.type === 'heading' ? '700' : '400';
        mainText.style.color = block.type === 'heading' ? '#222' : '#333';
        mainText.style.marginBottom = '6px';
        mainText.textContent = block.translation || block.text;
        blockDiv.appendChild(mainText);
        
        const oriText = document.createElement('div');
        oriText.style.fontSize = '10px';
        oriText.style.color = '#999';
        oriText.style.fontStyle = 'italic';
        const txt = block.text || '';
        oriText.textContent = `Original: ${txt.substring(0, 150)}${txt.length > 150 ? '...' : ''}`;
        blockDiv.appendChild(oriText);
        
        pdfContent.appendChild(blockDiv);
      });
      
      document.body.appendChild(pdfContent);
      
      const canvas = await html2canvas(pdfContent, { scale: 2, useCORS: true });
      document.body.removeChild(pdfContent);
      
      const pdf = new jsPDF('p', 'mm', 'a4');
      const imgData = canvas.toDataURL('image/png');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      
      const pageHeight = pdf.internal.pageSize.getHeight();
      let heightLeft = pdfHeight;
      let position = 0;
      
      pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, pdfHeight);
      heightLeft -= pageHeight;
      
      while (heightLeft > 0) {
        position -= pageHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, pdfHeight);
        heightLeft -= pageHeight;
      }
      
      let outName = 'lingualens-translated.pdf';
      if (_lastFileName) {
        outName = `${_lastFileName.replace(/\.[^.]+$/, '')}-translated.pdf`;
      }
      
      pdf.save(outName);
      showToast('PDF exported successfully!', 'success');
      
    } catch (err) {
      console.error('PDF export error:', err);
      showToast('PDF export failed: ' + err.message, 'error');
    }
  });
}

/* ─── Build clean export payload ─────────────────────────────────────────── */
function buildExportPayload(data) {
  return {
    document: _lastFileName,
    source: data.source || 'tesseract',
    processingTimeMs: data.processingTimeMs,
    pageCount: data.pageCount || 1,
    blocks: (data.blocks || []).map(({ block_id, type, language, language_name, direction, confidence, bbox, text, translation }) => ({
      block_id, type, language, language_name, direction,
      confidence,
      bbox,
      original_text: text,
      translation,
    })),
  };
}

/* ─── Toggle views (side-by-side ↔ JSON) ──────────────────────────────────── */
function setupToggleViews() {
  const btnSide = document.getElementById('tg-sidebyside');
  const btnJson = document.getElementById('tg-json');
  const sideView = document.getElementById('demo-viewer-sidebyside');
  const jsonView = document.getElementById('demo-viewer-json');

  btnSide?.addEventListener('click', () => {
    btnSide.classList.add('active');
    btnJson.classList.remove('active');
    if (sideView) sideView.style.display = '';
    if (jsonView) jsonView.style.display = 'none';
  });

  btnJson?.addEventListener('click', () => {
    btnJson.classList.add('active');
    btnSide.classList.remove('active');
    if (sideView) sideView.style.display = 'none';
    if (jsonView) jsonView.style.display = 'block';
  });
}

/* ─── Copy buttons ─────────────────────────────────────────────────────────── */
function setupCopyBtns() {
  const cwCopy = document.getElementById('cw-copy');
  const copyJsonBtn = document.getElementById('copy-json-btn');

  function copySampleJSON() {
    navigator.clipboard
      .writeText(JSON.stringify(sampleData, null, 2))
      .then(() => showToast('Sample JSON copied!', 'success'))
      .catch(() => showToast('Copy failed — please select and copy manually.', 'error'));
  }

  cwCopy?.addEventListener('click', copySampleJSON);
  copyJsonBtn?.addEventListener('click', copySampleJSON);

  document.getElementById('schema-btn')?.addEventListener('click', () => {
    showToast('Full API schema docs — use GET /api/health to check server status.', 'info');
  });
}

/* ─── Toast Notification ─────────────────────────────────────────────────────
   Types: 'success' | 'error' | 'info'
─────────────────────────────────────────────────────────────────────────────── */
function showToast(msg, type = 'info') {
  const existing = document.querySelector('.toast-notification');
  if (existing) existing.remove();

  const borderColors = { success: '#10b981', error: '#ef4444', info: '#6366f1' };
  const borderColor  = borderColors[type] || borderColors.info;

  const toast = document.createElement('div');
  toast.className = 'toast-notification';
  toast.textContent = msg;
  toast.style.cssText = `
    position:fixed; bottom:32px; left:50%; transform:translateX(-50%) translateY(20px);
    background:linear-gradient(135deg,#1e2040,#252850);
    border:1px solid ${borderColor}55;
    border-left: 3px solid ${borderColor};
    color:#e2e8f0; padding:14px 24px; border-radius:12px;
    font-size:0.88rem; font-family:'Outfit',sans-serif; font-weight:500;
    z-index:9999; box-shadow:0 10px 40px rgba(0,0,0,.5);
    opacity:0; transition:all .3s ease;
    max-width:420px; text-align:center; white-space:pre-line;
  `;
  document.body.appendChild(toast);

  requestAnimationFrame(() => {
    toast.style.opacity = '1';
    toast.style.transform = 'translateX(-50%) translateY(0)';
  });

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(-50%) translateY(20px)';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

/* ─── Utility: sleep ────────────────────────────────────────────────────────── */
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/* ─── Active nav link highlight on scroll ────────────────────────────────────── */
const SECTIONS = ['home', 'problem', 'features', 'how-it-works', 'demo', 'languages', 'output'];
window.addEventListener('scroll', () => {
  let current = '';
  SECTIONS.forEach((id) => {
    const el = document.getElementById(id);
    if (el && window.scrollY + 200 >= el.offsetTop) current = id;
  });
  document.querySelectorAll('.nav-links a').forEach((a) => {
    a.style.color = a.getAttribute('href') === `#${current}` ? '#a78bfa' : '';
  });
}, { passive: true });

/* ─── Feature card micro-animations ─────────────────────────────────────────── */
document.querySelectorAll('.ml-block').forEach((el) => {
  el.addEventListener('mouseenter', () => {
    el.style.boxShadow = `0 0 16px ${el.style.getPropertyValue('--bc')}55`;
  });
  el.addEventListener('mouseleave', () => {
    el.style.boxShadow = '';
  });
});
