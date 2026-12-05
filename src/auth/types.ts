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
  /** บัญชีทดลองชั่วคราว: วันหมดอายุ (ISO) */
  demoExpiresAt?: string | null;
  /** ส่งคำขอสมัครเป็นนักเรียนจริงแล้ว รอแอดมินอนุมัติ */
  demoUpgradePending?: boolean;
};

export type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  initialized: boolean;
  setUser: (user: AuthUser | null) => void;
  fetchMe: () => Promise<AuthUser | null>;
  logout: () => Promise<void>;
};
