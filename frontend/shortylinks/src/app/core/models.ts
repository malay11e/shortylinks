export type ServerStatus = 'ACTIVE' | 'EXPIRED' | 'DELETED';
export type LinkStatus = 'active' | 'expired' | 'deleted' | 'unavailable';

export interface ShortenRequest {
  originalUrl: string;
  customAlias?: string | null;
  /** Local time, `YYYY-MM-DDTHH:mm:ss`, no timezone. */
  expiresAt?: string | null;
}

export interface ShortenResponse {
  shortUrl: string;
  shortCode: string;
  originalUrl: string;
  createdAt: string;
  expiresAt: string | null;
}

export interface UrlStats {
  shortCode: string;
  shortUrl: string;
  isActive: boolean;
  status: ServerStatus;
  clickCount: number;
  originalUrl: string;
  createdAt: string;
  expiresAt: string | null;
  deletedAt: string | null;
  createdBy: string;
}

export interface ClickEvent {
  timestamp: string;
  ipAddress: string | null;
  userAgent: string | null;
  referrer: string | null;
  country: string | null;
  city: string | null;
}

export interface UrlAnalytics {
  shortCode: string;
  shortUrl: string;
  originalUrl: string;
  status: ServerStatus;
  isActive: boolean;
  totalClicks: number;
  createdAt: string;
  expiresAt: string | null;
  deletedAt: string | null;
  recentClicks: ClickEvent[];
  clicksByReferrer: Record<string, number>;
  clicksByHour: Record<string, number>;
  clicksByDay: Record<string, number>;
}

export interface RateLimitStatus {
  minuteLimit: number;
  minuteRemaining: number;
  hourLimit: number;
  hourRemaining: number;
  retryAfterSeconds: number;
}

/** Body of every non-2xx response from the API. */
export interface ApiErrorBody {
  error?: string;
  fieldErrors?: Record<string, string>;
  rateLimit?: RateLimitStatus;
  timeUntilReset?: number;
}

/** A link saved in this browser's history. */
export interface SavedLink {
  shortCode: string;
  shortUrl: string;
  originalUrl: string;
  createdAt: string;
  expiresAt: string | null;
  clickCount: number | null;
  /** Last status the server reported; `unavailable` when it no longer knows the code. */
  status: LinkStatus;
  syncedAt: string | null;
}

export function toLinkStatus(s: ServerStatus): LinkStatus {
  return s.toLowerCase() as LinkStatus;
}

export const STATUS_LABEL: Record<LinkStatus, string> = {
  active: 'Active',
  expired: 'Expired',
  deleted: 'Deleted',
  unavailable: 'Unavailable',
};
