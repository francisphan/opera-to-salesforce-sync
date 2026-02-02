# OAuth 2.0 Credentials Guide

This guide explains what OAuth 2.0 credentials you need for Salesforce and OPERA Cloud, and how to obtain them.

## Overview

The integration uses OAuth 2.0 (industry standard) instead of username/password for secure, token-based authentication.

### Benefits of OAuth 2.0
- ✅ **No password storage** - Never store user passwords
- ✅ **Revocable access** - Tokens can be revoked without changing passwords
- ✅ **Limited scope** - Grant only the permissions needed
- ✅ **Token expiration** - Automatic security through token expiry
- ✅ **Audit trail** - Track which applications access your data

---

## Salesforce OAuth 2.0 Credentials

### What You Need

#### Required for All Flows:
1. **Instance URL**
2. **Client ID** (Consumer Key)
3. **Client Secret** (Consumer Secret)

#### Plus ONE of:
- **JWT Bearer Flow** (Recommended): Private Key + Username
- **Refresh Token Flow**: Refresh Token

### Option 1: JWT Bearer Token Flow (Recommended)

**Best for:** Server-to-server integrations, automated systems

**Credentials needed:**
```json
{
  "instanceUrl": "https://yourinstance.my.salesforce.com",
  "clientId": "3MVG9..._your_consumer_key",
  "clientSecret": "1234567890ABCDEF",
  "username": "integration@yourcompany.com",
  "privateKey": "-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
}
```

#### Step-by-Step Setup:

**1. Generate Certificate and Private Key**

```bash
# Generate private key
openssl genrsa -out server.key 2048

# Generate certificate signing request
openssl req -new -key server.key -out server.csr

# Generate self-signed certificate (valid for 365 days)
openssl x509 -req -days 365 -in server.csr -signkey server.key -out server.crt

# Keep server.key safe - you'll need it for the integration
# Upload server.crt to Salesforce
```

**2. Create Connected App in Salesforce**

1. Log into Salesforce
2. Go to **Setup** → **Apps** → **App Manager**
3. Click **New Connected App**
4. Fill in basic information:
   - **Connected App Name**: `OPERA Integration`
   - **Contact Email**: Your email
5. Enable OAuth Settings:
   - ☑ **Enable OAuth Settings**
   - **Callback URL**: `https://login.salesforce.com/services/oauth2/callback`
   - **Use digital signatures**: ☑ **Upload** the `server.crt` file
   - **Selected OAuth Scopes**:
     - `Full access (full)`
     - `Perform requests at any time (refresh_token, offline_access)`
     - `Manage user data via APIs (api)`
6. Click **Save**
7. Click **Continue**
8. Click **Manage Consumer Details** to view:
   - **Consumer Key** (this is your Client ID)
   - **Consumer Secret** (this is your Client Secret)

**3. Enable JWT Bearer Flow**

1. In the Connected App, click **Manage**
2. Click **Edit Policies**
3. Under **OAuth Policies**:
   - **Permitted Users**: `Admin approved users are pre-authorized`
   - **IP Relaxation**: `Relax IP restrictions`
4. Click **Save**
5. Go to **Manage Profiles** or **Manage Permission Sets**
6. Assign the integration user's profile/permission set

**4. Create Integration User** (Optional but recommended)

1. **Setup** → **Users** → **New User**
2. Create user: `integration@yourcompany.com`
3. Assign appropriate profile with API access
4. This username will be used in the JWT flow

**5. Gather Your Credentials**

```
Instance URL: https://yourinstance.my.salesforce.com
Client ID: [Consumer Key from Connected App]
Client Secret: [Consumer Secret from Connected App]
Username: integration@yourcompany.com
Private Key: [Content of server.key file]
```

### Option 2: Refresh Token Flow

**Best for:** When you already have a refresh token from an OAuth flow

**Credentials needed:**
```json
{
  "instanceUrl": "https://yourinstance.my.salesforce.com",
  "clientId": "3MVG9..._your_consumer_key",
  "clientSecret": "1234567890ABCDEF",
  "refreshToken": "5Aep861..._your_refresh_token"
}
```

#### How to Get a Refresh Token:

**1. Create Connected App** (similar to JWT flow but without certificate)

1. **Setup** → **Apps** → **App Manager** → **New Connected App**
2. Fill in basic information
3. Enable OAuth Settings:
   - **Callback URL**: `http://localhost:3000/oauth/callback`
   - **OAuth Scopes**:
     - `Full access (full)`
     - `Perform requests at any time (refresh_token, offline_access)`
4. Save and get Consumer Key/Secret

**2. Perform OAuth Web Server Flow** (one-time)

```bash
# 1. Construct authorization URL
AUTH_URL="https://login.salesforce.com/services/oauth2/authorize?response_type=code&client_id=YOUR_CLIENT_ID&redirect_uri=http://localhost:3000/oauth/callback"

# 2. Open in browser - user logs in and authorizes
echo "Open this URL in your browser:"
echo "$AUTH_URL"

# 3. After authorization, you'll be redirected to:
# http://localhost:3000/oauth/callback?code=AUTHORIZATION_CODE

# 4. Exchange code for tokens
curl -X POST https://login.salesforce.com/services/oauth2/token \
  -d "grant_type=authorization_code" \
  -d "client_id=YOUR_CLIENT_ID" \
  -d "client_secret=YOUR_CLIENT_SECRET" \
  -d "redirect_uri=http://localhost:3000/oauth/callback" \
  -d "code=AUTHORIZATION_CODE"

# Response will include:
# {
#   "access_token": "...",
#   "refresh_token": "5Aep861...",  ← SAVE THIS
#   "instance_url": "https://...",
#   ...
# }
```

**3. Save the Refresh Token**

The refresh token is long-lived and can be used to get new access tokens without user interaction.

---

## OPERA Cloud OAuth 2.0 Credentials

### What You Need

**All required:**

```json
{
  "apiBaseUrl": "https://api.oracle.com/opera/v1",
  "clientId": "your-opera-client-id",
  "clientSecret": "your-opera-client-secret",
  "tokenUrl": "https://oauth.oracle.com/oauth2/v1/token",
  "scope": "opera.reservations opera.guests",
  "webhookSignatureKey": "your-webhook-signing-key"
}
```

### How to Get OPERA Credentials

**Note:** OPERA Cloud OAuth setup varies by Oracle account and contract. Contact your Oracle account manager for specifics.

#### General Steps:

**1. Register Application in Oracle Cloud**

1. Log into Oracle Cloud Console
2. Go to **Identity** → **Applications**
3. Click **Add Application**
4. Select **Confidential Application**
5. Configure:
   - **Name**: `OPERA Salesforce Integration`
   - **Allowed Grant Types**: ☑ `Client Credentials`
   - **Redirect URL**: Not needed for client credentials flow
6. Save and note:
   - **Client ID**
   - **Client Secret**

**2. Get API Endpoints**

From your OPERA Cloud documentation or Oracle account manager:
- **API Base URL**: Usually `https://api.oracle.com/opera/v1` or your region-specific endpoint
- **Token URL**: Usually `https://oauth.oracle.com/oauth2/v1/token` or similar

**3. Configure Scopes**

Request the specific scopes you need:
- `opera.reservations` - Access reservation data
- `opera.guests` - Access guest profiles
- `opera.webhook` - Configure webhooks

**4. Get Webhook Signing Key**

When configuring webhooks in OPERA Cloud:
1. Go to **Integrations** → **Webhooks**
2. Create new webhook subscription
3. OPERA will provide a **Signing Key** for webhook verification
4. Save this key - you'll use it to verify webhook authenticity

#### OPERA OAuth Flow

The integration uses **Client Credentials flow**:

```
1. Lambda requests token from OPERA OAuth endpoint
   POST https://oauth.oracle.com/oauth2/v1/token
   grant_type=client_credentials
   client_id=...
   client_secret=...
   scope=...

2. OPERA returns access token
   {
     "access_token": "eyJ...",
     "token_type": "Bearer",
     "expires_in": 3600
   }

3. Lambda uses token for API calls
   GET https://api.oracle.com/opera/v1/reservations/123
   Authorization: Bearer eyJ...
```

---

## Summary: Credentials Checklist

### ✅ Salesforce (JWT Bearer Flow - Recommended)

- [ ] Instance URL: `https://yourinstance.my.salesforce.com`
- [ ] Client ID (Consumer Key): `3MVG9...`
- [ ] Client Secret: `1234567890ABCDEF`
- [ ] Username: `integration@yourcompany.com`
- [ ] Private Key: `-----BEGIN PRIVATE KEY-----...`

### ✅ Salesforce (Refresh Token Flow - Alternative)

- [ ] Instance URL: `https://yourinstance.my.salesforce.com`
- [ ] Client ID (Consumer Key): `3MVG9...`
- [ ] Client Secret: `1234567890ABCDEF`
- [ ] Refresh Token: `5Aep861...`

### ✅ OPERA Cloud

- [ ] API Base URL: `https://api.oracle.com/opera/v1`
- [ ] Client ID: From Oracle Cloud console
- [ ] Client Secret: From Oracle Cloud console
- [ ] Token URL: `https://oauth.oracle.com/oauth2/v1/token`
- [ ] Scope (optional): `opera.reservations opera.guests`
- [ ] Webhook Signature Key: From OPERA webhook configuration

---

## Setup with the Script

Once you have all credentials, run the setup script:

```bash
chmod +x scripts/setup-oauth-secrets.sh
./scripts/setup-oauth-secrets.sh us-east-1
```

The script will:
1. Prompt for all credentials
2. Store them securely in AWS Secrets Manager (KMS encrypted)
3. Create proper JSON structure
4. Validate the configuration

---

## Testing Credentials

### Test Salesforce OAuth

```bash
# Using the jsforce CLI or Node.js
node -e "
const jsforce = require('jsforce');
const conn = new jsforce.Connection({
  instanceUrl: 'https://yourinstance.my.salesforce.com',
  oauth2: {
    clientId: 'YOUR_CLIENT_ID',
    clientSecret: 'YOUR_CLIENT_SECRET'
  },
  refreshToken: 'YOUR_REFRESH_TOKEN'
});

conn.identity((err, res) => {
  if (err) console.error('Error:', err);
  else console.log('Success! User ID:', res.user_id);
});
"
```

### Test OPERA OAuth

```bash
# Test token endpoint
curl -X POST https://oauth.oracle.com/oauth2/v1/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials" \
  -d "client_id=YOUR_CLIENT_ID" \
  -d "client_secret=YOUR_CLIENT_SECRET" \
  -d "scope=YOUR_SCOPES"

# Should return:
# {
#   "access_token": "eyJ...",
#   "token_type": "Bearer",
#   "expires_in": 3600
# }
```

---

## Security Best Practices

### ✅ Do:
- Use JWT Bearer flow for Salesforce server-to-server
- Store credentials in AWS Secrets Manager (KMS encrypted)
- Use dedicated integration users (not personal accounts)
- Rotate client secrets regularly
- Limit OAuth scopes to minimum required
- Use webhook signature verification

### ❌ Don't:
- Store credentials in code or environment variables
- Share credentials across multiple integrations
- Use personal user accounts for integration
- Grant more permissions than needed
- Skip webhook signature verification in production

---

## Troubleshooting

### Salesforce: "invalid_client_id"
- Verify Consumer Key is correct
- Check Connected App is deployed and approved

### Salesforce: "invalid_grant" (JWT flow)
- Ensure certificate matches private key
- Check username is correct and active
- Verify user is pre-authorized in Connected App policies

### OPERA: "invalid_client"
- Verify Client ID and Secret are correct
- Check application is approved in Oracle Cloud
- Ensure token URL is correct for your region

### OPERA: "insufficient_scope"
- Request additional scopes from Oracle account manager
- Update scope parameter in secret

---

## Additional Resources

### Salesforce
- [OAuth 2.0 JWT Bearer Flow](https://help.salesforce.com/s/articleView?id=sf.remoteaccess_oauth_jwt_flow.htm)
- [Connected Apps](https://help.salesforce.com/s/articleView?id=sf.connected_app_create.htm)
- [jsforce OAuth Documentation](https://jsforce.github.io/document/#oauth2)

### OPERA Cloud
- Contact your Oracle account manager for API documentation
- Oracle Cloud Identity documentation
- OPERA Cloud Integration Hub

### OAuth 2.0
- [RFC 6749 - OAuth 2.0 Framework](https://tools.ietf.org/html/rfc6749)
- [RFC 7523 - JWT Bearer Token](https://tools.ietf.org/html/rfc7523)
