# OAuth 2.0 Implementation - Complete Summary

## Overview

The integration has been updated to use **OAuth 2.0** authentication for both Salesforce and OPERA Cloud, replacing the previous username/password approach.

---

## Credentials Required

### Salesforce OAuth 2.0 (Choose ONE)

#### JWT Bearer Token Flow ⭐ RECOMMENDED
```
✓ Instance URL:   https://yourcompany.my.salesforce.com
✓ Client ID:      3MVG9lKcPoNINVB... (Consumer Key from Connected App)
✓ Client Secret:  1234567890ABCDEF... (Consumer Secret from Connected App)
✓ Username:       integration@yourcompany.com
✓ Private Key:    -----BEGIN PRIVATE KEY-----\nMIIE...
```

#### Refresh Token Flow (Alternative)
```
✓ Instance URL:   https://yourcompany.my.salesforce.com
✓ Client ID:      3MVG9lKcPoNINVB...
✓ Client Secret:  1234567890ABCDEF...
✓ Refresh Token:  5Aep861...
```

### OPERA Cloud OAuth 2.0

```
✓ API Base URL:            https://api.oracle.com/opera/v1
✓ OAuth Client ID:         opera_client_abc123
✓ OAuth Client Secret:     s3cr3t_key_xyz789
✓ Token URL:               https://oauth.oracle.com/oauth2/v1/token
✓ Scopes (optional):       opera.reservations opera.guests
✓ Webhook Signature Key:   whsec_abc123xyz789...
```

---

## New Files Created

### 1. Core OAuth Implementation

**`src/shared/secrets.ts`** (Updated)
- New interfaces: `SalesforceSecrets`, `OperaSecrets`
- Updated to retrieve OAuth credentials instead of username/password
- Validates OAuth fields (clientId, clientSecret, etc.)

**`src/processor/salesforce.ts`** (Updated)
- Completely rewritten for OAuth 2.0
- Supports both JWT Bearer and Refresh Token flows
- Automatic token management and refresh
- Methods: `connectWithJWT()`, `connectWithRefreshToken()`

**`src/processor/opera-client.ts`** (New)
- OAuth 2.0 Client Credentials flow for OPERA
- Automatic token refresh before expiry
- Webhook signature verification using HMAC-SHA256
- Methods: `authenticate()`, `apiCall()`, `verifyWebhookSignature()`

### 2. Setup and Configuration

**`scripts/setup-oauth-secrets.sh`** (New)
- Interactive script to set up OAuth credentials
- Handles both Salesforce flows (JWT and Refresh Token)
- Handles OPERA OAuth and webhook keys
- Validates and formats JSON properly
- Stores securely in AWS Secrets Manager

### 3. Documentation

**`docs/OAUTH_CREDENTIALS.md`** (New)
- Complete guide for obtaining OAuth credentials
- Step-by-step Salesforce Connected App setup
- Certificate generation for JWT flow
- OPERA Cloud OAuth registration
- Testing and troubleshooting

**`OAUTH2_CREDENTIALS_SUMMARY.md`** (New)
- Quick reference for what credentials you need
- Checklists for setup
- Common questions and answers

**`OAUTH2_MIGRATION_SUMMARY.md`** (This file)
- Complete overview of changes
- Migration instructions

---

## Modified Files

### Code Changes

**`src/shared/secrets.ts`**
```diff
- export interface SalesforceSecrets {
-   loginUrl: string;
-   username: string;
-   password: string;
-   securityToken: string;
- }

+ export interface SalesforceSecrets {
+   instanceUrl: string;
+   clientId: string;
+   clientSecret: string;
+   privateKey?: string;
+   username?: string;
+   refreshToken?: string;
+ }

- export interface OperaSecrets {
-   webhookSignatureKey?: string;
- }

+ export interface OperaSecrets {
+   apiBaseUrl: string;
+   clientId: string;
+   clientSecret: string;
+   tokenUrl: string;
+   webhookSignatureKey?: string;
+   scope?: string;
+ }
```

**`src/processor/salesforce.ts`**
```diff
- // Old: Username/Password authentication
- await this.connection.login(
-   this.username,
-   this.password + this.securityToken
- );

+ // New: OAuth 2.0 authentication
+ if (this.secrets.refreshToken) {
+   await this.connectWithRefreshToken();
+ } else if (this.secrets.privateKey && this.secrets.username) {
+   await this.connectWithJWT();
+ }
```

### Configuration Changes

**`template.yaml`**
```diff
Parameters:
  SalesforceSecretName:
    Type: String
    Default: opera-sync/salesforce
-   Description: Name of the AWS Secrets Manager secret containing Salesforce credentials
+   Description: Name of the AWS Secrets Manager secret containing Salesforce OAuth 2.0 credentials

  OperaSecretName:
    Type: String
    Default: opera-sync/opera
-   Description: (Optional) Name of the AWS Secrets Manager secret containing OPERA webhook configuration
+   Description: Name of the AWS Secrets Manager secret containing OPERA Cloud OAuth 2.0 credentials
```

**`README.md`**
- Updated setup section to reference OAuth 2.0
- Added links to OAuth credential guides
- Updated prerequisites and troubleshooting

**`docs/SECRETS_MANAGEMENT.md`** (Updated)
- Updated secret structures for OAuth
- Added OAuth-specific troubleshooting
- Updated testing examples

---

## Secret Structure Comparison

### Before (Username/Password)

**Salesforce:**
```json
{
  "loginUrl": "https://login.salesforce.com",
  "username": "user@company.com",
  "password": "mypassword",
  "securityToken": "ABC123XYZ"
}
```

**OPERA:**
```json
{
  "webhookSignatureKey": "optional_key"
}
```

### After (OAuth 2.0)

**Salesforce (JWT Flow):**
```json
{
  "instanceUrl": "https://yourinstance.my.salesforce.com",
  "clientId": "3MVG9lKcPoNINVB...",
  "clientSecret": "1234567890ABCDEF...",
  "username": "integration@yourcompany.com",
  "privateKey": "-----BEGIN PRIVATE KEY-----\nMIIE..."
}
```

**Salesforce (Refresh Token):**
```json
{
  "instanceUrl": "https://yourinstance.my.salesforce.com",
  "clientId": "3MVG9lKcPoNINVB...",
  "clientSecret": "1234567890ABCDEF...",
  "refreshToken": "5Aep861..."
}
```

**OPERA:**
```json
{
  "apiBaseUrl": "https://api.oracle.com/opera/v1",
  "clientId": "opera_client_abc123",
  "clientSecret": "s3cr3t_key_xyz789",
  "tokenUrl": "https://oauth.oracle.com/oauth2/v1/token",
  "scope": "opera.reservations opera.guests",
  "webhookSignatureKey": "whsec_abc123..."
}
```

---

## Setup Instructions

### 1. Obtain OAuth Credentials

**For Salesforce:**
1. Read [OAuth Setup Guide](docs/OAUTH_CREDENTIALS.md#salesforce-oauth-20-credentials)
2. Create Connected App in Salesforce
3. For JWT flow: Generate certificate, upload to Connected App
4. For Refresh Token: Perform OAuth web server flow once

**For OPERA:**
1. Read [OAuth Setup Guide](docs/OAUTH_CREDENTIALS.md#opera-cloud-oauth-20-credentials)
2. Contact Oracle account manager for API access
3. Register application in Oracle Cloud Identity
4. Get Client ID, Client Secret, and endpoints

### 2. Store Credentials

```bash
# Make script executable
chmod +x scripts/setup-oauth-secrets.sh

# Run setup script
./scripts/setup-oauth-secrets.sh us-east-1
```

The script will:
- Prompt for Salesforce OAuth flow choice (JWT or Refresh Token)
- Collect all required credentials
- Format them properly
- Store in AWS Secrets Manager with KMS encryption

### 3. Deploy

```bash
npm install
npm run build
sam build
sam deploy --guided
```

---

## Authentication Flow Diagrams

### Salesforce JWT Bearer Flow

```
┌─────────┐                                    ┌─────────────┐
│ Lambda  │                                    │ Salesforce  │
└────┬────┘                                    └──────┬──────┘
     │                                                │
     │ 1. Create JWT assertion                       │
     │    (signed with private key)                  │
     │                                                │
     │ 2. POST /services/oauth2/token                │
     │    grant_type=urn:ietf:params:oauth:          │
     │               grant-type:jwt-bearer           │
     │    assertion=<JWT>                            │
     ├───────────────────────────────────────────────>│
     │                                                │
     │ 3. Validate JWT signature                     │
     │    Check username, clientId                   │
     │                                                │
     │ 4. Return access token                        │
     │<───────────────────────────────────────────────┤
     │    {"access_token": "...",                    │
     │     "instance_url": "...",                    │
     │     "token_type": "Bearer"}                   │
     │                                                │
     │ 5. API calls with Bearer token                │
     ├───────────────────────────────────────────────>│
     │    Authorization: Bearer <token>              │
```

### Salesforce Refresh Token Flow

```
┌─────────┐                                    ┌─────────────┐
│ Lambda  │                                    │ Salesforce  │
└────┬────┘                                    └──────┬──────┘
     │                                                │
     │ 1. POST /services/oauth2/token                │
     │    grant_type=refresh_token                   │
     │    client_id=...                              │
     │    client_secret=...                          │
     │    refresh_token=...                          │
     ├───────────────────────────────────────────────>│
     │                                                │
     │ 2. Validate refresh token                     │
     │                                                │
     │ 3. Return new access token                    │
     │<───────────────────────────────────────────────┤
     │    {"access_token": "...",                    │
     │     "instance_url": "...",                    │
     │     "token_type": "Bearer"}                   │
     │                                                │
     │ 4. API calls with Bearer token                │
     ├───────────────────────────────────────────────>│
```

### OPERA Client Credentials Flow

```
┌─────────┐                                    ┌──────────┐
│ Lambda  │                                    │  OPERA   │
└────┬────┘                                    └─────┬────┘
     │                                               │
     │ 1. POST /oauth2/v1/token                     │
     │    grant_type=client_credentials             │
     │    client_id=...                             │
     │    client_secret=...                         │
     │    scope=...                                 │
     ├──────────────────────────────────────────────>│
     │                                               │
     │ 2. Validate client credentials               │
     │                                               │
     │ 3. Return access token                       │
     │<──────────────────────────────────────────────┤
     │    {"access_token": "...",                   │
     │     "token_type": "Bearer",                  │
     │     "expires_in": 3600}                      │
     │                                               │
     │ 4. API calls with Bearer token               │
     ├──────────────────────────────────────────────>│
     │    Authorization: Bearer <token>             │
```

---

## Benefits of OAuth 2.0

| Aspect | Username/Password | OAuth 2.0 |
|--------|-------------------|-----------|
| **Password Storage** | ❌ Must store password | ✅ No password stored |
| **Revocation** | ❌ Must change password | ✅ Revoke token |
| **Token Expiry** | ❌ No expiration | ✅ Tokens expire |
| **Audit Trail** | ⚠️ Limited | ✅ Detailed logs |
| **Scopes** | ❌ Full user access | ✅ Limited scopes |
| **Industry Standard** | ❌ Legacy | ✅ Modern standard |
| **MFA Support** | ⚠️ Requires security token | ✅ MFA-friendly |
| **Multiple Apps** | ❌ Share password | ✅ Separate tokens |

---

## Testing

### Test Salesforce OAuth

```bash
# Get secret
SECRET=$(aws secretsmanager get-secret-value \
  --secret-id opera-sync/salesforce \
  --query SecretString \
  --output text)

# Display (verify format)
echo $SECRET | jq .

# Expected output:
{
  "instanceUrl": "https://...",
  "clientId": "3MVG9...",
  "clientSecret": "...",
  "username": "...",
  "privateKey": "-----BEGIN..."
}
```

### Test OPERA OAuth

```bash
# Get credentials
SECRET=$(aws secretsmanager get-secret-value \
  --secret-id opera-sync/opera \
  --query SecretString \
  --output text)

# Extract values
CLIENT_ID=$(echo $SECRET | jq -r .clientId)
CLIENT_SECRET=$(echo $SECRET | jq -r .clientSecret)
TOKEN_URL=$(echo $SECRET | jq -r .tokenUrl)

# Test token request
curl -X POST "$TOKEN_URL" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials" \
  -d "client_id=$CLIENT_ID" \
  -d "client_secret=$CLIENT_SECRET"

# Expected: {"access_token": "...", "token_type": "Bearer", ...}
```

### Test Lambda Integration

```bash
# Deploy and check logs
sam logs -n ProcessorFunction --stack-name opera-salesforce-sync --tail

# Look for:
# "Connecting to Salesforce with OAuth 2.0"
# "Using OAuth 2.0 JWT Bearer Token flow" or "Using OAuth 2.0 Refresh Token flow"
# "Successfully authenticated with Salesforce via OAuth"
```

---

## Troubleshooting

### Salesforce: "invalid_client_id"
- ✓ Verify Consumer Key (Client ID) is correct
- ✓ Check Connected App is saved and deployed

### Salesforce: "invalid_grant" (JWT)
- ✓ Ensure certificate matches private key
- ✓ Check username is correct
- ✓ Verify user is pre-authorized in Connected App policies
- ✓ Check clock skew (JWT timestamps)

### OPERA: "invalid_client"
- ✓ Verify Client ID and Secret
- ✓ Check application status in Oracle Cloud
- ✓ Ensure correct token URL for your region

### OPERA: "insufficient_scope"
- ✓ Request required scopes from Oracle
- ✓ Update scope in secret

---

## Migration from Old Setup

If you previously deployed with username/password:

### 1. Set up OAuth credentials
```bash
./scripts/setup-oauth-secrets.sh us-east-1
```

### 2. Redeploy
```bash
npm install  # Gets any new dependencies
npm run build
sam build
sam deploy
```

### 3. Test
```bash
# Send test webhook
curl -X POST <your-api-gateway-url>/webhook \
  -H "Content-Type: application/json" \
  -d '{"eventType":"test","reservationId":"TEST123"}'

# Check logs
sam logs -n ProcessorFunction --stack-name opera-salesforce-sync --tail
```

### 4. Clean up old secrets (optional)
If you had old username/password secrets, you can delete them:
```bash
aws secretsmanager delete-secret \
  --secret-id old-secret-name \
  --recovery-window-in-days 7 \
  --region us-east-1
```

---

## Security Improvements

✅ **No Password Storage**: Passwords never stored anywhere
✅ **Token-Based**: Access tokens expire automatically
✅ **Revocable**: Tokens can be revoked without password changes
✅ **Scoped Access**: Limit permissions to only what's needed
✅ **Audit Trail**: OAuth events logged in CloudTrail
✅ **MFA Compatible**: Works with multi-factor authentication
✅ **Industry Standard**: OAuth 2.0 is the modern authentication standard

---

## Documentation Reference

- 📖 [OAuth Credentials Guide](docs/OAUTH_CREDENTIALS.md) - Complete setup instructions
- 📖 [OAuth Quick Reference](OAUTH2_CREDENTIALS_SUMMARY.md) - What credentials you need
- 📖 [Secrets Management](docs/SECRETS_MANAGEMENT.md) - Managing secrets in AWS
- 📖 [README](README.md) - Main project documentation

---

## Support

**Questions about this implementation?**
- Check [OAuth Credentials Guide](docs/OAUTH_CREDENTIALS.md)
- See troubleshooting section above
- Review CloudWatch logs for error details

**Questions about Salesforce OAuth?**
- [Salesforce OAuth Documentation](https://help.salesforce.com/s/articleView?id=sf.remoteaccess_authenticate.htm)
- [Connected Apps Guide](https://help.salesforce.com/s/articleView?id=sf.connected_app_create.htm)

**Questions about OPERA OAuth?**
- Contact your Oracle account manager
- Review Oracle Cloud Identity documentation
