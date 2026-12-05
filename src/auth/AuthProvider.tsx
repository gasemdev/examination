"use client";

import { createContext, useCallback, useEffect, useMemo, useState } from "react";

import * as authService from "@/services/auth";
import { SESSION_EXPIRED_EVENT } from "@/services/http";
import type { AuthContextValue, AuthUser } from "@/auth/types";

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);

  const fetchMe = useCallback(async () => {
    setLoading(true);
    try {
      const response = await authService.fetchMe();
      setUser(response.user);
      return response.user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
      setInitialized(true);
    }
  }, []);

  const logout = useCallback(async () => {
    setLoading(true);
    try {
      await authService.logout();
    } finally {
      setUser(null);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(fetchMe);
  }, [fetchMe]);

  // session หมดอายุระหว่างใช้งาน (API ตอบ 401): ล้างผู้ใช้ให้ PortalGuard พาไปเข้าสู่ระบบแล้วกลับมาหน้าเดิม
  useEffect(() => {
    const expire = () => setUser(null);
    window.addEventListener(SESSION_EXPIRED_EVENT, expire);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, expire);
  }, []);

  const value = useMemo(
    () => ({ user, loading, initialized, setUser, fetchMe, logout }),
    [user, loading, initialized, fetchMe, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
