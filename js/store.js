/**
 * Store — centralized state with pub/sub + loaded catalog data
 */

const STORAGE_KEY = 'fermar_cart_v2';

function loadCart() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}
function saveCart(cart) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cart)); } catch {}
}

const state = {
  products: [], categories: [], zones: {},
  dataReady: false,

  catalogCategory: 'todos',
  catalogSearch: '',

  cart: loadCart(),

  cz: {
    productId: null, elements: [], selectedElId: null, qty: 1,
    nextElId: 1, showZone: true, step: 1,
    history: [], historyIdx: -1,
  },

  cartOpen: false,
  activeMobileTab: 'stage',
};

const listeners = new Set();
function notify() { for (const fn of listeners) { try { fn(state); } catch (e) { console.error(e); } } }

export const store = {
  get state() { return state; },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  setCatalog({ products, categories, zones }) {
    state.products = products;
    state.categories = categories;
    state.zones = zones;
    state.dataReady = true;
    notify();
  },
  getProduct(id) { return state.products.find(p => p.id === id) || null; },
  getCategoryName(id) { return (state.categories.find(c => c.id === id) || {}).name || id; },
  getPrintZone(catId) { return state.zones[catId] || { x: 32, y: 34, w: 36, h: 32 }; },

  addToCart(item) {
    if (!item.customized) {
      const existing = state.cart.find(c => c.productId === item.productId && !c.customized);
      if (existing) { existing.qty += item.qty; saveCart(state.cart); notify(); return existing; }
    }
    item.lineId = 'l_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    state.cart.push(item);
    saveCart(state.cart); notify();
    return item;
  },
  removeFromCart(lineId) { state.cart = state.cart.filter(i => i.lineId !== lineId); saveCart(state.cart); notify(); },
  updateCartQty(lineId, delta) {
    const item = state.cart.find(i => i.lineId === lineId);
    if (!item) return;
    item.qty = Math.max(1, item.qty + delta);
    saveCart(state.cart); notify();
  },
  updateCartNotes(lineId, notes) {
    const item = state.cart.find(i => i.lineId === lineId);
    if (item) { item.notes = notes; saveCart(state.cart); }
  },
  addCartFile(lineId, file) {
    const item = state.cart.find(i => i.lineId === lineId);
    if (!item) return;
    if (!item.files) item.files = [];
    item.files.push(file);
    saveCart(state.cart); notify();
  },
  removeCartFile(lineId, idx) {
    const item = state.cart.find(i => i.lineId === lineId);
    if (!item?.files) return;
    item.files.splice(idx, 1);
    saveCart(state.cart); notify();
  },
  cartTotalUnits() { return state.cart.reduce((s, i) => s + i.qty, 0); },
  cartTotalPrice() {
    let total = 0;
    for (const item of state.cart) {
      const product = this.getProduct(item.productId);
      if (!product) continue;
      total += resolvePrice(product, item.qty) * item.qty;
    }
    return total;
  },

  toggleCart(open) {
    state.cartOpen = open !== undefined ? open : !state.cartOpen;
    document.body.style.overflow = state.cartOpen ? 'hidden' : '';
    notify();
  },
  setCatalogCategory(cat) { state.catalogCategory = cat; notify(); },
  setCatalogSearch(q) { state.catalogSearch = q; notify(); },
  setMobileTab(t) { state.activeMobileTab = t; notify(); },

  czSelectProduct(id) {
    state.cz.productId = id;
    state.cz.elements = []; state.cz.selectedElId = null;
    state.cz.qty = 1; state.cz.nextElId = 1;
    state.cz.step = Math.max(state.cz.step, 2);
    state.cz.history = []; state.cz.historyIdx = -1;
    notify();
  },
  czAddElement(el) {
    el.id = state.cz.nextElId++;
    state.cz.elements.push(el);
    state.cz.selectedElId = el.id;
    if (state.cz.step < 2) state.cz.step = 2;
    saveHistory(); notify();
  },
  czUpdateElement(id, patch, silent = false) {
    const el = state.cz.elements.find(e => e.id === id);
    if (!el) return;
    Object.assign(el, patch);
    if (!silent) saveHistory();
    notify();
  },
  czSelectElement(id) { state.cz.selectedElId = id; notify(); },
  czDeleteElement(id) {
    state.cz.elements = state.cz.elements.filter(e => e.id !== id);
    if (state.cz.selectedElId === id) state.cz.selectedElId = null;
    saveHistory(); notify();
  },
  czDuplicateElement(id) {
    const el = state.cz.elements.find(e => e.id === id);
    if (!el) return;
    const copy = { ...el, id: state.cz.nextElId++, x: el.x + 5, y: el.y + 5 };
    state.cz.elements.push(copy);
    state.cz.selectedElId = copy.id;
    saveHistory(); notify();
  },
  czBringToFront(id) {
    const idx = state.cz.elements.findIndex(e => e.id === id);
    if (idx < 0) return;
    const [el] = state.cz.elements.splice(idx, 1);
    state.cz.elements.push(el);
    saveHistory(); notify();
  },
  czSendToBack(id) {
    const idx = state.cz.elements.findIndex(e => e.id === id);
    if (idx < 0) return;
    const [el] = state.cz.elements.splice(idx, 1);
    state.cz.elements.unshift(el);
    saveHistory(); notify();
  },
  czClearDesign() { state.cz.elements = []; state.cz.selectedElId = null; saveHistory(); notify(); },
  czSetQty(q) { state.cz.qty = Math.max(1, q); notify(); },
  czToggleZone() { state.cz.showZone = !state.cz.showZone; notify(); },
  czSetStep(n) { state.cz.step = n; notify(); },

  czUndo() {
    if (state.cz.historyIdx <= 0) return;
    state.cz.historyIdx--;
    state.cz.elements = JSON.parse(JSON.stringify(state.cz.history[state.cz.historyIdx]));
    state.cz.selectedElId = null; notify();
  },
  czRedo() {
    if (state.cz.historyIdx >= state.cz.history.length - 1) return;
    state.cz.historyIdx++;
    state.cz.elements = JSON.parse(JSON.stringify(state.cz.history[state.cz.historyIdx]));
    state.cz.selectedElId = null; notify();
  },
  canUndo() { return state.cz.historyIdx > 0; },
  canRedo() { return state.cz.historyIdx < state.cz.history.length - 1; },
};

function saveHistory() {
  state.cz.history = state.cz.history.slice(0, state.cz.historyIdx + 1);
  state.cz.history.push(JSON.parse(JSON.stringify(state.cz.elements)));
  if (state.cz.history.length > 30) state.cz.history.shift();
  state.cz.historyIdx = state.cz.history.length - 1;
}

/** Resolve price for a given qty using volume tiers */
export function resolvePrice(product, qty) {
  if (!product) return 0;
  const base = product.price || 0;
  const tiers = (product.priceTiers || []).slice().sort((a, b) => b.minQty - a.minQty);
  for (const t of tiers) {
    if (qty >= t.minQty) return t.price;
  }
  return base;
}

export function formatGs(n) {
  if (!n || n <= 0) return '—';
  return 'Gs. ' + Number(n).toLocaleString('es-PY');
}
