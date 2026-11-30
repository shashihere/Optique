import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getAccessToken, setTokens } from "@/services/api";
import type { User } from "@/types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  wishlistIds: string[];
  refreshUser: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  toggleWishlist: (productId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);

  const refreshUser = useCallback(async () => {
    if (!getAccessToken()) {
      setUser(null);
      setWishlistIds([]);
      setLoading(false);
      return;
    }
    try {
      const me = await api.me();
      setUser(me);
      const wl = await api.getWishlist();
      setWishlistIds(wl.product_ids);
    } catch {
      setTokens(null);
      setUser(null);
      setWishlistIds([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string) => {
    const tokens = await api.login(email, password);
    setTokens(tokens);
    await refreshUser();
  };

  const register = async (name: string, email: string, password: string) => {
    const tokens = await api.register(name, email, password);
    setTokens(tokens);
    await refreshUser();
  };

  const logout = () => {
    setTokens(null);
    setUser(null);
    setWishlistIds([]);
  };

  const toggleWishlist = async (productId: string) => {
    if (!user) return;
    const res = wishlistIds.includes(productId)
      ? await api.removeFromWishlist(productId)
      : await api.addToWishlist(productId);
    setWishlistIds(res.product_ids);
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, wishlistIds, refreshUser, login, register, logout, toggleWishlist }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
