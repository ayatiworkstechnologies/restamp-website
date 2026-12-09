"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { AdminSession, AdminAuthContextType } from '@/types/admin-auth';
import { apiPost, errorMessage, isApiError } from '@/lib/api/client';
import { clearSession, getSession, saveSession } from '@/lib/api/session';
import { getAdminMe, type AdminMe } from '@/lib/api/admin';

/**
 * Admin sign-in on the real backend:
 *   POST /admin/auth/login ({ email, password }) -> Admin JWT (per-tab session) -> GET /admin/me.
 * Only s.roshan0202@gmail.com is authorized; backend enforces email + scrypt password +
 * admin_access JWT claims on every /admin/* request. On load the stored session is
 * re-confirmed with GET /admin/me.
 */

const AUTHORIZED_ADMIN_EMAIL = 's.roshan0202@gmail.com';

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

type AdminLoginOut = {
  access_token: string;
  token_type: string;
  expires_in: number;
  user_id: number;
  admin_role: string;
  role_label: string;
  permissions: string[];
};

function toAdminSession(me: AdminMe, email = ''): AdminSession {
  return {
    id: String(me.user_id),
    name: me.display_name,
    email,
    mobile: '',
    role: me.role_label,
    adminRole: me.admin_role,
    permissions: me.permissions,
    department: me.role_label,
    lastLogin: new Date().toISOString(),
  };
}

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<AdminSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  const confirm = useCallback(async () => {
    if (!getSession()) {
      setAdmin(null);
      setIsLoading(false);
      return;
    }
    try {
      setAdmin(toAdminSession(await getAdminMe(), getSession()?.email || ''));
    } catch (e) {
      // 401 already cleared the session in the API client; 403 = not (or no longer) an admin.
      if (isApiError(e, 'denied')) clearSession();
      setAdmin(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void confirm();
    const onSession = () => {
      if (!getSession()) setAdmin(null);
    };
    window.addEventListener('restamp-session-change', onSession);
    return () => window.removeEventListener('restamp-session-change', onSession);
  }, [confirm]);

  const loginWithEmail = useCallback(async (email: string, password: string): Promise<string | null> => {
    const normalized = email.trim().toLowerCase();
    if (!normalized) {
      return 'Enter your admin email address.';
    }
    if (normalized !== AUTHORIZED_ADMIN_EMAIL) {
      return 'This email is not authorized for admin access.';
    }
    if (!password) {
      return 'Enter your password.';
    }
    try {
      const tok = await apiPost<AdminLoginOut>('/admin/auth/login', { email: normalized, password }, false);
      saveSession({
        token: tok.access_token,
        userId: tok.user_id,
        role: null,
        displayName: '',
        email: normalized,
        isAdmin: false,
        expiresAt: Date.now() + tok.expires_in * 1000,
      });
    } catch (e) {
      clearSession();
      if (isApiError(e, 'denied')) return 'This email is not authorized for admin access.';
      if (isApiError(e, 'login')) return 'Invalid email or password.';
      return errorMessage(e, 'Could not sign in. Please try again.');
    }
    try {
      const me = await getAdminMe();
      const s = getSession();
      if (s) saveSession({ ...s, isAdmin: true, displayName: me.display_name, email: normalized, role: null });
      setAdmin(toAdminSession(me, normalized));
      return null;
    } catch (e) {
      clearSession();
      setAdmin(null);
      return isApiError(e, 'denied')
        ? 'This account does not have admin access.'
        : errorMessage(e, 'Could not confirm admin access. Please try again.');
    }
  }, []);

  const hasPermission = useCallback((permission: string) => !!admin?.permissions?.includes(permission), [admin]);

  const logout = useCallback(() => {
    clearSession();
    setAdmin(null);
    router.push('/admin-login');
  }, [router]);

  return (
    <AdminAuthContext.Provider value={{ admin, isAuthenticated: !!admin, isLoading, loginWithEmail, hasPermission, logout }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error('useAdminAuth must be used within an AdminAuthProvider');
  }
  return context;
}
