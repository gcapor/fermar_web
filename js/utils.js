/**
 * Utilities — shared helpers
 */

/** Escape HTML for safe interpolation */
export function esc(s) {
  if (s == null) return '';
  return String(s).replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

/** Simple tagged template that auto-escapes ${} interpolations */
export function html(strings, ...values) {
  return strings.reduce((acc, str, i) => {
    const val = values[i - 1];
    return acc + (Array.isArray(val) ? val.join('') : esc(val)) + str;
  });
}

/** Raw HTML - use only for trusted content */
export function raw(s) { return s; }

/** Toast notifications */
let toastRoot = null;
export function toast(message, options = {}) {
  const { type = 'success', duration = 2800, action } = options;
  if (!toastRoot) {
    toastRoot = document.createElement('div');
    toastRoot.className = 'toast-container';
    document.body.appendChild(toastRoot);
  }
  const el = document.createElement('div');
  el.className = 'toast ' + (type === 'error' ? 'error' : '');
  el.innerHTML = `
    <div class="toast-icon">${type === 'error' ? '!' : '✓'}</div>
    <span></span>
    ${action ? `<button class="toast-action">${esc(action.label)}</button>` : ''}
  `;
  el.querySelector('span').textContent = message;
  if (action) {
    el.querySelector('.toast-action').addEventListener('click', () => {
      action.onClick();
      remove();
    });
  }
  toastRoot.appendChild(el);
  const t = setTimeout(remove, duration);
  function remove() {
    clearTimeout(t);
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 300);
  }
}

/** Read file as data URL */
export function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('read failed'));
    r.readAsDataURL(file);
  });
}

/** Load an image and return HTMLImageElement */
export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image load failed'));
    img.src = src;
  });
}

/** Debounce */
export function debounce(fn, wait = 300) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}

/** Format phone for WhatsApp URL */
export function waUrl(phone, message) {
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
