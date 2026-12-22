import React from 'react';
import { createRoot } from 'react-dom/client';
import { view } from '@forge/bridge';
import App from './App.jsx';
import './styles.css';

async function boot() {
  try { await view.theme.enable(); } catch { /* theming is optional */ }
  let ctx = null;
  try { ctx = await view.getContext(); } catch { ctx = null; }
  createRoot(document.getElementById('root')).render(<App ctx={ctx} />);
}
boot();
