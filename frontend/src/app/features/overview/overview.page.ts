import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AppStore } from '../../core/app.store';
import {
  LoadingSkeletonComponent,
  MetricCardComponent,
  RankingTableComponent,
  StatePanelComponent,
  StatusIndicatorComponent,
  TripTableComponent,
} from '../../shared/ui-components';

@Component({
  selector: 'app-overview-page',
  imports: [
    CurrencyPipe,
    DecimalPipe,
    RouterLink,
    LoadingSkeletonComponent,
    MetricCardComponent,
    RankingTableComponent,
    StatePanelComponent,
    StatusIndicatorComponent,
    TripTableComponent,
  ],
  templateUrl: './overview.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OverviewPage implements OnInit {
  readonly store = inject(AppStore);

  ngOnInit(): void {
    this.store.loadOverview();
  }
}
