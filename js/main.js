/**
 * Main entry point - loads catalog from repo, then initializes UI
 */
import { productsRepo, categoriesRepo, zonesRepo } from './repo.js';
import { store } from './store.js';
import { initCatalog } from './catalog.js';
import { initCustomizer } from './customizer.js';
import { initCart } from './cart.js';

function scrollToCustomizer() {
  document.getElementById('personalizador').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function bootstrap() {
  // Load data from repo
  const [products, categories, zones] = await Promise.all([
    productsRepo.list({ activeOnly: false }),
    categoriesRepo.list(),
    zonesRepo.getAll(),
  ]);
  store.setCatalog({ products, categories, zones });

  // Initialize UI modules
  initCart();
  initCustomizer();
  initCatalog(scrollToCustomizer);

  // Handle preselect from product detail page
  const preselect = sessionStorage.getItem('fermar_cz_preselect');
  if (preselect) {
    sessionStorage.removeItem('fermar_cz_preselect');
    const id = parseInt(preselect);
    if (!isNaN(id) && store.getProduct(id)) {
      setTimeout(() => {
        store.czSelectProduct(id);
        scrollToCustomizer();
      }, 300);
    }
  }

  // Smooth anchor scrolling
  document.querySelectorAll('a[href^="#"]').forEach(a => {
    a.addEventListener('click', e => {
      const href = a.getAttribute('href');
      if (href.length > 1) {
        const t = document.querySelector(href);
        if (t) { e.preventDefault(); t.scrollIntoView({ behavior: 'smooth' }); }
      }
    });
  });

  // Listen for cross-tab admin changes so the storefront reloads when admin edits
  window.addEventListener('storage', e => {
    if (e.key === 'fermar_products_v1' || e.key === 'fermar_categories_v1' || e.key === 'fermar_zones_v1') {
      // Reload catalog
      Promise.all([
        productsRepo.list({ activeOnly: false }),
        categoriesRepo.list(),
        zonesRepo.getAll(),
      ]).then(([p, c, z]) => store.setCatalog({ products: p, categories: c, zones: z }));
    }
  });
}

document.addEventListener('DOMContentLoaded', bootstrap);
