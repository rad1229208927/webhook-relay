import { FilterRule, WebhookRequest, ForwardTarget } from './types';

export class Filter {
  private rules: FilterRule[];

  constructor(rules: FilterRule[] = []) {
    this.rules = rules;
  }

  shouldForward(request: WebhookRequest): boolean {
    if (this.rules.length === 0) {
      return true;
    }

    return this.rules.every(rule => this.evaluateRule(rule, request));
  }

  private evaluateRule(rule: FilterRule, request: WebhookRequest): boolean {
    const value = this.getFieldValue(rule.field, request);

    switch (rule.operator) {
      case 'equals':
        return value === rule.value;
      case 'contains':
        return value?.includes(rule.value) ?? false;
      case 'regex':
        try {
          const regex = new RegExp(rule.value);
          return regex.test(value || '');
        } catch {
          return false;
        }
      case 'exists':
        return value !== undefined && value !== null;
      default:
        return false;
    }
  }

  private getFieldValue(field: string, request: WebhookRequest): any {
    const parts = field.split('.');
    let value: any = request;

    for (const part of parts) {
      if (value === undefined || value === null) {
        return undefined;
      }

      if (part === 'headers') {
        value = request.headers;
      } else if (part === 'body') {
        value = request.body;
      } else if (part === 'query') {
        value = request.query;
      } else if (part === 'method') {
        value = request.method;
      } else if (part === 'path') {
        value = request.path;
      } else if (value[part] !== undefined) {
        value = value[part];
      } else {
        return undefined;
      }
    }

    return value;
  }
}

export class Transformer {
  transform(request: WebhookRequest, target: ForwardTarget): WebhookRequest {
    let transformed = { ...request };

    if (target.transform) {
      transformed = this.applyTransform(transformed, target.transform);
    }

    if (target.method) {
      transformed.method = target.method;
    }

    if (target.headers) {
      transformed.headers = {
        ...transformed.headers,
        ...target.headers,
      };
    }

    return transformed;
  }

  private applyTransform(request: WebhookRequest, transformType: string): WebhookRequest {
    const transformed = { ...request };

    switch (transformType) {
      case 'uppercase-body':
        if (typeof transformed.body === 'string') {
          transformed.body = transformed.body.toUpperCase();
        }
        break;
      
      case 'add-timestamp':
        if (typeof transformed.body === 'object' && transformed.body !== null) {
          transformed.body = {
            ...transformed.body,
            _receivedAt: Date.now(),
          };
        }
        break;

      case 'strip-headers':
        transformed.headers = {};
        break;

      case 'minify-body':
        if (typeof transformed.body === 'object' && transformed.body !== null) {
          transformed.body = JSON.stringify(transformed.body);
        }
        break;

      default:
        break;
    }

    return transformed;
  }
}

export const filter = (rules: FilterRule[]) => new Filter(rules);
export const transformer = new Transformer();
