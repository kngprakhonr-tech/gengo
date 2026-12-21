import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { ViewErrorBoundary } from './components/ViewErrorBoundary';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ViewErrorBoundary uiLanguage="th">
      <App />
    </ViewErrorBoundary>
  </StrictMode>
);
