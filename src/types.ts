export interface WebhookRequest {
  id: string;
  timestamp: number;
  method: string;
  url: string;
  headers: Record<string, string>;
  body: any;
  query: Record<string, string>;
  path: string;
}

export interface WebhookResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: any;
  timestamp: number;
  duration: number;
}

export interface ForwardTarget {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  transform?: string;
}

export interface FilterRule {
  field: string;
  operator: 'equals' | 'contains' | 'regex' | 'exists';
  value: string;
}

export interface RelayConfig {
  id: string;
  name: string;
  path: string;
  targets: ForwardTarget[];
  filters?: FilterRule[];
  retryCount?: number;
  retryDelay?: number;
  createdAt: number;
}

export interface LogEntry {
  id: string;
  relayId: string;
  request: WebhookRequest;
  responses: WebhookResponse[];
  status: 'pending' | 'success' | 'partial' | 'failed';
  createdAt: number;
}
