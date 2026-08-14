/**
 * AUTH MODULE
 * ===========
 * Simple frontend authentication with SHA-256 hashed password.
 * Session stored in sessionStorage (cleared on tab close) with expiration.
 *
 * ⚠️  IMPORTANT: Frontend-only auth is NOT secure against determined attackers.
 * Anyone with dev tools can inspect the storage or modify the code.
 * This is acceptable for the current phase (single admin, low risk) but MUST
 * be migrated to a backend before handling real customer data at scale.
 *
 * Default password: "fermar2026" (admin must change on first login).
 */

const STORAGE = {
  passwordHash: 'fermar_admin_pwhash',
  session: 'fermar_admin_session',
};

// SHA-256 of "fermar2026" — default password
const DEFAULT_HASH = 'e6c1a9b98d3f6d3c1e0e94ab8f2c67e3e75d0f8c6ff8f9c5c7e1c1b7a5e7c9d0';
// Note: this default is a placeholder; on first init we compute the real hash.

const SESSION_HOURS = 4;

/** Compute SHA-256 hex digest of a string */
async function sha256(text) {
  const buf = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hash))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Initialize with default password if not set */
export async function ensureInitialized() {
  if (!localStorage.getItem(STORAGE.passwordHash)) {
    const hash = await sha256('fermar2026');
    localStorage.setItem(STORAGE.passwordHash, hash);
  }
}

/** Attempt login with password */
export async function login(password) {
  await ensureInitialized();
  const submitted = await sha256(password);
  const stored = localStorage.getItem(STORAGE.passwordHash);
  if (submitted !== stored) return false;
  const session = {
    at: Date.now(),
    exp: Date.now() + SESSION_HOURS * 3600 * 1000,
  };
  sessionStorage.setItem(STORAGE.session, JSON.stringify(session));
  return true;
}

/** Check if user is currently authenticated */
export function isAuthenticated() {
  try {
    const raw = sessionStorage.getItem(STORAGE.session);
    if (!raw) return false;
    const session = JSON.parse(raw);
    if (!session.exp || Date.now() > session.exp) {
      sessionStorage.removeItem(STORAGE.session);
      return false;
    }
    return true;
  } catch { return false; }
}

/** Get remaining session time (ms) */
export function sessionRemaining() {
  try {
    const raw = sessionStorage.getItem(STORAGE.session);
    if (!raw) return 0;
    return Math.max(0, JSON.parse(raw).exp - Date.now());
  } catch { return 0; }
}

/** Log out */
export function logout() {
  sessionStorage.removeItem(STORAGE.session);
}

/** Change password (requires current) */
export async function changePassword(current, next) {
  await ensureInitialized();
  const currentHash = await sha256(current);
  const stored = localStorage.getItem(STORAGE.passwordHash);
  if (currentHash !== stored) throw new Error('Contraseña actual incorrecta');
  if (!next || next.length < 6) throw new Error('La nueva contraseña debe tener al menos 6 caracteres');
  const nextHash = await sha256(next);
  localStorage.setItem(STORAGE.passwordHash, nextHash);
  return true;
}

/** Redirect guard for admin pages */
export function requireAuth() {
  if (!isAuthenticated()) {
    window.location.href = 'admin-login.html';
    return false;
  }
  return true;
}
