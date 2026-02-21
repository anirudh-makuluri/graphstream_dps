import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { App } from './app';

describe('App shell', () => {
  beforeEach(async () => TestBed.configureTestingModule({ imports: [App], providers: [provideRouter([])] }).compileComponents());

  it('renders product identity and all primary navigation links', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('GraphStream');
    expect(element.querySelectorAll('.sidebar nav a')).toHaveLength(5);
    expect(element.querySelector('.skip-link')?.getAttribute('href')).toBe('#main-content');
  });
});
