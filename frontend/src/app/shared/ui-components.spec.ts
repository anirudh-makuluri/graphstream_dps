import { TestBed } from '@angular/core/testing';
import { ConnectionBannerComponent, StatusIndicatorComponent } from './ui-components';

describe('accessible status components', () => {
  it('shows text so color is not the only cue', async () => {
    await TestBed.configureTestingModule({ imports: [StatusIndicatorComponent] }).compileComponents();
    const fixture = TestBed.createComponent(StatusIndicatorComponent); fixture.componentRef.setInput('status', 'degraded'); fixture.detectChanges(); expect(fixture.nativeElement.textContent).toContain('degraded');
  });
  it('announces connection changes', async () => {
    await TestBed.configureTestingModule({ imports: [ConnectionBannerComponent] }).compileComponents();
    const fixture = TestBed.createComponent(ConnectionBannerComponent); fixture.componentRef.setInput('state', 'reconnecting'); fixture.componentRef.setInput('message', 'Retrying'); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[aria-live="polite"]')).not.toBeNull(); expect(fixture.nativeElement.textContent).toContain('Reconnecting');
  });
});
