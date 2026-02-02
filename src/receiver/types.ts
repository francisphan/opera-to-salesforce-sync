/**
 * Type definitions specific to the webhook receiver
 */

import { OperaEvent } from '../shared/types';

export interface WebhookPayload {
  event: OperaEvent;
  signature?: string;
  webhookId?: string;
}

export interface ReceiverResponse {
  statusCode: number;
  body: string;
  headers?: {
    [key: string]: string;
  };
}
