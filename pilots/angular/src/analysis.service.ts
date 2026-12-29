import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map } from 'rxjs';
import type { Category, SeriesResponse, BreakdownResponse } from '@dock/contracts';

@Injectable({ providedIn: 'root' })
export class AnalysisService {
  private http = inject(HttpClient);
  private read<T>(path: string, params: Record<string, string> = {}) {
    return this.http.get<{ data: T }>('/api/' + path, { params }).pipe(map((body) => body.data));
  }
  categories() {
    return this.read<Category[]>('catalog/categories');
  }
  series(query: Record<string, string>) {
    return this.read<SeriesResponse>('analysis/series', query);
  }
  breakdown(query: Record<string, string>) {
    return this.read<BreakdownResponse>('analysis/breakdown', query);
  }
}
