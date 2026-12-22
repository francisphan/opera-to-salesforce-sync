/**
 * SQS Processor Lambda
 * Processes OPERA events from SQS and syncs to Salesforce
 */

import { SQSBatchResponse, SQSEvent, SQSRecord } from 'aws-lambda';
import { logger } from '../shared/logger';
import { SQSMessageBody, OperaEvent, ProcessingResult } from '../shared/types';
import { createSalesforceClient } from './salesforce';
import { transformToSalesforce, validateSalesforceAccount } from './transformer';

// Initialize Salesforce client once (reused across Lambda invocations)
let salesforceClient: Awaited<ReturnType<typeof createSalesforceClient>> | null = null;

async function getSalesforceClient() {
  if (!salesforceClient) {
    salesforceClient = await createSalesforceClient();
    await salesforceClient.connect();
  }
  return salesforceClient;
}

export async function handler(event: SQSEvent): Promise<SQSBatchResponse> {
  logger.info('Processing SQS batch', { messageCount: event.Records.length });

  const results: ProcessingResult[] = [];
  const batchItemFailures: SQSBatchResponse['batchItemFailures'] = [];

  for (const record of event.Records) {
    const result = await processRecord(record);
    results.push(result);

    if (!result.success) {
      logger.error('Error processing SQS record', {
        messageId: record.messageId,
        operaEventId: result.operaEventId,
        error: result.error
      });
      // Only this record is redelivered, and eventually sent to the DLQ
      batchItemFailures.push({ itemIdentifier: record.messageId });
    }
  }

  logger.info('Batch processing complete', {
    total: results.length,
    successful: results.filter(r => r.success).length,
    failed: results.filter(r => !r.success).length
  });

  // Reported failures do not count as Lambda errors. If nothing succeeded, fail the
  // invocation so an outage still reaches the processor error alarm.
  if (batchItemFailures.length > 0 && batchItemFailures.length === event.Records.length) {
    throw new Error(`All ${event.Records.length} records in the batch failed`);
  }

  return { batchItemFailures };
}

async function processRecord(record: SQSRecord): Promise<ProcessingResult> {
  const messageId = record.messageId;
  logger.setContext({ messageId });

  try {
    logger.info('Processing SQS record', { messageId });

    // Parse message body
    let messageBody: SQSMessageBody;
    try {
      messageBody = JSON.parse(record.body);
    } catch (error) {
      logger.error('Failed to parse SQS message body', error);
      return {
        success: false,
        error: 'Invalid JSON in message body',
        operaEventId: 'unknown'
      };
    }

    const { operaEvent } = messageBody;
    logger.setContext({ operaEventId: operaEvent.reservationId });

    logger.info('Processing OPERA event', {
      eventType: operaEvent.eventType,
      reservationId: operaEvent.reservationId,
      receivedAt: messageBody.receivedAt
    });

    // Transform to Salesforce format
    const salesforceAccount = transformToSalesforce(operaEvent);

    // Validate
    if (!validateSalesforceAccount(salesforceAccount)) {
      return {
        success: false,
        error: 'Failed validation: Account Name is required',
        operaEventId: operaEvent.reservationId
      };
    }

    // Get Salesforce client
    const client = await getSalesforceClient();

    // Create account in Salesforce
    // Note: Using create() for now. To prevent duplicates, switch to upsert()
    // after adding Opera_Reservation_Id__c as External ID in Salesforce
    const result = await client.createAccount(salesforceAccount);

    if (!result.success) {
      logger.error('Salesforce API returned errors', {
        errors: result.errors,
        reservationId: operaEvent.reservationId
      });

      return {
        success: false,
        error: JSON.stringify(result.errors),
        operaEventId: operaEvent.reservationId
      };
    }

    logger.info('Successfully synced to Salesforce', {
      salesforceId: result.id,
      reservationId: operaEvent.reservationId
    });

    return {
      success: true,
      salesforceId: result.id,
      operaEventId: operaEvent.reservationId
    };

  } catch (error) {
    logger.error('Exception during record processing', error);

    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      operaEventId: 'unknown'
    };
  } finally {
    logger.clearContext();
  }
}
