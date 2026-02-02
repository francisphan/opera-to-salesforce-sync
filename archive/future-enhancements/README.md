# Future Enhancements

This directory contains code and scripts for **future bidirectional integration** with OPERA Cloud APIs.

## Current Integration (Implemented)

**Direction:** OPERA → Salesforce (one-way)
**Method:** Webhooks (OPERA sends data to us)
**Authentication Needed:**
- ✅ Salesforce OAuth 2.0 (for pushing data to Salesforce)
- ✅ OPERA Webhook Signature (optional, for verifying webhooks)

## Future Enhancement (Not Yet Implemented)

**Direction:** Salesforce ⇄ OPERA (bidirectional)
**Method:** API calls TO OPERA (fetching additional data or pushing updates)
**Authentication Needed:**
- OPERA OAuth 2.0 Client Credentials (for calling OPERA APIs)

## Files in This Directory

### `opera-client.ts`

**What it does:** OAuth 2.0 client for making authenticated API calls TO OPERA

**Features:**
- OAuth 2.0 Client Credentials flow
- Automatic token refresh when expired
- Webhook signature verification
- Generic `apiCall()` method for OPERA API requests

**When you'd use it:**
- Fetching additional reservation details not included in webhook
- Looking up guest profiles from OPERA
- Pushing data back to OPERA (if bidirectional sync is needed)
- Any scenario where you need to call OPERA APIs (not just receive webhooks)

**To enable:**
1. Contact Oracle account manager to get OPERA API access
2. Register application in Oracle Cloud Identity
3. Obtain OAuth Client ID, Client Secret, Token URL
4. Update OPERA secret with OAuth credentials (use `setup-oauth-secrets.sh`)
5. Move `opera-client.ts` back to `src/processor/`
6. Import and use in your Lambda functions

### `setup-oauth-secrets.sh`

**What it does:** Interactive script to set up full OAuth 2.0 credentials for both Salesforce AND OPERA

**When you'd use it:**
- When you need to call OPERA APIs (not just receive webhooks)
- When implementing bidirectional sync

**To enable:**
1. Get OPERA OAuth credentials from Oracle
2. Run: `./archive/future-enhancements/setup-oauth-secrets.sh us-east-1`
3. Script will prompt for both Salesforce OAuth AND OPERA OAuth credentials
4. Creates secrets with full OAuth configuration

## Current Setup (Webhook-Only)

**Script:** `scripts/setup-secrets.sh`

**Prompts for:**
- Salesforce OAuth 2.0 (JWT or Refresh Token)
- OPERA Webhook Signature Key (optional)

**Does NOT prompt for:**
- OPERA API Base URL
- OPERA OAuth Client ID/Secret
- OPERA Token URL

This is correct for webhook-only integration!

## Example Use Case for OPERA API Integration

**Scenario:** Webhook contains minimal guest data, need to fetch full profile

```typescript
import { createOperaClient } from './opera-client';

async function processReservation(operaEvent) {
  // 1. Receive webhook (already working)
  const reservationId = operaEvent.reservationId;

  // 2. Fetch additional data from OPERA API (future)
  const operaClient = await createOperaClient();
  await operaClient.authenticate();

  const fullProfile = await operaClient.apiCall(
    `/reservations/${reservationId}/guest`,
    'GET'
  );

  // 3. Combine webhook data + API data
  const completeData = {
    ...operaEvent,
    ...fullProfile
  };

  // 4. Push to Salesforce (already working)
  await syncToSalesforce(completeData);
}
```

## How to Implement

1. **Confirm you need it**: Do webhooks provide all the data you need? If yes, you don't need this.

2. **Get OPERA API access**: Contact Oracle account manager
   - Confirm OPERA Cloud supports REST API for your account
   - Get OAuth credentials (Client ID, Client Secret, Token URL)
   - Confirm API endpoints and scopes

3. **Update secrets**: Run `setup-oauth-secrets.sh` to add OPERA OAuth credentials

4. **Move files**:
   ```bash
   mv archive/future-enhancements/opera-client.ts src/processor/
   ```

5. **Update code**: Import and use `createOperaClient()` in your Lambda functions

6. **Test**: Verify OAuth authentication and API calls work

7. **Update docs**: Add section to README about OPERA API integration

## Questions?

- See [ACTUAL_CREDENTIALS_NEEDED.md](../../ACTUAL_CREDENTIALS_NEEDED.md) for current credential requirements
- See [docs/OAUTH_CREDENTIALS.md](../../docs/OAUTH_CREDENTIALS.md) for OAuth setup guides
- Contact Oracle account manager for OPERA API access details
