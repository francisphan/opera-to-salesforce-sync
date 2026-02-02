/**
 * Shared type definitions for OPERA Cloud and Salesforce integration
 */

// OPERA Cloud Event Types
export interface OperaEvent {
  eventType: string;
  reservationId: string;
  timestamp: string;
  hotelId?: string;
  guestName?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  address?: OperaAddress;
  checkInDate?: string;
  checkOutDate?: string;
  roomType?: string;
  [key: string]: any; // Allow additional fields
}

export interface OperaAddress {
  street?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

// Salesforce Account Types
export interface SalesforceAccount {
  Name: string;
  Phone?: string | null;
  Email__c?: string | null; // Assuming Email is a custom field
  BillingStreet?: string | null;
  BillingCity?: string | null;
  BillingState?: string | null;
  BillingPostalCode?: string | null;
  BillingCountry?: string | null;
  Description?: string | null;
  Opera_Reservation_Id__c?: string; // For future upsert capability
}

// SQS Message wrapper
export interface SQSMessageBody {
  operaEvent: OperaEvent;
  receivedAt: string;
  webhookId?: string;
}

// Salesforce API Response
export interface SalesforceResponse {
  id: string;
  success: boolean;
  errors: any[];
}

// Processing Result
export interface ProcessingResult {
  success: boolean;
  salesforceId?: string;
  error?: string;
  operaEventId: string;
}
