export interface AdminSession {
  id: string;
  name: string;
  email: string;
  mobile: string;
  /** Backend role label (GET /admin/me role_label). */
  role: string;
  /** Backend admin_role code and permissions (UX only; the backend re-checks every request). */
  adminRole?: string;
  permissions?: string[];
  department: string;
  avatar?: string;
  token?: string;
  lastLogin: string;
}

export interface AdminAuthContextType {
  admin: AdminSession | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  /** Email + password login via POST /admin/auth/login + GET /admin/me. Resolves to an error message, or null on success. */
  loginWithEmail: (email: string, password: string) => Promise<string | null>;
  hasPermission: (permission: string) => boolean;
  logout: () => void;
}
