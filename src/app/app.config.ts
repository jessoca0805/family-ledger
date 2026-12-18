import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import {
  provideRouter,
  TitleStrategy,
  withComponentInputBinding,
  withInMemoryScrolling,
} from '@angular/router';
import { routes } from './app.routes';
import { LedgerTitleStrategy } from './core/services/ledger-title.strategy';
import { SyncService } from './core/sync/sync.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
    ),
    { provide: TitleStrategy, useClass: LedgerTitleStrategy },
    // 有設定 Firebase 才會下載並啟動同步；不等它完成，畫面先用手機上的資料顯示
    provideAppInitializer(() => {
      void inject(SyncService).init();
    }),
  ],
};
