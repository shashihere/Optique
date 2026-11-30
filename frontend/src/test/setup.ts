import "@testing-library/jest-dom";

const memStore = new Map<string, string>();
Object.defineProperty(window, "localStorage", {
  value: {
    getItem: (key: string) => memStore.get(key) ?? null,
    setItem: (key: string, val: string) => {
      memStore.set(key, String(val));
    },
    removeItem: (key: string) => {
      memStore.delete(key);
    },
    clear: () => {
      memStore.clear();
    },
  },
  configurable: true,
});
