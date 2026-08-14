/**
 * Cart module — drawer + checkout
 */
import { CONTACT } from './repo.js';
import { store, resolvePrice, formatGs } from './store.js';
import { esc, toast, readFileAsDataURL, waUrl } from './utils.js';

export function initCart() {
  const drawer = document.getElementById('cartDrawer');
  const overlay = document.getElementById('cartOverlay');
  const body = document.getElementById('cartBody');
  const totalEl = document.getElementById('cartTotal');
  const countEl = document.getElementById('navCartCount');

  document.querySelectorAll('[data-action="open-cart"]').forEach(b =>
    b.addEventListener('click', e => { e.preventDefault(); store.toggleCart(true); })
  );
  document.querySelectorAll('[data-action="close-cart"]').forEach(b =>
    b.addEventListener('click', () => store.toggleCart(false))
  );
  overlay.addEventListener('click', () => store.toggleCart(false));

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && store.state.cartOpen) store.toggleCart(false);
  });

  // Event delegation on cart body
  body.addEventListener('click', async e => {
    const btn = e.target.closest('[data-cart-action]');
    if (!btn) return;
    const lineId = btn.dataset.lineId;
    const action = btn.dataset.cartAction;
    if (action === 'remove') store.removeFromCart(lineId);
    else if (action === 'inc') store.updateCartQty(lineId, 1);
    else if (action === 'dec') store.updateCartQty(lineId, -1);
    else if (action === 'remove-file') {
      store.removeCartFile(lineId, parseInt(btn.dataset.fileIdx));
    }
  });

  body.addEventListener('change', async e => {
    if (e.target.matches('[data-cart-input="notes"]')) {
      store.updateCartNotes(e.target.dataset.lineId, e.target.value);
    }
    if (e.target.matches('[data-cart-input="files"]')) {
      const lineId = e.target.dataset.lineId;
      for (const file of Array.from(e.target.files)) {
        try {
          const dataUrl = await readFileAsDataURL(file);
          store.addCartFile(lineId, {
            name: file.name, dataUrl,
            isImage: file.type.startsWith('image/'),
          });
        } catch {}
      }
      e.target.value = '';
    }
  });

  document.getElementById('checkoutBtn').addEventListener('click', checkout);
  const goCzBtn = document.getElementById('goCustomizerBtn');
  if (goCzBtn) {
    goCzBtn.addEventListener('click', () => {
      store.toggleCart(false);
      document.getElementById('personalizador').scrollIntoView({ behavior: 'smooth' });
    });
  }

  store.subscribe(state => {
    drawer.classList.toggle('open', state.cartOpen);
    overlay.classList.toggle('open', state.cartOpen);
    render();
    updateCount();
  });

  render();
  updateCount();

  function updateCount() {
    const n = store.cartTotalUnits();
    countEl.textContent = n;
    countEl.setAttribute('data-count', String(n));
  }

  function render() {
    const { cart } = store.state;
    if (cart.length === 0) {
      body.innerHTML = `
        <div class="empty-cart">
          <div class="empty-cart-icon">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 01-8 0"/></svg>
          </div>
          <div class="empty-cart-title">Tu pedido está vacío</div>
          <div class="empty-cart-desc">Personalizá tu primer producto o agregá directo desde el catálogo.</div>
          <button class="btn btn-primary" id="goCustomizerBtn2">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
            Ir al personalizador
          </button>
        </div>`;
      const b2 = document.getElementById('goCustomizerBtn2');
      if (b2) b2.addEventListener('click', () => {
        store.toggleCart(false);
        document.getElementById('personalizador').scrollIntoView({ behavior: 'smooth' });
      });
      totalEl.textContent = '0 uni.';
      return;
    }
    body.innerHTML = cart.map(item => renderItem(item)).join('');
    const totalUni = store.cartTotalUnits();
    const totalGs = store.cartTotalPrice();
    totalEl.innerHTML = totalGs > 0
      ? `${formatGs(totalGs)} <small style="display:block; font-size:11px; color:var(--ink-600); font-weight:500; margin-top:2px;">${totalUni} unidad${totalUni!==1?'es':''}</small>`
      : `${totalUni} uni.`;
  }

  function renderItem(item) {
    const imgSrc = item.mockup || item.img;
    const imgClass = item.mockup ? 'mockup' : 'product';
    const product = store.getProduct(item.productId);
    const unitPrice = product ? resolvePrice(product, item.qty) : 0;
    const subtotal = unitPrice * item.qty;
    const priceLine = unitPrice > 0
      ? `<div style="font-size:13px; font-weight:700; color:var(--teal-700); margin-top:4px;">${formatGs(subtotal)} <span style="color:var(--ink-600); font-weight:500; font-size:11px;">(${formatGs(unitPrice)}/uni)</span></div>`
      : '';
    return `
      <div class="cart-item">
        <div class="cart-item-top">
          <div class="cart-item-img">
            <img class="${imgClass}" src="${esc(imgSrc)}" alt="${esc(item.name)}">
            ${item.customized ? `<span class="badge-custom">✨</span>` : ''}
          </div>
          <div>
            <div class="cart-item-name">${esc(item.name)}</div>
            <div class="cart-item-code">Cód. ${esc(item.code)}</div>
            <div class="cart-item-meta">${esc(item.meta || '')}</div>
            ${priceLine}
          </div>
          <button class="cart-item-remove" data-cart-action="remove" data-line-id="${item.lineId}" aria-label="Quitar">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-2 14a2 2 0 01-2 2H9a2 2 0 01-2-2L5 6"/></svg>
          </button>
        </div>
        <div class="cart-item-bottom">
          <div class="qty-control">
            <button class="qty-btn" data-cart-action="dec" data-line-id="${item.lineId}" aria-label="Menos">−</button>
            <span class="qty-val">${item.qty}</span>
            <button class="qty-btn" data-cart-action="inc" data-line-id="${item.lineId}" aria-label="Más">+</button>
          </div>
          ${item.customized ? `
            <div class="cart-upload has-file">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              Diseño personalizado incluido
            </div>
          ` : `
            <label class="cart-upload ${item.files?.length ? 'has-file' : ''}">
              <input type="file" multiple accept="image/*,.pdf,.ai,.eps" data-cart-input="files" data-line-id="${item.lineId}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
              ${item.files?.length ? `${item.files.length} archivo${item.files.length > 1 ? 's' : ''} · subir más` : 'Subir mi diseño'}
            </label>
          `}
          ${item.files?.length ? `
            <div class="file-chips">
              ${item.files.map((f, i) => `
                <span class="file-chip">
                  ${esc(f.name.length > 18 ? f.name.slice(0, 16) + '…' : f.name)}
                  <button data-cart-action="remove-file" data-line-id="${item.lineId}" data-file-idx="${i}" aria-label="Quitar">×</button>
                </span>
              `).join('')}
            </div>
          ` : ''}
          <textarea class="notes-textarea" placeholder="Talles, colores, comentarios..." data-cart-input="notes" data-line-id="${item.lineId}">${esc(item.notes || '')}</textarea>
        </div>
      </div>
    `;
  }
}

function checkout() {
  const { cart } = store.state;
  if (cart.length === 0) { toast('Tu pedido está vacío'); return; }
  let msg = '*PEDIDO FERMAR* 🎨\n_(Solicitud de presupuesto)_\n\n';
  cart.forEach((item, i) => {
    msg += `*${i + 1}. ${item.name}*\n`;
    msg += `   Código: ${item.code}\n`;
    msg += `   Cantidad: ${item.qty} uni.\n`;
    if (item.customized) msg += `   🎨 Producto PERSONALIZADO (diseño en editor)\n`;
    if (item.files?.length) msg += `   📎 ${item.files.length} archivo(s) de diseño\n`;
    if (item.notes) msg += `   📝 ${item.notes}\n`;
    msg += '\n';
  });
  const totalUni = store.cartTotalUnits();
  msg += `*Total: ${totalUni} unidades en ${cart.length} producto${cart.length > 1 ? 's' : ''}*\n\n`;
  msg += '_Quedo a la espera del presupuesto. Les envío los archivos de diseño a continuación. ¡Gracias!_';
  window.open(waUrl(CONTACT.phone, msg), '_blank');
}
