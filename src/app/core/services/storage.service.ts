import { effect, inject, Injectable, signal, WritableSignal } from '@angular/core';

const PREFIX = 'family-ledger:v1:';

/**
 * 資料存取層。目前存在瀏覽器 localStorage；
 * 之後若要改接後端 API 或雲端同步，只需替換這個 service。
 */
@Injectable({ providedIn: 'root' })
export class StorageService {
  load<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  }

  save<T>(key: string, value: T): void {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  }

  /** 匯出所有資料（備份用） */
  snapshot(): Record<string, unknown> {
    const data: Record<string, unknown> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const fullKey = localStorage.key(i);
      if (fullKey?.startsWith(PREFIX)) {
        data[fullKey.slice(PREFIX.length)] = this.load(fullKey.slice(PREFIX.length), null);
      }
    }
    return data;
  }

  restore(data: Record<string, unknown>): void {
    this.clear();
    for (const [key, value] of Object.entries(data)) this.save(key, value);
  }

  clear(): void {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  }
}

/** 會自動寫回 localStorage 的 signal（需在 injection context 中呼叫） */
export function persistedSignal<T>(key: string, fallback: T): WritableSignal<T> {
  const storage = inject(StorageService);
  const state = signal<T>(storage.load(key, fallback));
  effect(() => storage.save(key, state()));
  return state;
}
