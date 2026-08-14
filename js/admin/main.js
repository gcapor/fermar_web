/**
 * Admin main entry - handles routing between views
 */
import { requireAuth, logout, sessionRemaining } from '../auth.js';
import { renderProductsView } from './products.js';
import { renderCategoriesView } from './categories.js';
import { renderSettingsView } from './settings.js';

// Guard
if (!requireAuth()) throw new Error('Not authenticated');

const VIEWS = {
  products:   { title: 'Productos',   render: renderProductsView },
  categories: { title: 'Categorías',  render: renderCategoriesView },
  settings:   { title: 'Ajustes',     render: renderSettingsView },
};

const mainEl = document.getElementById('adminMain');
const actionsEl = document.getElementById('viewActions');
const titleEl = document.getElementById('viewTitle');
const navBtns = document.querySelectorAll('.admin-nav-item[data-view]');
const sidebar = document.getElementById('adminSidebar');

let currentView = 'products';

async function goTo(viewKey) {
  const view = VIEWS[viewKey];
  if (!view) return;
  currentView = viewKey;
  navBtns.forEach(b => b.classList.toggle('active', b.dataset.view === viewKey));
  titleEl.textContent = view.title;
  mainEl.innerHTML = '<div style="padding:40px; text-align:center; color:var(--ink-600)">Cargando...</div>';
  try {
    await view.render(mainEl, actionsEl);
  } catch (e) {
    console.error(e);
    mainEl.innerHTML = `<div style="padding:40px; text-align:center; color:var(--danger)">Error al cargar la vista</div>`;
  }
  // Close mobile sidebar
  sidebar.classList.remove('open');
  // Update URL hash for shareable views
  history.replaceState(null, '', '#' + viewKey);
}

// Wire nav
navBtns.forEach(b => b.addEventListener('click', () => goTo(b.dataset.view)));

// Logout
document.getElementById('logoutBtn').addEventListener('click', () => {
  logout();
  window.location.href = 'admin-login.html';
});

// Mobile menu
document.getElementById('mobileMenuBtn').addEventListener('click', e => {
  e.stopPropagation();
  sidebar.classList.toggle('open');
});
document.addEventListener('click', e => {
  if (sidebar.classList.contains('open') && !sidebar.contains(e.target)) {
    sidebar.classList.remove('open');
  }
});

// Session countdown
function updateSession() {
  const ms = sessionRemaining();
  const el = document.getElementById('sessionInfo').lastElementChild;
  if (ms <= 0) {
    logout();
    window.location.href = 'admin-login.html';
    return;
  }
  const mins = Math.floor(ms / 60000);
  const hrs = Math.floor(mins / 60);
  el.textContent = hrs > 0 ? `Sesión ${hrs}h ${mins % 60}m` : `Sesión ${mins}m`;
}
setInterval(updateSession, 30000);
updateSession();

// Initial route from hash
const initial = (location.hash.slice(1) in VIEWS) ? location.hash.slice(1) : 'products';
goTo(initial);
