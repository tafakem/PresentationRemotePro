import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    __deferredInstallPrompt?: Event | null;
  }
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  window.__deferredInstallPrompt = event;
});

createRoot(document.getElementById('root')!).render(<App />);
