# Secrets Management Guide

This integration uses **AWS Secrets Manager** with **AWS KMS encryption** to securely store OAuth 2.0 credentials for Salesforce and webhook configuration for OPERA Cloud.

## Overview

### Why Secrets Manager?

- **Encryption at Rest**: All secrets are encrypted using AWS KMS
- **Encryption in Transit**: Retrieved over TLS
- **Access Control**: Fine-grained IAM policies control who can access secrets
- **Audit Trail**: CloudTrail logs all secret access
- **No Hardcoding**: Credentials never appear in code, environment variables, or CloudFormation templates
- **OAuth Support**: Securely stores OAuth tokens and private keys

### Architecture

```
Lambda Function → Secrets Manager (KMS encrypted) → Retrieve OAuth credentials → Authenticate with Salesforce
                       ↓
                 CloudTrail logs access
```

## Secret Structure

### Salesforce Secret (`opera-sync/salesforce`)

#### Option A: JWT Bearer Token Flow (Recommended)

```json
{
  "instanceUrl": "https://yourinstance.my.salesforce.com",
  "clientId": "3MVG9lKcPoNINVB...",
  "clientSecret": "1234567890ABCDEF...",
  "username": "integration@yourcompany.com",
  "privateKey": "-----BEGIN PRIVATE KEY-----\nMIIE...\n-----END PRIVATE KEY-----"
}
```

**Required Fields:**
- `instanceUrl` - Your Salesforce instance URL
- `clientId` - Connected App Consumer Key
- `clientSecret` - Connected App Consumer Secret
- `username` - Salesforce user (used as identifier, not for password auth)
- `privateKey` - Private key from certificate (PEM format)

**Key Points:**
- ✅ **No password stored** - Authentication uses cryptographic signature
- ✅ **Username is just an identifier** - Not used for password authentication
- ✅ **Private key never transmitted** - Only used to sign JWT locally

#### Option B: Refresh Token Flow (Alternative)

```json
{
  "instanceUrl": "https://yourinstance.my.salesforce.com",
  "clientId": "3MVG9lKcPoNINVB...",
  "clientSecret": "1234567890ABCDEF...",
  "refreshToken": "5Aep861..."
}
```

**Required Fields:**
- `instanceUrl` - Your Salesforce instance URL
- `clientId` - Connected App Consumer Key
- `clientSecret` - Connected App Consumer Secret
- `refreshToken` - Long-lived refresh token

**Key Points:**
- ✅ **No username or password needed**
- ✅ **Refresh token is long-lived**
- ✅ **Automatic token refresh** handled by jsforce

### OPERA Secret (`opera-sync/opera`)

#### Webhook-Only Configuration (Current Implementation)

```json
{
  "webhookSignatureKey": "whsec_abc123xyz..."
}
```

**Fields:**
- `webhookSignatureKey` - HMAC key for webhook signature verification (optional but recommended)

**Key Points:**
- ✅ **No OAuth needed** - We're receiving webhooks, not calling APIs
- ✅ **Signature verification** - Confirms webhooks are from OPERA
- ⚠️ **Optional but recommended** - Can work without it, but less secure

## Setup Instructions

### Option 1: Automated Setup (Recommended)

Use the simplified setup script for webhook-based integration:

```bash
chmod +x scripts/setup-minimal-secrets.sh
./scripts/setup-minimal-secrets.sh us-east-1
```

**The script will:**
1. Ask which Salesforce OAuth flow you're using (JWT or Refresh Token)
2. Prompt for OAuth credentials (no passwords!)
3. Optionally prompt for OPERA webhook signature key
4. Securely store in Secrets Manager with KMS encryption
5. Validate JSON formatting

**What you need ready:**
- Salesforce Connected App credentials (see [OAuth Setup Guide](OAUTH_CREDENTIALS.md))
- OPERA webhook signature key (optional)

### Option 2: Manual Setup with AWS CLI

#### Create Salesforce Secret (JWT Flow)

```bash
# Prepare private key (from file)
PRIVATE_KEY=$(cat server.key)

# Create secret
aws secretsmanager create-secret \
  --name opera-sync/salesforce \
  --description "Salesforce OAuth 2.0 credentials (JWT flow)" \
  --secret-string "$(jq -n \
    --arg instanceUrl "https://yourinstance.my.salesforce.com" \
    --arg clientId "3MVG9lKcPoNINVB..." \
    --arg clientSecret "1234567890ABCDEF..." \
    --arg username "integration@yourcompany.com" \
    --arg privateKey "$PRIVATE_KEY" \
    '{instanceUrl: $instanceUrl, clientId: $clientId, clientSecret: $clientSecret, username: $username, privateKey: $privateKey}')" \
  --region us-east-1
```

#### Create Salesforce Secret (Refresh Token Flow)

```bash
aws secretsmanager create-secret \
  --name opera-sync/salesforce \
  --description "Salesforce OAuth 2.0 credentials (Refresh Token)" \
  --secret-string '{
    "instanceUrl": "https://yourinstance.my.salesforce.com",
    "clientId": "3MVG9lKcPoNINVB...",
    "clientSecret": "1234567890ABCDEF...",
    "refreshToken": "5Aep861..."
  }' \
  --region us-east-1
```

#### Create OPERA Secret

```bash
aws secretsmanager create-secret \
  --name opera-sync/opera \
  --description "OPERA webhook signature key" \
  --secret-string '{
    "webhookSignatureKey": "whsec_abc123xyz..."
  }' \
  --region us-east-1
```

### Option 3: AWS Console

1. Navigate to **AWS Secrets Manager** in AWS Console
2. Click **Store a new secret**
3. Select **Other type of secret**
4. Add key-value pairs (see structure above)
5. Name the secret: `opera-sync/salesforce`
6. Enable automatic rotation (optional)
7. Review and store

## Viewing Secrets

### List all secrets

```bash
aws secretsmanager list-secrets --region us-east-1
```

### View secret metadata (without value)

```bash
aws secretsmanager describe-secret \
  --secret-id opera-sync/salesforce \
  --region us-east-1
```

### Retrieve secret value (decrypted)

```bash
aws secretsmanager get-secret-value \
  --secret-id opera-sync/salesforce \
  --region us-east-1 \
  --query SecretString \
  --output text | jq .
```

## Updating Secrets

### Option 1: Re-run setup script

```bash
./scripts/setup-minimal-secrets.sh us-east-1
```

The script automatically updates existing secrets.

### Option 2: AWS CLI

**Update Salesforce secret (JWT flow):**

```bash
PRIVATE_KEY=$(cat server.key)

aws secretsmanager update-secret \
  --secret-id opera-sync/salesforce \
  --secret-string "$(jq -n \
    --arg instanceUrl "https://yourinstance.my.salesforce.com" \
    --arg clientId "3MVG9lKcPoNINVB..." \
    --arg clientSecret "new-client-secret" \
    --arg username "integration@yourcompany.com" \
    --arg privateKey "$PRIVATE_KEY" \
    '{instanceUrl: $instanceUrl, clientId: $clientId, clientSecret: $clientSecret, username: $username, privateKey: $privateKey}')" \
  --region us-east-1
```

**Update Salesforce secret (Refresh Token flow):**

```bash
aws secretsmanager update-secret \
  --secret-id opera-sync/salesforce \
  --secret-string '{
    "instanceUrl": "https://yourinstance.my.salesforce.com",
    "clientId": "3MVG9lKcPoNINVB...",
    "clientSecret": "new-client-secret",
    "refreshToken": "new-refresh-token"
  }' \
  --region us-east-1
```

### Option 3: AWS Console

1. Navigate to Secrets Manager
2. Select the secret
3. Click **Retrieve secret value**
4. Click **Edit**
5. Update the values
6. Click **Save**

## How Lambda Functions Use Secrets

### Automatic Retrieval

Lambda functions automatically retrieve OAuth credentials at runtime using the `src/shared/secrets.ts` utility.

```typescript
import { getSalesforceSecrets } from '../shared/secrets';

// Retrieves and caches OAuth credentials
const secrets = await getSalesforceSecrets();

// Use OAuth credentials (no password!)
const client = new SalesforceClient(secrets);
await client.connect(); // Authenticates with OAuth 2.0
```

**What gets cached:**
- Salesforce: Client ID, Client Secret, Private Key (JWT) or Refresh Token
- OPERA: Webhook signature key
- **NOT cached:** Access tokens (generated fresh each time for JWT, or auto-refreshed)

### Caching Behavior

**In-Memory Cache:**
- Secrets are cached within the Lambda container
- Cache persists across invocations in the same container
- Reduces Secrets Manager API calls (cost optimization)
- Automatically refreshed on container cold start

**Cache Lifetime:**
- Tied to Lambda container lifetime (typically 5-15 minutes)
- No explicit TTL (relies on Lambda recycling)

**Force Cache Refresh:**
To force Lambda to fetch fresh credentials:
1. Update the Lambda function configuration (triggers container restart)
2. Wait for existing containers to recycle naturally

## IAM Permissions

The SAM template automatically grants Lambda functions permission to read secrets:

```yaml
Policies:
  - Statement:
      - Effect: Allow
        Action:
          - secretsmanager:GetSecretValue
        Resource:
          - arn:aws:secretsmanager:REGION:ACCOUNT:secret:opera-sync/salesforce*
          - arn:aws:secretsmanager:REGION:ACCOUNT:secret:opera-sync/opera*
```

### Least Privilege

Lambda functions can **only**:
- Read (`GetSecretValue`) specific secrets by ARN
- Cannot list, create, update, or delete secrets
- Cannot access other secrets in the account

## Secret Rotation

### Manual Rotation

#### Rotating Salesforce OAuth Credentials

**When to rotate:**
- Client Secret compromised
- Private key compromised
- Refresh token revoked
- Regular security practice (e.g., every 90 days)

**Steps:**

1. **Generate new credentials in Salesforce:**
   - For JWT: Generate new certificate if rotating private key
   - For Refresh Token: Revoke old token and obtain new one
   - Update Connected App if rotating Client Secret

2. **Update secret in Secrets Manager:**
   ```bash
   ./scripts/setup-secrets.sh us-east-1
   ```
3. **Wait for Lambda cache to expire** (5-15 minutes) or force refresh

### Automatic Rotation (Future Enhancement)

AWS Secrets Manager supports automatic rotation with a Lambda function:

1. Create rotation Lambda function
2. Configure rotation schedule (e.g., every 30 days)
3. Lambda automatically:
   - Creates new credentials in Salesforce
   - Updates secret in Secrets Manager
   - Tests new credentials
   - Rolls back on failure

**Not implemented yet** - See Future Enhancements in README.

## Cost Considerations

### Secrets Manager Pricing (us-east-1, as of 2024)

- **Secret storage**: $0.40 per secret per month
- **API calls**: $0.05 per 10,000 API calls

### This Integration

- **2 secrets**: ~$0.80/month
- **Lambda calls**: Cached after first retrieval, minimal API calls
- **Typical cost**: < $1/month for secrets

### Cost Optimization

✅ **Already implemented:**
- In-memory caching reduces API calls
- Single retrieval per Lambda container

❌ **Not needed:**
- Parameter Store is cheaper but doesn't support rotation
- Environment variables are free but insecure

## Security Best Practices

### ✅ Implemented

- [x] Secrets encrypted with KMS at rest
- [x] TLS encryption in transit
- [x] IAM policy limits access to specific secrets
- [x] No secrets in code, logs, or CloudFormation
- [x] Separate secrets for different services
- [x] CloudTrail audit logging enabled by default

### 🔄 Recommended

- [ ] Enable AWS CloudTrail to monitor secret access
- [ ] Set up CloudWatch alarms for unauthorized access attempts
- [ ] Use separate Salesforce user for integration (not admin)
- [ ] Enable Salesforce IP restrictions for the integration user
- [ ] Implement automatic secret rotation
- [ ] Use AWS KMS customer-managed keys (CMK) for additional control

### ❌ Avoid

- ❌ Storing credentials in environment variables
- ❌ Hardcoding credentials in Lambda code
- ❌ Passing credentials as CloudFormation parameters
- ❌ Logging secret values (even for debugging)
- ❌ Sharing secrets across multiple AWS accounts without cross-account roles

## Troubleshooting

### Error: "Secret not found"

**Cause**: Secret doesn't exist or wrong region

**Solution**:
```bash
# Check if secret exists
aws secretsmanager list-secrets --region us-east-1 | grep opera-sync

# Create secret if missing
./scripts/setup-minimal-secrets.sh us-east-1
```

### Error: "AccessDeniedException"

**Cause**: Lambda doesn't have permission to read secret

**Solution**:
1. Check IAM policy in `template.yaml`
2. Verify secret ARN matches the resource in policy
3. Redeploy with `sam deploy`

### Error: "Invalid JSON in secret"

**Cause**: Secret value is not valid JSON

**Solution**:
```bash
# Validate JSON format
aws secretsmanager get-secret-value \
  --secret-id opera-sync/salesforce \
  --query SecretString \
  --output text | jq .

# If invalid, re-run setup script
./scripts/setup-minimal-secrets.sh us-east-1
```

### Error: "Salesforce OAuth authentication failed"

**Cause**: OAuth credentials in secret are incorrect or expired

**Solution:**

**For JWT Flow:**
```bash
# Verify secret structure
aws secretsmanager get-secret-value \
  --secret-id opera-sync/salesforce \
  --query SecretString \
  --output text | jq .

# Check that you have:
# - instanceUrl
# - clientId
# - clientSecret
# - username
# - privateKey (must start with -----BEGIN PRIVATE KEY-----)

# Common issues:
# 1. Private key doesn't match certificate uploaded to Connected App
# 2. Username is not pre-authorized in Connected App policies
# 3. Connected App not deployed or approved
# 4. Private key format is incorrect (must be PEM format)
```

**For Refresh Token Flow:**
```bash
# Test refresh token manually
SECRET=$(aws secretsmanager get-secret-value \
  --secret-id opera-sync/salesforce \
  --query SecretString \
  --output text)

# Extract values and test
CLIENT_ID=$(echo $SECRET | jq -r .clientId)
CLIENT_SECRET=$(echo $SECRET | jq -r .clientSecret)
REFRESH_TOKEN=$(echo $SECRET | jq -r .refreshToken)
INSTANCE_URL=$(echo $SECRET | jq -r .instanceUrl)

curl -X POST "$INSTANCE_URL/services/oauth2/token" \
  -d "grant_type=refresh_token" \
  -d "client_id=$CLIENT_ID" \
  -d "client_secret=$CLIENT_SECRET" \
  -d "refresh_token=$REFRESH_TOKEN"

# If this fails, the refresh token may have been revoked
# You'll need to re-authorize and get a new refresh token
```

**If test fails:**
1. Re-run setup script: `./scripts/setup-minimal-secrets.sh us-east-1`
2. Verify Connected App settings in Salesforce
3. Check CloudWatch logs for detailed error messages

### Lambda not picking up updated secrets

**Cause**: Lambda container cache hasn't refreshed

**Solution**:
```bash
# Option 1: Wait 15 minutes for natural container recycling

# Option 2: Force refresh by updating Lambda config
aws lambda update-function-configuration \
  --function-name opera-salesforce-processor \
  --environment Variables={SALESFORCE_SECRET_NAME=opera-sync/salesforce,FORCE_REFRESH=$(date +%s)}
```

## Deleting Secrets

### Scheduled Deletion (Recommended)

Allows recovery within 7-30 days:

```bash
aws secretsmanager delete-secret \
  --secret-id opera-sync/salesforce \
  --recovery-window-in-days 7 \
  --region us-east-1
```

### Cancel Deletion

```bash
aws secretsmanager restore-secret \
  --secret-id opera-sync/salesforce \
  --region us-east-1
```

### Immediate Deletion (Cannot Recover)

```bash
aws secretsmanager delete-secret \
  --secret-id opera-sync/salesforce \
  --force-delete-without-recovery \
  --region us-east-1
```

⚠️ **Warning**: Immediate deletion is permanent. The secret name cannot be reused for 7 days.

## Monitoring Secret Access

### CloudTrail Events

Monitor secret access via CloudTrail:

```bash
aws cloudtrail lookup-events \
  --lookup-attributes AttributeKey=ResourceName,AttributeValue=opera-sync/salesforce \
  --region us-east-1
```

### CloudWatch Alarms

Create alarm for unauthorized access attempts:

```bash
aws cloudwatch put-metric-alarm \
  --alarm-name secrets-manager-access-denied \
  --alarm-description "Alert on failed Secrets Manager access" \
  --metric-name ErrorCount \
  --namespace AWS/SecretsManager \
  --statistic Sum \
  --period 300 \
  --evaluation-periods 1 \
  --threshold 5 \
  --comparison-operator GreaterThanThreshold
```

## References

- [AWS Secrets Manager Documentation](https://docs.aws.amazon.com/secretsmanager/)
- [AWS KMS Encryption](https://docs.aws.amazon.com/kms/)
- [IAM Best Practices for Secrets](https://docs.aws.amazon.com/secretsmanager/latest/userguide/auth-and-access.html)
- [Secret Rotation Guide](https://docs.aws.amazon.com/secretsmanager/latest/userguide/rotating-secrets.html)
