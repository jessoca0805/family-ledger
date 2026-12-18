import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LedgerStore } from '../../core/stores/ledger.store';
import { ChildcareStore } from '../../core/stores/childcare.store';
import { SettingsStore } from '../../core/stores/settings.store';
import { UiService } from '../../core/services/ui.service';
import { billNet } from '../../core/models/childcare';
import { babyAgeText, currentMonth } from '../../core/utils/date';
import { PeriodSwitcher } from '../../shared/components/period-switcher';
import { Mascot } from '../../shared/components/mascot';
import { HBarList } from '../../shared/components/hbar-list';
import { TwdPipe } from '../../shared/pipes/twd.pipe';
import { TxRow } from '../transactions/tx-row';
import { MonthCalendar } from './month-calendar';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, PeriodSwitcher, Mascot, HBarList, TwdPipe, TxRow, MonthCalendar],
  template: `
    <section class="hero card">
      <div class="hero__family">
        <app-mascot kind="dad" [size]="64" [label]="s().dadName" [photo]="s().dadPhoto" />
        <app-mascot kind="baby" [size]="54" [label]="s().babyName" [photo]="s().babyPhoto" />
        <app-mascot kind="mom" [size]="64" [label]="s().momName" [photo]="s().momPhoto" />
      </div>
      <div class="hero__text">
        <p class="hero__hello">{{ greeting() }}</p>
        @if (s().babyBirthday) {
          <p class="hero__age">{{ s().babyName }} <b>{{ age() }}</b> 了 🎈</p>
        } @else {
          <p class="hero__age"><a routerLink="/settings">設定寶寶生日 →</a></p>
        }
      </div>
    </section>

    <header class="page-head">
      <h2>本月概況</h2>
      <app-period-switcher [(value)]="month" />
    </header>

    <section class="stat-grid">
      <article class="stat card tone-mint">
        <small>本月收入</small><b>{{ summary().income | twd }}</b>
      </article>
      <article class="stat card tone-peach">
        <small>本月支出</small><b>{{ summary().expense | twd }}</b>
      </article>
      <article class="stat card tone-sky">
        <small>結餘</small><b>{{ summary().balance | twd: true }}</b>
        <span class="stat__note">{{ summary().balance >= 0 ? '有存到錢，好棒 ✨' : '這個月超支了 💦' }}</span>
      </article>
      <article class="stat card tone-pink">
        <small>🍼 {{ s().babyName }}花費</small><b>{{ summary().babyExpense | twd }}</b>
        <span class="stat__note">佔支出 {{ babyShare() }}%</span>
      </article>
    </section>

    <app-month-calendar [month]="month()" />

    <section class="card todo-card">
      <header class="card__head">
        <h3>托育待辦</h3>
        <a routerLink="/childcare" class="link">前往托育 →</a>
      </header>
      @if (childcare.unpaidBills().length || childcare.pendingSubsidies().length) {
        <ul class="todo-list">
          @for (bill of childcare.unpaidBills(); track bill.id) {
            <li>
              <span class="badge badge--warn">待繳</span>
              {{ monthName(bill.month) }}托嬰費 <b>{{ net(bill) | twd }}</b>
              <span class="muted">・{{ bill.dueDate.slice(5).replace('-', '/') }} 前</span>
            </li>
          }
          @for (sub of childcare.pendingSubsidies().slice(0, 4); track sub.id) {
            <li>
              <span class="badge badge--info">{{ statusLabel(sub.status) }}</span>
              {{ sub.title }}（{{ monthName(sub.period) }}）<b>{{ sub.amount | twd }}</b>
            </li>
          }
        </ul>
      } @else {
        <p class="muted">沒有待繳的托嬰費或待入帳的補助 🌷</p>
      }
    </section>

    <div class="two-col">
      <section class="card">
        <header class="card__head"><h3>支出分類</h3></header>
        @if (barRows().length) {
          <app-hbar-list [rows]="barRows()" caption="本月支出分類" />
        } @else {
          <p class="muted">這個月還沒有支出紀錄</p>
        }
      </section>

      <section class="card">
        <header class="card__head">
          <h3>最近紀錄</h3>
          <a routerLink="/transactions" class="link">全部 →</a>
        </header>
        @for (tx of recent(); track tx.id) {
          <app-tx-row [tx]="tx" [showDate]="true" />
        } @empty {
          <div class="empty">
            <app-mascot kind="piggy" [size]="72" label="存錢小豬" />
            <p>還沒有紀錄，按右下角「＋」記第一筆吧！</p>
          </div>
        }
      </section>
    </div>
  `,
})
export class Dashboard {
  private readonly ledger = inject(LedgerStore);
  protected readonly childcare = inject(ChildcareStore);
  private readonly settingsStore = inject(SettingsStore);
  protected readonly ui = inject(UiService);

  protected readonly s = this.settingsStore.settings;
  protected readonly month = signal(currentMonth());
  protected readonly age = computed(() => babyAgeText(this.s().babyBirthday));

  private readonly monthTx = computed(() => this.ledger.inMonth(this.month()));
  protected readonly summary = computed(() => this.ledger.summarize(this.monthTx()));
  protected readonly babyShare = computed(() => {
    const { expense, babyExpense } = this.summary();
    return expense ? Math.round((babyExpense / expense) * 100) : 0;
  });
  protected readonly barRows = computed(() =>
    this.summary().expenseByCategory.map((c) => ({
      icon: c.category.icon,
      label: c.category.name,
      amount: c.amount,
    })),
  );
  protected readonly recent = computed(() => this.monthTx().slice(0, 6));

  protected readonly greeting = computed(() => {
    const h = new Date().getHours();
    if (h < 11) return '早安！今天也一起加油 ☀️';
    if (h < 18) return '午安～記得補充水分喔 🍵';
    return '晚安，今天辛苦了 🌙';
  });

  protected net = billNet;

  protected monthName(month: string): string {
    return `${Number(month.slice(5))} 月`;
  }

  protected statusLabel(status: string): string {
    return { planned: '待申請', applied: '申請中', approved: '已核准' }[status] ?? '';
  }
}
