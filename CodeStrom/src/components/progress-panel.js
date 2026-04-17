/**
 * LinguaLens — Progress Panel Component
 * Multi-step progress display with shimmer animation
 */
import { el } from '../utils/helpers.js';

const STEPS = [
  { id: 'upload', icon: '📤', name: 'File Loaded', detail: 'Image ready for processing' },
  { id: 'ocr', icon: '🔍', name: 'OCR Processing', detail: 'Extracting text with Tesseract.js' },
  { id: 'detect', icon: '🌐', name: 'Language Detection', detail: 'Identifying scripts & languages' },
  { id: 'translate', icon: '🔄', name: 'Translation', detail: 'Translating to target language' },
];

export function createProgressPanel() {
  let currentStep = '';
  let overallProgress = 0;

  const stepElements = {};

  const stepsContainer = el('div', { className: 'progress-steps' });

  STEPS.forEach(step => {
    const stepEl = el('div', {
      className: 'progress-step',
      id: `progress-step-${step.id}`,
    },
      el('div', { className: 'progress-step-icon' }, step.icon),
      el('div', { className: 'progress-step-info' },
        el('div', { className: 'progress-step-name' }, step.name),
        el('div', { className: 'progress-step-detail', id: `progress-detail-${step.id}` }, step.detail)
      )
    );
    stepElements[step.id] = stepEl;
    stepsContainer.appendChild(stepEl);
  });

  const progressFill = el('div', {
    className: 'progress-bar-fill',
    style: { width: '0%' },
  });

  const progressPct = el('div', {
    className: 'progress-percentage',
    id: 'progress-percentage',
  }, '0%');

  const container = el('div', {
    className: 'progress-section',
    id: 'progress-section',
    style: { display: 'none' },
  },
    el('div', { className: 'progress-title gradient-text' }, '⚡ Processing Document'),
    stepsContainer,
    el('div', { className: 'progress-bar-track' }, progressFill),
    progressPct
  );

  return {
    element: container,

    show() {
      container.style.display = '';
      // Reset all steps
      Object.values(stepElements).forEach(s => {
        s.className = 'progress-step';
      });
      overallProgress = 0;
      progressFill.style.width = '0%';
      progressPct.textContent = '0%';
    },

    hide() {
      container.style.display = 'none';
    },

    setStep(stepId, progress = 0, detail = null) {
      currentStep = stepId;

      // Update step states
      const stepOrder = STEPS.map(s => s.id);
      const currentIdx = stepOrder.indexOf(stepId);

      stepOrder.forEach((id, idx) => {
        const stepEl = stepElements[id];
        if (idx < currentIdx) {
          stepEl.className = 'progress-step done';
        } else if (idx === currentIdx) {
          stepEl.className = 'progress-step active';
        } else {
          stepEl.className = 'progress-step';
        }
      });

      // Update detail text
      if (detail) {
        const detailEl = document.getElementById(`progress-detail-${stepId}`);
        if (detailEl) detailEl.textContent = detail;
      }

      // Calculate overall progress
      const stepWeight = 100 / STEPS.length;
      overallProgress = Math.round(currentIdx * stepWeight + (progress / 100) * stepWeight);
      overallProgress = Math.min(overallProgress, 100);

      progressFill.style.width = `${overallProgress}%`;
      progressPct.textContent = `${overallProgress}%`;
    },

    complete() {
      overallProgress = 100;
      progressFill.style.width = '100%';
      progressPct.textContent = '100%';

      Object.values(stepElements).forEach(s => {
        s.className = 'progress-step done';
      });

      // Auto-hide after a short delay
      setTimeout(() => {
        container.style.opacity = '0';
        container.style.transform = 'translateY(-10px)';
        container.style.transition = 'all 0.4s ease-out';
        setTimeout(() => {
          container.style.display = 'none';
          container.style.opacity = '';
          container.style.transform = '';
          container.style.transition = '';
        }, 400);
      }, 800);
    },
  };
}
