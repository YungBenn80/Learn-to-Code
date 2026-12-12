import {initDesktopStorageSync} from './lib/desktopStorageSync';

// Hydrate localStorage synchronously from macOS disk store before any app module initializes
initDesktopStorageSync();

import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);
