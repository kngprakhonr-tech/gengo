import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { ViewErrorBoundary } from './components/ViewErrorBoundary';

const DevPhoneFrame = import.meta.env.DEV
  ? lazy(() =>
      import('./components/DevPhoneFrame').then((m) => ({
        default: m.DevPhoneFrame,
      }))
    )
  : null;

const isEmbeddedRaw =
  typeof window !== 'undefined' &&
  (window.self !== window.top ||
    new URLSearchParams(window.location.search).get('raw') === '1');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ViewErrorBoundary uiLanguage="th">
      {DevPhoneFrame && !isEmbeddedRaw ? (
        <Suspense fallback={<App />}>
          <DevPhoneFrame>
            <App />
          </DevPhoneFrame>
        </Suspense>
      ) : (
        <App />
      )}
    </ViewErrorBoundary>
  </StrictMode>
);
