/**
 * Data transformer: OPERA events to Salesforce format
 */

import { OperaEvent, SalesforceAccount } from '../shared/types';
import { logger } from '../shared/logger';

export function transformToSalesforce(operaEvent: OperaEvent): SalesforceAccount {
  logger.debug('Transforming OPERA event to Salesforce format', {
    reservationId: operaEvent.reservationId
  });

  // Determine guest name with fallback
  let guestName = operaEvent.guestName;
  if (!guestName && operaEvent.firstName && operaEvent.lastName) {
    guestName = `${operaEvent.firstName} ${operaEvent.lastName}`.trim();
  }
  if (!guestName && operaEvent.firstName) {
    guestName = operaEvent.firstName;
  }
  if (!guestName && operaEvent.lastName) {
    guestName = operaEvent.lastName;
  }

  // Final fallback to reservation ID
  const accountName = guestName || `OPERA Reservation ${operaEvent.reservationId}`;

  // Check for incomplete data
  const hasIncompleteData = !operaEvent.email || !operaEvent.phone;
  const incompleteFields: string[] = [];
  if (!operaEvent.email) incompleteFields.push('Email');
  if (!operaEvent.phone) incompleteFields.push('Phone');

  // Build description if data is incomplete
  let description: string | null = null;
  if (hasIncompleteData) {
    description = `Synced from OPERA Cloud - Missing: ${incompleteFields.join(', ')}`;
    logger.warn('Creating account with incomplete contact information', {
      reservationId: operaEvent.reservationId,
      missingFields: incompleteFields
    });
  }

  // Build Salesforce account object
  const salesforceAccount: SalesforceAccount = {
    Name: accountName,
    Phone: operaEvent.phone || null,
    Email__c: operaEvent.email || null, // Assuming Email is a custom field
    Description: description
  };

  // Add address fields if available
  if (operaEvent.address) {
    salesforceAccount.BillingStreet = operaEvent.address.street || null;
    salesforceAccount.BillingCity = operaEvent.address.city || null;
    salesforceAccount.BillingState = operaEvent.address.state || null;
    salesforceAccount.BillingPostalCode = operaEvent.address.postalCode || null;
    salesforceAccount.BillingCountry = operaEvent.address.country || null;
  }

  // Add Opera Reservation ID for future upsert capability
  // Note: This field needs to be created in Salesforce as External ID
  salesforceAccount.Opera_Reservation_Id__c = operaEvent.reservationId;

  logger.debug('Transformation complete', {
    accountName: salesforceAccount.Name,
    hasIncompleteData
  });

  return salesforceAccount;
}

/**
 * Validates that the transformed account meets Salesforce requirements
 */
export function validateSalesforceAccount(account: SalesforceAccount): boolean {
  // Name is required by Salesforce
  if (!account.Name || account.Name.trim().length === 0) {
    logger.error('Invalid Salesforce account: Name is required', { account });
    return false;
  }

  return true;
}
