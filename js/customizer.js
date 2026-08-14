/**
 * Customizer module — the visual design tool
 * Handles product selection, design elements (image+text), drag/resize/rotate,
 * mockup generation via canvas, and add to cart.
 */
import { CONTACT } from './repo.js';
import { store } from './store.js';
import { esc, toast, readFileAsDataURL, loadImage, waUrl } from './utils.js';

// Reference helpers backed by store
const PRODUCTS = () => store.state.products;
const CATEGORIES = () => store.state.categories;
const PRINT_ZONES = () => store.state.zones;

const FONTS = [
  { value: "'Quicksand', sans-serif",  label: 'Quicksand',   weight: 700 },
  { value: "'Montserrat', sans-serif", label: 'Montserrat',  weight: 900 },
  { value: "'Bebas Neue', sans-serif", label: 'Bebas Neue',  weight: 400 },
  { value: "'Oswald', sans-serif",     label: 'Oswald',      weight: 700 },
  { value: "'Pacifico', cursive",      label: 'Pacifico',    weight: 400 },
  { value: "'Lobster', cursive",       label: 'Lobster',     weight: 400 },
  { value: "'Caveat', cursive",        label: 'Caveat',      weight: 700 },
];

const SIZE_PRESETS = [
  { label: 'XS', scale: 0.4 },
  { label: 'S',  scale: 0.7 },
  { label: 'M',  scale: 1.0 },
  { label: 'L',  scale: 1.4 },
  { label: 'XL', scale: 1.8 },
];

let els = {};

export function initCustomizer() {
  els = {
    search:        document.getElementById('czSearch'),
    catChips:      document.getElementById('czCatChips'),
    productList:   document.getElementById('czProductList'),
    stageTitle:    document.getElementById('czStageTitle'),
    stageMeta:     document.getElementById('czStageMeta'),
    stageCode:     document.getElementById('czStageCode'),
    stage:         document.getElementById('czStage'),
    productBg:     document.getElementById('czProductBg'),
    printZone:     document.getElementById('czPrintZone'),
    designLayer:   document.getElementById('czDesignLayer'),
    emptyStage:    document.getElementById('czEmptyStage'),
    stageToolbar:  document.getElementById('czStageToolbar'),
    stageHint:     document.getElementById('czStageHint'),
    // Controls
    imageInput:    document.getElementById('czImageInput'),
    textInput:     document.getElementById('czTextInput'),
    fontSelect:    document.getElementById('czFontSelect'),
    textColor:     document.getElementById('czTextColor'),
    addTextBtn:    document.getElementById('czAddTextBtn'),
    transformPanel:document.getElementById('czTransformPanel'),
    scaleSlider:   document.getElementById('czScaleSlider'),
    scaleVal:      document.getElementById('czScaleVal'),
    rotSlider:     document.getElementById('czRotSlider'),
    rotVal:        document.getElementById('czRotVal'),
    sizePresets:   document.getElementById('czSizePresets'),
    elActions:     document.getElementById('czElActions'),
    layers:        document.getElementById('czLayers'),
    qtyDisplay:    document.getElementById('czQty'),
    // Wizard
    wizardSteps:   document.getElementById('wizardSteps'),
    // Mobile tabs
    tabs:          document.getElementById('czTabs'),
    panelPicker:   document.getElementById('czPanelPicker'),
    controlsPanel: document.getElementById('czControls'),
    // Undo/Redo
    undoBtn:       document.getElementById('czUndoBtn'),
    redoBtn:       document.getElementById('czRedoBtn'),
  };

  populateFonts();
  renderCzCatChips();
  renderCzProductList();
  wireEvents();

  store.subscribe(state => {
    renderCzCatChips();
    renderCzProductList();
    renderStage();
    renderControls();
    renderWizard();
    renderMobileTabs();
    updateUndoRedo();
  });

  renderStage();
  renderControls();
  renderWizard();
  renderMobileTabs();
  updateUndoRedo();
}

/* ============ RENDER ============ */

let filterCat = 'todos';
let searchQ = '';

function filteredProducts() {
  const q = searchQ.trim().toLowerCase();
  return PRODUCTS().filter(p => {
    if (filterCat !== 'todos' && p.cat !== filterCat) return false;
    if (!q) return true;
    return p.name.toLowerCase().includes(q) ||
           p.code.toLowerCase().includes(q);
  });
}

function renderCzCatChips() {
  els.catChips.innerHTML = CATEGORIES().map(c => `
    <button class="cz-chip ${c.id === filterCat ? 'active' : ''}" data-cat="${c.id}">
      ${esc(c.name)}
    </button>
  `).join('');
}

function renderCzProductList() {
  const list = filteredProducts();
  if (list.length === 0) {
    els.productList.innerHTML = `<div class="cz-empty-list" style="grid-column:1/-1">Sin resultados</div>`;
    return;
  }
  const activeId = store.state.cz.productId;
  els.productList.innerHTML = list.map(p => `
    <button class="cz-prod-thumb ${p.id === activeId ? 'active' : ''}" data-id="${p.id}" aria-label="Elegir ${esc(p.name)}">
      <div class="cz-prod-thumb-img">
        <img src="${esc(p.img)}" alt="" loading="lazy">
      </div>
      <div class="cz-prod-thumb-name">${esc(p.name)}</div>
    </button>
  `).join('');
}

function populateFonts() {
  els.fontSelect.innerHTML = FONTS.map(f => `
    <option value="${esc(f.value)}" style="font-family:${f.value}">${esc(f.label)}</option>
  `).join('');
}

function renderStage() {
  const { productId, elements, selectedElId, showZone } = store.state.cz;
  const product = PRODUCTS().find(p => p.id === productId);

  if (!product) {
    els.emptyStage.classList.remove('hidden');
    els.productBg.style.display = 'none';
    els.printZone.style.display = 'none';
    els.stageToolbar.classList.add('hidden');
    els.stageHint.classList.add('hidden');
    els.stageTitle.textContent = 'Elegí un producto';
    els.stageMeta.textContent = '';
    els.stageCode.classList.add('hidden');
    els.designLayer.innerHTML = '';
    return;
  }

  els.emptyStage.classList.add('hidden');
  els.productBg.style.display = 'block';
  els.productBg.src = product.img;
  els.stageTitle.textContent = product.name;
  els.stageMeta.textContent = product.meta || '';
  els.stageCode.textContent = 'Cód. ' + product.code;
  els.stageCode.classList.remove('hidden');
  els.stageToolbar.classList.remove('hidden');
  els.stageHint.classList.toggle('hidden', elements.length === 0);

  // Print zone
  const zone = PRINT_ZONES()[product.cat] || { x: 32, y: 34, w: 36, h: 32 };
  els.printZone.style.left = zone.x + '%';
  els.printZone.style.top = zone.y + '%';
  els.printZone.style.width = zone.w + '%';
  els.printZone.style.height = zone.h + '%';
  els.printZone.style.display = showZone ? 'block' : 'none';

  els.designLayer.style.left = zone.x + '%';
  els.designLayer.style.top = zone.y + '%';
  els.designLayer.style.width = zone.w + '%';
  els.designLayer.style.height = zone.h + '%';

  // Elements
  els.designLayer.innerHTML = elements.map(el => renderElementHtml(el, el.id === selectedElId)).join('');
  wireElementDragging();

  // Update zone toggle
  const zoneBtn = els.stageToolbar.querySelector('[data-tool="zone"]');
  if (zoneBtn) zoneBtn.setAttribute('aria-pressed', String(showZone));
}

function renderElementHtml(el, selected) {
  const selClass = selected ? 'selected' : '';
  const transform = `rotate(${el.rot}deg)`;
  let inner, sizeStyle;
  if (el.type === 'image') {
    inner = `<img src="${esc(el.src)}" alt="" draggable="false">`;
    sizeStyle = `width:${el.w * el.scale}%; height:${el.h * el.scale}%;`;
  } else {
    inner = `<div class="cz-text" style="font-family:${el.font}; color:${esc(el.color)}; font-size:${el.fontSize * el.scale}px">${esc(el.text)}</div>`;
    sizeStyle = `width:auto; height:auto;`;
  }
  return `
    <div class="cz-el ${selClass}" data-id="${el.id}" style="left:${el.x}%; top:${el.y}%; ${sizeStyle} transform:${transform}">
      ${inner}
      <div class="cz-handle tl"></div>
      <div class="cz-handle tr"></div>
      <div class="cz-handle bl"></div>
      <div class="cz-handle br" data-role="resize"></div>
      <div class="cz-handle rot" data-role="rotate" aria-label="Rotar"></div>
    </div>
  `;
}

function renderControls() {
  const { elements, selectedElId, qty } = store.state.cz;
  const sel = elements.find(e => e.id === selectedElId);

  // Transform panel
  if (sel) {
    els.transformPanel.classList.remove('hidden');
    const scalePct = Math.round(sel.scale * 100);
    els.scaleSlider.value = scalePct;
    els.scaleVal.textContent = scalePct + '%';
    els.rotSlider.value = sel.rot;
    els.rotVal.textContent = sel.rot + '°';
    // Size presets
    els.sizePresets.innerHTML = SIZE_PRESETS.map(p => `
      <button class="size-preset ${Math.abs(sel.scale - p.scale) < 0.05 ? 'active' : ''}" data-scale="${p.scale}">${p.label}</button>
    `).join('');
    // Actions
    els.elActions.classList.remove('hidden');
  } else {
    els.transformPanel.classList.add('hidden');
    els.elActions.classList.add('hidden');
  }

  // Layers
  if (elements.length === 0) {
    els.layers.innerHTML = `<div class="empty-hint">Aún no agregaste nada. Usá los botones de arriba para empezar.</div>`;
  } else {
    els.layers.innerHTML = elements.slice().reverse().map(el => {
      const iconHtml = el.type === 'image'
        ? `<img src="${esc(el.src)}" alt="">`
        : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#2BB5B0" stroke-width="2"><polyline points="4 7 4 4 20 4 20 7"/><line x1="12" y1="4" x2="12" y2="20"/></svg>`;
      const name = el.type === 'image' ? (el.name || 'Imagen') : `"${el.text}"`;
      return `
        <div class="layer ${el.id === selectedElId ? 'active' : ''}" data-id="${el.id}">
          <div class="layer-icon">${iconHtml}</div>
          <span class="layer-name">${esc(name)}</span>
          <button class="layer-btn danger" data-layer-action="delete" data-id="${el.id}" aria-label="Eliminar">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-2 14a2 2 0 01-2 2H9a2 2 0 01-2-2L5 6"/></svg>
          </button>
        </div>
      `;
    }).join('');
  }

  // Qty
  els.qtyDisplay.textContent = qty;
}

function renderWizard() {
  const { step, productId, elements } = store.state.cz;
  const s1Done = !!productId;
  const s2Done = elements.length > 0;
  els.wizardSteps.innerHTML = `
    <div class="wizard-step ${step === 1 ? 'active' : ''} ${s1Done ? 'done' : ''}">
      <span class="wizard-num"><span class="wizard-num-text">1</span></span>
      Elegí producto
    </div>
    <div class="wizard-line ${s1Done ? 'done' : ''}"></div>
    <div class="wizard-step ${step === 2 ? 'active' : ''} ${s2Done ? 'done' : ''}">
      <span class="wizard-num"><span class="wizard-num-text">2</span></span>
      Diseñá
    </div>
    <div class="wizard-line ${s2Done ? 'done' : ''}"></div>
    <div class="wizard-step ${step === 3 ? 'active' : ''}">
      <span class="wizard-num"><span class="wizard-num-text">3</span></span>
      Al pedido
    </div>
  `;
}

function renderMobileTabs() {
  const t = store.state.activeMobileTab;
  els.tabs.querySelectorAll('.cz-tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.tab === t);
  });
  els.panelPicker.classList.toggle('active', t === 'picker');
  els.controlsPanel.classList.toggle('active', t === 'controls');
  // Stage is always visible container; on mobile it's the middle
}

function updateUndoRedo() {
  els.undoBtn.disabled = !store.canUndo();
  els.redoBtn.disabled = !store.canRedo();
}

/* ============ WIRE EVENTS ============ */

function wireEvents() {
  // Search
  els.search.addEventListener('input', e => {
    searchQ = e.target.value;
    renderCzProductList();
  });

  // Cat chips
  els.catChips.addEventListener('click', e => {
    const btn = e.target.closest('[data-cat]');
    if (btn) { filterCat = btn.dataset.cat; renderCzCatChips(); renderCzProductList(); }
  });

  // Product picker
  els.productList.addEventListener('click', e => {
    const btn = e.target.closest('[data-id]');
    if (btn) {
      store.czSelectProduct(parseInt(btn.dataset.id));
      // On mobile, jump to stage tab
      if (window.innerWidth <= 1024) store.setMobileTab('stage');
    }
  });

  // Templates
  document.querySelectorAll('[data-template]').forEach(btn => {
    btn.addEventListener('click', () => applyTemplate(btn.dataset.template));
  });

  // Upload image
  els.imageInput.addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    if (!store.state.cz.productId) {
      toast('Primero elegí un producto', { type: 'error' });
      e.target.value = '';
      return;
    }
    try {
      const dataUrl = await readFileAsDataURL(file);
      // Center image; default 60% of print zone
      store.czAddElement({
        type: 'image', src: dataUrl, name: file.name,
        x: 20, y: 20, w: 60, h: 60, scale: 1, rot: 0,
      });
      toast('Imagen agregada');
    } catch {
      toast('No se pudo leer la imagen', { type: 'error' });
    }
    e.target.value = '';
  });

  // Add text
  els.addTextBtn.addEventListener('click', () => {
    if (!store.state.cz.productId) {
      toast('Primero elegí un producto', { type: 'error' });
      return;
    }
    const text = els.textInput.value.trim();
    if (!text) { toast('Escribí un texto primero', { type: 'error' }); return; }
    const font = els.fontSelect.value;
    const color = els.textColor.value;
    store.czAddElement({
      type: 'text', text, font, color,
      x: 15, y: 40, scale: 1, rot: 0, fontSize: 24,
    });
    els.textInput.value = '';
    toast('Texto agregado');
  });

  // Enter key on text input adds
  els.textInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); els.addTextBtn.click(); }
  });

  // Scale slider
  els.scaleSlider.addEventListener('input', e => {
    const id = store.state.cz.selectedElId;
    if (id) store.czUpdateElement(id, { scale: e.target.value / 100 }, true);
  });
  els.scaleSlider.addEventListener('change', () => {
    // Save history on release
    const id = store.state.cz.selectedElId;
    if (id) store.czUpdateElement(id, {});
  });

  // Rotation slider
  els.rotSlider.addEventListener('input', e => {
    const id = store.state.cz.selectedElId;
    if (id) store.czUpdateElement(id, { rot: parseInt(e.target.value) }, true);
  });
  els.rotSlider.addEventListener('change', () => {
    const id = store.state.cz.selectedElId;
    if (id) store.czUpdateElement(id, {});
  });

  // Size presets
  els.sizePresets.addEventListener('click', e => {
    const btn = e.target.closest('[data-scale]');
    if (!btn) return;
    const id = store.state.cz.selectedElId;
    if (id) store.czUpdateElement(id, { scale: parseFloat(btn.dataset.scale) });
  });

  // Element actions
  els.elActions.addEventListener('click', e => {
    const btn = e.target.closest('[data-el-action]');
    if (!btn) return;
    const id = store.state.cz.selectedElId;
    if (!id) return;
    const action = btn.dataset.elAction;
    if (action === 'duplicate') store.czDuplicateElement(id);
    else if (action === 'front') store.czBringToFront(id);
    else if (action === 'back') store.czSendToBack(id);
    else if (action === 'center-h') {
      const el = store.state.cz.elements.find(e => e.id === id);
      if (el && el.type === 'image') store.czUpdateElement(id, { x: (100 - el.w * el.scale) / 2 });
      else if (el) store.czUpdateElement(id, { x: 15 });
    }
    else if (action === 'delete') store.czDeleteElement(id);
  });

  // Layers panel
  els.layers.addEventListener('click', e => {
    const del = e.target.closest('[data-layer-action="delete"]');
    if (del) { store.czDeleteElement(parseInt(del.dataset.id)); return; }
    const layer = e.target.closest('[data-id]');
    if (layer) store.czSelectElement(parseInt(layer.dataset.id));
  });

  // Stage toolbar
  els.stageToolbar.addEventListener('click', e => {
    const btn = e.target.closest('[data-tool]');
    if (!btn) return;
    const tool = btn.dataset.tool;
    if (tool === 'zone') store.czToggleZone();
    else if (tool === 'clear') {
      if (store.state.cz.elements.length > 0 && confirm('¿Limpiar todo el diseño?')) {
        store.czClearDesign();
      }
    }
  });

  // Undo/Redo
  els.undoBtn.addEventListener('click', () => store.czUndo());
  els.redoBtn.addEventListener('click', () => store.czRedo());
  window.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
      // Only if focus is not inside an input
      if (!isInputFocused()) { e.preventDefault(); store.czUndo(); }
    } else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.shiftKey && e.key === 'Z'))) {
      if (!isInputFocused()) { e.preventDefault(); store.czRedo(); }
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      if (!isInputFocused() && store.state.cz.selectedElId) {
        // Only delete when stage is focused-ish
        if (document.activeElement === document.body) {
          e.preventDefault();
          store.czDeleteElement(store.state.cz.selectedElId);
        }
      }
    }
  });

  // Mobile tabs
  els.tabs.addEventListener('click', e => {
    const tab = e.target.closest('[data-tab]');
    if (tab) store.setMobileTab(tab.dataset.tab);
  });

  // Stage click to deselect
  els.stage.addEventListener('pointerdown', e => {
    if (e.target === els.stage || e.target === els.productBg ||
        e.target === els.designLayer || e.target === els.printZone) {
      store.czSelectElement(null);
    }
  });

  // Qty
  document.getElementById('czQtyMinus').addEventListener('click', () => store.czSetQty(store.state.cz.qty - 1));
  document.getElementById('czQtyPlus').addEventListener('click', () => store.czSetQty(store.state.cz.qty + 1));

  // CTAs
  document.getElementById('czAddToCartBtn').addEventListener('click', addToCart);
  document.getElementById('czSendWaBtn').addEventListener('click', sendWhatsApp);
}

function isInputFocused() {
  const t = document.activeElement?.tagName;
  return t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT';
}

function applyTemplate(kind) {
  if (!store.state.cz.productId) { toast('Elegí un producto primero', { type: 'error' }); return; }
  store.czClearDesign();
  if (kind === 'text-only') {
    els.textInput.focus();
    toast('Escribí tu texto y agregalo');
  } else if (kind === 'image-only') {
    els.imageInput.click();
  }
}

/* ============ DRAG / RESIZE / ROTATE ============ */

let drag = null;

function wireElementDragging() {
  els.designLayer.querySelectorAll('.cz-el').forEach(node => {
    node.addEventListener('pointerdown', onElDown);
  });
}

function onElDown(e) {
  const node = e.currentTarget;
  const id = parseInt(node.dataset.id);
  const roleTarget = e.target.dataset.role;
  store.czSelectElement(id);
  const rect = els.designLayer.getBoundingClientRect();
  const el = store.state.cz.elements.find(x => x.id === id);
  if (!el) return;

  if (roleTarget === 'resize') {
    drag = { mode: 'resize', id, startX: e.clientX, startY: e.clientY, origScale: el.scale };
  } else if (roleTarget === 'rotate') {
    const nodeRect = node.getBoundingClientRect();
    drag = { mode: 'rotate', id, cx: nodeRect.left + nodeRect.width / 2, cy: nodeRect.top + nodeRect.height / 2 };
  } else {
    drag = { mode: 'move', id, startX: e.clientX, startY: e.clientY, origX: el.x, origY: el.y, rect };
  }
  e.preventDefault();
  e.stopPropagation();
  window.addEventListener('pointermove', onDragMove);
  window.addEventListener('pointerup', onDragEnd, { once: true });
}

function onDragMove(e) {
  if (!drag) return;
  const el = store.state.cz.elements.find(x => x.id === drag.id);
  if (!el) return;
  if (drag.mode === 'move') {
    const dx = (e.clientX - drag.startX) / drag.rect.width * 100;
    const dy = (e.clientY - drag.startY) / drag.rect.height * 100;
    store.czUpdateElement(drag.id, { x: drag.origX + dx, y: drag.origY + dy }, true);
  } else if (drag.mode === 'resize') {
    const d = e.clientX - drag.startX;
    let ns = drag.origScale + d / 120;
    ns = Math.max(0.2, Math.min(4, ns));
    store.czUpdateElement(drag.id, { scale: ns }, true);
  } else if (drag.mode === 'rotate') {
    const ang = Math.atan2(e.clientY - drag.cy, e.clientX - drag.cx) * 180 / Math.PI + 90;
    store.czUpdateElement(drag.id, { rot: Math.round(ang) }, true);
  }
}

function onDragEnd() {
  if (drag) {
    // Commit to history
    store.czUpdateElement(drag.id, {});
  }
  drag = null;
  window.removeEventListener('pointermove', onDragMove);
}

/* ============ MOCKUP GENERATION ============ */

async function generateMockup() {
  const { productId, elements } = store.state.cz;
  const product = PRODUCTS().find(p => p.id === productId);
  if (!product) return null;

  const size = 700;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');

  // White background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);

  // Draw product
  try {
    const bg = await loadImage(product.img);
    const pad = size * 0.08;
    const avail = size - pad * 2;
    const ratio = Math.min(avail / bg.width, avail / bg.height);
    const dw = bg.width * ratio;
    const dh = bg.height * ratio;
    ctx.drawImage(bg, (size - dw) / 2, (size - dh) / 2, dw, dh);
  } catch (e) {
    console.warn('Failed to draw product bg', e);
  }

  // Draw design elements within print zone
  const zone = PRINT_ZONES()[product.cat] || { x: 32, y: 34, w: 36, h: 32 };
  const zx = zone.x / 100 * size;
  const zy = zone.y / 100 * size;
  const zw = zone.w / 100 * size;
  const zh = zone.h / 100 * size;

  for (const el of elements) {
    ctx.save();
    if (el.type === 'image') {
      try {
        const im = await loadImage(el.src);
        const ew = el.w * el.scale / 100 * zw;
        const eh = el.h * el.scale / 100 * zh;
        const ex = zx + el.x / 100 * zw;
        const ey = zy + el.y / 100 * zh;
        ctx.translate(ex + ew / 2, ey + eh / 2);
        ctx.rotate(el.rot * Math.PI / 180);
        ctx.drawImage(im, -ew / 2, -eh / 2, ew, eh);
      } catch {}
    } else {
      const ex = zx + el.x / 100 * zw;
      const ey = zy + el.y / 100 * zh;
      const fontSize = el.fontSize * el.scale * (size / 700) * 1.3;
      ctx.font = `700 ${fontSize}px ${el.font.replace(/'/g, '')}`;
      ctx.fillStyle = el.color;
      ctx.textBaseline = 'top';
      ctx.translate(ex, ey);
      ctx.rotate(el.rot * Math.PI / 180);
      ctx.fillText(el.text, 0, 0);
    }
    ctx.restore();
  }

  return canvas.toDataURL('image/jpeg', 0.85);
}

async function addToCart() {
  const { productId, elements, qty } = store.state.cz;
  const product = PRODUCTS().find(p => p.id === productId);
  if (!product) { toast('Elegí un producto primero', { type: 'error' }); return; }

  const hasDesign = elements.length > 0;
  const btn = document.getElementById('czAddToCartBtn');
  const originalText = btn.innerHTML;

  if (hasDesign) {
    btn.disabled = true;
    btn.innerHTML = '<div class="spinner"></div> Generando vista previa...';
  }

  let mockup = null;
  const designFiles = [];

  if (hasDesign) {
    try {
      mockup = await generateMockup();
    } catch (e) {
      console.error('mockup fail', e);
    }
    // Extract original images for the order
    elements.filter(e => e.type === 'image').forEach(e => {
      designFiles.push({ name: e.name || 'imagen.png', dataUrl: e.src, isImage: true });
    });
  }

  const texts = elements.filter(e => e.type === 'text').map(e => e.text);
  const notesArr = [];
  if (texts.length) notesArr.push('Texto: ' + texts.join(' / '));
  if (hasDesign) notesArr.push('Diseño personalizado en el editor');

  store.addToCart({
    productId: product.id,
    name: product.name,
    code: product.code,
    img: product.img,
    meta: product.meta,
    qty,
    files: designFiles,
    notes: notesArr.join('. '),
    mockup,
    customized: hasDesign,
  });

  btn.disabled = false;
  btn.innerHTML = originalText;

  toast(`✨ ${product.name} agregado con tu diseño`, {
    action: { label: 'Ver pedido', onClick: () => store.toggleCart(true) }
  });
}

async function sendWhatsApp() {
  const { productId, elements, qty } = store.state.cz;
  const product = PRODUCTS().find(p => p.id === productId);
  if (!product) { toast('Elegí un producto primero', { type: 'error' }); return; }

  let msg = '*CONSULTA DE PERSONALIZACIÓN — FERMAR* 🎨\n\n';
  msg += `*Producto:* ${product.name}\n`;
  msg += `*Código:* ${product.code}\n`;
  msg += `*Cantidad:* ${qty} uni.\n`;
  const texts = elements.filter(e => e.type === 'text').map(e => e.text);
  const imgs = elements.filter(e => e.type === 'image').length;
  if (texts.length) msg += `*Texto:* ${texts.join(' / ')}\n`;
  if (imgs) msg += `*Imágenes en el diseño:* ${imgs}\n`;
  msg += `\n_Diseñé este producto en el personalizador. Les paso los archivos por acá. ¡Gracias!_`;
  window.open(waUrl(CONTACT.phone, msg), '_blank');
}
