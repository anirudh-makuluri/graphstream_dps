import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { catchError, EMPTY, forkJoin, pipe, switchMap, tap } from 'rxjs';

import { ApiService } from './api.service';
import { HealthResponse, Ranking, StatsResponse, Trip, Zone } from './models';

interface AppState {
  health: HealthResponse | null;
  stats: StatsResponse | null;
  zones: Zone[];
  rankings: Ranking[];
  recentTrips: Trip[];
  loading: boolean;
  error: string | null;
  updatedAt: number | null;
}

const initialState: AppState = {
  health: null,
  stats: null,
  zones: [],
  rankings: [],
  recentTrips: [],
  loading: false,
  error: null,
  updatedAt: null,
};

export const AppStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed(({ health, rankings, zones }) => ({
    degraded: computed(() =>
      health() ? Object.values(health()!).some((service) => service.status !== 'connected') : false,
    ),
    topRankedZones: computed(() => rankings().slice(0, 5)),
    zoneIds: computed(() => zones().map((zone) => zone.zone_id).sort((a, b) => a - b)),
  })),
  withMethods((store, api = inject(ApiService)) => ({
    loadOverview: rxMethod<void>(
      pipe(
        tap(() => patchState(store, { loading: true, error: null })),
        switchMap(() =>
          forkJoin({
            health: api.health(),
            stats: api.stats(),
            zones: api.zones({ limit: 100 }),
            rankings: api.rankings('distance', 20, 10),
            trips: api.trips({ limit: 8 }),
          }).pipe(
            tap(({ health, stats, zones, rankings, trips }) =>
              patchState(store, {
                health,
                stats,
                zones: zones.items,
                rankings: rankings.items,
                recentTrips: trips.items,
                loading: false,
                updatedAt: Date.now(),
              }),
            ),
            catchError(() => {
              patchState(store, {
                loading: false,
                error: 'The analytics API is unavailable. Check the local services and try again.',
              });
              return EMPTY;
            }),
          ),
        ),
      ),
    ),
    loadZones: rxMethod<void>(
      pipe(
        tap(() => patchState(store, { loading: true, error: null })),
        switchMap(() =>
          forkJoin({ zones: api.zones({ limit: 250 }), trips: api.trips({ limit: 500 }) }).pipe(
            tap(({ zones, trips }) =>
              patchState(store, {
                zones: zones.items,
                recentTrips: trips.items,
                loading: false,
                updatedAt: Date.now(),
              }),
            ),
            catchError(() => {
              patchState(store, { loading: false, error: 'Graph data could not be loaded.' });
              return EMPTY;
            }),
          ),
        ),
      ),
    ),
    loadRankings: rxMethod<{ weight: 'distance' | 'fare'; iterations: number }>(
      pipe(
        tap(() => patchState(store, { loading: true, error: null })),
        switchMap(({ weight, iterations }) =>
          api.rankings(weight, iterations, 100).pipe(
            tap(({ items }) =>
              patchState(store, { rankings: items, loading: false, updatedAt: Date.now() }),
            ),
            catchError(() => {
              patchState(store, { loading: false, error: 'PageRank could not be calculated.' });
              return EMPTY;
            }),
          ),
        ),
      ),
    ),
    clearError(): void {
      patchState(store, { error: null });
    },
  })),
);
