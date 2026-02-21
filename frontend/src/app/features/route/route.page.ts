import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';

import { ApiService } from '../../core/api.service';
import { AppStore } from '../../core/app.store';
import { RouteResponse, Zone } from '../../core/models';
import { GraphVisualizationComponent } from '../../shared/graph-visualization';
import { StatePanelComponent, ZoneDetailsComponent } from '../../shared/ui-components';

@Component({
  selector: 'app-route-page',
  imports: [FormsModule, GraphVisualizationComponent, StatePanelComponent, ZoneDetailsComponent],
  templateUrl: './route.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoutePage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);
  readonly store = inject(AppStore);
  readonly start = signal<number | null>(null);
  readonly destination = signal<number | null>(null);
  readonly result = signal<RouteResponse | null>(null);
  readonly selectedZone = signal<Zone | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.store.loadZones();
  }

  findRoute(): void {
    if (this.start() === null || this.destination() === null) {
      this.error.set('Choose both a start and destination zone.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.result.set(null);
    this.api.route(this.start()!, this.destination()!).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => { this.result.set(result); this.loading.set(false); },
      error: (response) => {
        this.loading.set(false);
        this.error.set(response.status === 404 ? 'One or both selected taxi zones are missing from Neo4j.' : 'The route query could not be completed.');
      },
    });
  }
}
