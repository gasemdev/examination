export type AuthUser = {
  id: number | string;
  email: string;
  username?: string | null;
  name: string;
  /** ชื่อภาษาอังกฤษ (ว่าง = ใช้ name) */
  nameEn?: string | null;
  roles: string[];
  hasPassword?: boolean;
  isDemo?: boolean;
};

export type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  initialized: boolean;
  setUser: (user: AuthUser | null) => void;
  fetchMe: () => Promise<AuthUser | null>;
  logout: () => Promise<void>;
};
