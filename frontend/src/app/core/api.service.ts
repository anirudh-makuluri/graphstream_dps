import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import {
  HealthResponse,
  RankingsResponse,
  RouteResponse,
  StatsResponse,
  TripFilters,
  TripsResponse,
  ZonesResponse,
} from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api';

  health(): Observable<HealthResponse> {
    return this.http.get<HealthResponse>(`${this.baseUrl}/health`);
  }

  stats(): Observable<StatsResponse> {
    return this.http.get<StatsResponse>(`${this.baseUrl}/stats`);
  }

  zones(options: {
    zoneId?: number;
    minTripVolume?: number;
    sortBy?: 'zone_id' | 'trip_volume' | 'graph_degree' | 'average_fare' | 'average_distance';
    sortOrder?: 'asc' | 'desc';
    limit?: number;
  } = {}): Observable<ZonesResponse> {
    let params = new HttpParams();
    if (options.zoneId !== undefined) params = params.set('zone_id', options.zoneId);
    if (options.minTripVolume !== undefined) {
      params = params.set('min_trip_volume', options.minTripVolume);
    }
    if (options.sortBy) params = params.set('sort_by', options.sortBy);
    if (options.sortOrder) params = params.set('sort_order', options.sortOrder);
    if (options.limit !== undefined) params = params.set('limit', options.limit);
    return this.http.get<ZonesResponse>(`${this.baseUrl}/zones`, { params });
  }

  rankings(
    weightProperty: 'distance' | 'fare' = 'distance',
    maxIterations = 20,
    limit = 20,
  ): Observable<RankingsResponse> {
    const params = new HttpParams()
      .set('weight_property', weightProperty)
      .set('max_iterations', maxIterations)
      .set('limit', limit);
    return this.http.get<RankingsResponse>(`${this.baseUrl}/rankings`, { params });
  }

  route(startZoneId: number, destinationZoneId: number): Observable<RouteResponse> {
    const params = new HttpParams()
      .set('start_zone_id', startZoneId)
      .set('destination_zone_id', destinationZoneId);
    return this.http.get<RouteResponse>(`${this.baseUrl}/routes`, { params });
  }

  trips(filters: TripFilters = {}): Observable<TripsResponse> {
    let params = new HttpParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, value);
      }
    });
    return this.http.get<TripsResponse>(`${this.baseUrl}/trips`, { params });
  }
}
