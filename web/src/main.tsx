import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'open-design-ui/fonts.css';
import 'open-design-ui/styles.css';
import './styles/tokens.css';
import './styles/global.css';
import { App } from './App';
import { getRuntimeLocale, loadLocale } from './i18n/runtime';

// Load the stored/detected locale's translation pack before the first render so
// the app never flashes English copy. A failed load still renders (English fallback).
void loadLocale(getRuntimeLocale())
  .catch(() => undefined)
  .then(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
