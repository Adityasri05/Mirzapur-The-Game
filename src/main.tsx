import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    console.error('[MIRZAPUR] Runtime error:', event.error ?? event.message);
  });
  window.addEventListener('unhandledrejection', (event) => {
    console.error('[MIRZAPUR] Unhandled promise rejection:', event.reason);
  });
}

// The system font stays readable if the optional web font cannot load.
const fonts=document.getElementById('game-fonts') as HTMLLinkElement | null;
if(fonts)fonts.media='all';

createRoot(document.getElementById('root')!).render(<App />);
