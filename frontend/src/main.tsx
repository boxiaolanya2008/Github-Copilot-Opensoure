import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { ErrorBoundary } from './components/shell/ErrorBoundary';
import { applyThemeToDocument, readStoredThemeMode } from './app/theme';
import './styles/index.css';
import './app/shell.css';

applyThemeToDocument(readStoredThemeMode());

window.addEventListener('unhandledrejection', (event) => {
  console.error('[startup] Unhandled promise rejection', event.reason);
});

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root was not found');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>,
);
