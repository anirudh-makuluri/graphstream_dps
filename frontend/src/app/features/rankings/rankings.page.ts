import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { AppStore } from '../../core/app.store';
import { RankingTableComponent, StatePanelComponent } from '../../shared/ui-components';

@Component({
  selector: 'app-rankings-page',
  imports: [FormsModule, RankingTableComponent, StatePanelComponent],
  templateUrl: './rankings.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RankingsPage implements OnInit {
  readonly store = inject(AppStore);
  readonly weight = signal<'distance' | 'fare'>('distance');
  readonly iterations = signal(20);
  readonly filter = signal('');
  readonly descending = signal(true);
  readonly visibleRankings = computed(() => {
    const query = this.filter().trim();
    const matches = this.store.rankings().filter((item) => !query || String(item.zone_id).includes(query));
    return this.descending() ? matches : [...matches].reverse();
  });

  ngOnInit(): void { this.run(); }
  run(): void { this.store.loadRankings({ weight: this.weight(), iterations: this.iterations() }); }
  toggleSort(): void { this.descending.update((value) => !value); }
}
