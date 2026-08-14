/**
 * Catalog module — renders category chips, search, product grid with prices
 */
import { store, resolvePrice, formatGs } from './store.js';
import { esc, toast } from './utils.js';

export function initCatalog(scrollToCustomizer) {
  const catScroll = document.getElementById('catScroll');
  const prodGrid = document.getElementById('prodGrid');
  const searchInput = document.getElementById('catalogSearch');

  function filtered() {
    const { catalogCategory, catalogSearch, products } = store.state;
    const q = catalogSearch.trim().toLowerCase();
    return products.filter(p => {
      if (p.active === false) return false;
      if (catalogCategory !== 'todos' && p.cat !== catalogCategory) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) ||
             p.code.toLowerCase().includes(q) ||
             (p.meta || '').toLowerCase().includes(q);
    });
  }

  function renderChips() {
    const { categories, products, catalogCategory: active } = store.state;
    const activeProducts = products.filter(p => p.active !== false);
    const counts = {};
    categories.forEach(c => counts[c.id] = 0);
    activeProducts.forEach(p => { if (counts[p.cat] !== undefined) counts[p.cat]++; });
    counts.todos = activeProducts.length;
    catScroll.innerHTML = categories.map(c => `
      <button class="cat-pill ${c.id === active ? 'active' : ''}" data-cat="${esc(c.id)}">
        ${esc(c.icon || '')} ${esc(c.name)}
        <span class="cat-count">${counts[c.id] || 0}</span>
      </button>
    `).join('');
  }

  function renderGrid() {
    const list = filtered();
    if (list.length === 0) {
      prodGrid.innerHTML = `
        <div style="grid-column:1/-1; text-align:center; padding:60px 20px; color:var(--ink-600)">
          <div style="font-size:40px; margin-bottom:12px">🔍</div>
          <div style="font-weight:700; margin-bottom:6px">No encontramos productos</div>
          <div style="font-size:14px">Probá con otra búsqueda o categoría</div>
        </div>`;
      return;
    }
    prodGrid.innerHTML = list.map(p => {
      const priceLine = p.price > 0
        ? `<div class="prod-price">${formatGs(p.price)}${p.priceTiers?.length ? `<small>por unidad</small>` : ''}</div>`
        : '';
      const tierHint = p.priceTiers?.length
        ? `<div class="prod-tier-hint">desde ${formatGs(Math.min(...p.priceTiers.map(t => t.price)))} en volumen</div>`
        : '';
      return `
        <article class="prod-card" data-id="${p.id}">
          <div class="prod-media">
            <span class="prod-code">Cód. ${esc(p.code)}</span>
            ${p.tag ? `<span class="prod-badge">${esc(p.tag)}</span>` : ''}
            <img src="${esc(p.img)}" alt="${esc(p.name)}" loading="lazy" onerror="this.style.opacity=0.3">
          </div>
          <div class="prod-body">
            <span class="prod-cat">${esc(store.getCategoryName(p.cat))}</span>
            <h3 class="prod-name">${esc(p.name)}</h3>
            <div class="prod-meta">${esc(p.meta || '')}</div>
            ${priceLine}
            ${tierHint}
            <div class="prod-actions">
              <button class="prod-btn-main" data-action="customize" data-id="${p.id}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                Personalizar
              </button>
              <button class="prod-btn-add" data-action="add" data-id="${p.id}" title="Agregar sin personalizar">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 002 2h14a2 2 0 002-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 01-8 0"/></svg>
              </button>
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  catScroll.addEventListener('click', e => {
    const btn = e.target.closest('[data-cat]');
    if (btn) store.setCatalogCategory(btn.dataset.cat);
  });

  prodGrid.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const id = parseInt(btn.dataset.id);
    const product = store.getProduct(id);
    if (!product) return;
    if (btn.dataset.action === 'customize') {
      store.czSelectProduct(id);
      scrollToCustomizer();
    } else if (btn.dataset.action === 'add') {
      store.addToCart({
        productId: product.id,
        name: product.name, code: product.code,
        img: product.img, meta: product.meta,
        qty: 1, files: [], notes: '',
        customized: false,
      });
      toast(`${product.name} agregado`, {
        action: { label: 'Ver pedido', onClick: () => store.toggleCart(true) }
      });
    }
  });

  let searchTimer;
  searchInput.addEventListener('input', e => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => store.setCatalogSearch(e.target.value), 200);
  });

  store.subscribe(() => { renderChips(); renderGrid(); });
  renderChips();
  renderGrid();
}
