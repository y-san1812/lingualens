/**
 * LinguaLens — Language Selector Component
 * Source language presets and target translation language picker
 */
import { el } from '../utils/helpers.js';
import { TARGET_LANGUAGES } from '../core/translator.js';

const PRESETS = [
  { key: 'auto', label: '🌐 Auto-Detect', desc: 'All languages' },
  { key: 'arabic', label: '🇸🇦 Arabic', desc: 'Arabic script' },
  { key: 'chinese', label: '🇨🇳 Chinese', desc: 'Simplified + Traditional' },
  { key: 'japanese', label: '🇯🇵 Japanese', desc: 'Hiragana, Katakana, Kanji' },
  { key: 'korean', label: '🇰🇷 Korean', desc: 'Hangul' },
  { key: 'hindi', label: '🇮🇳 Hindi', desc: 'Devanagari script' },
  { key: 'russian', label: '🇷🇺 Russian', desc: 'Cyrillic script' },
  { key: 'french', label: '🇫🇷 French', desc: 'Latin script' },
  { key: 'german', label: '🇩🇪 German', desc: 'Latin script' },
  { key: 'spanish', label: '🇪🇸 Spanish', desc: 'Latin script' },
];

export function createLanguageSelector(onChange) {
  let selectedPreset = 'auto';
  let backTranslationTarget = '';

  const presetButtons = PRESETS.map(preset => {
    const btn = el('button', {
      className: `lang-preset-btn ${preset.key === selectedPreset ? 'active' : ''}`,
      title: preset.desc,
      id: `lang-preset-${preset.key}`,
    }, preset.label);

    btn.addEventListener('click', () => {
      selectedPreset = preset.key;
      document.querySelectorAll('.lang-preset-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      notifyChange();
    });

    return btn;
  });

  // Target language selector for back-translation
  const targetSelect = el('select', {
    className: 'lang-target-select',
    id: 'back-translation-select',
  });

  // Add "None" option
  targetSelect.appendChild(el('option', { value: '' }, '— None (English only) —'));

  // Add language options
  for (const [code, name] of Object.entries(TARGET_LANGUAGES)) {
    if (code === 'en') continue; // Skip English (already the default target)
    targetSelect.appendChild(el('option', { value: code }, name));
  }

  targetSelect.addEventListener('change', () => {
    backTranslationTarget = targetSelect.value;
    notifyChange();
  });

  function notifyChange() {
    onChange({
      sourcePreset: selectedPreset,
      backTranslationTarget: backTranslationTarget || null,
    });
  }

  const container = el('div', { className: 'lang-selector', id: 'language-selector' },
    el('div', { className: 'lang-selector-title' }, '🔤 Source Language'),
    el('div', { className: 'lang-presets' }, ...presetButtons),
    el('div', { className: 'lang-target-row' },
      el('span', { className: 'lang-target-label' }, '↩ Back-translate to:'),
      targetSelect
    )
  );

  return {
    element: container,
    getConfig: () => ({
      sourcePreset: selectedPreset,
      backTranslationTarget: backTranslationTarget || null,
    }),
  };
}
