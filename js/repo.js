/**
 * REPOSITORY LAYER — Supabase edition
 * =====================================
 * Same interface as the v3 localStorage version.
 * All modules (catalog, customizer, admin) keep working without changes.
 *
 * Data model changes vs v3:
 *  - Products now have snake_case fields (main_image_url instead of img)
 *    Consumers of this API get products in camelCase via the adapter.
 *  - Categories/subcategories are stored server-side.
 *  - Print zones live in their own table keyed by category_id.
 */

import { supabase, BUCKETS, publicUrl, uploadToStorage, deleteFromStorage } from './supabase.js';

/* ---------- Adapters: DB row <-> app object ---------- */

function productFromRow(r) {
  if (!r) return null;
  return {
    id: r.id,
    type: r.type,                      // 'prefab' | 'custom'
    name: r.name,
    code: r.code || '',
    cat: r.category_slug || null,      // slug for URL routing
    catId: r.category_id,
    subcatId: r.subcategory_id,
    subcatSlug: r.subcategory_slug || null,
    meta: r.meta || '',
    description: r.description || '',
    tag: r.tag || '',
    price: r.price || 0,
    priceTiers: r.price_tiers || [],
    img: r.main_image_url || '',
    gallery: r.gallery_urls || [],
    importance: r.importance || 0,
    active: r.active !== false,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function productToRow(p) {
  const row = {
    type: p.type || 'prefab',
    name: p.name || 'Sin nombre',
    code: p.code || '',
    category_id: p.catId || null,
    subcategory_id: p.subcatId || null,
    meta: p.meta || '',
    description: p.description || '',
    tag: p.tag || '',
    price: Number(p.price) || 0,
    price_tiers: p.priceTiers || [],
    main_image_url: p.img || '',
    gallery_urls: p.gallery || [],
    importance: Number(p.importance) || 0,
    active: p.active !== false,
  };
  return row;
}

function categoryFromRow(r) {
  if (!r) return null;
  return {
    id: r.slug,       // consumers use slug as id (backward compat)
    dbId: r.id,       // numeric id for DB relations
    name: r.name,
    slug: r.slug,
    icon: r.icon || '📦',
    order: r.order || 0,
    active: r.active !== false,
  };
}

function subcategoryFromRow(r) {
  if (!r) return null;
  return {
    id: r.id,
    catId: r.category_id,
    name: r.name,
    slug: r.slug,
    order: r.order || 0,
    active: r.active !== false,
  };
}

/* ---------- Cache for category slug<->id mapping ---------- */

let _catCache = null;
async function getCatMap() {
  if (_catCache) return _catCache;
  const { data, error } = await supabase.from('categories').select('*').order('order');
  if (error) throw error;
  _catCache = {
    bySlug: {},
    byId: {},
    all: data.map(categoryFromRow),
  };
  for (const c of _catCache.all) {
    _catCache.bySlug[c.slug] = c;
    _catCache.byId[c.dbId] = c;
  }
  return _catCache;
}
function invalidateCatCache() { _catCache = null; }

/* ---------- Products ---------- */

export const productsRepo = {
  async list({ activeOnly = false, type = null } = {}) {
    let q = supabase.from('products').select('*').order('importance', { ascending: false }).order('id');
    if (activeOnly) q = q.eq('active', true);
    if (type) q = q.eq('type', type);
    const { data, error } = await q;
    if (error) throw error;
    const catMap = await getCatMap();
    // Attach slug to each row
    return data.map(r => {
      r.category_slug = catMap.byId[r.category_id]?.slug;
      return productFromRow(r);
    });
  },

  async get(id) {
    const { data, error } = await supabase.from('products').select('*').eq('id', id).single();
    if (error && error.code !== 'PGRST116') throw error;
    if (!data) return null;
    const catMap = await getCatMap();
    data.category_slug = catMap.byId[data.category_id]?.slug;
    return productFromRow(data);
  },

  async create(data) {
    const row = productToRow(data);
    const { data: created, error } = await supabase.from('products').insert(row).select().single();
    if (error) throw error;
    return productFromRow(created);
  },

  async update(id, patch) {
    const row = productToRow(patch);
    // Only send fields that were provided
    const cleaned = {};
    for (const [k, v] of Object.entries(row)) {
      if (v !== undefined && v !== null) cleaned[k] = v;
    }
    const { data, error } = await supabase.from('products').update(cleaned).eq('id', id).select().single();
    if (error) throw error;
    return productFromRow(data);
  },

  async delete(id) {
    // Try to clean up images (best effort)
    try {
      const product = await this.get(id);
      if (product?.img) await deleteFromStorage(BUCKETS.productImages, product.img);
      for (const url of (product?.gallery || [])) {
        await deleteFromStorage(BUCKETS.productImages, url);
      }
    } catch {}
    const { error } = await supabase.from('products').delete().eq('id', id);
    if (error) throw error;
    return true;
  },

  async toggleActive(id) {
    const p = await this.get(id);
    if (!p) throw new Error('No existe');
    return this.update(id, { active: !p.active });
  },

  /** Upload image and return public URL */
  async uploadImage(file, folder = 'products') {
    const { url } = await uploadToStorage(BUCKETS.productImages, file, folder);
    return url;
  },
};

/* ---------- Categories ---------- */

export const categoriesRepo = {
  async list() {
    const map = await getCatMap();
    // Return with the "Todos" pseudo-category prepended (like v3)
    return [{ id: 'todos', name: 'Todos', icon: '★', order: 0 }, ...map.all];
  },

  async get(slug) {
    const map = await getCatMap();
    return map.bySlug[slug] || null;
  },

  async create({ name, slug, icon }) {
    const finalSlug = slug || slugify(name);
    const map = await getCatMap();
    const order = Math.max(0, ...map.all.map(c => c.order || 0)) + 1;
    const { data, error } = await supabase.from('categories').insert({
      name, slug: finalSlug, icon: icon || '📦', order,
    }).select().single();
    if (error) throw error;
    // Also create default print zone
    await supabase.from('print_zones').insert({
      category_id: data.id, x: 32, y: 34, w: 36, h: 32
    });
    invalidateCatCache();
    return categoryFromRow(data);
  },

  async update(slug, patch) {
    const map = await getCatMap();
    const cat = map.bySlug[slug];
    if (!cat) throw new Error('No existe');
    const cleaned = {};
    if (patch.name !== undefined) cleaned.name = patch.name;
    if (patch.icon !== undefined) cleaned.icon = patch.icon;
    if (patch.order !== undefined) cleaned.order = patch.order;
    const { data, error } = await supabase.from('categories').update(cleaned).eq('id', cat.dbId).select().single();
    if (error) throw error;
    invalidateCatCache();
    return categoryFromRow(data);
  },

  async delete(slug) {
    if (slug === 'todos') throw new Error('No se puede eliminar "Todos"');
    const map = await getCatMap();
    const cat = map.bySlug[slug];
    if (!cat) throw new Error('No existe');
    // Check if products use this category
    const { count } = await supabase.from('products').select('*', { count: 'exact', head: true }).eq('category_id', cat.dbId);
    if (count && count > 0) {
      throw new Error(`No se puede eliminar: ${count} producto(s) usan esta categoría. Reasignalos primero.`);
    }
    const { error } = await supabase.from('categories').delete().eq('id', cat.dbId);
    if (error) throw error;
    invalidateCatCache();
    return true;
  },
};

/* ---------- Subcategories ---------- */

export const subcategoriesRepo = {
  async list(categorySlug = null) {
    let q = supabase.from('subcategories').select('*').order('order').order('name');
    if (categorySlug) {
      const map = await getCatMap();
      const cat = map.bySlug[categorySlug];
      if (!cat) return [];
      q = q.eq('category_id', cat.dbId);
    }
    const { data, error } = await q;
    if (error) throw error;
    return data.map(subcategoryFromRow);
  },
  async listByCategoryId(catDbId) {
    const { data, error } = await supabase.from('subcategories').select('*').eq('category_id', catDbId).order('order');
    if (error) throw error;
    return data.map(subcategoryFromRow);
  },
  async create({ categorySlug, name, slug, order = 0 }) {
    const map = await getCatMap();
    const cat = map.bySlug[categorySlug];
    if (!cat) throw new Error('Categoría no existe');
    const finalSlug = slug || slugify(name);
    const { data, error } = await supabase.from('subcategories').insert({
      category_id: cat.dbId, name, slug: finalSlug, order,
    }).select().single();
    if (error) throw error;
    return subcategoryFromRow(data);
  },
  async update(id, patch) {
    const cleaned = {};
    if (patch.name !== undefined) cleaned.name = patch.name;
    if (patch.slug !== undefined) cleaned.slug = patch.slug;
    if (patch.order !== undefined) cleaned.order = patch.order;
    const { data, error } = await supabase.from('subcategories').update(cleaned).eq('id', id).select().single();
    if (error) throw error;
    return subcategoryFromRow(data);
  },
  async delete(id) {
    // Unset from products first
    await supabase.from('products').update({ subcategory_id: null }).eq('subcategory_id', id);
    const { error } = await supabase.from('subcategories').delete().eq('id', id);
    if (error) throw error;
    return true;
  },
};

/* ---------- Print zones ---------- */

export const zonesRepo = {
  async getAll() {
    const { data, error } = await supabase.from('print_zones').select('*');
    if (error) throw error;
    const map = await getCatMap();
    const out = {};
    for (const row of data) {
      const cat = map.byId[row.category_id];
      if (cat) out[cat.slug] = { x: row.x, y: row.y, w: row.w, h: row.h };
    }
    return out;
  },
  async get(catSlug) {
    const map = await getCatMap();
    const cat = map.bySlug[catSlug];
    if (!cat) return { x: 32, y: 34, w: 36, h: 32 };
    const { data } = await supabase.from('print_zones').select('*').eq('category_id', cat.dbId).single();
    return data ? { x: data.x, y: data.y, w: data.w, h: data.h } : { x: 32, y: 34, w: 36, h: 32 };
  },
  async set(catSlug, zone) {
    const map = await getCatMap();
    const cat = map.bySlug[catSlug];
    if (!cat) throw new Error('Categoría no existe');
    const { error } = await supabase.from('print_zones').upsert({
      category_id: cat.dbId, x: zone.x, y: zone.y, w: zone.w, h: zone.h
    });
    if (error) throw error;
    return zone;
  },
};

/* ---------- Backup ---------- */

export const backupRepo = {
  async export() {
    const [products, categories, subcategories, zones] = await Promise.all([
      productsRepo.list(),
      supabase.from('categories').select('*').then(r => r.data || []),
      supabase.from('subcategories').select('*').then(r => r.data || []),
      supabase.from('print_zones').select('*').then(r => r.data || []),
    ]);
    return {
      version: 2,
      exportedAt: new Date().toISOString(),
      products, categories, subcategories, zones,
    };
  },
};

/* ---------- Custom design upload (for the customizer WhatsApp flow) ---------- */

export const customDesignsRepo = {
  /** Upload a mockup image (data URL or File). Returns public URL. */
  async uploadMockup(dataUrlOrFile, folder = 'mockups') {
    const { url } = await uploadToStorage(BUCKETS.customDesigns, dataUrlOrFile, folder);
    return url;
  },
  /** Upload the original customer image (before mockup was applied). */
  async uploadOriginal(fileOrDataUrl, folder = 'originals') {
    const { url } = await uploadToStorage(BUCKETS.customDesigns, fileOrDataUrl, folder);
    return url;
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

/* ---------- Contact (unchanged) ---------- */
export const CONTACT = {
  phone: '595981561073',
  phoneDisplay: '0981 561 073',
  email: 'fermar.sublimaciones@gmail.com',
  instagram: 'fermar.py',
  instagramUrl: 'https://www.instagram.com/fermar.py/',
};
