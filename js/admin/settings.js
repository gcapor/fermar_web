/**
 * Admin — Settings view (Supabase edition)
 * Password change + backup export
 */
import { changePassword } from '../auth.js';
import { backupRepo } from '../repo.js';
import { esc, toast } from '../utils.js';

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
            <input type="password" id="pwNew" required minlength="8" autocomplete="new-password">
            <div class="hint">Mínimo 8 caracteres. Elegí algo difícil de adivinar.</div>
          </div>
          <div class="form-field">
            <label for="pwConfirm">Confirmar nueva contraseña</label>
            <input type="password" id="pwConfirm" required minlength="8" autocomplete="new-password">
          </div>
          <button type="submit" class="btn btn-primary">Actualizar contraseña</button>
        </form>
      </div>

      <div class="settings-card">
        <h3>💾 Backup de datos</h3>
        <p style="font-size:14px; color:var(--ink-600); margin-bottom:var(--s-4)">
          Descargá un backup completo (productos, categorías, zonas de impresión) en un archivo JSON.
          Guardalo en un lugar seguro como respaldo.
        </p>
        <button class="btn btn-primary" id="exportBackupBtn">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          Descargar backup
        </button>
      </div>

      <div class="settings-card">
        <h3>ℹ️ Información del sistema</h3>
        <div style="font-size:13px; color:var(--ink-700); line-height:1.7">
          <p><strong>Backend:</strong> Supabase (PostgreSQL + Storage + Auth)</p>
          <p style="margin-top:8px"><strong>Almacenamiento de imágenes:</strong> Supabase Storage (los archivos se sirven desde CDN global).</p>
          <p style="margin-top:8px"><strong>Sincronización:</strong> Los cambios que hagas acá se ven al instante en la web pública para todos los clientes, en cualquier navegador y dispositivo.</p>
          <p style="margin-top:8px"><strong>Recomendación:</strong> Descargá un backup mensual como precaución.</p>
        </div>
      </div>
    </div>
  `;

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

  document.getElementById('exportBackupBtn').addEventListener('click', async () => {
    try {
      const data = await backupRepo.export();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fermar-backup-${new Date().toISOString().slice(0,10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast('Backup descargado');
    } catch (err) {
      toast('Error al generar backup: ' + err.message, { type: 'error' });
    }
  });
}
