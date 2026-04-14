/* ============================================================
   NEXPEER — Supabase Client (ESM)
   Single source of truth for the Supabase connection.
   Import { supabase } from this module in auth.js, data.js, script.js
   ============================================================ */
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';

// Read from window.ENV (set by js/env.js before this module loads).
// Render's build command overwrites js/env.js with real env vars:
//   echo "window.ENV={SUPABASE_URL:'$VITE_SUPABASE_URL',SUPABASE_KEY:'$VITE_SUPABASE_KEY'};" > js/env.js
const SUPABASE_URL = window.ENV?.SUPABASE_URL;
const SUPABASE_KEY = window.ENV?.SUPABASE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('Missing Supabase environment variables — check js/env.js or Render env vars.');
}

// Export so other modules can import instead of hardcoding.
export const BASE_URL  = SUPABASE_URL;
export const ANON_KEY  = SUPABASE_KEY;

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

console.log('Supabase connected');

/* ── Connection test (runs on every page load) ── */
async function testConnection() {
  try {
    const { data, error } = await supabase.from('products').select('id').limit(1);
    if (error) throw error;
    console.log('TEST: Connection OK', data);
  } catch (err) {
    console.error('TEST: Connection failed', err);
    // Delay so the DOM is ready before the toast is injected
    setTimeout(() => showToast('Supabase not reachable — check your connection or project status.', 'error'), 500);
  }
}
testConnection();

/* ── Path helpers ── */
export const inSubDir = () =>
  window.location.pathname.includes('/user/') ||
  window.location.pathname.includes('/admin/');

export const rootPath = (path) => inSubDir() ? '../' + path : path;

/* ── Security: HTML escape (prevents XSS) ── */
export const escapeHtml = (str) => {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g,  '&lt;')
    .replace(/>/g,  '&gt;')
    .replace(/"/g,  '&quot;')
    .replace(/'/g,  '&#39;');
};

/* ── Formatting helpers ── */
export const formatPrice = (n) => 'SAR\u00A0' + Number(n).toLocaleString('en-US');

export const timeAgo = (ts) => {
  if (!ts) return '';
  const s = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (s < 60)        return 'Just now';
  if (s < 3600)      return Math.floor(s / 60)    + ' min ago';
  if (s < 86400)     return Math.floor(s / 3600)  + ' hr ago';
  if (s < 604800)    return Math.floor(s / 86400) + ' days ago';
  return new Date(ts).toLocaleDateString('en-US',
    { month: 'short', day: 'numeric', year: 'numeric' });
};

/* ── Toast notifications ── */
export const showToast = (message, type = 'info') => {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.style.cssText =
      'position:fixed;bottom:24px;right:24px;z-index:9999;' +
      'display:flex;flex-direction:column;gap:10px;pointer-events:none;';
    document.body.appendChild(container);
  }
  const palette = { success: '#10B981', error: '#EF4444', info: '#2563EB', warning: '#F59E0B' };
  const toast = document.createElement('div');
  toast.style.cssText =
    `background:${palette[type] || palette.info};color:#fff;` +
    'padding:12px 20px;border-radius:10px;font-size:14px;font-weight:500;' +
    'box-shadow:0 4px 16px rgba(0,0,0,.2);max-width:340px;' +
    'animation:slideInToast .25s ease;pointer-events:auto;';
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity    = '0';
    toast.style.transition = 'opacity .3s';
    setTimeout(() => toast.remove(), 320);
  }, 3500);
};
