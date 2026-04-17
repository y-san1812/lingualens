/**
 * LinguaLens — Upload Zone Component
 * Drag & drop file upload with visual feedback
 */
import { el, formatFileSize } from '../utils/helpers.js';
import { isPDF } from '../core/pdf-parser.js';

const ACCEPTED_TYPES = [
  'image/png', 'image/jpeg', 'image/jpg', 'image/webp',
  'image/bmp', 'image/tiff', 'application/pdf'
];

const ACCEPTED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.tiff', '.tif', '.pdf'];

export function createUploadZone(onFileSelected) {
  let selectedFile = null;

  const fileInput = el('input', {
    type: 'file',
    accept: ACCEPTED_EXTENSIONS.join(','),
    style: { display: 'none' },
    id: 'file-input',
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
      handleFile(e.target.files[0]);
    }
  });

  const dropzone = el('div', {
    className: 'upload-dropzone',
    id: 'upload-dropzone',
  },
    el('div', { className: 'upload-icon' }, '📄'),
    el('div', { className: 'upload-text-primary' }, 'Drop your document here'),
    el('div', {
      className: 'upload-text-secondary',
      innerHTML: 'or <span>click to browse</span> · Images & PDFs supported'
    }),
    el('div', { className: 'upload-formats' },
      ...ACCEPTED_EXTENSIONS.map(ext =>
        el('span', { className: 'upload-format-tag' }, ext)
      )
    )
  );

  // Click to browse
  dropzone.addEventListener('click', () => fileInput.click());

  // Drag & drop handlers
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.add('drag-over');
  });

  dropzone.addEventListener('dragleave', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.remove('drag-over');
  });

  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropzone.classList.remove('drag-over');

    if (e.dataTransfer.files.length > 0) {
      handleFile(e.dataTransfer.files[0]);
    }
  });

  const previewContainer = el('div', { id: 'upload-preview-container' });

  function handleFile(file) {
    // Validate file type
    const ext = '.' + file.name.split('.').pop().toLowerCase();
    if (!ACCEPTED_EXTENSIONS.includes(ext) && !ACCEPTED_TYPES.includes(file.type)) {
      import('../utils/helpers.js').then(({ showToast }) => {
        showToast('Unsupported file format. Please use images or PDFs.', 'error');
      });
      return;
    }

    // Validate file size (max 50MB)
    if (file.size > 50 * 1024 * 1024) {
      import('../utils/helpers.js').then(({ showToast }) => {
        showToast('File too large. Maximum size is 50MB.', 'error');
      });
      return;
    }

    selectedFile = file;
    showPreview(file);
    onFileSelected(file);
  }

  function showPreview(file) {
    previewContainer.innerHTML = '';

    const isPdf = isPDF(file);
    const thumbnail = isPdf
      ? el('div', {
          className: 'upload-preview-thumb',
          style: { display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', background: 'var(--bg-tertiary)' }
        }, '📑')
      : el('img', {
          className: 'upload-preview-thumb',
          src: URL.createObjectURL(file),
          alt: 'Preview',
        });

    const removeBtn = el('button', {
      className: 'btn btn-ghost btn-icon',
      title: 'Remove file',
      onClick: () => {
        selectedFile = null;
        previewContainer.innerHTML = '';
        fileInput.value = '';
        onFileSelected(null);
      },
    }, '✕');

    const preview = el('div', { className: 'upload-preview' },
      thumbnail,
      el('div', { className: 'upload-preview-info' },
        el('div', { className: 'upload-preview-name' }, file.name),
        el('div', { className: 'upload-preview-meta' },
          `${formatFileSize(file.size)} · ${isPdf ? 'PDF Document' : file.type.split('/')[1].toUpperCase()}`
        )
      ),
      el('div', { className: 'upload-preview-actions' }, removeBtn)
    );

    previewContainer.appendChild(preview);
  }

  const section = el('section', { className: 'upload-section', id: 'upload-section' },
    el('h1', { className: 'upload-hero-title' },
      el('span', { className: 'gradient-text' }, 'Multilingual OCR'),
      document.createTextNode(' Powered by AI')
    ),
    el('p', { className: 'upload-hero-desc' },
      'Extract, detect, and translate text from images and documents in 100+ languages — including Arabic, Chinese, Japanese, Korean, Hindi, and Cyrillic scripts.'
    ),
    fileInput,
    dropzone,
    previewContainer
  );

  return {
    element: section,
    getFile: () => selectedFile,
    reset: () => {
      selectedFile = null;
      previewContainer.innerHTML = '';
      fileInput.value = '';
    },
  };
}
