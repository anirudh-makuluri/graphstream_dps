import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { ApiService } from './api.service';
import { AppStore } from './app.store';

const health = { api: { status: 'connected' as const, detail: null }, neo4j: { status: 'connected' as const, detail: null }, kafka: { status: 'connected' as const, detail: null } };
const stats = { node_count: 42, trip_count: 1530, total_fare: 100, average_distance: 2.5, latest_pickup_at: null, ingestion: { state: 'listening', consumer_group: 'test', last_event_at: null, detail: null } };

describe('AppStore', () => {
  const api = {
    health: jest.fn(() => of(health)), stats: jest.fn(() => of(stats)),
    zones: jest.fn(() => of({ items: [{ zone_id: 159, trip_volume: 2, in_degree: 1, out_degree: 1, graph_degree: 1, average_fare: 10, average_distance: 2 }], total: 1 })),
    rankings: jest.fn(() => of({ weight_property: 'distance', max_iterations: 20, items: [{ rank: 1, zone_id: 159, score: 3.2 }] })),
    trips: jest.fn(() => of({ items: [], total: 0, offset: 0, limit: 8 })),
  };
  beforeEach(() => TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] }));

  it('loads responses into computed signal state', () => {
    const store = TestBed.inject(AppStore); store.loadOverview();
    expect(store.stats()?.trip_count).toBe(1530); expect(store.topRankedZones()[0].zone_id).toBe(159); expect(store.degraded()).toBe(false);
  });

  it('exposes an honest error state', () => {
    api.stats.mockReturnValueOnce(throwError(() => new Error('offline')) as never);
    const store = TestBed.inject(AppStore); store.loadOverview();
    expect(store.loading()).toBe(false); expect(store.error()).toContain('unavailable');
  });
});
