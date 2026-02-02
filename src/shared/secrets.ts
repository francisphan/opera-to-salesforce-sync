/**
 * AWS Secrets Manager client utility
 * Retrieves and caches secrets from AWS Secrets Manager
 */

import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';
import { logger } from './logger';

const client = new SecretsManagerClient({ region: process.env.AWS_REGION || 'us-east-1' });

// In-memory cache for secrets (Lambda container reuse)
const secretCache = new Map<string, any>();

export interface SalesforceSecrets {
  instanceUrl: string;  // e.g., https://yourinstance.my.salesforce.com
  clientId: string;      // Connected App Consumer Key
  clientSecret: string;  // Connected App Consumer Secret
  // For JWT Bearer Flow (recommended for server-to-server)
  privateKey?: string;   // Private key for JWT signing
  username?: string;     // Username for JWT flow
  // For refresh token flow (alternative)
  refreshToken?: string; // Long-lived refresh token
}

/**
 * OPERA Cloud secrets configuration
 *
 * For webhook-only integration (current implementation):
 * - Only webhookSignatureKey is needed
 * - OAuth fields (apiBaseUrl, clientId, etc.) are NOT needed
 * - We receive webhooks FROM OPERA, not calling OPERA APIs
 *
 * For future bidirectional sync (calling OPERA APIs):
 * - OAuth fields are required for Client Credentials flow
 * - See archive/future-enhancements/opera-client.ts for implementation
 */
export interface OperaSecrets {
  apiBaseUrl: string;    // e.g., https://api.oracle.com/opera/v1 (only for API calls)
  clientId: string;      // OAuth Client ID (only for API calls)
  clientSecret: string;  // OAuth Client Secret (only for API calls)
  tokenUrl: string;      // OAuth token endpoint (only for API calls)
  webhookSignatureKey?: string;  // For webhook verification (webhook-only integration)
  scope?: string;        // OAuth scopes if required (only for API calls)
}

/**
 * Retrieves a secret from AWS Secrets Manager with caching
 */
async function getSecret(secretName: string): Promise<any> {
  // Check cache first
  if (secretCache.has(secretName)) {
    logger.debug('Retrieved secret from cache', { secretName });
    return secretCache.get(secretName);
  }

  logger.info('Retrieving secret from AWS Secrets Manager', { secretName });

  try {
    const command = new GetSecretValueCommand({ SecretId: secretName });
    const response = await client.send(command);

    if (!response.SecretString) {
      throw new Error(`Secret ${secretName} has no SecretString value`);
    }

    const secretValue = JSON.parse(response.SecretString);

    // Cache the secret
    secretCache.set(secretName, secretValue);

    logger.info('Successfully retrieved and cached secret', { secretName });

    return secretValue;
  } catch (error) {
    logger.error('Failed to retrieve secret from Secrets Manager', {
      secretName,
      error: error instanceof Error ? error.message : String(error)
    });
    throw new Error(`Failed to retrieve secret ${secretName}: ${error}`);
  }
}

/**
 * Retrieves Salesforce OAuth credentials from Secrets Manager
 */
export async function getSalesforceSecrets(): Promise<SalesforceSecrets> {
  const secretName = process.env.SALESFORCE_SECRET_NAME;

  if (!secretName) {
    throw new Error('SALESFORCE_SECRET_NAME environment variable is not set');
  }

  const secrets = await getSecret(secretName);

  // Validate required fields for OAuth
  if (!secrets.instanceUrl || !secrets.clientId || !secrets.clientSecret) {
    throw new Error(
      'Salesforce secret is missing required OAuth fields: instanceUrl, clientId, clientSecret'
    );
  }

  // Validate that at least one auth method is configured
  const hasJwtFlow = secrets.privateKey && secrets.username;
  const hasRefreshToken = secrets.refreshToken;

  if (!hasJwtFlow && !hasRefreshToken) {
    throw new Error(
      'Salesforce secret must include either (privateKey + username) for JWT flow or refreshToken for refresh token flow'
    );
  }

  return {
    instanceUrl: secrets.instanceUrl,
    clientId: secrets.clientId,
    clientSecret: secrets.clientSecret,
    privateKey: secrets.privateKey,
    username: secrets.username,
    refreshToken: secrets.refreshToken
  };
}

/**
 * Retrieves OPERA configuration from Secrets Manager
 * For webhook-only integration, only webhookSignatureKey is required
 * For API access, OAuth fields are required
 */
export async function getOperaSecrets(): Promise<OperaSecrets> {
  const secretName = process.env.OPERA_SECRET_NAME;

  if (!secretName) {
    logger.warn('OPERA_SECRET_NAME environment variable is not set');
    throw new Error('OPERA_SECRET_NAME environment variable is not set');
  }

  const secrets = await getSecret(secretName);

  // Check if this is webhook-only config (no OAuth fields)
  const isWebhookOnly = !secrets.apiBaseUrl && !secrets.clientId && !secrets.clientSecret && !secrets.tokenUrl;

  if (isWebhookOnly) {
    // Webhook-only configuration
    logger.info('OPERA secret contains webhook configuration only (no OAuth)');
    return {
      apiBaseUrl: '',
      clientId: '',
      clientSecret: '',
      tokenUrl: '',
      webhookSignatureKey: secrets.webhookSignatureKey || '',
      scope: secrets.scope
    };
  }

  // OAuth configuration - validate required fields
  if (!secrets.apiBaseUrl || !secrets.clientId || !secrets.clientSecret || !secrets.tokenUrl) {
    throw new Error(
      'OPERA secret is missing required OAuth fields: apiBaseUrl, clientId, clientSecret, tokenUrl'
    );
  }

  return {
    apiBaseUrl: secrets.apiBaseUrl,
    clientId: secrets.clientId,
    clientSecret: secrets.clientSecret,
    tokenUrl: secrets.tokenUrl,
    webhookSignatureKey: secrets.webhookSignatureKey,
    scope: secrets.scope
  };
}

/**
 * Clears the secret cache (useful for testing or forced refresh)
 */
export function clearSecretCache(): void {
  secretCache.clear();
  logger.debug('Secret cache cleared');
}
