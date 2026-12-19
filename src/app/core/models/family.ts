import { BillItem } from './childcare';

/** 誰付的錢：爸爸、媽媽，或家庭共同帳戶 */
export type PayerId = 'dad' | 'mom' | 'shared';

/** 這筆錢花在誰身上：全家共同、爸爸個人、媽媽個人、寶寶 */
export type BeneficiaryId = 'family' | 'dad' | 'mom' | 'baby';

export type DaycareType = 'public' | 'quasi-public' | 'private' | 'nanny';

export const DAYCARE_TYPE_LABEL: Record<DaycareType, string> = {
  public: '公共托嬰中心',
  'quasi-public': '準公共托嬰中心',
  private: '私立托嬰中心',
  nanny: '居家保母',
};

export interface DaycareSettings {
  providerName: string;
  type: DaycareType;
  /** 每月繳費日（1–28） */
  dueDay: number;
  /** 建立每月帳單時套用的預設費用項目 */
  defaultItems: BillItem[];
  /** 政府直接折抵的補助金額（準公共化補助通常由托嬰中心直接扣除） */
  defaultSubsidyOffset: number;
}

export interface FamilySettings {
  /** 顯示在左上角的家計簿名稱 */
  ledgerName: string;
  /** 左上角的家庭照片（已縮小的 data URL），空字串代表使用預設小豬 */
  ledgerPhoto: string;
  dadName: string;
  momName: string;
  babyName: string;
  /** 成員大頭照（已縮小的 data URL），空字串代表使用插畫角色 */
  dadPhoto: string;
  momPhoto: string;
  babyPhoto: string;
  /** YYYY-MM-DD，空字串代表尚未設定 */
  babyBirthday: string;
  /** 共同開銷中爸爸負擔的比例（0–100），媽媽負擔其餘 */
  dadShareRatio: number;
  daycare: DaycareSettings;
  /** 托嬰費繳費時自動記到哪本帳本（空字串＝預設帳本） */
  childcareBookId?: string;
}
