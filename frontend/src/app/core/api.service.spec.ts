import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ApiService } from './api.service';

describe('ApiService', () => {
  let api: ApiService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(ApiService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('sends typed ranking controls as query parameters', () => {
    api.rankings('fare', 30, 15).subscribe((response) => expect(response.items).toEqual([]));
    const request = http.expectOne('/api/rankings?weight_property=fare&max_iterations=30&limit=15');
    expect(request.request.method).toBe('GET');
    request.flush({ weight_property: 'fare', max_iterations: 30, items: [] });
  });

  it('omits absent filters and preserves pagination', () => {
    api.trips({ zone_id: 159, min_fare: 10, offset: 20, limit: 25 }).subscribe();
    const request = http.expectOne((candidate) => candidate.url === '/api/trips');
    expect(request.request.params.get('zone_id')).toBe('159');
    expect(request.request.params.has('max_fare')).toBe(false);
    request.flush({ items: [], total: 0, offset: 20, limit: 25 });
  });
});
