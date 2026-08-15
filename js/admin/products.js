/**
 * Admin — Products view
 * List + create/edit/delete + prices with volume tiers
 */
import { productsRepo, categoriesRepo } from '../repo.js';
import { esc, toast, readFileAsDataURL } from '../utils.js';
import { openModal, confirmModal } from './modal.js';

let searchQ = '';
let filterCat = '';
let filterStatus = ''; // '' | 'active' | 'inactive'

export async function renderProductsView(mainEl, actionsEl) {
  actionsEl.innerHTML = `
    <button class="btn btn-secondary btn-sm" id="exportBtn">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
      Exportar
    </button>
    <button class="btn btn-primary btn-sm" id="newBtn">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      Nuevo producto
    </button>
  `;

  const cats = await categoriesRepo.list();
  mainEl.innerHTML = `
    <div class="admin-toolbar">
      <div class="admin-search">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input type="text" id="prodSearch" placeholder="Buscar por nombre, código..." value="${esc(searchQ)}">
      </div>
      <select class="admin-filter" id="filterCat">
        <option value="">Todas las categorías</option>
        ${cats.filter(c => c.id !== 'todos').map(c => `<option value="${esc(c.id)}" ${c.id === filterCat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
      </select>
      <select class="admin-filter" id="filterStatus">
        <option value="">Activos e inactivos</option>
        <option value="active" ${filterStatus==='active'?'selected':''}>Solo activos</option>
        <option value="inactive" ${filterStatus==='inactive'?'selected':''}>Solo inactivos</option>
      </select>
    </div>
    <div id="prodTableWrap"></div>
  `;

  await renderTable();

  document.getElementById('prodSearch').addEventListener('input', e => {
    searchQ = e.target.value;
    renderTable();
  });
  document.getElementById('filterCat').addEventListener('change', e => {
    filterCat = e.target.value; renderTable();
  });
  document.getElementById('filterStatus').addEventListener('change', e => {
    filterStatus = e.target.value; renderTable();
  });
  document.getElementById('newBtn').addEventListener('click', () => openProductForm(null));
  document.getElementById('exportBtn').addEventListener('click', exportProducts);
}

async function renderTable() {
  const wrap = document.getElementById('prodTableWrap');
  const cats = await categoriesRepo.list();
  const catMap = Object.fromEntries(cats.map(c => [c.id, c.name]));
  let products = await productsRepo.list();

  if (filterCat) products = products.filter(p => p.cat === filterCat);
  if (filterStatus === 'active') products = products.filter(p => p.active !== false);
  if (filterStatus === 'inactive') products = products.filter(p => p.active === false);

  if (searchQ.trim()) {
    const q = searchQ.trim().toLowerCase();
    products = products.filter(p =>
      p.name.toLowerCase().includes(q) ||
      p.code.toLowerCase().includes(q) ||
      (p.meta || '').toLowerCase().includes(q)
    );
  }

  if (products.length === 0) {
    wrap.innerHTML = `
      <div class="admin-table-wrap">
        <div class="empty-table">
          <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>
          <h3>${searchQ || filterCat || filterStatus ? 'Sin resultados' : 'No hay productos todavía'}</h3>
          <p>${searchQ || filterCat || filterStatus ? 'Probá con otros filtros' : 'Creá tu primer producto con el botón de arriba'}</p>
        </div>
      </div>
    `;
    return;
  }

  wrap.innerHTML = `
    <div class="admin-table-wrap">
      <table class="admin-table">
        <thead>
          <tr>
            <th class="col-thumb"></th>
            <th>Producto</th>
            <th class="col-code">Código</th>
            <th class="col-cat">Categoría</th>
            <th>Precio</th>
            <th>Estado</th>
            <th class="col-actions"></th>
          </tr>
        </thead>
        <tbody>
          ${products.map(p => renderRow(p, catMap)).join('')}
        </tbody>
      </table>
    </div>
    <p style="margin-top:var(--s-3); font-size:12px; color:var(--ink-600); text-align:right;">${products.length} producto${products.length !== 1 ? 's' : ''}</p>
  `;

  wrap.addEventListener('click', onRowAction);
}

function renderRow(p, catMap) {
  const priceHtml = p.price > 0
    ? `<div class="price-display">${formatGs(p.price)}</div>
       ${p.priceTiers?.length ? `<div class="price-tiers-mini">${p.priceTiers.length} descuento(s) por volumen</div>` : ''}`
    : `<span class="price-empty">Sin definir</span>`;
  return `
    <tr>
      <td>
        <div class="admin-thumb ${p.img ? '' : 'empty'}">
          ${p.img ? `<img src="${esc(p.img)}" alt="">` : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`}
        </div>
      </td>
      <td>
        <div style="font-weight:600; color:var(--ink-800)">${esc(p.name)} ${p.tag ? `<span class="badge badge-tag" style="margin-left:6px">${esc(p.tag)}</span>` : ''}</div>
        <div style="font-size:12px; color:var(--ink-600); margin-top:2px">${esc(p.meta || '')}</div>
      </td>
      <td class="col-code" style="font-family:monospace; font-size:12px; color:var(--ink-600)">${esc(p.code)}</td>
      <td class="col-cat"><span class="badge badge-cat">${esc(catMap[p.cat] || p.cat)}</span></td>
      <td>${priceHtml}</td>
      <td>
        <span class="badge ${p.active !== false ? 'badge-active' : 'badge-inactive'}">
          ${p.active !== false ? '● Activo' : '○ Oculto'}
        </span>
      </td>
      <td class="col-actions">
        <div class="row-actions">
          <button class="icon-btn" data-action="edit" data-id="${p.id}" title="Editar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
          </button>
          <button class="icon-btn" data-action="toggle" data-id="${p.id}" title="${p.active !== false ? 'Ocultar' : 'Activar'}">
            ${p.active !== false
              ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`
              : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`
            }
          </button>
          <button class="icon-btn danger" data-action="delete" data-id="${p.id}" title="Eliminar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-2 14a2 2 0 01-2 2H9a2 2 0 01-2-2L5 6"/></svg>
          </button>
        </div>
      </td>
    </tr>
  `;
}

async function onRowAction(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const id = parseInt(btn.dataset.id);
  const action = btn.dataset.action;
  if (action === 'edit') {
    const p = await productsRepo.get(id);
    if (p) openProductForm(p);
  } else if (action === 'toggle') {
    await productsRepo.toggleActive(id);
    toast('Producto actualizado');
    renderTable();
  } else if (action === 'delete') {
    const p = await productsRepo.get(id);
    const ok = await confirmModal({
      title: 'Eliminar producto',
      message: `¿Seguro que querés eliminar "${p.name}"? Esta acción no se puede deshacer.`,
      confirmLabel: 'Sí, eliminar',
      danger: true,
    });
    if (ok) {
      await productsRepo.delete(id);
      toast('Producto eliminado');
      renderTable();
    }
  }
}

/* ============ PRODUCT FORM ============ */

async function openProductForm(product) {
  const isEdit = !!product;
  const cats = await categoriesRepo.list();
  const catOptions = cats.filter(c => c.id !== 'todos').map(c =>
    `<option value="${esc(c.id)}" ${product?.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`
  ).join('');

  const tiers = product?.priceTiers || [];

  const body = `
    <form id="productForm">
      <div class="form-image-picker" id="imagePicker">
        <div class="form-image-preview ${product?.img ? '' : 'empty'}" id="imagePreview">
          ${product?.img
            ? `<img src="${esc(product.img)}" alt="">`
            : `<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`}
        </div>
        <div style="font-weight:600; font-size:13px; color:var(--ink-800)">${product?.img ? 'Cambiar imagen' : 'Subir foto del producto'}</div>
        <div style="font-size:12px; color:var(--ink-600); margin-top:2px">JPG o PNG · ideal cuadrada, fondo claro</div>
        <input type="file" accept="image/*" id="imageInput">
      </div>

      <div class="form-field">
        <label>Galería adicional (opcional)</label>
        <div class="hint" style="margin-bottom:8px">Hasta 4 imágenes extra que aparecerán en la página de detalle del producto.</div>
        <div id="galleryList" style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:8px;"></div>
        <label class="tier-add" for="galleryInput" style="cursor:pointer;">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          Agregar imagen a la galería
          <input type="file" accept="image/*" id="galleryInput" style="display:none">
        </label>
      </div>

      <div class="form-row">
        <div class="form-field">
          <label for="fName">Nombre del producto *</label>
          <input type="text" id="fName" required value="${esc(product?.name || '')}">
        </div>
        <div class="form-field" style="max-width:180px">
          <label for="fCode">Código</label>
          <input type="text" id="fCode" value="${esc(product?.code || '')}" placeholder="Ej. 358">
        </div>
      </div>

      <div class="form-field">
        <label for="fMeta">Descripción corta</label>
        <input type="text" id="fMeta" value="${esc(product?.meta || '')}" placeholder="Ej. 325 cc · sublimable">
        <div class="hint">Aparece en la grilla del catálogo, debajo del nombre.</div>
      </div>

      <div class="form-field">
        <label for="fDescription">Descripción larga</label>
        <textarea id="fDescription" rows="4" placeholder="Detalles del producto: materiales, medidas, usos, cuidados...">${esc(product?.description || '')}</textarea>
        <div class="hint">Aparece en la página de detalle del producto.</div>
      </div>

      <div class="form-row">
        <div class="form-field">
          <label for="fCat">Categoría *</label>
          <select id="fCat" required>${catOptions}</select>
        </div>
        <div class="form-field" style="max-width:180px">
          <label for="fTag">Etiqueta</label>
          <input type="text" id="fTag" value="${esc(product?.tag || '')}" placeholder="Nuevo, Popular...">
        </div>
      </div>

      <div class="form-field">
        <label for="fPrice">Precio base (Gs.)</label>
        <input type="number" id="fPrice" min="0" step="1000" value="${product?.price || 0}">
        <div class="hint">Precio por unidad. Los descuentos por volumen se configuran abajo.</div>
      </div>

      <div class="form-field">
        <label>Descuentos por volumen</label>
        <div class="hint" style="margin-bottom:8px">Precios especiales cuando el cliente pide más unidades.</div>
        <div class="tiers-list" id="tiersList"></div>
        <button type="button" class="tier-add" id="addTierBtn" style="margin-top:8px">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          Agregar tramo de descuento
        </button>
      </div>

      <div class="form-field">
        <label class="switch">
          <input type="checkbox" id="fActive" ${product?.active !== false ? 'checked' : ''}>
          <span class="switch-track"></span>
          <span class="switch-label">Producto activo (visible en la tienda)</span>
        </label>
      </div>
    </form>
  `;

  const result = await openModal({
    title: isEdit ? 'Editar producto' : 'Nuevo producto',
    body,
    buttons: [
      { label: 'Cancelar', variant: 'ghost', dismiss: true },
      {
        label: isEdit ? 'Guardar cambios' : 'Crear producto',
        variant: 'primary',
        onClick: async (bodyEl) => {
          const data = collectFormData(bodyEl);
          if (!data) return false;
          try {
            if (isEdit) {
              await productsRepo.update(product.id, data);
              toast('Producto actualizado');
            } else {
              await productsRepo.create(data);
              toast('Producto creado');
            }
            renderTable();
            return true;
          } catch (e) {
            toast(e.message || 'Error al guardar', { type: 'error' });
            return false;
          }
        },
      },
    ],
  });

  // Wire form-specific listeners after render (via microtask)
  setTimeout(() => wireProductForm(tiers, product), 0);
}

function wireProductForm(initialTiers, product) {
  const preview = document.getElementById('imagePreview');
  const input = document.getElementById('imageInput');
  const picker = document.getElementById('imagePicker');
  if (!picker) return;

  picker.addEventListener('click', e => {
    if (e.target !== input) input.click();
  });
  input.addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) {
      toast('Imagen muy grande — máximo 2 MB', { type: 'error' });
      return;
    }
    // Show local preview immediately
    try {
      const dataUrl = await readFileAsDataURL(f);
      preview.classList.remove('empty');
      preview.innerHTML = `<img src="${dataUrl}" alt=""><div style="position:absolute; inset:0; background:rgba(255,255,255,0.7); display:flex; align-items:center; justify-content:center;"><div class="spinner"></div></div>`;
      preview.style.position = 'relative';
    } catch {}
    // Upload to storage in background
    try {
      const url = await productsRepo.uploadImage(f, 'main');
      preview.innerHTML = `<img src="${url}" alt="">`;
      preview.dataset.newImage = url;
      toast('Imagen subida');
    } catch (err) {
      preview.innerHTML = `<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`;
      preview.classList.add('empty');
      toast('Error al subir: ' + (err.message || 'intentá de nuevo'), { type: 'error' });
    }
  });

  // Gallery
  const galleryList = document.getElementById('galleryList');
  let gallery = [...(product?.gallery || [])];

  function renderGallery() {
    if (gallery.length === 0) {
      galleryList.innerHTML = `<div style="font-size:12px; color:var(--ink-400); padding:8px 0;">Sin imágenes en la galería</div>`;
      return;
    }
    galleryList.innerHTML = gallery.map((src, i) => `
      <div style="position:relative; width:70px; height:70px; border-radius:var(--r-md); overflow:hidden; border:1px solid var(--line);">
        <img src="${esc(src)}" style="width:100%; height:100%; object-fit:cover;" alt="">
        <button type="button" data-gallery-del="${i}" style="position:absolute; top:2px; right:2px; width:20px; height:20px; border-radius:50%; background:rgba(0,0,0,0.7); color:white; display:flex; align-items:center; justify-content:center; font-size:11px; border:none; cursor:pointer;">×</button>
      </div>
    `).join('');
    window.__editingGallery = gallery;
  }
  renderGallery();

  const galleryInput = document.getElementById('galleryInput');
  galleryInput.addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    if (gallery.length >= 4) {
      toast('Máximo 4 imágenes en la galería', { type: 'error' });
      e.target.value = ''; return;
    }
    if (f.size > 2 * 1024 * 1024) {
      toast('Imagen muy grande — máximo 2 MB', { type: 'error' });
      e.target.value = ''; return;
    }
    toast('Subiendo imagen...');
    try {
      const url = await productsRepo.uploadImage(f, 'gallery');
      gallery.push(url);
      renderGallery();
      toast('Imagen agregada a la galería');
    } catch (err) {
      toast('Error al subir: ' + (err.message || 'intentá de nuevo'), { type: 'error' });
    }
    e.target.value = '';
  });

  galleryList.addEventListener('click', e => {
    const del = e.target.closest('[data-gallery-del]');
    if (del) {
      gallery.splice(parseInt(del.dataset.galleryDel), 1);
      renderGallery();
    }
  });

  window.__editingGallery = gallery;

  // Tiers
  const tiersList = document.getElementById('tiersList');
  const addBtn = document.getElementById('addTierBtn');
  let tiers = [...initialTiers];

  function renderTiers() {
    if (tiers.length === 0) {
      tiersList.innerHTML = `<div style="font-size:12px; color:var(--ink-400); padding:8px 0; text-align:center;">Sin tramos configurados</div>`;
      return;
    }
    tiersList.innerHTML = tiers.map((t, i) => `
      <div class="tier-row">
        <span class="tier-icon">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>
        </span>
        <input type="number" placeholder="Desde N uni." min="2" step="1" value="${t.minQty || ''}" data-tier="${i}" data-field="minQty">
        <input type="number" placeholder="Precio (Gs.)" min="0" step="500" value="${t.price || ''}" data-tier="${i}" data-field="price">
        <button type="button" class="icon-btn danger" data-tier-del="${i}">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
    `).join('');
  }
  renderTiers();

  addBtn.addEventListener('click', () => {
    // Suggest common thresholds
    const suggestions = [10, 50, 100];
    const used = new Set(tiers.map(t => t.minQty));
    const next = suggestions.find(s => !used.has(s)) || (Math.max(0, ...tiers.map(t => t.minQty || 0)) + 10);
    tiers.push({ minQty: next, price: 0 });
    renderTiers();
  });

  tiersList.addEventListener('click', e => {
    const del = e.target.closest('[data-tier-del]');
    if (del) {
      tiers.splice(parseInt(del.dataset.tierDel), 1);
      renderTiers();
    }
  });
  tiersList.addEventListener('input', e => {
    const inp = e.target.closest('[data-tier]');
    if (!inp) return;
    const idx = parseInt(inp.dataset.tier);
    const field = inp.dataset.field;
    tiers[idx][field] = parseInt(inp.value) || 0;
  });

  // Store tiers ref for collection
  document.getElementById('productForm').dataset.tiersRef = 'inline';
  window.__editingTiers = tiers;
}

function collectFormData(bodyEl) {
  const name = bodyEl.querySelector('#fName').value.trim();
  const cat = bodyEl.querySelector('#fCat').value;
  if (!name) { toast('El nombre es obligatorio', { type: 'error' }); return null; }
  if (!cat) { toast('Elegí una categoría', { type: 'error' }); return null; }

  const preview = bodyEl.querySelector('#imagePreview');
  const newImg = preview?.dataset?.newImage;
  const existingImg = preview?.querySelector('img')?.src;

  const tiers = (window.__editingTiers || [])
    .filter(t => t.minQty > 0 && t.price >= 0)
    .sort((a, b) => a.minQty - b.minQty);

  return {
    name,
    code: bodyEl.querySelector('#fCode').value.trim(),
    cat,
    meta: bodyEl.querySelector('#fMeta').value.trim(),
    description: bodyEl.querySelector('#fDescription').value.trim(),
    tag: bodyEl.querySelector('#fTag').value.trim(),
    price: parseInt(bodyEl.querySelector('#fPrice').value) || 0,
    priceTiers: tiers,
    active: bodyEl.querySelector('#fActive').checked,
    img: newImg || existingImg || '',
    gallery: window.__editingGallery || [],
  };
}

function formatGs(n) {
  return 'Gs. ' + Number(n).toLocaleString('es-PY');
}

/* ============ EXPORT ============ */
async function exportProducts() {
  const products = await productsRepo.list();
  const blob = new Blob([JSON.stringify(products, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `fermar-productos-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast('Backup descargado');
}
