import type { FirebaseOptions } from 'firebase/app';

/**
 * Firebase 專案設定（Firebase 主控台 → 專案設定 → 一般 → 你的應用程式 → SDK 設定）。
 *
 * 這些值會打包進網頁，本來就是公開的；真正保護資料的是 Firestore 安全規則
 * （見專案根目錄的 firestore.rules，只允許爸媽兩個 Google 帳號讀寫）。
 *
 * 保持 null 時，App 只用這台裝置的瀏覽器儲存，不會載入 Firebase。
 */
export const FIREBASE_CONFIG: FirebaseOptions | null = null;

/** 全家共用的那本帳在 Firestore 裡的 ID */
export const HOUSEHOLD_ID = 'family';
