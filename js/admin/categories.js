/**
 * Admin — Categories view
 * CRUD for categories + print zone editor
 */
import { categoriesRepo, productsRepo, zonesRepo } from '../repo.js';
import { esc, toast } from '../utils.js';
import { openModal, confirmModal } from './modal.js';

export async function renderCategoriesView(mainEl, actionsEl) {
  actionsEl.innerHTML = `
    <button class="btn btn-primary btn-sm" id="newCatBtn">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      Nueva categoría
    </button>
  `;

  await renderGrid(mainEl);
  document.getElementById('newCatBtn').addEventListener('click', () => openCatForm(null));
}

async function renderGrid(mainEl) {
  const cats = await categoriesRepo.list();
  const products = await productsRepo.list();
  const counts = {};
  products.forEach(p => { counts[p.cat] = (counts[p.cat] || 0) + 1; });

  const visible = cats.filter(c => c.id !== 'todos');
  if (visible.length === 0) {
    mainEl.innerHTML = `
      <div class="admin-table-wrap">
        <div class="empty-table">
          <h3>Sin categorías</h3>
          <p>Creá tu primera categoría con el botón de arriba</p>
        </div>
      </div>`;
    return;
  }

  mainEl.innerHTML = `
    <div class="cat-grid" id="catGrid">
      ${visible.map(c => `
        <div class="cat-card">
          <div class="cat-card-icon">${esc(c.icon || '📦')}</div>
          <div class="cat-card-info">
            <div class="cat-card-name">${esc(c.name)}</div>
            <div class="cat-card-meta">${counts[c.id] || 0} producto${(counts[c.id]||0)!==1?'s':''} · <span style="font-family:monospace">${esc(c.id)}</span></div>
          </div>
          <div class="cat-card-actions">
            <button class="icon-btn" data-action="zone" data-id="${esc(c.id)}" title="Editar zona de impresión">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 012-2h2M17 3h2a2 2 0 012 2v2M21 17v2a2 2 0 01-2 2h-2M7 21H5a2 2 0 01-2-2v-2"/></svg>
            </button>
            <button class="icon-btn" data-action="edit" data-id="${esc(c.id)}" title="Editar">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
            </button>
            <button class="icon-btn danger" data-action="delete" data-id="${esc(c.id)}" title="Eliminar">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-2 14a2 2 0 01-2 2H9a2 2 0 01-2-2L5 6"/></svg>
            </button>
          </div>
        </div>
      `).join('')}
    </div>
  `;

  document.getElementById('catGrid').addEventListener('click', async e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const id = btn.dataset.id;
    const action = btn.dataset.action;
    const cat = await categoriesRepo.get(id);
    if (!cat) return;
    if (action === 'edit') openCatForm(cat);
    else if (action === 'zone') openZoneEditor(cat);
    else if (action === 'delete') {
      const ok = await confirmModal({
        title: 'Eliminar categoría',
        message: `¿Seguro que querés eliminar "${cat.name}"?`,
        confirmLabel: 'Sí, eliminar',
        danger: true,
      });
      if (ok) {
        try {
          await categoriesRepo.delete(id);
          toast('Categoría eliminada');
          renderGrid(mainEl);
        } catch (e) {
          toast(e.message, { type: 'error' });
        }
      }
    }
  });
}

async function openCatForm(cat) {
  const isEdit = !!cat;
  const body = `
    <form id="catForm">
      <div class="form-row">
        <div class="form-field">
          <label for="cName">Nombre *</label>
          <input type="text" id="cName" required value="${esc(cat?.name || '')}">
        </div>
        <div class="form-field" style="max-width:100px">
          <label for="cIcon">Icono</label>
          <input type="text" id="cIcon" value="${esc(cat?.icon || '')}" maxlength="2" placeholder="🎨">
        </div>
      </div>
      ${!isEdit ? `
        <div class="form-field">
          <label for="cId">ID (opcional)</label>
          <input type="text" id="cId" placeholder="Se genera automáticamente" pattern="[a-z0-9-]+" maxlength="32">
          <div class="hint">Solo minúsculas, números y guiones. Se usa internamente.</div>
        </div>
      ` : `<input type="hidden" id="cId" value="${esc(cat.id)}">`}
    </form>
  `;

  await openModal({
    title: isEdit ? 'Editar categoría' : 'Nueva categoría',
    body,
    buttons: [
      { label: 'Cancelar', variant: 'ghost', dismiss: true },
      {
        label: isEdit ? 'Guardar' : 'Crear',
        variant: 'primary',
        onClick: async (bodyEl) => {
          const name = bodyEl.querySelector('#cName').value.trim();
          const icon = bodyEl.querySelector('#cIcon').value.trim() || '📦';
          const id = bodyEl.querySelector('#cId').value.trim();
          if (!name) { toast('El nombre es obligatorio', { type: 'error' }); return false; }
          try {
            if (isEdit) {
              await categoriesRepo.update(cat.id, { name, icon });
              toast('Categoría actualizada');
            } else {
              await categoriesRepo.create({ id: id || undefined, name, icon });
              toast('Categoría creada');
            }
            renderGrid(document.getElementById('adminMain'));
            return true;
          } catch (e) {
            toast(e.message, { type: 'error' });
            return false;
          }
        },
      },
    ],
  });
}

async function openZoneEditor(cat) {
  const zone = await zonesRepo.get(cat.id);
  const body = `
    <p style="font-size:14px; color:var(--ink-600); margin-bottom:var(--s-4)">
      Definí en qué zona del producto se ubicará el diseño del cliente.
      Los valores son porcentajes (0 a 100) del tamaño del producto.
    </p>
    <div class="zone-editor">
      <div class="zone-preview" id="zonePreview">
        <div class="zone-preview-box" id="zoneBox"></div>
      </div>
      <div class="zone-fields">
        <div class="zone-field">
          <label>Posición X (%)</label>
          <input type="number" id="zX" min="0" max="100" step="1" value="${zone.x}">
        </div>
        <div class="zone-field">
          <label>Posición Y (%)</label>
          <input type="number" id="zY" min="0" max="100" step="1" value="${zone.y}">
        </div>
        <div class="zone-field">
          <label>Ancho (%)</label>
          <input type="number" id="zW" min="1" max="100" step="1" value="${zone.w}">
        </div>
        <div class="zone-field">
          <label>Alto (%)</label>
          <input type="number" id="zH" min="1" max="100" step="1" value="${zone.h}">
        </div>
      </div>
    </div>
  `;

  const done = openModal({
    title: `Zona de impresión: ${cat.name}`,
    body,
    buttons: [
      { label: 'Cancelar', variant: 'ghost', dismiss: true },
      {
        label: 'Guardar zona',
        variant: 'primary',
        onClick: async (bodyEl) => {
          const z = {
            x: clamp(parseInt(bodyEl.querySelector('#zX').value) || 0, 0, 100),
            y: clamp(parseInt(bodyEl.querySelector('#zY').value) || 0, 0, 100),
            w: clamp(parseInt(bodyEl.querySelector('#zW').value) || 1, 1, 100),
            h: clamp(parseInt(bodyEl.querySelector('#zH').value) || 1, 1, 100),
          };
          await zonesRepo.set(cat.id, z);
          toast('Zona guardada');
          return true;
        },
      },
    ],
  });

  // Live preview
  setTimeout(() => {
    const box = document.getElementById('zoneBox');
    const inputs = ['zX', 'zY', 'zW', 'zH'].map(id => document.getElementById(id));
    const update = () => {
      box.style.left = inputs[0].value + '%';
      box.style.top = inputs[1].value + '%';
      box.style.width = inputs[2].value + '%';
      box.style.height = inputs[3].value + '%';
    };
    update();
    inputs.forEach(i => i.addEventListener('input', update));
  }, 0);

  await done;
}

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
