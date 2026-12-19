import { computed, inject, Injectable, signal } from '@angular/core';
import type { User } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import { StorageService } from '../services/storage.service';
import { diffList } from './diff';
import { FIREBASE_OPTIONS, HOUSEHOLD_ID } from './firebase.config';

type AuthModule = typeof import('firebase/auth');
type FirestoreModule = typeof import('firebase/firestore');

/**
 * local：尚未設定 Firebase，只存在這台裝置
 * signed-out：已設定，但這支手機還沒登入
 * connecting：已登入，等待雲端第一次回應
 * synced：與雲端一致
 * offline：離線中，改動先存在手機，連上網後自動上傳
 * denied：這個 Google 帳號不在允許名單
 */
export type SyncStatus = 'local' | 'signed-out' | 'connecting' | 'synced' | 'offline' | 'denied' | 'error';

export interface SyncUser {
  name: string;
  email: string;
  photo: string;
}

/** 一份會同步的資料：list 每筆是一份雲端文件；value 整份是一份文件（例如設定） */
export interface SyncChannel {
  key: string;
  kind: 'list' | 'value';
  fallback: unknown;
  /** replaceAll 的資料裡沒有這份時保留原本的（測試回報） */
  keepOnReset?: boolean;
  current(): unknown;
  /** 套用雲端傳來的資料（不會再上傳回去） */
  apply(remote: unknown): void;
  /** 整份換掉並上傳（匯入、範例資料、清除全部） */
  reset(value: unknown): void;
}

const BACKUP_KEY = 'family-ledger:backup-before-sync';
const BATCH_LIMIT = 450; // Firestore 一次批次最多 500 筆

@Injectable({ providedIn: 'root' })
export class SyncService {
  private readonly storage = inject(StorageService);

  private readonly options = inject(FIREBASE_OPTIONS);
  readonly configured = this.options !== null;
  readonly status = signal<SyncStatus>(this.configured ? 'connecting' : 'local');
  readonly user = signal<SyncUser | null>(null);
  readonly error = signal('');
  /** 登入且有權限：改動會寫到雲端，兩支手機共用 */
  readonly shared = computed(() => ['connecting', 'synced', 'offline'].includes(this.status()));

  private readonly channels = new Map<string, SyncChannel>();
  private fb?: { auth: ReturnType<AuthModule['getAuth']>; authMod: AuthModule; db: Firestore; fs: FirestoreModule };
  private unsubscribers: (() => void)[] = [];
  private active = false;
  /** 每份資料最近一次快照是否只來自手機快取（還沒和雲端確認） */
  private readonly fromCache = new Map<string, boolean>();
  private everSynced = false;

  register(channel: SyncChannel): void {
    this.channels.set(channel.key, channel);
    if (this.active) this.listen(channel);
  }

  /** App 啟動時呼叫；沒設定 Firebase 就什麼都不做，也不會下載 Firebase 程式 */
  async init(): Promise<void> {
    const options = this.options;
    if (!options) return;
    try {
      const [{ initializeApp }, authMod, fs] = await Promise.all([
        import('firebase/app'),
        import('firebase/auth'),
        import('firebase/firestore'),
      ]);
      const app = initializeApp(options);
      const auth = authMod.getAuth(app);
      const db = fs.initializeFirestore(app, {
        // 離線時照常記帳：資料先存在手機，連上網後自動補傳
        localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }),
        ignoreUndefinedProperties: true,
      });
      this.fb = { auth, authMod, db, fs };
      if (usesEmulators(options.projectId)) this.connectEmulators();
      authMod.onAuthStateChanged(auth, (u) => (u ? this.start(u) : this.stop('signed-out')));
      authMod.getRedirectResult(auth).catch((e) => this.fail(e));
    } catch (e) {
      this.fail(e);
    }
  }

  async signIn(): Promise<void> {
    if (!this.fb) return;
    const { auth, authMod } = this.fb;
    const provider = new authMod.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await authMod.signInWithPopup(auth, provider);
    } catch (e) {
      const code = errorCode(e);
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await authMod.signInWithRedirect(auth, provider);
      } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        this.fail(e);
      }
    }
  }

  async signOut(): Promise<void> {
    if (this.fb) await this.fb.authMod.signOut(this.fb.auth);
  }

  /** 由 synced state 呼叫：本機資料改了，把差異送上雲端 */
  push(channel: SyncChannel, prev: unknown, next: unknown): void {
    if (!this.active || !this.fb) return;
    if (channel.kind === 'value') {
      if (JSON.stringify(prev) !== JSON.stringify(next)) this.writeValue(channel.key, next);
      return;
    }
    const { upserts, deletes } = diffList(prev as { id: string }[], next as { id: string }[]);
    const ops = [
      ...upserts.map((item) => ({ id: item.id, item })),
      ...deletes.map((id) => ({ id, item: null })),
    ];
    const { fs, db } = this.fb;
    for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
      const batch = fs.writeBatch(db);
      for (const { id, item } of ops.slice(i, i + BATCH_LIMIT)) {
        const ref = fs.doc(db, 'households', HOUSEHOLD_ID, channel.key, id);
        if (item) batch.set(ref, item);
        else batch.delete(ref);
      }
      batch.commit().catch((e) => this.fail(e));
    }
  }

  /** 整本帳換成 data（匯入備份、載入範例、清除全部）；登入中會連雲端一起換 */
  replaceAll(data: Record<string, unknown>): void {
    for (const ch of this.channels.values()) {
      if (ch.keepOnReset && data[ch.key] === undefined) continue;
      ch.reset(data[ch.key] ?? ch.fallback);
    }
  }

  // ───────── 內部 ─────────

  private start(u: User): void {
    this.user.set({ name: u.displayName ?? '', email: u.email ?? '', photo: u.photoURL ?? '' });
    this.backupLocalOnce();
    this.error.set('');
    this.status.set('connecting');
    this.everSynced = false;
    this.fromCache.clear();
    this.active = true;
    for (const ch of this.channels.values()) this.listen(ch);
  }

  private stop(status: SyncStatus): void {
    this.unsubscribers.forEach((off) => off());
    this.unsubscribers = [];
    this.active = false;
    if (status === 'signed-out') this.user.set(null);
    this.status.set(status);
  }

  private listen(ch: SyncChannel): void {
    const { fs, db } = this.fb!;
    const onError = (e: unknown) => this.fail(e);
    if (ch.kind === 'list') {
      const ref = fs.collection(db, 'households', HOUSEHOLD_ID, ch.key);
      let first = true;
      this.unsubscribers.push(
        fs.onSnapshot(ref, { includeMetadataChanges: true }, (snap) => {
          if (first || snap.docChanges().length) ch.apply(snap.docs.map((d) => d.data()));
          first = false;
          this.track(ch.key, snap.metadata.fromCache);
        }, onError),
      );
    } else {
      const ref = fs.doc(db, 'households', HOUSEHOLD_ID, 'values', ch.key);
      this.unsubscribers.push(
        fs.onSnapshot(ref, { includeMetadataChanges: true }, (snap) => {
          if (snap.exists()) {
            ch.apply(snap.data()['value']);
          } else if (!snap.metadata.fromCache) {
            // 雲端還沒有這份設定：以第一支登入的手機為準
            this.writeValue(ch.key, ch.current());
          }
          this.track(ch.key, snap.metadata.fromCache);
        }, onError),
      );
    }
  }

  private writeValue(key: string, value: unknown): void {
    const { fs, db } = this.fb!;
    fs.setDoc(fs.doc(db, 'households', HOUSEHOLD_ID, 'values', key), { value }).catch((e) => this.fail(e));
  }

  private track(key: string, fromCache: boolean): void {
    if (!this.active) return;
    this.fromCache.set(key, fromCache);
    const all = [...this.channels.keys()];
    const confirmed = all.every((k) => this.fromCache.get(k) === false);
    if (confirmed) this.everSynced = true;
    this.status.set(confirmed ? 'synced' : this.everSynced ? 'offline' : 'connecting');
  }

  private fail(e: unknown): void {
    const code = errorCode(e);
    console.error('[sync]', e);
    if (code === 'permission-denied' || code === 'firestore/permission-denied') {
      this.error.set(`${this.user()?.email ?? '這個帳號'} 沒有權限讀寫這本帳。`);
      this.stop('denied');
      return;
    }
    this.error.set(e instanceof Error ? e.message : String(e));
    this.status.set('error');
  }

  /**
   * 開發用：專案 ID 以 demo- 開頭且在 localhost 時，改連本機的 Firebase 模擬器，
   * 並提供不用跳 Google 視窗的測試登入。正式專案永遠不會走到這裡。
   */
  private connectEmulators(): void {
    const { auth, authMod, db, fs } = this.fb!;
    authMod.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    fs.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    (window as unknown as Record<string, unknown>)['__ledgerTestSignIn'] = (email: string) =>
      authMod.signInWithCredential(
        auth,
        authMod.GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true })),
      );
  }

  /** 第一次登入前，把這支手機原本的資料另存一份，萬一需要可以救回來 */
  private backupLocalOnce(): void {
    if (localStorage.getItem(BACKUP_KEY)) return;
    const snapshot = this.storage.snapshot();
    const hasData = Object.values(snapshot).some((v) => (Array.isArray(v) ? v.length > 0 : v != null));
    if (hasData) localStorage.setItem(BACKUP_KEY, JSON.stringify(snapshot));
  }
}

function usesEmulators(projectId: string | undefined): boolean {
  return (
    !!projectId?.startsWith('demo-') &&
    ['localhost', '127.0.0.1'].includes(location.hostname)
  );
}

function errorCode(e: unknown): string {
  return typeof e === 'object' && e && 'code' in e ? String((e as { code: unknown }).code) : '';
}
