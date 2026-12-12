import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";

interface PageStateContextValue {
  cache: React.MutableRefObject<Map<string, unknown>>;
}

const PageStateContext = createContext<PageStateContextValue | null>(null);

export function PageStateProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const cache = useRef<Map<string, unknown>>(new Map());
  const prevUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    const currentId = user?.id ?? null;
    if (prevUserIdRef.current && !currentId) {
      cache.current.clear();
    }
    prevUserIdRef.current = currentId;
  }, [user]);

  return (
    <PageStateContext.Provider value={{ cache }}>
      {children}
    </PageStateContext.Provider>
  );
}

/** In-memory state preserved across client-side route navigation until page refresh or logout. */
export function useCachedState<T>(
  key: string,
  initial: T | (() => T)
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const ctx = useContext(PageStateContext);
  const [value, setValue] = useState<T>(() => {
    if (ctx?.cache.current.has(key)) {
      return ctx.cache.current.get(key) as T;
    }
    return typeof initial === "function" ? (initial as () => T)() : initial;
  });

  const setCachedValue = useCallback<React.Dispatch<React.SetStateAction<T>>>(
    (action) => {
      setValue((prev) => {
        const next = typeof action === "function" ? (action as (p: T) => T)(prev) : action;
        ctx?.cache.current.set(key, next);
        return next;
      });
    },
    [ctx, key]
  );

  return [value, setCachedValue];
}
