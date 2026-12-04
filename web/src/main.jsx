import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

// Installable app: cache the app shell for offline launch (production builds only).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

createRoot(document.getElementById('root')).render(<App />);
