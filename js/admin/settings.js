/**
 * Admin — Settings view
 * Password change + backup/restore
 */
import { changePassword } from '../auth.js';
import { backupRepo } from '../repo.js';
import { esc, toast } from '../utils.js';
import { confirmModal } from './modal.js';

export function renderSettingsView(mainEl, actionsEl) {
  actionsEl.innerHTML = '';
  mainEl.innerHTML = `
    <div style="max-width:700px">
      <div class="settings-card">
        <h3>🔒 Cambiar contraseña</h3>
        <form id="pwdForm">
          <div class="form-field">
            <label for="pwCurrent">Contraseña actual</label>
            <input type="password" id="pwCurrent" required autocomplete="current-password">
          </div>
          <div class="form-field">
            <label for="pwNew">Nueva contraseña</label>
            <input type="password" id="pwNew" required minlength="6" autocomplete="new-password">
            <div class="hint">Mínimo 6 caracteres. Elegí algo difícil de adivinar.</div>
          </div>
          <div class="form-field">
            <label for="pwConfirm">Confirmar nueva contraseña</label>
            <input type="password" id="pwConfirm" required minlength="6" autocomplete="new-password">
          </div>
          <button type="submit" class="btn btn-primary">Actualizar contraseña</button>
        </form>
      </div>

      <div class="settings-card">
        <h3>💾 Backup y restauración</h3>
        <p style="font-size:14px; color:var(--ink-600); margin-bottom:var(--s-4)">
          Descargá un backup completo (productos, categorías, zonas) en un archivo JSON.
          Guardalo en un lugar seguro — te permitirá restaurar todo si algo se pierde.
        </p>
        <div class="backup-actions">
          <button class="btn btn-primary" id="exportBackupBtn">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            Descargar backup
          </button>
          <label class="btn btn-secondary">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            Restaurar backup
            <input type="file" id="importBackupInput" accept="application/json" style="display:none">
          </label>
          <button class="btn btn-ghost" id="resetBtn" style="border-color:var(--danger); color:var(--danger)">
            Restablecer catálogo
          </button>
        </div>
      </div>

      <div class="settings-card">
        <h3>ℹ️ Información técnica</h3>
        <div style="font-size:13px; color:var(--ink-700); line-height:1.7">
          <p><strong>Almacenamiento:</strong> Los datos se guardan localmente en el navegador (localStorage). Migrá a un backend real (Firebase, Supabase) cuando quieras que varios usuarios accedan desde distintas máquinas.</p>
          <p style="margin-top:12px"><strong>Seguridad:</strong> La autenticación por contraseña en el frontend es apropiada para uso interno. No es segura contra atacantes técnicos avanzados — cuando se necesite, migrá a un backend con autenticación real.</p>
          <p style="margin-top:12px"><strong>Recomendación:</strong> Descargá un backup semanal y guardalo en un lugar seguro.</p>
        </div>
      </div>
    </div>
  `;

  // Password change
  document.getElementById('pwdForm').addEventListener('submit', async e => {
    e.preventDefault();
    const current = document.getElementById('pwCurrent').value;
    const next = document.getElementById('pwNew').value;
    const confirm = document.getElementById('pwConfirm').value;
    if (next !== confirm) { toast('Las contraseñas no coinciden', { type: 'error' }); return; }
    try {
      await changePassword(current, next);
      toast('✓ Contraseña actualizada');
      e.target.reset();
    } catch (err) {
      toast(err.message, { type: 'error' });
    }
  });

  // Export
  document.getElementById('exportBackupBtn').addEventListener('click', async () => {
    const data = await backupRepo.export();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fermar-backup-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Backup descargado');
  });

  // Import
  document.getElementById('importBackupInput').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const ok = await confirmModal({
        title: 'Restaurar backup',
        message: `Esto reemplazará TODOS los productos, categorías y zonas actuales con los del archivo (${data.products?.length || 0} productos). ¿Continuar?`,
        confirmLabel: 'Sí, restaurar',
        danger: true,
      });
      if (ok) {
        await backupRepo.import(data);
        toast('Backup restaurado');
      }
    } catch (err) {
      toast('Archivo inválido', { type: 'error' });
    }
    e.target.value = '';
  });

  // Reset
  document.getElementById('resetBtn').addEventListener('click', async () => {
    const ok = await confirmModal({
      title: 'Restablecer catálogo',
      message: 'Se restaurarán los 110 productos originales del catálogo Fermar (sin precios). Los productos y categorías actuales se perderán. ¿Continuar?',
      confirmLabel: 'Sí, restablecer',
      danger: true,
    });
    if (ok) {
      await backupRepo.reset();
      toast('Catálogo restablecido');
      setTimeout(() => location.reload(), 800);
    }
  });
}
