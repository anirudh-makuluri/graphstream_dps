export type ServiceState = 'connected' | 'degraded' | 'disabled';
export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export interface ServiceHealth {
  status: ServiceState;
  detail: string | null;
}

export interface HealthResponse {
  api: ServiceHealth;
  neo4j: ServiceHealth;
  kafka: ServiceHealth;
}

export interface IngestionStatus {
  state: string;
  consumer_group: string;
  last_event_at: string | null;
  detail: string | null;
}

export interface StatsResponse {
  node_count: number;
  trip_count: number;
  total_fare: number;
  average_distance: number;
  latest_pickup_at: string | null;
  ingestion: IngestionStatus;
}

export interface Zone {
  zone_id: number;
  trip_volume: number;
  in_degree: number;
  out_degree: number;
  graph_degree: number;
  average_fare: number;
  average_distance: number;
}

export interface ZonesResponse {
  items: Zone[];
  total: number;
}

export interface Ranking {
  rank: number;
  zone_id: number;
  score: number;
}

export interface RankingsResponse {
  weight_property: 'distance' | 'fare';
  max_iterations: number;
  items: Ranking[];
}

export interface RouteResponse {
  start_zone_id: number;
  destination_zone_id: number;
  found: boolean;
  path: number[];
  hops: number | null;
  message: string;
}

export interface Trip {
  id: string;
  pickup_zone_id: number;
  destination_zone_id: number;
  distance: number;
  fare: number;
  pickup_at: string | null;
  dropoff_at: string | null;
}

export interface TripsResponse {
  items: Trip[];
  total: number;
  offset: number;
  limit: number;
}

export interface LiveTrip {
  event_id: string;
  source: 'replayed NYC TLC dataset';
  trip: Trip;
}

export interface TripFilters {
  zone_id?: number;
  min_fare?: number;
  max_fare?: number;
  min_distance?: number;
  max_distance?: number;
  start_time?: string;
  end_time?: string;
  offset?: number;
  limit?: number;
}
