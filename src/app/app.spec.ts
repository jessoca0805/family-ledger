import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render brand and navigation', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.brand')?.textContent).toContain('小家庭家計簿');
    expect(el.querySelectorAll('.nav__item').length).toBe(6);
    expect(el.querySelector('.brand .mascot')).toBeTruthy();
  });

  it('should show the custom ledger name and photo in the brand', async () => {
    const photo = 'data:image/jpeg;base64,AAAA';
    localStorage.setItem(
      'family-ledger:v1:settings',
      JSON.stringify({ ledgerName: '阿明家的小金庫', ledgerPhoto: photo }),
    );
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.brand b')?.textContent).toBe('阿明家的小金庫');
    expect(el.querySelector<HTMLImageElement>('.brand__photo')?.getAttribute('src')).toBe(photo);
    expect(el.querySelector('.brand .mascot')).toBeNull();
  });
});
