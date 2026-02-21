import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Observable, Subject, timer } from 'rxjs';
import { retry, share, takeUntil } from 'rxjs/operators';

import { ConnectionState, LiveTrip } from './models';

export interface LiveTripEnvelope {
  event: LiveTrip;
  receivedAt: number;
}

@Injectable({ providedIn: 'root' })
export class LiveTripsService {
  private readonly document = inject(DOCUMENT);
  private readonly stop$ = new Subject<void>();
  private readonly stateSignal = signal<ConnectionState>('disconnected');
  private socket: WebSocket | null = null;

  readonly state = this.stateSignal.asReadonly();
  readonly isConnected = computed(() => this.stateSignal() === 'connected');

  connect(): Observable<LiveTripEnvelope> {
    this.stop$.next();
    this.stateSignal.set('connecting');

    return new Observable<LiveTripEnvelope>((subscriber) => {
      const protocol = this.document.location.protocol === 'https:' ? 'wss:' : 'ws:';
      this.socket = new WebSocket(`${protocol}//${this.document.location.host}/ws/trips`);
      this.socket.onopen = () => this.stateSignal.set('connected');
      this.socket.onmessage = ({ data }) => {
        try {
          subscriber.next({ event: JSON.parse(data) as LiveTrip, receivedAt: Date.now() });
        } catch {
          // Ignore malformed external events; the stream remains healthy.
        }
      };
      this.socket.onerror = () => this.socket?.close();
      this.socket.onclose = () => {
        this.stateSignal.set('reconnecting');
        subscriber.error(new Error('Live trip WebSocket closed'));
      };
      return () => {
        this.socket?.close();
        this.socket = null;
      };
    }).pipe(
      retry({
        count: Infinity,
        delay: (_error, retryCount) => {
          this.stateSignal.set('reconnecting');
          return timer(Math.min(1000 * 2 ** (retryCount - 1), 30_000));
        },
      }),
      takeUntil(this.stop$),
      share(),
    );
  }

  disconnect(): void {
    this.stop$.next();
    this.socket?.close();
    this.socket = null;
    this.stateSignal.set('disconnected');
  }
}
