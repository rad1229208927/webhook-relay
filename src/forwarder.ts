import { WebhookRequest, WebhookResponse, ForwardTarget } from './types';
import { transformer } from './filter';

export class Forwarder {
  private defaultRetryCount: number;
  private defaultRetryDelay: number;

  constructor(defaultRetryCount: number = 3, defaultRetryDelay: number = 1000) {
    this.defaultRetryCount = defaultRetryCount;
    this.defaultRetryDelay = defaultRetryDelay;
  }

  async forward(
    request: WebhookRequest,
    targets: ForwardTarget[],
    retryCount?: number,
    retryDelay?: number
  ): Promise<WebhookResponse[]> {
    const responses: WebhookResponse[] = [];

    for (const target of targets) {
      const response = await this.forwardToTarget(
        request,
        target,
        retryCount ?? this.defaultRetryCount,
        retryDelay ?? this.defaultRetryDelay
      );
      responses.push(response);
    }

    return responses;
  }

  private async forwardToTarget(
    request: WebhookRequest,
    target: ForwardTarget,
    retryCount: number,
    retryDelay: number
  ): Promise<WebhookResponse> {
    const transformedRequest = transformer.transform(request, target);
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= retryCount; attempt++) {
      try {
        const startTime = Date.now();
        const response = await this.sendRequest(transformedRequest, target.url);
        const duration = Date.now() - startTime;

        return {
          ...response,
          timestamp: startTime,
          duration,
        };
      } catch (error) {
        lastError = error as Error;
        console.warn(`Forward attempt ${attempt + 1} failed:`, error);

        if (attempt < retryCount) {
          await this.sleep(retryDelay * (attempt + 1));
        }
      }
    }

    const now = Date.now();
    return {
      statusCode: 500,
      headers: {},
      body: { error: lastError?.message || 'Unknown error' },
      timestamp: now,
      duration: 0,
    };
  }

  private async sendRequest(
    request: WebhookRequest,
    targetUrl: string
  ): Promise<Omit<WebhookResponse, 'timestamp' | 'duration'>> {
    const url = new URL(targetUrl);
    
    const headers = new Headers();
    Object.entries(request.headers).forEach(([key, value]) => {
      if (key.toLowerCase() !== 'host' && key.toLowerCase() !== 'content-length') {
        headers.set(key, value);
      }
    });

    const response = await fetch(url.toString(), {
      method: request.method,
      headers,
      body: ['GET', 'HEAD'].includes(request.method) 
        ? undefined 
        : typeof request.body === 'string'
          ? request.body
          : JSON.stringify(request.body),
    });

    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    let responseBody: any;
    const contentType = response.headers.get('content-type') || '';
    
    if (contentType.includes('application/json')) {
      responseBody = await response.json();
    } else {
      responseBody = await response.text();
    }

    return {
      statusCode: response.status,
      headers: responseHeaders,
      body: responseBody,
    };
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export const forwarder = new Forwarder();
