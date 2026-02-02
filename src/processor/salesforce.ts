/**
 * Salesforce API client with OAuth 2.0
 */

import jsforce from 'jsforce';
import { SalesforceAccount, SalesforceResponse } from '../shared/types';
import { logger } from '../shared/logger';
import { getSalesforceSecrets, SalesforceSecrets } from '../shared/secrets';

export class SalesforceClient {
  private connection: jsforce.Connection | null = null;

  constructor(private secrets: SalesforceSecrets) {}

  /**
   * Initialize connection and authenticate using OAuth 2.0
   */
  async connect(): Promise<void> {
    logger.info('Connecting to Salesforce with OAuth 2.0', {
      instanceUrl: this.secrets.instanceUrl
    });

    try {
      // Determine which OAuth flow to use
      if (this.secrets.refreshToken) {
        await this.connectWithRefreshToken();
      } else if (this.secrets.privateKey && this.secrets.username) {
        await this.connectWithJWT();
      } else {
        throw new Error('No valid OAuth credentials found');
      }

      logger.info('Successfully authenticated with Salesforce via OAuth', {
        instanceUrl: this.connection?.instanceUrl,
        accessToken: this.connection?.accessToken ? 'present' : 'missing'
      });
    } catch (error) {
      logger.error('Failed to authenticate with Salesforce', error);
      throw new Error('Salesforce OAuth authentication failed');
    }
  }

  /**
   * Connect using OAuth 2.0 Refresh Token flow
   */
  private async connectWithRefreshToken(): Promise<void> {
    logger.info('Using OAuth 2.0 Refresh Token flow');

    this.connection = new jsforce.Connection({
      oauth2: {
        clientId: this.secrets.clientId,
        clientSecret: this.secrets.clientSecret,
        redirectUri: 'http://localhost:3000/oauth/callback' // Not used for refresh token
      },
      instanceUrl: this.secrets.instanceUrl,
      refreshToken: this.secrets.refreshToken
    });

    // Refresh the access token
    await this.connection.refresh(this.secrets.refreshToken!);

    logger.info('Access token refreshed successfully');
  }

  /**
   * Connect using OAuth 2.0 JWT Bearer Token flow
   * This is the recommended approach for server-to-server integrations
   */
  private async connectWithJWT(): Promise<void> {
    logger.info('Using OAuth 2.0 JWT Bearer Token flow');

    this.connection = new jsforce.Connection({
      instanceUrl: this.secrets.instanceUrl
    });

    // JWT Bearer Token flow
    const loginUrl = this.secrets.instanceUrl.replace(/\.my\.salesforce\.com.*/, '.my.salesforce.com');

    await this.connection.login(this.secrets.username!, this.secrets.privateKey!, {
      clientId: this.secrets.clientId,
      privateKey: this.secrets.privateKey!
    } as any);

    logger.info('JWT Bearer Token authentication successful');
  }

  /**
   * Ensure connection is established
   */
  private ensureConnection(): jsforce.Connection {
    if (!this.connection) {
      throw new Error('Salesforce connection not initialized. Call connect() first.');
    }
    return this.connection;
  }

  /**
   * Get current access token (for debugging or manual API calls)
   */
  getAccessToken(): string | undefined {
    return this.connection?.accessToken;
  }

  /**
   * Refresh the OAuth access token if using refresh token flow
   */
  async refreshAccessToken(): Promise<void> {
    if (!this.secrets.refreshToken) {
      logger.warn('No refresh token available, skipping refresh');
      return;
    }

    const conn = this.ensureConnection();
    await conn.refresh(this.secrets.refreshToken);
    logger.info('Access token refreshed');
  }

  /**
   * Create a new Account in Salesforce
   * Uses create() method - allows duplicates
   * To prevent duplicates in the future, switch to upsert() with Opera_Reservation_Id__c as External ID
   */
  async createAccount(account: SalesforceAccount): Promise<SalesforceResponse> {
    const conn = this.ensureConnection();

    logger.info('Creating Salesforce Account', {
      accountName: account.Name,
      reservationId: account.Opera_Reservation_Id__c
    });

    try {
      const result = await conn.sobject('Account').create(account);

      if (result.success) {
        logger.info('Successfully created Salesforce Account', {
          salesforceId: result.id,
          accountName: account.Name
        });
      } else {
        logger.error('Failed to create Salesforce Account', {
          errors: result.errors,
          accountName: account.Name
        });
      }

      return {
        id: result.id,
        success: result.success,
        errors: result.errors || []
      };
    } catch (error) {
      logger.error('Exception while creating Salesforce Account', error);
      throw error;
    }
  }

  /**
   * Upsert an Account in Salesforce (future enhancement)
   * Requires Opera_Reservation_Id__c to be configured as External ID in Salesforce
   *
   * To enable this:
   * 1. In Salesforce Setup, add custom field Opera_Reservation_Id__c to Account
   * 2. Mark it as External ID and Unique
   * 3. Replace createAccount() calls with upsertAccount()
   */
  async upsertAccount(account: SalesforceAccount): Promise<SalesforceResponse> {
    const conn = this.ensureConnection();

    if (!account.Opera_Reservation_Id__c) {
      throw new Error('Opera_Reservation_Id__c is required for upsert operation');
    }

    logger.info('Upserting Salesforce Account', {
      accountName: account.Name,
      reservationId: account.Opera_Reservation_Id__c
    });

    try {
      const result = await conn.sobject('Account').upsert(
        account,
        'Opera_Reservation_Id__c'
      );

      if (result.success) {
        logger.info('Successfully upserted Salesforce Account', {
          salesforceId: result.id,
          accountName: account.Name,
          created: result.created
        });
      } else {
        logger.error('Failed to upsert Salesforce Account', {
          errors: result.errors,
          accountName: account.Name
        });
      }

      return {
        id: result.id,
        success: result.success,
        errors: result.errors || []
      };
    } catch (error) {
      logger.error('Exception while upserting Salesforce Account', error);
      throw error;
    }
  }
}

/**
 * Create and configure Salesforce client from AWS Secrets Manager
 */
export async function createSalesforceClient(): Promise<SalesforceClient> {
  logger.info('Retrieving Salesforce OAuth credentials from Secrets Manager');

  const secrets = await getSalesforceSecrets();

  return new SalesforceClient(secrets);
}
