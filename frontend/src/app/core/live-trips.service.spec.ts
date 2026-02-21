import { TestBed } from '@angular/core/testing';

import { LiveTripsService } from './live-trips.service';

class MockWebSocket {
  static instances: MockWebSocket[] = [];
  onopen: (() => void) | null = null; onmessage: ((event: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null; onclose: (() => void) | null = null;
  constructor(readonly url: string) { MockWebSocket.instances.push(this); }
  close(): void { this.onclose = null; }
}

describe('LiveTripsService', () => {
  beforeEach(() => { jest.useFakeTimers(); MockWebSocket.instances = []; Object.defineProperty(globalThis, 'WebSocket', { value: MockWebSocket, configurable: true }); TestBed.configureTestingModule({}); });
  afterEach(() => jest.useRealTimers());
  it('announces connection and reconnects with exponential delay', () => {
    const service = TestBed.inject(LiveTripsService); const subscription = service.connect().subscribe({ error: () => undefined });
    const first = MockWebSocket.instances[0]; first.onopen?.(); expect(service.state()).toBe('connected');
    first.onclose?.(); expect(service.state()).toBe('reconnecting'); jest.advanceTimersByTime(999); expect(MockWebSocket.instances).toHaveLength(1); jest.advanceTimersByTime(1); expect(MockWebSocket.instances).toHaveLength(2);
    subscription.unsubscribe(); service.disconnect();
  });
});
