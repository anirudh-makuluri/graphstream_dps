import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';

import { ConnectionState, Ranking, ServiceState, Trip, Zone } from '../core/models';

@Component({
  selector: 'app-status-indicator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="status" [class]="'status status--' + status()">
      <span class="status__mark" aria-hidden="true"></span>
      <span>{{ label() || status() }}</span>
    </span>
  `,
})
export class StatusIndicatorComponent {
  readonly status = input.required<ServiceState | ConnectionState | 'listening' | 'stopped'>();
  readonly label = input<string>('');
}

@Component({
  selector: 'app-metric-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="metric-card">
      <div class="metric-card__icon" aria-hidden="true">{{ icon() }}</div>
      <div>
        <p class="eyebrow">{{ label() }}</p>
        <p class="metric-card__value">{{ value() }}</p>
        <p class="subtle">{{ hint() }}</p>
      </div>
    </article>
  `,
})
export class MetricCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly hint = input<string>('From the connected graph');
  readonly icon = input<string>('↗');
}

@Component({
  selector: 'app-loading-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="skeleton-stack" aria-label="Loading data" aria-busy="true">
      @for (row of rows(); track row) {
        <span class="skeleton" [style.width.%]="row % 2 ? 82 : 100"></span>
      }
    </div>
  `,
})
export class LoadingSkeletonComponent {
  readonly rows = input<number[]>([1, 2, 3]);
}

@Component({
  selector: 'app-state-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="state-panel" [class]="'state-panel state-panel--' + kind()" role="status">
      <span class="state-panel__icon" aria-hidden="true">{{ kind() === 'error' ? '!' : '◇' }}</span>
      <div>
        <h2>{{ title() }}</h2>
        <p>{{ message() }}</p>
        @if (actionLabel()) {
          <button class="button button--secondary" type="button" (click)="action.emit()">
            {{ actionLabel() }}
          </button>
        }
      </div>
    </section>
  `,
})
export class StatePanelComponent {
  readonly kind = input<'empty' | 'error'>('empty');
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly actionLabel = input<string>('');
  readonly action = output<void>();
}

@Component({
  selector: 'app-filter-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="filter-panel" aria-label="Filters">
      <div class="filter-panel__heading">
        <span aria-hidden="true">⌁</span>
        <strong>{{ title() }}</strong>
      </div>
      <div class="filter-panel__fields"><ng-content /></div>
    </section>
  `,
})
export class FilterPanelComponent {
  readonly title = input<string>('Filters');
}

@Component({
  selector: 'app-connection-banner',
  imports: [StatusIndicatorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="connection-banner" [class]="'connection-banner connection-banner--' + state()"
      aria-live="polite" aria-atomic="true">
      <app-status-indicator [status]="state()" [label]="stateLabel()" />
      <span>{{ message() }}</span>
    </aside>
  `,
})
export class ConnectionBannerComponent {
  readonly state = input.required<ConnectionState>();
  readonly message = input.required<string>();

  stateLabel(): string {
    return this.state() === 'reconnecting' ? 'Reconnecting' : this.state();
  }
}

@Component({
  selector: 'app-graph-legend',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="graph-legend" aria-label="Graph legend">
      <span><i class="legend-dot legend-dot--low"></i> Lower volume</span>
      <span><i class="legend-dot legend-dot--high"></i> Higher volume / rank</span>
      @if (showPath()) { <span><i class="legend-line"></i> BFS route</span> }
    </div>
  `,
})
export class GraphLegendComponent {
  readonly showPath = input(false);
}

@Component({
  selector: 'app-trip-table',
  imports: [CurrencyPipe, DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="table-scroll">
      <table>
        <caption class="sr-only">Taxi trips</caption>
        <thead><tr><th scope="col">Route</th><th scope="col">Distance</th><th scope="col">Fare</th><th scope="col">Pickup</th></tr></thead>
        <tbody>
          @for (trip of trips(); track trip.id) {
            <tr>
              <td><strong>{{ trip.pickup_zone_id }}</strong><span aria-hidden="true"> → </span><span class="sr-only">to</span>{{ trip.destination_zone_id }}</td>
              <td>{{ trip.distance | number:'1.1-2' }} mi</td>
              <td>{{ trip.fare | currency }}</td>
              <td>{{ trip.pickup_at ? (trip.pickup_at | date:'MMM d, HH:mm') : 'Time unavailable' }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class TripTableComponent {
  readonly trips = input.required<Trip[]>();
}

@Component({
  selector: 'app-ranking-table',
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="table-scroll">
      <table>
        <caption class="sr-only">PageRank results by taxi zone</caption>
        <thead><tr><th scope="col">Rank</th><th scope="col">Zone</th><th scope="col">Score</th><th scope="col">Relative score</th></tr></thead>
        <tbody>
          @for (item of items(); track item.zone_id) {
            <tr>
              <td><span class="rank-chip">{{ item.rank }}</span></td>
              <td><strong>Zone {{ item.zone_id }}</strong></td>
              <td>{{ item.score | number:'1.4-5' }}</td>
              <td><div class="score-track"><span [style.width.%]="relative(item.score)"></span></div></td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class RankingTableComponent {
  readonly items = input.required<Ranking[]>();

  relative(score: number): number {
    const maximum = this.items()[0]?.score || 1;
    return Math.max(3, (score / maximum) * 100);
  }
}

@Component({
  selector: 'app-zone-details',
  imports: [CurrencyPipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (zone()) {
      <aside class="zone-details" aria-label="Selected zone details">
        <div class="panel-heading"><div><p class="eyebrow">Selected node</p><h2>Taxi Zone {{ zone()!.zone_id }}</h2></div></div>
        <dl class="definition-grid">
          <div><dt>Trip volume</dt><dd>{{ zone()!.trip_volume }}</dd></div>
          <div><dt>Graph degree</dt><dd>{{ zone()!.graph_degree }}</dd></div>
          <div><dt>Inbound / outbound</dt><dd>{{ zone()!.in_degree }} / {{ zone()!.out_degree }}</dd></div>
          <div><dt>Average fare</dt><dd>{{ zone()!.average_fare | currency }}</dd></div>
          <div><dt>Average distance</dt><dd>{{ zone()!.average_distance | number:'1.1-2' }} mi</dd></div>
        </dl>
      </aside>
    }
  `,
})
export class ZoneDetailsComponent {
  readonly zone = input<Zone | null>(null);
}
