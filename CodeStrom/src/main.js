/**
 * LinguaLens — Entry Point
 */
import './styles/index.css';
import './styles/components.css';
import { createApp } from './app.js';

// Initialize app when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', createApp);
} else {
  createApp();
}
