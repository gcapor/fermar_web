/**
 * REPOSITORY LAYER
 * ================
 * Data access abstraction. Currently backed by localStorage.
 * To migrate to Firebase/Supabase later, only this file needs to change —
 * all consumers (catalog, customizer, admin) use the same async interface.
 *
 * All methods return Promises so the API is already async-compatible.
 */

import { PRODUCTS as SEED_PRODUCTS, CATEGORIES as SEED_CATEGORIES, PRINT_ZONES as SEED_ZONES } from '../data/products.js';

const STORAGE = {
  products: 'fermar_products_v1',
  categories: 'fermar_categories_v1',
  zones: 'fermar_zones_v1',
  seeded: 'fermar_seeded_v1',
};

/* ---------- Helpers ---------- */
function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch (e) {
    // Quota exceeded — most likely too many base64 images
    console.error('Storage write failed:', e);
    return false;
  }
}
function newId(items) {
  return items.length === 0 ? 1 : Math.max(...items.map(i => i.id || 0)) + 1;
}

/* ---------- Seeding ---------- */
/**
 * Example prices per category (in Gs.) for the initial seed.
 * These are illustrative — the admin can edit them all in the back office.
 * The point is to show a realistic-looking site on first load.
 */
const SEED_PRICES_BY_CAT = {
  uniformes:  { base: 95000,  tiers: [{ minQty: 10, price: 85000 }, { minQty: 50, price: 75000 }, { minQty: 100, price: 68000 }] },
  tazas:      { base: 45000,  tiers: [{ minQty: 10, price: 40000 }, { minQty: 50, price: 35000 }, { minQty: 100, price: 30000 }] },
  termos:     { base: 85000,  tiers: [{ minQty: 10, price: 78000 }, { minQty: 50, price: 70000 }] },
  choperas:   { base: 55000,  tiers: [{ minQty: 10, price: 50000 }, { minQty: 50, price: 45000 }] },
  mate:       { base: 45000,  tiers: [{ minQty: 10, price: 40000 }] },
  llaveros:   { base: 18000,  tiers: [{ minQty: 10, price: 15000 }, { minQty: 50, price: 12000 }, { minQty: 100, price: 10000 }] },
  abridores:  { base: 25000,  tiers: [{ minQty: 10, price: 22000 }, { minQty: 50, price: 18000 }] },
  grabado:    { base: 35000,  tiers: [{ minQty: 10, price: 30000 }] },
  cuadros:    { base: 65000,  tiers: [{ minQty: 5,  price: 58000 }] },
  oficina:    { base: 32000,  tiers: [{ minQty: 10, price: 28000 }] },
  mochilas:   { base: 55000,  tiers: [{ minQty: 10, price: 48000 }, { minQty: 50, price: 42000 }] },
  accesorios: { base: 25000,  tiers: [{ minQty: 10, price: 22000 }] },
};

/** On first run, copy the seed catalog into storage so the admin can edit it. */
function ensureSeeded() {
  if (localStorage.getItem(STORAGE.seeded)) return;
  const seededProducts = SEED_PRODUCTS.map(p => {
    const catPrices = SEED_PRICES_BY_CAT[p.cat] || { base: 0, tiers: [] };
    return {
      ...p,
      description: '',
      gallery: [],
      price: catPrices.base,
      priceTiers: [...catPrices.tiers],
      active: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  });
  write(STORAGE.products, seededProducts);
  write(STORAGE.categories, SEED_CATEGORIES.map(c => ({ ...c })));
  write(STORAGE.zones, { ...SEED_ZONES });
  localStorage.setItem(STORAGE.seeded, '1');
}
ensureSeeded();

/* ---------- Products ---------- */
export const productsRepo = {
  async list({ activeOnly = false } = {}) {
    const all = read(STORAGE.products, []);
    return activeOnly ? all.filter(p => p.active !== false) : all;
  },
  async get(id) {
    const all = read(STORAGE.products, []);
    return all.find(p => p.id === id) || null;
  },
  async create(data) {
    const all = read(STORAGE.products, []);
    const product = {
      id: newId(all),
      name: data.name || 'Sin nombre',
      code: data.code || '',
      cat: data.cat || 'accesorios',
      meta: data.meta || '',
      description: data.description || '',
      img: data.img || '',
      gallery: data.gallery || [],
      tag: data.tag || '',
      price: Number(data.price) || 0,
      priceTiers: data.priceTiers || [],
      active: data.active !== false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    all.push(product);
    if (!write(STORAGE.products, all)) throw new Error('Storage lleno');
    return product;
  },
  async update(id, patch) {
    const all = read(STORAGE.products, []);
    const idx = all.findIndex(p => p.id === id);
    if (idx < 0) throw new Error('Producto no encontrado');
    all[idx] = { ...all[idx], ...patch, id, updatedAt: Date.now() };
    if (!write(STORAGE.products, all)) throw new Error('Storage lleno');
    return all[idx];
  },
  async delete(id) {
    let all = read(STORAGE.products, []);
    all = all.filter(p => p.id !== id);
    write(STORAGE.products, all);
    return true;
  },
  async toggleActive(id) {
    const p = await this.get(id);
    if (!p) throw new Error('No existe');
    return this.update(id, { active: !p.active });
  },
};

/* ---------- Categories ---------- */
export const categoriesRepo = {
  async list() {
    return read(STORAGE.categories, []);
  },
  async get(id) {
    const all = read(STORAGE.categories, []);
    return all.find(c => c.id === id) || null;
  },
  async create(data) {
    const all = read(STORAGE.categories, []);
    const id = data.id || slugify(data.name || 'cat');
    if (all.some(c => c.id === id)) throw new Error('Ya existe una categoría con ese ID');
    const cat = { id, name: data.name || 'Sin nombre', icon: data.icon || '📦' };
    all.push(cat);
    write(STORAGE.categories, all);
    // Add default zone
    const zones = read(STORAGE.zones, {});
    if (!zones[id]) {
      zones[id] = { x: 32, y: 34, w: 36, h: 32 };
      write(STORAGE.zones, zones);
    }
    return cat;
  },
  async update(id, patch) {
    const all = read(STORAGE.categories, []);
    const idx = all.findIndex(c => c.id === id);
    if (idx < 0) throw new Error('Categoría no encontrada');
    // Don't allow changing id (would break product refs)
    all[idx] = { ...all[idx], ...patch, id };
    write(STORAGE.categories, all);
    return all[idx];
  },
  async delete(id) {
    if (id === 'todos') throw new Error('No se puede eliminar "Todos"');
    // Check if any product uses this category
    const products = await productsRepo.list();
    const inUse = products.filter(p => p.cat === id);
    if (inUse.length > 0) {
      throw new Error(`No se puede eliminar: ${inUse.length} producto(s) usan esta categoría. Reasignalos primero.`);
    }
    let all = read(STORAGE.categories, []);
    all = all.filter(c => c.id !== id);
    write(STORAGE.categories, all);
    // Also delete zone
    const zones = read(STORAGE.zones, {});
    delete zones[id];
    write(STORAGE.zones, zones);
    return true;
  },
};

/* ---------- Print zones (per category) ---------- */
export const zonesRepo = {
  async getAll() {
    return read(STORAGE.zones, {});
  },
  async get(catId) {
    const zones = read(STORAGE.zones, {});
    return zones[catId] || { x: 32, y: 34, w: 36, h: 32 };
  },
  async set(catId, zone) {
    const zones = read(STORAGE.zones, {});
    zones[catId] = zone;
    write(STORAGE.zones, zones);
    return zone;
  },
};

/* ---------- Backup / Restore ---------- */
export const backupRepo = {
  async export() {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      products: read(STORAGE.products, []),
      categories: read(STORAGE.categories, []),
      zones: read(STORAGE.zones, {}),
    };
  },
  async import(data) {
    if (!data || !Array.isArray(data.products)) throw new Error('Backup inválido');
    write(STORAGE.products, data.products);
    if (Array.isArray(data.categories)) write(STORAGE.categories, data.categories);
    if (data.zones && typeof data.zones === 'object') write(STORAGE.zones, data.zones);
    return true;
  },
  async reset() {
    localStorage.removeItem(STORAGE.products);
    localStorage.removeItem(STORAGE.categories);
    localStorage.removeItem(STORAGE.zones);
    localStorage.removeItem(STORAGE.seeded);
    ensureSeeded();
    return true;
  },
};

/* ---------- Utils ---------- */
function slugify(s) {
  return String(s).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'cat';
}

/* ---------- Contact (still hardcoded, low churn) ---------- */
export { CONTACT } from '../data/products.js';
