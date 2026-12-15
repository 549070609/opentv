export interface Preferences {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

export function localPreferences(storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>): Preferences {
  const physical = (key: string) => `od.opentv.v1.${key}`;
  return {
    get(key) {
      const value = (storage ?? localStorage).getItem(physical(key));
      if (value !== null) return value;
      const legacy = `opentv.${key}`;
      const old = (storage ?? localStorage).getItem(legacy);
      if (old !== null) {
        try {
          (storage ?? localStorage).setItem(physical(key), old);
          (storage ?? localStorage).removeItem(legacy);
        } catch {
          // Keep using the old value if storage is full or read-only.
        }
      }
      return old;
    },
    set: (key, value) => (storage ?? localStorage).setItem(physical(key), value),
  };
}
