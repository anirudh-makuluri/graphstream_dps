import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ScrollingModule } from '@angular/cdk/scrolling';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';

import { LiveTripsService } from '../../core/live-trips.service';
import { LiveTrip } from '../../core/models';
import { ConnectionBannerComponent, FilterPanelComponent, StatePanelComponent } from '../../shared/ui-components';

@Component({
  selector: 'app-live-page',
  imports: [CurrencyPipe, DecimalPipe, FormsModule, ScrollingModule, ConnectionBannerComponent, FilterPanelComponent, StatePanelComponent],
  templateUrl: './live.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LivePage implements OnInit {
  private readonly live = inject(LiveTripsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly seen = new Set<string>();
  readonly state = this.live.state;
  readonly events = signal<LiveTrip[]>([]);
  readonly paused = signal(false);
  readonly zoneFilter = signal<number | null>(null);
  readonly minFare = signal(0);
  readonly filteredEvents = computed(() => this.events().filter(({ trip }) =>
    (this.zoneFilter() === null || trip.pickup_zone_id === this.zoneFilter() || trip.destination_zone_id === this.zoneFilter()!) && trip.fare >= this.minFare(),
  ));

  ngOnInit(): void {
    this.live.connect().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ event }) => {
      if (this.paused() || this.seen.has(event.event_id)) return;
      if (this.seen.size >= 10_000) {
        const oldestId = this.events().at(-1)?.event_id;
        if (oldestId) this.seen.delete(oldestId);
      }
      this.seen.add(event.event_id);
      this.events.update((events) => [event, ...events].slice(0, 10_000));
    });
    this.destroyRef.onDestroy(() => this.live.disconnect());
  }

  togglePause(): void { this.paused.update((paused) => !paused); }
  readonly trackEvent = (_index: number, event: LiveTrip): string => event.event_id;
  setZone(value: string): void { this.zoneFilter.set(value ? Number(value) : null); }
  setMinFare(value: string): void { this.minFare.set(Number(value) || 0); }
  clear(): void { this.events.set([]); this.seen.clear(); }
}
