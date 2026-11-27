import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { store } from './store.js';
import './styles.css';

store.load().then(initial => {
  createRoot(document.getElementById('root')).render(<App initial={initial || {}} />);
});
