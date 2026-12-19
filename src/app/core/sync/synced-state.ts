import { inject, signal } from '@angular/core';
import { StorageService } from '../services/storage.service';
import { SyncChannel, SyncService } from './sync.service';

/** 讀起來像 signal；set / update 會存到這台裝置，登入時也同步到雲端 */
export interface SyncedState<T> {
  (): T;
  set(value: T): void;
  update(fn: (value: T) => T): void;
}

export interface SyncOptions {
  /** 整本帳換掉（載入範例、清除全部）時保留；匯入的備份裡有這份資料才換 */
  keepOnReset?: boolean;
}

/** 一筆一筆同步的清單（記帳、托嬰帳單、補助），需在 injection context 中呼叫 */
export function syncedList<T extends { id: string }>(key: string, opts: SyncOptions = {}): SyncedState<T[]> {
  return synced<T[]>(key, [], 'list', opts);
}

/** 整份一起同步的值（例如家庭設定），需在 injection context 中呼叫 */
export function syncedValue<T>(key: string, fallback: T): SyncedState<T> {
  return synced(key, fallback, 'value');
}

function synced<T>(key: string, fallback: T, kind: SyncChannel['kind'], opts: SyncOptions = {}): SyncedState<T> {
  const storage = inject(StorageService);
  const sync = inject(SyncService);
  const value = signal<T>(storage.load(key, fallback));

  const write = (next: T, upload: boolean) => {
    const prev = value();
    value.set(next);
    storage.save(key, next);
    if (upload) sync.push(channel, prev, next);
  };

  const state = Object.assign(() => value(), {
    set: (next: T) => write(next, true),
    update: (fn: (current: T) => T) => write(fn(value()), true),
  }) as SyncedState<T>;

  const channel: SyncChannel = {
    key,
    kind,
    fallback,
    keepOnReset: opts.keepOnReset,
    current: value,
    apply: (remote) => write(remote as T, false),
    reset: (next) => state.set(next as T),
  };
  sync.register(channel);
  return state;
}
