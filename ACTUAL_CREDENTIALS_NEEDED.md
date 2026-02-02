# ⭐ START HERE: What Credentials Do You Actually Need?

> **This is the main guide for setting up credentials.** For detailed Salesforce OAuth setup, see [docs/OAUTH_CREDENTIALS.md](docs/OAUTH_CREDENTIALS.md).

## Current Integration Architecture

```
OPERA Cloud (webhooks) → API Gateway → Lambda (Receiver) → SQS → Lambda (Processor) → Salesforce
```

**Direction of data flow:** OPERA → Lambda → Salesforce (one-way)

---

## Required Credentials

### ✅ Salesforce OAuth 2.0 (REQUIRED)

You're **pushing data TO Salesforce**, so OAuth is needed.

#### Recommended: JWT Bearer Token Flow

**Why:** No token storage, generates fresh token each Lambda invocation, no expiration issues.

**Credentials needed:**
```
✓ Instance URL:   https://yourinstance.my.salesforce.com
✓ Client ID:      From Connected App (Consumer Key)
✓ Client Secret:  From Connected App (Consumer Secret)
✓ Username:       Integration user email
✓ Private Key:    From certificate (PEM format)
```

**Token expiration:** ✅ **Not an issue** - New token generated per request using JWT

**How to set up:**
1. Create Salesforce Connected App
2. Generate certificate: `openssl genrsa -out server.key 2048` → `openssl req -new -key server.key -out server.csr` → `openssl x509 -req -days 365 -in server.csr -signkey server.key -out server.crt`
3. Upload `server.crt` to Connected App
4. Enable "Use digital signatures"
5. Configure "Admin approved users are pre-authorized"
6. Save `server.key` for setup script

[Detailed Salesforce setup guide](docs/OAUTH_CREDENTIALS.md#option-1-jwt-bearer-token-flow-recommended)

---

### ⚠️ OPERA Authentication (OPTIONAL - Depends on Your Use Case)

**Question:** Do you need to make API calls TO OPERA, or just receive webhooks FROM OPERA?

#### Scenario A: Webhooks Only (Most Common)

If you're **only receiving webhooks** from OPERA (current implementation):

**Credentials needed:**
```
✓ Webhook Signature Key (optional but recommended)
```

**Authentication:** NONE - OPERA calls your API Gateway endpoint

**Security:** Verify webhook signature (HMAC) to ensure requests are from OPERA

**Setup:**
1. Configure webhook in OPERA Cloud admin
2. OPERA provides webhook signing key
3. Store key in Secrets Manager: `{"webhookSignatureKey": "whsec_abc123..."}`
4. Lambda verifies signature before processing

#### Scenario B: Webhooks + API Calls (Advanced)

If you **also need to fetch data** from OPERA (e.g., look up additional guest info):

**Then you need OPERA API credentials:**
- Depends on OPERA Cloud version and your contract
- Could be: OAuth 2.0, API keys, SOAP credentials, or Oracle IDCS
- **Contact Oracle account manager** for specific authentication method

**Token expiration handling:**
- If OAuth: Client Credentials flow with automatic refresh (already implemented in `opera-client.ts`)
- If API keys: Usually long-lived, stored in Secrets Manager

---

## Simplified Setup (Recommended for Most Users)

### What You Need Right Now

**For the webhook → Salesforce sync:**

1. **Salesforce OAuth (JWT flow)** - 5 items
2. **OPERA Webhook Signature Key** - 1 item (optional)

### Setup Script

I'll create a simplified version that focuses on what you actually need:

```bash
chmod +x scripts/setup-secrets.sh
./scripts/setup-secrets.sh us-east-1
```

**Prompts for:**
- Salesforce Instance URL
- Salesforce Client ID
- Salesforce Client Secret
- Salesforce Username
- Salesforce Private Key
- OPERA Webhook Signature Key (optional)

**Does NOT require:**
- ❌ OPERA API Base URL (not needed for webhooks only)
- ❌ OPERA OAuth Client ID/Secret (not needed for webhooks only)
- ❌ OPERA Token URL (not needed for webhooks only)

---

## Token Expiration Strategies

### Salesforce JWT Flow ✅ RECOMMENDED

```
┌─────────────────────────────────────────────────┐
│ Each Lambda Invocation:                         │
│                                                  │
│ 1. Read private key from Secrets Manager        │
│    (cached in Lambda container)                 │
│                                                  │
│ 2. Generate JWT assertion                       │
│    (signed with private key)                    │
│                                                  │
│ 3. Request access token from Salesforce         │
│    POST /services/oauth2/token                  │
│    grant_type=urn:ietf:params:oauth:            │
│              grant-type:jwt-bearer              │
│                                                  │
│ 4. Receive fresh access token                   │
│    (valid for 1-2 hours, but we don't reuse)   │
│                                                  │
│ 5. Use token for API calls                      │
│                                                  │
│ 6. Token discarded after Lambda execution       │
└─────────────────────────────────────────────────┘
```

**Benefits:**
- ✅ No token storage needed
- ✅ No expiration issues
- ✅ Works with Lambda's stateless model
- ✅ Private key never leaves AWS (encrypted in Secrets Manager)

### Salesforce Refresh Token Flow (Alternative)

```
┌─────────────────────────────────────────────────┐
│ First Request:                                   │
│ 1. Use refresh token to get access token        │
│ 2. jsforce caches access token in memory        │
│                                                  │
│ Subsequent Requests (same Lambda container):    │
│ 1. Reuse cached access token                    │
│                                                  │
│ When Access Token Expires:                      │
│ 1. jsforce automatically refreshes using        │
│    refresh token                                 │
│ 2. New access token cached                      │
│                                                  │
│ When Lambda Container Restarts:                 │
│ 1. Process repeats from First Request           │
└─────────────────────────────────────────────────┘
```

**Benefits:**
- ✅ Automatic token refresh (jsforce handles it)
- ✅ Refresh token is long-lived (months/years)
- ✅ Fewer token requests (cached between invocations)

**Drawbacks:**
- ⚠️ Refresh token must be obtained through OAuth web flow first
- ⚠️ If refresh token revoked, manual intervention needed

---

## Token Caching in Lambda

Both approaches work well with Lambda because:

### Lambda Container Reuse

```
Invocation 1 (Cold Start):
├─ Container starts
├─ Load code
├─ Retrieve secrets from Secrets Manager
├─ Generate/refresh token
└─ Process event

Invocations 2-N (Warm):
├─ Reuse container
├─ Secrets cached in memory
├─ JWT: Generate new token (fast)
├─ Refresh Token: Reuse cached token
└─ Process event

Container Shutdown (after 5-15 min idle):
└─ Cache cleared, next invocation is cold start
```

### Secrets Manager Caching

My implementation caches secrets in Lambda memory:

```typescript
// src/shared/secrets.ts
const secretCache = new Map<string, any>();

export async function getSecret(secretName: string): Promise<any> {
  if (secretCache.has(secretName)) {
    return secretCache.get(secretName); // ✅ No API call
  }

  // First time: Fetch from Secrets Manager
  const secret = await fetchFromSecretsManager(secretName);
  secretCache.set(secretName, secret);
  return secret;
}
```

**Benefits:**
- ✅ Only 1 Secrets Manager API call per Lambda container lifetime
- ✅ Reduces latency (no API call after first invocation)
- ✅ Reduces cost (fewer Secrets Manager API calls)

---

## Recommended Approach

### For Webhook-Only Integration (Current Scope)

**Salesforce: JWT Bearer Token Flow**
- Pro: No token storage, no expiration issues
- Pro: Most secure (private key never transmitted)
- Con: Slight overhead to generate JWT each time (negligible)

**OPERA: Webhook Signature Verification Only**
- Pro: No authentication needed
- Pro: Simple verification with HMAC-SHA256
- Con: Must trust webhook signature key security

### If You Need OPERA API Access (Future)

**First:** Confirm with Oracle what authentication OPERA Cloud actually uses:
- OAuth 2.0 Client Credentials?
- API Keys?
- Oracle IDCS tokens?
- Something else?

**Then:** Implement appropriate authentication with automatic token refresh

---

## Token Expiration: Real-World Impact

### Salesforce JWT Flow

**Token lifetime:** 1-2 hours
**Lambda invocation:** 30-60 seconds
**Result:** ✅ No expiration issues during execution

Even if we cached the token, Lambda containers rarely live longer than 15 minutes idle, so expiration isn't a concern.

### OPERA Client Credentials (If Needed)

**Token lifetime:** 15-60 minutes (typical)
**Lambda invocation:** 30-60 seconds
**Result:** ✅ No expiration issues during execution

My `opera-client.ts` checks expiration before each API call:

```typescript
async apiCall(endpoint: string) {
  // Check if token expired or expires soon (1 min buffer)
  if (!this.accessToken || Date.now() >= this.tokenExpiry) {
    await this.authenticate(); // Get fresh token
  }
  // Make API call with valid token
}
```

---

## Summary: What You Actually Need

### Minimum (Webhook → Salesforce Only)

**Salesforce:**
- ✅ Instance URL
- ✅ Client ID
- ✅ Client Secret
- ✅ Username
- ✅ Private Key (from certificate)

**OPERA:**
- ✅ Webhook Signature Key (optional but recommended)

**Total:** 6 items

### If You Need OPERA API Access

**Add:**
- OPERA API authentication (method depends on OPERA Cloud version)
- Contact Oracle to clarify authentication requirements

---

## Next Steps

1. **Confirm your use case:**
   - [ ] Webhooks only (receive data from OPERA)
   - [ ] Webhooks + API calls (also fetch data from OPERA)

2. **Set up Salesforce OAuth:**
   - [ ] Follow [Salesforce JWT setup guide](docs/OAUTH_CREDENTIALS.md#option-1-jwt-bearer-token-flow-recommended)
   - [ ] Generate certificate and private key
   - [ ] Create Connected App

3. **Contact Oracle (if needed):**
   - [ ] Clarify OPERA Cloud authentication method
   - [ ] Get API credentials if making API calls

4. **Run simplified setup:**
   - [ ] `./scripts/setup-minimal-secrets.sh us-east-1`

Would you like me to create the simplified setup script that focuses only on Salesforce OAuth + OPERA webhook signature?
