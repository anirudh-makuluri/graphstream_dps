const health = {
  api: { status: 'connected', detail: null },
  neo4j: { status: 'connected', detail: null },
  kafka: { status: 'connected', detail: null },
};
const stats = {
  node_count: 42,
  trip_count: 1530,
  total_fare: 18042.75,
  average_distance: 2.84,
  latest_pickup_at: '2022-03-31T12:00:00Z',
  ingestion: { state: 'listening', consumer_group: 'graphstream-live-api', last_event_at: null, detail: null },
};
const zones = [
  { zone_id: 3, trip_volume: 80, in_degree: 38, out_degree: 42, graph_degree: 12, average_fare: 10.5, average_distance: 2.1 },
  { zone_id: 159, trip_volume: 210, in_degree: 99, out_degree: 111, graph_degree: 25, average_fare: 13.4, average_distance: 2.7 },
  { zone_id: 212, trip_volume: 105, in_degree: 50, out_degree: 55, graph_degree: 18, average_fare: 11.2, average_distance: 2.3 },
];
const trips = [
  { id: 'trip-1', pickup_zone_id: 3, destination_zone_id: 159, distance: 2.4, fare: 14.5, pickup_at: '2022-03-31T12:00:00Z', dropoff_at: null },
  { id: 'trip-2', pickup_zone_id: 159, destination_zone_id: 212, distance: 3.1, fare: 18, pickup_at: '2022-03-31T12:10:00Z', dropoff_at: null },
];
const rankings = { weight_property: 'distance', max_iterations: 20, items: [{ rank: 1, zone_id: 159, score: 3.22825 }, { rank: 2, zone_id: 212, score: 2.4 }, { rank: 3, zone_id: 3, score: 1.2 }] };

function stubApi(healthBody = health): void {
  cy.intercept('GET', '**/api/health', healthBody);
  cy.intercept('GET', '**/api/stats', stats);
  cy.intercept('GET', '**/api/zones*', { items: zones, total: zones.length });
  cy.intercept('GET', '**/api/rankings*', rankings);
  cy.intercept('GET', '**/api/trips*', { items: trips, total: trips.length, offset: 0, limit: 500 });
}

describe('GraphStream product flows', () => {
  it('loads actual overview responses with honest service states', () => {
    stubApi();
    cy.visit('/overview');
    cy.contains('Mobility network, at a glance').should('be.visible');
    cy.contains('1,530').should('be.visible');
    cy.contains('42').should('be.visible');
    cy.contains('Kafka stream').parents('li').should('contain.text', 'connected');
    cy.document().then((document) => {
      const width = document.documentElement.clientWidth;
      expect(document.documentElement.scrollWidth, 'desktop document width').to.equal(width);
      const offenders = [...document.querySelectorAll<HTMLElement>('body *')]
        .filter((element) => element.getBoundingClientRect().right > width + 1)
        .map((element) => `${element.tagName.toLowerCase()}.${element.className}`);
      expect(offenders, 'elements beyond the desktop viewport').to.deep.equal([]);
    });
    cy.screenshot('overview-desktop', { capture: 'viewport' });
  });

  it('explores graph nodes with mouse and keyboard-accessible details', () => {
    stubApi();
    cy.visit('/graph');
    cy.get('svg [role="button"]').should('have.length', 3).first().focus().type('{enter}');
    cy.contains('Selected node').should('be.visible');
    cy.contains('Taxi Zone 3').should('be.visible');
    cy.get('details summary').click();
    cy.contains('View graph as accessible data').should('be.visible');
    cy.screenshot('graph-explorer-desktop', { capture: 'viewport' });
  });

  it('runs BFS and highlights the returned route', () => {
    stubApi();
    cy.intercept('GET', '**/api/routes*', { start_zone_id: 3, destination_zone_id: 212, found: true, path: [3, 159, 212], hops: 2, message: 'Route found.' });
    cy.visit('/routes');
    cy.get('#start-zone').select('Zone 3');
    cy.get('#destination-zone').select('Zone 212');
    cy.contains('button', 'Find shortest path').click();
    cy.contains('2 hops').should('be.visible');
    cy.get('.graph-node--path').should('have.length', 3);
  });

  it('shows live connection and replay labeling', () => {
    class BrowserWebSocket {
      onopen: (() => void) | null = null;
      onmessage: ((event: { data: string }) => void) | null = null;
      onerror: (() => void) | null = null;
      onclose: (() => void) | null = null;
      constructor() {
        setTimeout(() => {
          this.onopen?.();
          this.onmessage?.({ data: JSON.stringify({ event_id: 'topic-0-1', source: 'replayed NYC TLC dataset', trip: trips[0] }) });
        }, 25);
      }
      close(): void { this.onclose = null; }
    }
    cy.visit('/live', { onBeforeLoad: (win) => Object.defineProperty(win, 'WebSocket', { value: BrowserWebSocket }) });
    cy.contains('Connected to the shared GraphStream Kafka consumer.').should('be.visible');
    cy.contains('Replayed TLC data').should('be.visible');
    cy.contains('button', 'Pause').click();
    cy.contains('Display paused').should('be.visible');
  });

  it('keeps data visible while clearly reporting degraded infrastructure', () => {
    stubApi({ ...health, neo4j: { status: 'degraded', detail: 'ServiceUnavailable' } });
    cy.visit('/overview');
    cy.contains('Partial service interruption').should('be.visible');
    cy.contains('ServiceUnavailable').should('be.visible');
    cy.contains('1,530').should('be.visible');
  });

  it('fits the operations overview at 390px without horizontal overflow', () => {
    stubApi();
    cy.viewport(390, 844);
    cy.visit('/overview');
    cy.document().then((document) => {
      expect(document.documentElement.scrollWidth).to.equal(document.documentElement.clientWidth);
    });
    cy.contains('Mobility network, at a glance').should('be.visible');
    cy.contains('1,530').should('be.visible');
    cy.screenshot('overview-mobile-390', { capture: 'viewport' });
  });
});
