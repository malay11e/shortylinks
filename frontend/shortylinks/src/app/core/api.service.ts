import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE } from './config';
import {
  ApiErrorBody,
  RateLimitStatus,
  ShortenRequest,
  ShortenResponse,
  UrlAnalytics,
  UrlStats,
} from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  shorten(body: ShortenRequest): Observable<ShortenResponse> {
    return this.http.post<ShortenResponse>(`${API_BASE}/shorten`, body);
  }

  stats(code: string): Observable<UrlStats> {
    return this.http.get<UrlStats>(`${API_BASE}/stats/${encodeURIComponent(code)}`);
  }

  statsBatch(codes: string[]): Observable<UrlStats[]> {
    return this.http.post<UrlStats[]>(`${API_BASE}/stats/batch`, { shortCodes: codes });
  }

  analytics(code: string): Observable<UrlAnalytics> {
    return this.http.get<UrlAnalytics>(`${API_BASE}/analytics/${encodeURIComponent(code)}`);
  }

  delete(code: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${API_BASE}/delete/${encodeURIComponent(code)}`);
  }

  rateLimit(): Observable<RateLimitStatus> {
    return this.http.get<RateLimitStatus>(`${API_BASE}/rate-limit`);
  }
}

/** Pulls the `{ error }` body out of an HTTP failure. */
export function errorBody(err: unknown): ApiErrorBody {
  if (err instanceof HttpErrorResponse && err.error && typeof err.error === 'object') {
    return err.error as ApiErrorBody;
  }
  return {};
}

export function errorStatus(err: unknown): number {
  return err instanceof HttpErrorResponse ? err.status : -1;
}

/** A user-facing message for any API failure. */
export function errorMessage(err: unknown): string {
  const status = errorStatus(err);
  if (status === 0) return "Can't reach the server at localhost:8080. Is the backend running?";
  return errorBody(err).error ?? 'Something went wrong. Please try again.';
}
