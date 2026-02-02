/**
 * OPERA Cloud API client with OAuth 2.0
 * For making authenticated API calls to OPERA (e.g., for fetching additional data)
 */

import { logger } from '../shared/logger';
import { getOperaSecrets, OperaSecrets } from '../shared/secrets';

interface OAuthTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  scope?: string;
}

export class OperaClient {
  private accessToken: string | null = null;
  private tokenExpiry: number | null = null;

  constructor(private secrets: OperaSecrets) {}

  /**
   * Authenticate and obtain OAuth access token using Client Credentials flow
   */
  async authenticate(): Promise<void> {
    logger.info('Authenticating with OPERA Cloud OAuth 2.0', {
      tokenUrl: this.secrets.tokenUrl
    });

    try {
      // Prepare OAuth 2.0 Client Credentials request
      const params = new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: this.secrets.clientId,
        client_secret: this.secrets.clientSecret,
        ...(this.secrets.scope && { scope: this.secrets.scope })
      });

      const response = await fetch(this.secrets.tokenUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json'
        },
        body: params.toString()
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`OAuth token request failed: ${response.status} ${errorText}`);
      }

      const tokenData: OAuthTokenResponse = await response.json();

      this.accessToken = tokenData.access_token;
      this.tokenExpiry = Date.now() + (tokenData.expires_in * 1000) - 60000; // Expire 1 min early

      logger.info('Successfully authenticated with OPERA Cloud', {
        tokenType: tokenData.token_type,
        expiresIn: tokenData.expires_in
      });
    } catch (error) {
      logger.error('Failed to authenticate with OPERA Cloud', error);
      throw new Error('OPERA OAuth authentication failed');
    }
  }

  /**
   * Ensure we have a valid access token (refresh if needed)
   */
  private async ensureAuthenticated(): Promise<void> {
    if (!this.accessToken || !this.tokenExpiry || Date.now() >= this.tokenExpiry) {
      logger.info('Access token expired or missing, re-authenticating');
      await this.authenticate();
    }
  }

  /**
   * Get current access token
   */
  getAccessToken(): string | null {
    return this.accessToken;
  }

  /**
   * Make an authenticated API call to OPERA
   */
  async apiCall<T>(
    endpoint: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET',
    body?: any
  ): Promise<T> {
    await this.ensureAuthenticated();

    const url = `${this.secrets.apiBaseUrl}${endpoint}`;

    logger.info('Making OPERA API call', {
      method,
      endpoint,
      url
    });

    try {
      const response = await fetch(url, {
        method,
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        ...(body && { body: JSON.stringify(body) })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`OPERA API call failed: ${response.status} ${errorText}`);
      }

      const data = await response.json();

      logger.info('OPERA API call successful', { endpoint });

      return data;
    } catch (error) {
      logger.error('OPERA API call failed', { endpoint, error });
      throw error;
    }
  }

  /**
   * Verify webhook signature (HMAC-SHA256)
   */
  verifyWebhookSignature(
    payload: string,
    signature: string,
    timestamp?: string
  ): boolean {
    if (!this.secrets.webhookSignatureKey) {
      logger.warn('Webhook signature key not configured, skipping verification');
      return true; // Allow through if not configured
    }

    try {
      const crypto = require('crypto');

      // Build string to sign (payload + timestamp if provided)
      const stringToSign = timestamp ? `${payload}.${timestamp}` : payload;

      // Compute HMAC-SHA256
      const hmac = crypto.createHmac('sha256', this.secrets.webhookSignatureKey);
      hmac.update(stringToSign);
      const expectedSignature = hmac.digest('hex');

      // Constant-time comparison
      const isValid = crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expectedSignature)
      );

      if (!isValid) {
        logger.warn('Webhook signature verification failed', {
          providedSignature: signature.substring(0, 10) + '...',
          expectedSignature: expectedSignature.substring(0, 10) + '...'
        });
      } else {
        logger.info('Webhook signature verified successfully');
      }

      return isValid;
    } catch (error) {
      logger.error('Error verifying webhook signature', error);
      return false;
    }
  }
}

/**
 * Create and configure OPERA client from AWS Secrets Manager
 */
export async function createOperaClient(): Promise<OperaClient> {
  logger.info('Retrieving OPERA OAuth credentials from Secrets Manager');

  const secrets = await getOperaSecrets();

  return new OperaClient(secrets);
}
