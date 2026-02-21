import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';

import { Ranking, Trip, Zone } from '../core/models';
import { GraphLegendComponent } from './ui-components';

interface GraphNode extends Zone {
  x: number;
  y: number;
  radius: number;
  color: string;
  rankScore: number;
}

interface GraphEdge {
  key: string;
  source: GraphNode;
  target: GraphNode;
  volume: number;
  onPath: boolean;
}

@Component({
  selector: 'app-graph-visualization',
  imports: [DecimalPipe, GraphLegendComponent],
  templateUrl: './graph-visualization.html',
  styleUrl: './graph-visualization.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GraphVisualizationComponent {
  readonly zones = input.required<Zone[]>();
  readonly trips = input.required<Trip[]>();
  readonly rankings = input<Ranking[]>([]);
  readonly path = input<number[]>([]);
  readonly minRelationshipVolume = input(1);
  readonly minFare = input(0);
  readonly minDistance = input(0);
  readonly selected = output<Zone>();

  readonly scale = signal(1);
  readonly offsetX = signal(0);
  readonly offsetY = signal(0);
  readonly selectedId = signal<number | null>(null);
  private panStart: { x: number; y: number; offsetX: number; offsetY: number } | null = null;

  readonly nodes = computed<GraphNode[]>(() => {
    const zones = this.zones();
    const scores = new Map(this.rankings().map((ranking) => [ranking.zone_id, ranking.score]));
    const maxVolume = Math.max(...zones.map((zone) => zone.trip_volume), 1);
    const maxScore = Math.max(...this.rankings().map((ranking) => ranking.score), 1);
    return zones.map((zone, index) => {
      const angle = (index / Math.max(zones.length, 1)) * Math.PI * 2;
      const ring = index % 3;
      const radiusFromCenter = 115 + ring * 78;
      const score = scores.get(zone.zone_id) ?? 0;
      const intensity = score ? score / maxScore : zone.trip_volume / maxVolume;
      return {
        ...zone,
        x: 390 + Math.cos(angle) * radiusFromCenter,
        y: 235 + Math.sin(angle) * radiusFromCenter,
        radius: 7 + Math.sqrt(zone.trip_volume / maxVolume) * 15,
        color: this.colorFor(intensity),
        rankScore: score,
      };
    });
  });

  readonly edges = computed<GraphEdge[]>(() => {
    const nodeMap = new Map(this.nodes().map((node) => [node.zone_id, node]));
    const counts = new Map<string, number>();
    for (const trip of this.trips()) {
      if (trip.fare < this.minFare() || trip.distance < this.minDistance()) continue;
      const key = `${trip.pickup_zone_id}-${trip.destination_zone_id}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const pathPairs = new Set(
      this.path().slice(0, -1).map((zone, index) => `${zone}-${this.path()[index + 1]}`),
    );
    return [...counts.entries()]
      .filter(([, volume]) => volume >= this.minRelationshipVolume())
      .map(([key, volume]) => {
        const [sourceId, targetId] = key.split('-').map(Number);
        return {
          key,
          source: nodeMap.get(sourceId)!,
          target: nodeMap.get(targetId)!,
          volume,
          onPath: pathPairs.has(key),
        };
      })
      .filter((edge) => edge.source && edge.target)
      .slice(0, 300);
  });

  transform(): string {
    return `translate(${this.offsetX()} ${this.offsetY()}) scale(${this.scale()})`;
  }

  onWheel(event: WheelEvent): void {
    event.preventDefault();
    this.scale.update((scale) => Math.min(2.5, Math.max(0.55, scale + (event.deltaY < 0 ? 0.1 : -0.1))));
  }

  startPan(event: PointerEvent): void {
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    this.panStart = { x: event.clientX, y: event.clientY, offsetX: this.offsetX(), offsetY: this.offsetY() };
  }

  pan(event: PointerEvent): void {
    if (!this.panStart) return;
    this.offsetX.set(this.panStart.offsetX + event.clientX - this.panStart.x);
    this.offsetY.set(this.panStart.offsetY + event.clientY - this.panStart.y);
  }

  endPan(): void {
    this.panStart = null;
  }

  choose(node: GraphNode, event?: Event): void {
    event?.stopPropagation();
    this.selectedId.set(node.zone_id);
    this.selected.emit(node);
  }

  resetView(): void {
    this.scale.set(1);
    this.offsetX.set(0);
    this.offsetY.set(0);
  }

  isPathNode(zoneId: number): boolean {
    return this.path().includes(zoneId);
  }

  edgeWidth(volume: number): number {
    return Math.min(5, 0.6 + Math.sqrt(volume));
  }

  private colorFor(intensity: number): string {
    if (intensity > 0.72) return '#39e6b0';
    if (intensity > 0.42) return '#59a6ff';
    return '#61718f';
  }
}
