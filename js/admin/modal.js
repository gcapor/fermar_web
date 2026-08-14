/**
 * Modal helper — manages the shared modal element
 */
import { esc } from '../utils.js';

let currentModal = null;
let escHandler = null;

/**
 * Open a modal.
 * @param {object} opts - { title, body (html string), buttons: [{label, variant, onClick, dismiss}] }
 * @returns {Promise<any>} resolves when modal closes; value is what the button's onClick returned
 */
export function openModal(opts) {
  return new Promise(resolve => {
    const overlay = document.getElementById('modalOverlay');
    const titleEl = document.getElementById('modalTitle');
    const bodyEl = document.getElementById('modalBody');
    const footEl = document.getElementById('modalFoot');

    titleEl.textContent = opts.title || '';
    bodyEl.innerHTML = opts.body || '';

    const buttons = opts.buttons || [{ label: 'Cerrar', variant: 'ghost', dismiss: true }];
    footEl.innerHTML = buttons.map((b, i) => `
      <button class="btn btn-${b.variant || 'primary'}" data-btn="${i}">
        ${esc(b.label)}
      </button>
    `).join('');

    const close = (value) => {
      overlay.classList.remove('open');
      document.body.style.overflow = '';
      window.removeEventListener('keydown', escHandler);
      escHandler = null;
      currentModal = null;
      // Give animation time
      setTimeout(() => resolve(value), 200);
    };

    footEl.querySelectorAll('[data-btn]').forEach(btn => {
      const b = buttons[parseInt(btn.dataset.btn)];
      btn.addEventListener('click', async () => {
        if (b.onClick) {
          try {
            const result = await b.onClick(bodyEl);
            if (result === false) return; // stay open (validation failed)
            close(result);
          } catch (e) {
            console.error(e);
          }
        } else if (b.dismiss) {
          close(null);
        } else {
          close(true);
        }
      });
    });

    // Close on overlay click or X
    overlay.addEventListener('click', function onOverlayClick(e) {
      if (e.target === overlay || e.target.closest('[data-modal-close]')) {
        overlay.removeEventListener('click', onOverlayClick);
        close(null);
      }
    });

    // ESC to close
    escHandler = e => { if (e.key === 'Escape') close(null); };
    window.addEventListener('keydown', escHandler);

    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    currentModal = { close };
  });
}

/** Simple confirm dialog */
export function confirmModal({ title = 'Confirmar', message, confirmLabel = 'Sí, confirmar', danger = false }) {
  return openModal({
    title,
    body: `<p style="color:var(--ink-700); font-size:15px;">${esc(message)}</p>`,
    buttons: [
      { label: 'Cancelar', variant: 'ghost', dismiss: true },
      { label: confirmLabel, variant: danger ? 'primary' : 'primary', onClick: () => true },
    ],
  });
}
