/**
 * AUTH MODULE — Supabase edition
 * ================================
 * Real authentication via Supabase Auth (email + password).
 * Sessions are managed by Supabase JS SDK automatically.
 * RLS on the database enforces that only authenticated users can write.
 *
 * Same public interface as the v3 version:
 *   login(password), logout(), isAuthenticated(), sessionRemaining(),
 *   changePassword(current, next), requireAuth(), ensureInitialized()
 *
 * Behavior differences:
 *   - login() now takes (email, password) not just password
 *   - The admin email is stored in a constant so the login page can prefill
 *   - Session persistence handled by Supabase (survives tab close)
 */

import { supabase } from './supabase.js';

/** The admin's email. Fermar always uses this account. */
export const ADMIN_EMAIL = 'fermar.sublimaciones@gmail.com';

/** No-op: Supabase Auth doesn't need initialization on the client. */
export async function ensureInitialized() { return true; }

/**
 * Log in with email + password.
 * If only password is provided (backward compat), uses ADMIN_EMAIL.
 * @returns {Promise<boolean>}
 */
export async function login(emailOrPassword, maybePassword) {
  const email = maybePassword !== undefined ? emailOrPassword : ADMIN_EMAIL;
  const password = maybePassword !== undefined ? maybePassword : emailOrPassword;
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    console.warn('Login failed:', error.message);
    return false;
  }
  return !!data.session;
}

/** Sync check — returns whether there's an active session cached. */
export function isAuthenticated() {
  // supabase.auth.getSession() is async, but for sync guard we use the cached session
  const raw = localStorage.getItem('fermar-supabase-auth');
  if (!raw) return false;
  try {
    const parsed = JSON.parse(raw);
    const session = parsed.currentSession || parsed;
    if (!session || !session.expires_at) return false;
    return session.expires_at * 1000 > Date.now();
  } catch { return false; }
}

/** Async version — the source of truth */
export async function isAuthenticatedAsync() {
  const { data } = await supabase.auth.getSession();
  return !!data.session;
}

/** ms until session expires. 0 if expired or no session. */
export function sessionRemaining() {
  const raw = localStorage.getItem('fermar-supabase-auth');
  if (!raw) return 0;
  try {
    const parsed = JSON.parse(raw);
    const session = parsed.currentSession || parsed;
    if (!session?.expires_at) return 0;
    return Math.max(0, session.expires_at * 1000 - Date.now());
  } catch { return 0; }
}

export async function logout() {
  await supabase.auth.signOut();
}

/** Change the current user's password */
export async function changePassword(current, next) {
  if (!next || next.length < 8) throw new Error('La nueva contraseña debe tener al menos 8 caracteres');
  // First reauthenticate to verify current password
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('No hay sesión activa');
  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: user.email, password: current,
  });
  if (verifyError) throw new Error('Contraseña actual incorrecta');
  // Now update
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) throw new Error(error.message);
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
