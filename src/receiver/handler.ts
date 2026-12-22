/**
 * Webhook Receiver Lambda
 * Receives OPERA Cloud webhooks and queues them to SQS
 */

import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';
import { createHmac, timingSafeEqual } from 'crypto';
import { logger } from '../shared/logger';
import { OperaEvent, SQSMessageBody } from '../shared/types';
import { getOperaSecrets } from '../shared/secrets';
import { parseOxiXml, isXml } from '../shared/xml-parser';

const sqsClient = new SQSClient({ region: process.env.AWS_REGION || 'us-east-1' });
const QUEUE_URL = process.env.SQS_QUEUE_URL;

// Cache webhook signature key
let cachedWebhookKey: string | null = null;

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const requestId = event.requestContext.requestId;
  logger.setContext({ requestId });

  try {
    logger.info('Received webhook request', {
      httpMethod: event.httpMethod,
      path: event.path
    });

    // Validate environment configuration
    if (!QUEUE_URL) {
      logger.error('SQS_QUEUE_URL environment variable not set');
      return errorResponse(500, 'Internal configuration error');
    }

    // Parse webhook body
    if (!event.body) {
      logger.warn('Empty request body received');
      return errorResponse(400, 'Request body is required');
    }

    // Verify webhook signature if configured
    const signatureValid = await verifyWebhookSignature(event);
    if (!signatureValid) {
      logger.warn('Webhook signature verification failed');
      return errorResponse(401, 'Invalid webhook signature');
    }

    // Detect content type and parse accordingly
    const contentType = event.headers['content-type'] || event.headers['Content-Type'] || '';
    const bodyContent = event.body;

    let operaEvents: OperaEvent[];
    try {
      // Check if it's XML (OXI format) or JSON (OPERA Cloud format)
      const isXmlContent = isXml(bodyContent) || contentType.includes('xml');

      if (isXmlContent) {
        logger.info('Detected OXI XML format - parsing as XML');
        operaEvents = parseOxiXml(bodyContent);
      } else {
        logger.info('Detected JSON format - parsing as JSON');
        operaEvents = [JSON.parse(bodyContent)];
      }
    } catch (error) {
      logger.error('Failed to parse request body', {
        error,
        contentType,
        bodyPreview: bodyContent.substring(0, 200)
      });
      return errorResponse(400, 'Invalid request body format (expected JSON or XML)');
    }

    // Basic validation, before anything is queued
    for (const operaEvent of operaEvents) {
      if (!operaEvent.eventType || !operaEvent.reservationId) {
        logger.warn('Missing required fields in OPERA event', { operaEvent });
        return errorResponse(400, 'Missing required fields: eventType and reservationId');
      }
      // JSON may carry the ID as a number; SQS attributes and Salesforce need text
      if (typeof operaEvent.reservationId === 'number') {
        operaEvent.reservationId = String(operaEvent.reservationId);
      }
    }

    for (const operaEvent of operaEvents) {
      logger.setContext({ operaEventId: operaEvent.reservationId });

      // Prepare SQS message
      const messageBody: SQSMessageBody = {
        operaEvent,
        receivedAt: new Date().toISOString(),
        webhookId: requestId
      };

      // Send to SQS
      logger.info('Sending message to SQS', { queueUrl: QUEUE_URL });

      const command = new SendMessageCommand({
        QueueUrl: QUEUE_URL,
        MessageBody: JSON.stringify(messageBody),
        MessageAttributes: {
          eventType: {
            DataType: 'String',
            StringValue: operaEvent.eventType
          },
          reservationId: {
            DataType: 'String',
            StringValue: operaEvent.reservationId
          }
        }
      });

      await sqsClient.send(command);

      logger.info('Successfully queued OPERA event', {
        eventType: operaEvent.eventType,
        reservationId: operaEvent.reservationId
      });
    }

    return {
      statusCode: 200,
      body: JSON.stringify({
        message: 'Event received and queued successfully',
        reservationId: operaEvents.map(e => e.reservationId).join(', ')
      }),
      headers: {
        'Content-Type': 'application/json'
      }
    };

  } catch (error) {
    logger.error('Failed to process webhook', error);

    // Return 500 so OPERA will retry
    return errorResponse(500, 'Failed to process webhook');
  } finally {
    logger.clearContext();
  }
}

/**
 * Verify webhook signature using HMAC-SHA256
 * Returns true if signature is valid or if signature verification is not configured
 */
async function verifyWebhookSignature(event: APIGatewayProxyEvent): Promise<boolean> {
  try {
    // Get webhook signature key from Secrets Manager (cached)
    if (!cachedWebhookKey) {
      try {
        const secrets = await getOperaSecrets();
        cachedWebhookKey = secrets.webhookSignatureKey || '';

        if (!cachedWebhookKey) {
          logger.warn('No webhook signature key configured - signature verification disabled');
          return true; // Allow through if not configured
        }
      } catch (error) {
        logger.warn('Failed to retrieve webhook signature key - verification disabled', { error });
        return true; // Allow through if can't get key
      }
    }

    // If no key configured, skip verification
    if (!cachedWebhookKey) {
      return true;
    }

    // Get signature from headers
    // Common header names: X-Signature, X-Hub-Signature, X-Webhook-Signature
    const signature =
      event.headers['x-signature'] ||
      event.headers['X-Signature'] ||
      event.headers['x-webhook-signature'] ||
      event.headers['X-Webhook-Signature'] ||
      event.headers['x-opera-signature'] ||
      event.headers['X-Opera-Signature'];

    if (!signature) {
      logger.warn('No signature header found in webhook request', {
        headers: Object.keys(event.headers)
      });
      return false;
    }

    // Get timestamp if provided (some systems include it in signature)
    const timestamp =
      event.headers['x-timestamp'] ||
      event.headers['X-Timestamp'];

    // Build string to sign
    const payload = event.body!;
    const stringToSign = timestamp ? `${payload}.${timestamp}` : payload;

    // Compute HMAC-SHA256
    const hmac = createHmac('sha256', cachedWebhookKey);
    hmac.update(stringToSign);
    const expectedSignature = hmac.digest('hex');

    // Extract signature value (handle formats like "sha256=abc123")
    const signatureValue = signature.includes('=')
      ? signature.split('=')[1]
      : signature;

    // Constant-time comparison to prevent timing attacks
    try {
      const isValid = timingSafeEqual(
        Buffer.from(signatureValue),
        Buffer.from(expectedSignature)
      );

      if (isValid) {
        logger.info('Webhook signature verified successfully');
      } else {
        logger.warn('Webhook signature mismatch', {
          providedPrefix: signatureValue.substring(0, 10),
          expectedPrefix: expectedSignature.substring(0, 10)
        });
      }

      return isValid;
    } catch (error) {
      // timingSafeEqual throws if lengths don't match
      logger.warn('Webhook signature length mismatch', { error });
      return false;
    }

  } catch (error) {
    logger.error('Error during webhook signature verification', error);
    // Fail closed - reject if verification fails
    return false;
  }
}

function errorResponse(statusCode: number, message: string): APIGatewayProxyResult {
  return {
    statusCode,
    body: JSON.stringify({ error: message }),
    headers: {
      'Content-Type': 'application/json'
    }
  };
}
