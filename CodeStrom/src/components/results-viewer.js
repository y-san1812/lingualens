/**
 * LinguaLens — Results Viewer Component
 * Side-by-side view with bounding box overlays and extracted text blocks
 */
import { el, getConfidenceClass, getLangColor } from '../utils/helpers.js';

/**
 * Draw bounding boxes on a canvas overlay.
 */
function drawBoundingBoxes(canvas, blocks, imageWidth, imageHeight) {
  const ctx = canvas.getContext('2d');
  const scaleX = canvas.width / imageWidth;
  const scaleY = canvas.height / imageHeight;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  blocks.forEach((block, idx) => {
    const { bbox, detection } = block;
    const color = getLangColor(detection?.languageName || 'default');

    const x = bbox.x0 * scaleX;
    const y = bbox.y0 * scaleY;
    const w = (bbox.x1 - bbox.x0) * scaleX;
    const h = (bbox.y1 - bbox.y0) * scaleY;

    // Draw filled rectangle
    ctx.fillStyle = color + '15';
    ctx.fillRect(x, y, w, h);

    // Draw border
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    // Draw label
    const label = `#${block.id} ${detection?.languageName || ''}`;
    ctx.font = '11px Inter, sans-serif';
    const textMetrics = ctx.measureText(label);
    const labelW = textMetrics.width + 8;
    const labelH = 18;

    ctx.fillStyle = color;
    ctx.fillRect(x, y - labelH, labelW, labelH);

    ctx.fillStyle = 'white';
    ctx.font = '11px Inter, sans-serif';
    ctx.fillText(label, x + 4, y - 5);
  });
}

export function createResultsViewer() {
  let currentBlocks = [];
  let currentImageSrc = null;
  let currentImageWidth = 0;
  let currentImageHeight = 0;
  let activeTab = 'side-by-side';
  let highlightedBlockId = null;

  // Tabs
  const tabBar = el('div', { className: 'results-tab-bar', id: 'results-tab-bar' });
  const tabs = [
    { id: 'side-by-side', label: '👁 Side-by-Side' },
    { id: 'json', label: '{ } JSON Output' },
    { id: 'export', label: '📥 Export' },
  ];

  tabs.forEach(tab => {
    const tabBtn = el('button', {
      className: `results-tab ${tab.id === activeTab ? 'active' : ''}`,
      id: `tab-${tab.id}`,
    }, tab.label);

    tabBtn.addEventListener('click', () => {
      activeTab = tab.id;
      tabBar.querySelectorAll('.results-tab').forEach(t => t.classList.remove('active'));
      tabBtn.classList.add('active');
      renderContent();
    });

    tabBar.appendChild(tabBtn);
  });

  // Stats bar
  const statsContainer = el('div', { className: 'results-stats', id: 'results-stats' });

  // Content area
  const contentArea = el('div', { id: 'results-content' });

  // Export container
  const exportContainer = el('div', { id: 'export-content' });

  function renderStats() {
    statsContainer.innerHTML = '';

    if (currentBlocks.length === 0) return;

    const totalBlocks = currentBlocks.length;
    const avgConf = Math.round(currentBlocks.reduce((s, b) => s + b.confidence, 0) / totalBlocks);
    const languages = [...new Set(currentBlocks.map(b => b.detection?.languageName).filter(Boolean))];

    const stats = [
      { label: 'Blocks', value: totalBlocks },
      { label: 'Avg Confidence', value: `${avgConf}%` },
      { label: 'Languages', value: languages.length },
    ];

    stats.forEach(stat => {
      statsContainer.appendChild(
        el('div', { className: 'results-stat' },
          el('span', {}, `${stat.label}: `),
          el('span', { className: 'results-stat-value' }, String(stat.value))
        )
      );
    });
  }

  function renderSideBySide() {
    contentArea.innerHTML = '';

    const panels = el('div', { className: 'results-panels', id: 'results-panels' });

    // LEFT: Image with bounding boxes
    const leftPanel = el('div', { className: 'results-panel' },
      el('div', { className: 'results-panel-header' },
        el('span', { className: 'results-panel-title' }, '📷 Original Document'),
      ),
      el('div', { className: 'results-panel-body', id: 'image-panel-body' })
    );

    const imageBody = leftPanel.querySelector('#image-panel-body');

    if (currentImageSrc) {
      const imageViewer = el('div', { className: 'image-viewer', id: 'image-viewer' });

      const img = el('img', {
        src: currentImageSrc,
        alt: 'Original document',
        id: 'original-image',
      });

      const bboxCanvas = el('canvas', { id: 'bbox-canvas' });

      img.onload = () => {
        // Set canvas to match displayed image dimensions
        const rect = img.getBoundingClientRect();
        bboxCanvas.width = rect.width * 2; // 2x for retina
        bboxCanvas.height = rect.height * 2;
        bboxCanvas.style.width = rect.width + 'px';
        bboxCanvas.style.height = rect.height + 'px';

        drawBoundingBoxes(bboxCanvas, currentBlocks, currentImageWidth, currentImageHeight);
      };

      imageViewer.appendChild(img);
      imageViewer.appendChild(bboxCanvas);

      // Add clickable bounding box overlays
      currentBlocks.forEach(block => {
        const { bbox } = block;
        const overlay = el('div', {
          className: 'bbox-overlay',
          id: `bbox-${block.id}`,
          style: {
            borderColor: getLangColor(block.detection?.languageName || 'default'),
          },
          title: `Block #${block.id}: ${block.detection?.languageName || 'Unknown'}`,
        });

        // Position will be set after image loads
        img.addEventListener('load', () => {
          const imgRect = img.getBoundingClientRect();
          const viewerRect = imageViewer.getBoundingClientRect();
          const scaleX = imgRect.width / currentImageWidth;
          const scaleY = imgRect.height / currentImageHeight;

          overlay.style.left = (bbox.x0 * scaleX) + 'px';
          overlay.style.top = (bbox.y0 * scaleY) + 'px';
          overlay.style.width = ((bbox.x1 - bbox.x0) * scaleX) + 'px';
          overlay.style.height = ((bbox.y1 - bbox.y0) * scaleY) + 'px';
        });

        overlay.addEventListener('click', () => highlightBlock(block.id));
        overlay.addEventListener('mouseenter', () => highlightBlock(block.id));
        overlay.addEventListener('mouseleave', () => highlightBlock(null));

        imageViewer.appendChild(overlay);
      });

      imageBody.appendChild(imageViewer);
    }

    // RIGHT: Extracted text blocks
    const rightPanel = el('div', { className: 'results-panel' },
      el('div', { className: 'results-panel-header' },
        el('span', { className: 'results-panel-title' }, '📝 Extracted & Translated Text'),
      ),
      el('div', { className: 'results-panel-body', id: 'text-panel-body' })
    );

    const textBody = rightPanel.querySelector('#text-panel-body');
    const blocksContainer = el('div', { className: 'text-blocks stagger', id: 'text-blocks' });

    currentBlocks.forEach(block => {
      const confClass = getConfidenceClass(block.confidence);
      const langColor = getLangColor(block.detection?.languageName || 'default');

      const blockEl = el('div', {
        className: 'text-block',
        id: `text-block-${block.id}`,
      },
        el('div', { className: 'text-block-header' },
          el('div', { className: 'text-block-lang' },
            el('span', { className: 'text-block-index' }, String(block.id)),
            el('span', {
              className: 'badge',
              style: { background: langColor + '20', color: langColor, border: `1px solid ${langColor}40` },
            }, block.detection?.languageName || 'Unknown'),
            block.type === 'heading'
              ? el('span', { className: 'badge badge-violet' }, '📌 Heading')
              : null,
          ),
          el('span', { className: `text-block-confidence ${confClass}` },
            `${Math.round(block.confidence)}%`
          ),
        ),
        el('div', { className: 'text-block-original' }, block.text),
      );

      // Add translation if available
      if (block.translation) {
        blockEl.appendChild(el('div', { className: 'text-block-divider' }));
        blockEl.appendChild(
          el('div', { className: 'text-block-translation-label' },
            `🔄 Translation (${block.translation.targetLang.toUpperCase()})`)
        );
        blockEl.appendChild(
          el('div', { className: 'text-block-translation' }, block.translation.text)
        );
      }

      // Add back-translation if available
      if (block.backTranslation) {
        blockEl.appendChild(
          el('div', {
            className: 'text-block-translation-label text-block-back-translation',
          }, `↩ Back-translation (${block.backTranslation.targetLang.toUpperCase()})`)
        );
        blockEl.appendChild(
          el('div', { className: 'text-block-translation' }, block.backTranslation.text)
        );
      }

      // Hover interaction
      blockEl.addEventListener('mouseenter', () => highlightBlock(block.id));
      blockEl.addEventListener('mouseleave', () => highlightBlock(null));
      blockEl.addEventListener('click', () => {
        const bbox = document.getElementById(`bbox-${block.id}`);
        if (bbox) bbox.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });

      blocksContainer.appendChild(blockEl);
    });

    textBody.appendChild(blocksContainer);

    panels.appendChild(leftPanel);
    panels.appendChild(rightPanel);
    contentArea.appendChild(panels);
  }

  function renderJSON() {
    contentArea.innerHTML = '';
    const { createJSONViewer } = window.__jsonViewer || {};
    if (createJSONViewer) {
      const viewer = createJSONViewer(currentBlocks);
      contentArea.appendChild(viewer);
    } else {
      // Inline fallback
      const jsonData = generateJSONOutput();
      const { syntaxHighlightJSON } = window.__helpers || {};
      const highlighted = syntaxHighlightJSON
        ? syntaxHighlightJSON(jsonData)
        : JSON.stringify(jsonData, null, 2);

      const viewer = el('div', { className: 'json-viewer' },
        el('div', { className: 'json-viewer-header' },
          el('h3', { className: 'results-title', style: { fontSize: 'var(--text-lg)' } }, '{ } Structured JSON Output'),
          el('div', { style: { display: 'flex', gap: 'var(--space-2)' } },
            el('button', {
              className: 'btn btn-secondary',
              id: 'copy-json-btn',
              onClick: () => {
                navigator.clipboard.writeText(JSON.stringify(jsonData, null, 2));
                import('../utils/helpers.js').then(({ showToast }) => showToast('Copied to clipboard!', 'success'));
              }
            }, '📋 Copy'),
            el('button', {
              className: 'btn btn-primary',
              id: 'download-json-btn',
              onClick: () => downloadJSON(jsonData),
            }, '💾 Download JSON'),
          )
        ),
        el('pre', { className: 'json-content', innerHTML: highlighted })
      );

      contentArea.appendChild(viewer);
    }
  }

  function renderExport() {
    contentArea.innerHTML = '';

    const jsonData = generateJSONOutput();

    const exportPanel = el('div', { className: 'export-panel' },
      el('h3', { className: 'results-title', style: { fontSize: 'var(--text-lg)', marginBottom: 'var(--space-2)' } }, '📥 Export Options'),
      el('p', { style: { color: 'var(--text-secondary)', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-4)' } },
        'Download your processed document in various formats.'
      ),
      el('div', { className: 'export-options' },
        createExportOption('📄', 'Translated PDF', 'Exported PDF with translated text preserving original layout', () => {
          exportTranslatedPDF();
        }, 'export-pdf-btn'),
        createExportOption('{ }', 'JSON Data', 'Structured JSON with all blocks, languages, and translations', () => {
          downloadJSON(jsonData);
        }, 'export-json-btn'),
        createExportOption('📋', 'Plain Text', 'Simple text file with extracted and translated content', () => {
          downloadPlainText();
        }, 'export-txt-btn'),
      )
    );

    contentArea.appendChild(exportPanel);
  }

  function createExportOption(icon, title, desc, onClick, id) {
    const option = el('div', { className: 'export-option', id, onClick },
      el('div', { className: 'export-option-icon' }, icon),
      el('div', { className: 'export-option-title' }, title),
      el('div', { className: 'export-option-desc' }, desc),
    );
    return option;
  }

  function highlightBlock(blockId) {
    // Remove previous highlights
    document.querySelectorAll('.text-block.highlighted').forEach(b => b.classList.remove('highlighted'));
    document.querySelectorAll('.bbox-overlay.highlighted').forEach(b => b.classList.remove('highlighted'));

    if (blockId !== null) {
      const textBlock = document.getElementById(`text-block-${blockId}`);
      const bboxOverlay = document.getElementById(`bbox-${blockId}`);
      if (textBlock) textBlock.classList.add('highlighted');
      if (bboxOverlay) bboxOverlay.classList.add('highlighted');
    }

    highlightedBlockId = blockId;
  }

  function generateJSONOutput() {
    return {
      document: {
        processedAt: new Date().toISOString(),
        imageWidth: currentImageWidth,
        imageHeight: currentImageHeight,
        totalBlocks: currentBlocks.length,
        detectedLanguages: [...new Set(currentBlocks.map(b => b.detection?.languageName).filter(Boolean))],
        averageConfidence: currentBlocks.length > 0
          ? Math.round(currentBlocks.reduce((s, b) => s + b.confidence, 0) / currentBlocks.length)
          : 0,
      },
      blocks: currentBlocks.map(block => ({
        id: block.id,
        type: block.type,
        text: block.text,
        language: block.detection?.languageName || 'Unknown',
        languageCode: block.detection?.language || 'und',
        script: block.detection?.script || 'Unknown',
        confidence: Math.round(block.confidence),
        boundingBox: block.bbox,
        translation: block.translation ? {
          text: block.translation.text,
          targetLanguage: block.translation.targetLang,
        } : null,
        backTranslation: block.backTranslation ? {
          text: block.backTranslation.text,
          targetLanguage: block.backTranslation.targetLang,
        } : null,
      })),
    };
  }

  function downloadJSON(data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: 'lingualens-output.json' });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    import('../utils/helpers.js').then(({ showToast }) => showToast('JSON downloaded!', 'success'));
  }

  function downloadPlainText() {
    let content = 'LinguaLens — OCR Extraction Results\n';
    content += '='.repeat(50) + '\n\n';

    currentBlocks.forEach(block => {
      content += `--- Block #${block.id} ---\n`;
      content += `Language: ${block.detection?.languageName || 'Unknown'}\n`;
      content += `Confidence: ${Math.round(block.confidence)}%\n`;
      content += `Type: ${block.type}\n\n`;
      content += `Original:\n${block.text}\n\n`;
      if (block.translation) {
        content += `Translation (${block.translation.targetLang}):\n${block.translation.text}\n\n`;
      }
      if (block.backTranslation) {
        content += `Back-translation (${block.backTranslation.targetLang}):\n${block.backTranslation.text}\n\n`;
      }
      content += '\n';
    });

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: 'lingualens-output.txt' });
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    import('../utils/helpers.js').then(({ showToast }) => showToast('Text file downloaded!', 'success'));
  }

  async function exportTranslatedPDF() {
    import('../utils/helpers.js').then(({ showToast }) => showToast('Generating PDF...', 'info'));

    try {
      const { jsPDF } = await import('jspdf');
      const html2canvas = (await import('html2canvas')).default;

      // Create a hidden container to render translated content
      const pdfContent = el('div', {
        id: 'pdf-render-content',
        style: {
          position: 'absolute',
          left: '-9999px',
          top: '0',
          width: '595px', // A4 width in px at 72dpi
          background: 'white',
          color: 'black',
          fontFamily: 'Inter, Arial, sans-serif',
          padding: '40px',
          lineHeight: '1.6',
        }
      });

      // Add title
      pdfContent.appendChild(el('h1', {
        style: { fontSize: '20px', marginBottom: '6px', color: '#111', fontWeight: '700' }
      }, 'LinguaLens — Translated Document'));
      pdfContent.appendChild(el('p', {
        style: { fontSize: '11px', color: '#666', marginBottom: '24px' }
      }, `Processed: ${new Date().toLocaleString()} · ${currentBlocks.length} blocks detected`));

      // Add blocks preserving order
      currentBlocks.forEach(block => {
        const blockDiv = el('div', {
          style: {
            marginBottom: '20px',
            padding: '12px',
            border: '1px solid #e0e0e0',
            borderRadius: '6px',
            borderLeft: `3px solid ${getLangColor(block.detection?.languageName || 'default')}`,
          }
        });

        blockDiv.appendChild(el('div', {
          style: { fontSize: '10px', color: '#888', marginBottom: '4px', fontWeight: '600' }
        }, `Block #${block.id} · ${block.detection?.languageName || 'Unknown'} · ${Math.round(block.confidence)}% confidence`));

        if (block.type === 'heading') {
          blockDiv.appendChild(el('div', {
            style: { fontSize: '16px', fontWeight: '700', color: '#222', marginBottom: '6px' }
          }, block.translation?.text || block.text));
        } else {
          blockDiv.appendChild(el('div', {
            style: { fontSize: '12px', color: '#333', marginBottom: '6px' }
          }, block.translation?.text || block.text));
        }

        blockDiv.appendChild(el('div', {
          style: { fontSize: '10px', color: '#999', fontStyle: 'italic' }
        }, `Original: ${block.text.substring(0, 150)}${block.text.length > 150 ? '...' : ''}`));

        pdfContent.appendChild(blockDiv);
      });

      document.body.appendChild(pdfContent);

      const canvas = await html2canvas(pdfContent, { scale: 2, useCORS: true });
      document.body.removeChild(pdfContent);

      const pdf = new jsPDF('p', 'mm', 'a4');
      const imgData = canvas.toDataURL('image/png');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

      // Handle multi-page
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

      pdf.save('lingualens-translated.pdf');
      import('../utils/helpers.js').then(({ showToast }) => showToast('PDF downloaded!', 'success'));
    } catch (err) {
      console.error('PDF export error:', err);
      import('../utils/helpers.js').then(({ showToast }) => showToast('PDF export failed: ' + err.message, 'error'));
    }
  }

  function renderContent() {
    switch (activeTab) {
      case 'side-by-side': renderSideBySide(); break;
      case 'json': renderJSON(); break;
      case 'export': renderExport(); break;
    }
  }

  // Expose syntax highlight helper globally for JSON view
  import('../utils/helpers.js').then(({ syntaxHighlightJSON }) => {
    window.__helpers = { syntaxHighlightJSON };
  });

  const section = el('section', {
    className: 'results-section',
    id: 'results-section',
    style: { display: 'none' },
  },
    el('div', { className: 'container' },
      el('div', { className: 'results-toolbar' },
        el('div', { className: 'results-toolbar-left' },
          el('h2', { className: 'results-title gradient-text' }, '📊 Results'),
          statsContainer,
        ),
      ),
      tabBar,
      contentArea,
    )
  );

  return {
    element: section,

    setData(blocks, imageSrc, imageWidth, imageHeight) {
      currentBlocks = blocks;
      currentImageSrc = imageSrc;
      currentImageWidth = imageWidth;
      currentImageHeight = imageHeight;

      section.style.display = '';
      renderStats();
      activeTab = 'side-by-side';
      tabBar.querySelectorAll('.results-tab').forEach((t, i) => {
        t.classList.toggle('active', i === 0);
      });
      renderContent();
    },

    hide() {
      section.style.display = 'none';
    },

    getBlocks: () => currentBlocks,
  };
}
