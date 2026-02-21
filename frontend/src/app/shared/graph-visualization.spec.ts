import { TestBed } from '@angular/core/testing';
import { GraphVisualizationComponent } from './graph-visualization';

describe('GraphVisualizationComponent', () => {
  it('applies filters without removing keyboard-accessible nodes', async () => {
    await TestBed.configureTestingModule({ imports: [GraphVisualizationComponent] }).compileComponents();
    const fixture = TestBed.createComponent(GraphVisualizationComponent);
    fixture.componentRef.setInput('zones', [{ zone_id: 3, trip_volume: 3, in_degree: 1, out_degree: 2, graph_degree: 1, average_fare: 9, average_distance: 1 }, { zone_id: 159, trip_volume: 3, in_degree: 2, out_degree: 1, graph_degree: 1, average_fare: 14, average_distance: 2 }]);
    fixture.componentRef.setInput('trips', [{ id: 'a', pickup_zone_id: 3, destination_zone_id: 159, distance: 2, fare: 12, pickup_at: null, dropoff_at: null }, { id: 'b', pickup_zone_id: 3, destination_zone_id: 159, distance: 2, fare: 4, pickup_at: null, dropoff_at: null }]);
    fixture.componentRef.setInput('minFare', 10); fixture.componentRef.setInput('minRelationshipVolume', 1); fixture.detectChanges();
    expect(fixture.componentInstance.edges()).toHaveLength(1); expect(fixture.nativeElement.querySelectorAll('[role="button"]')).toHaveLength(2);
  });
});
