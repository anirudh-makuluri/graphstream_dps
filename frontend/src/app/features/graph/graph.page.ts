import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';

import { AppStore } from '../../core/app.store';
import { Zone } from '../../core/models';
import { GraphVisualizationComponent } from '../../shared/graph-visualization';
import {
  FilterPanelComponent,
  LoadingSkeletonComponent,
  StatePanelComponent,
  ZoneDetailsComponent,
} from '../../shared/ui-components';

@Component({
  selector: 'app-graph-page',
  imports: [
    FilterPanelComponent,
    GraphVisualizationComponent,
    LoadingSkeletonComponent,
    StatePanelComponent,
    ZoneDetailsComponent,
  ],
  templateUrl: './graph.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GraphPage implements OnInit {
  readonly store = inject(AppStore);
  readonly minVolume = signal(1);
  readonly minFare = signal(0);
  readonly minDistance = signal(0);
  readonly selectedZone = signal<Zone | null>(null);
  readonly visibleRelationshipCount = computed(() => this.store.recentTrips().length);

  ngOnInit(): void {
    this.store.loadZones();
    this.store.loadRankings({ weight: 'distance', iterations: 20 });
  }

  numberValue(event: Event): number {
    return Number((event.target as HTMLInputElement).value) || 0;
  }
}
