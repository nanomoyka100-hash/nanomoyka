import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { boot } from './lib/session.js';
import './styles/app.css';

createRoot(document.getElementById('root')).render(<App />);
boot();
