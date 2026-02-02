# OAuth 2.0 Credentials - Quick Reference

## What Credentials Do You Need?

### Salesforce OAuth 2.0 (Choose ONE flow)

#### Option A: JWT Bearer Token Flow ⭐ RECOMMENDED

Perfect for server-to-server integrations like this Lambda function.

**You need 5 things:**

1. **Instance URL**
   - Example: `https://yourcompany.my.salesforce.com`
   - Find it: Look at your Salesforce URL when logged in

2. **Client ID** (Consumer Key)
   - Example: `3MVG9lKcPoNINVB...`
   - Get it: Create Connected App in Salesforce Setup

3. **Client Secret** (Consumer Secret)
   - Example: `1234567890ABCDEF...`
   - Get it: Same Connected App

4. **Username**
   - Example: `integration@yourcompany.com`
   - Use: Dedicated integration user (recommended) or your user

5. **Private Key**
   - Example: `-----BEGIN PRIVATE KEY-----\nMIIE...`
   - Get it: Generate with OpenSSL, upload certificate to Connected App

**How to get these:** See [Salesforce JWT Setup Guide](docs/OAUTH_CREDENTIALS.md#option-1-jwt-bearer-token-flow-recommended)

#### Option B: Refresh Token Flow

If you already have a refresh token from a previous OAuth authorization.

**You need 4 things:**

1. **Instance URL**: `https://yourcompany.my.salesforce.com`
2. **Client ID**: `3MVG9lKcPoNINVB...`
3. **Client Secret**: `1234567890ABCDEF...`
4. **Refresh Token**: `5Aep861...` (long alphanumeric string)

**How to get these:** See [Salesforce Refresh Token Setup](docs/OAUTH_CREDENTIALS.md#option-2-refresh-token-flow)

---

### OPERA Cloud OAuth 2.0

Uses **Client Credentials** flow (standard for machine-to-machine).

**You need 5-6 things:**

1. **API Base URL**
   - Example: `https://api.oracle.com/opera/v1`
   - Get it: From Oracle account manager or OPERA Cloud docs

2. **OAuth Client ID**
   - Example: `opera_client_abc123`
   - Get it: Register application in Oracle Cloud Identity

3. **OAuth Client Secret**
   - Example: `s3cr3t_key_xyz789`
   - Get it: Same as Client ID

4. **Token URL**
   - Example: `https://oauth.oracle.com/oauth2/v1/token`
   - Get it: From Oracle account manager or docs

5. **Scopes** (optional)
   - Example: `opera.reservations opera.guests`
   - Get it: Based on what data you need to access

6. **Webhook Signature Key** (optional, but recommended)
   - Example: `whsec_abc123xyz789...`
   - Get it: When setting up webhook in OPERA Cloud admin

**How to get these:** See [OPERA OAuth Setup Guide](docs/OAUTH_CREDENTIALS.md#opera-cloud-oauth-20-credentials)

---

## Quick Setup Checklist

### ✅ Salesforce Setup (JWT Flow)

- [ ] **Step 1**: Generate certificate and private key
  ```bash
  openssl genrsa -out server.key 2048
  openssl req -new -key server.key -out server.csr
  openssl x509 -req -days 365 -in server.csr -signkey server.key -out server.crt
  ```

- [ ] **Step 2**: Create Connected App
  - Setup → Apps → App Manager → New Connected App
  - Enable OAuth, upload certificate (server.crt)
  - Enable "Use digital signatures"
  - Add scopes: `full`, `api`, `refresh_token`

- [ ] **Step 3**: Configure policies
  - Edit policies → "Admin approved users are pre-authorized"
  - Assign to integration user profile/permission set

- [ ] **Step 4**: Gather credentials
  - Instance URL: ✍️ `_______________________`
  - Client ID: ✍️ `_______________________`
  - Client Secret: ✍️ `_______________________`
  - Username: ✍️ `_______________________`
  - Private Key: Keep `server.key` file safe

### ✅ OPERA Setup

- [ ] **Step 1**: Contact Oracle account manager for:
  - API Base URL
  - OAuth registration process
  - Required scopes

- [ ] **Step 2**: Register application in Oracle Cloud
  - Identity → Applications → Add Application
  - Grant type: "Client Credentials"

- [ ] **Step 3**: Configure webhook
  - OPERA admin → Integrations → Webhooks
  - Get webhook signature key

- [ ] **Step 4**: Gather credentials
  - API Base URL: ✍️ `_______________________`
  - Client ID: ✍️ `_______________________`
  - Client Secret: ✍️ `_______________________`
  - Token URL: ✍️ `_______________________`
  - Scopes: ✍️ `_______________________`
  - Webhook Key: ✍️ `_______________________`

---

## Store Credentials Securely

Once you have all credentials, run:

```bash
./scripts/setup-oauth-secrets.sh us-east-1
```

**The script will:**
1. Ask which Salesforce flow you're using (JWT or Refresh Token)
2. Prompt for each credential
3. Securely store in AWS Secrets Manager with KMS encryption
4. Create proper JSON structure

**No need to manually format JSON** - the script handles it!

---

## What Gets Stored

### Salesforce Secret: `opera-sync/salesforce`

**JWT Flow format:**
```json
{
  "instanceUrl": "https://yourcompany.my.salesforce.com",
  "clientId": "3MVG9lKcPoNINVB...",
  "clientSecret": "1234567890ABCDEF...",
  "username": "integration@yourcompany.com",
  "privateKey": "-----BEGIN PRIVATE KEY-----\nMIIE..."
}
```

**Refresh Token format:**
```json
{
  "instanceUrl": "https://yourcompany.my.salesforce.com",
  "clientId": "3MVG9lKcPoNINVB...",
  "clientSecret": "1234567890ABCDEF...",
  "refreshToken": "5Aep861..."
}
```

### OPERA Secret: `opera-sync/opera`

```json
{
  "apiBaseUrl": "https://api.oracle.com/opera/v1",
  "clientId": "opera_client_abc123",
  "clientSecret": "s3cr3t_key_xyz789",
  "tokenUrl": "https://oauth.oracle.com/oauth2/v1/token",
  "scope": "opera.reservations opera.guests",
  "webhookSignatureKey": "whsec_abc123xyz789..."
}
```

---

## Testing Your Credentials

### Test Salesforce

```bash
# After storing secrets, test with AWS CLI
aws secretsmanager get-secret-value \
  --secret-id opera-sync/salesforce \
  --region us-east-1 \
  --query SecretString \
  --output text | jq .
```

### Test OPERA

```bash
# Get token to verify credentials work
SECRET=$(aws secretsmanager get-secret-value \
  --secret-id opera-sync/opera \
  --query SecretString \
  --output text)

CLIENT_ID=$(echo $SECRET | jq -r .clientId)
CLIENT_SECRET=$(echo $SECRET | jq -r .clientSecret)
TOKEN_URL=$(echo $SECRET | jq -r .tokenUrl)

curl -X POST "$TOKEN_URL" \
  -d "grant_type=client_credentials" \
  -d "client_id=$CLIENT_ID" \
  -d "client_secret=$CLIENT_SECRET"

# Should return: {"access_token": "...", "token_type": "Bearer", ...}
```

---

## Common Questions

### Q: Why OAuth instead of username/password?

**A:** OAuth 2.0 is:
- ✅ More secure (no password storage)
- ✅ Industry standard
- ✅ Revocable without password changes
- ✅ Better audit trail
- ✅ Token-based with automatic expiration

### Q: Which Salesforce flow should I use?

**A:** **JWT Bearer Token** - It's designed for server-to-server integrations and doesn't require user interaction.

### Q: Do I need to contact Oracle for OPERA setup?

**A:** Yes, you'll need to work with your Oracle account manager to:
- Get API access enabled
- Obtain OAuth client credentials
- Get correct API endpoints for your region

### Q: How do I rotate credentials?

**A:**
1. Generate new credentials in Salesforce/OPERA
2. Update secret: `./scripts/setup-oauth-secrets.sh us-east-1`
3. Lambda automatically uses new credentials on next invocation

### Q: Can I use the same credentials for multiple environments?

**A:** No. Best practice:
- **Sandbox**: Separate Salesforce sandbox + OPERA test environment
- **Production**: Production credentials in production secrets

---

## Need Help?

**Detailed guides:**
- 📖 [Complete OAuth Setup Guide](docs/OAUTH_CREDENTIALS.md)
- 📖 [Secrets Management Guide](docs/SECRETS_MANAGEMENT.md)

**Salesforce help:**
- [OAuth 2.0 JWT Bearer Flow](https://help.salesforce.com/s/articleView?id=sf.remoteaccess_oauth_jwt_flow.htm)
- [Connected Apps](https://help.salesforce.com/s/articleView?id=sf.connected_app_create.htm)

**OPERA Cloud help:**
- Contact your Oracle account manager
- Oracle Cloud Identity documentation

**Issues?**
- Check CloudWatch logs: `/aws/lambda/opera-salesforce-processor`
- See [Troubleshooting Guide](docs/OAUTH_CREDENTIALS.md#troubleshooting)
