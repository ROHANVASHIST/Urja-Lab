import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {AppErrorBoundary} from './components/AppErrorBoundary.tsx';
import './index.css';
import {triggerGuardedChunkReload} from './utils/lazyRetry.ts';

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  triggerGuardedChunkReload();
});

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>,
);
