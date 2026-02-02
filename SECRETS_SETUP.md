# AWS Secrets Manager Integration - Summary

## What Changed

The integration now uses **AWS Secrets Manager with KMS encryption** to securely manage credentials instead of environment variables or CloudFormation parameters.

## New Files

### 1. `src/shared/secrets.ts`
Utility for retrieving secrets from AWS Secrets Manager with automatic caching.

**Key Functions:**
- `getSalesforceSecrets()` - Retrieves Salesforce credentials
- `getOperaSecrets()` - Retrieves OPERA configuration (optional)
- In-memory caching for performance

### 2. `scripts/setup-secrets.sh`
Interactive script to create/update secrets in AWS Secrets Manager.

**Usage:**
```bash
chmod +x scripts/setup-secrets.sh
./scripts/setup-secrets.sh us-east-1
```

**Features:**
- Secure password input (hidden)
- Creates secrets with proper JSON structure
- Handles both create and update operations
- Supports optional OPERA webhook key

### 3. `docs/SECRETS_MANAGEMENT.md`
Comprehensive guide covering:
- Secret structure and setup
- Viewing and updating secrets
- IAM permissions
- Rotation strategies
- Troubleshooting
- Security best practices

## Modified Files

### 1. `package.json`
**Added dependency:**
```json
"@aws-sdk/client-secrets-manager": "^3.700.0"
```

### 2. `src/processor/salesforce.ts`
**Changed:**
- `createSalesforceClient()` now async
- Retrieves credentials from Secrets Manager instead of environment variables
- Added import: `import { getSalesforceSecrets } from '../shared/secrets'`

### 3. `src/processor/handler.ts`
**Changed:**
- Updated to handle async `createSalesforceClient()`
- Type annotation changed to `Awaited<ReturnType<typeof createSalesforceClient>>`

### 4. `template.yaml`
**Parameters section:**
- Removed: `SalesforceLoginUrl`, `SalesforceUsername`, `SalesforcePassword`, `SalesforceSecurityToken`
- Added: `SalesforceSecretName` (default: `opera-sync/salesforce`)
- Added: `OperaSecretName` (default: `opera-sync/opera`)

**ProcessorFunction:**
- Environment variables now reference secret names, not credentials
- Added IAM policy for `secretsmanager:GetSecretValue`
- Grants access to both Salesforce and OPERA secrets

### 5. `README.md`
**Updated sections:**
- Technology Stack: Added "Secrets Manager (with KMS encryption)"
- Features: Added "Secure Secrets Management"
- Project Structure: Added `secrets.ts` and `setup-secrets.sh`
- Setup: Complete rewrite of step 2 for Secrets Manager
- Troubleshooting: Added Secrets Manager troubleshooting
- Added "Managing Secrets" section
- Updated Future Enhancements (removed Secrets Manager as it's now implemented)

### 6. `.env.example`
**Updated:**
- Added warning that this is for local testing only
- Commented out Salesforce credentials
- Added note about Secrets Manager for production

## Deployment Changes

### Before (Insecure)
```bash
sam deploy --guided
# Prompted for sensitive credentials in terminal
# Credentials stored in CloudFormation parameters (masked but visible in console)
```

### After (Secure)
```bash
# Step 1: Store secrets securely
./scripts/setup-secrets.sh us-east-1

# Step 2: Deploy (no sensitive data in parameters)
sam deploy --guided
# Only prompts for secret names, not actual credentials
```

## Security Benefits

| Aspect | Before | After |
|--------|--------|-------|
| **Encryption at Rest** | ❌ None | ✅ KMS encrypted |
| **Encryption in Transit** | ❌ None | ✅ TLS |
| **Visible in Console** | ❌ CloudFormation parameters | ✅ Hidden (requires IAM) |
| **Audit Trail** | ❌ None | ✅ CloudTrail logs |
| **Rotation Support** | ❌ Manual code changes | ✅ Built-in rotation |
| **Access Control** | ❌ Anyone with CFN access | ✅ IAM policies |

## Cost Impact

- **Secrets Manager**: ~$0.80/month for 2 secrets
- **KMS**: Included (uses AWS managed key by default)
- **API calls**: Minimal due to caching

**Total additional cost: < $1/month**

## Migration Guide

If you already deployed the old version:

### 1. Store secrets
```bash
./scripts/setup-secrets.sh us-east-1
```

### 2. Update code
```bash
git pull  # Get latest changes
npm install  # Install @aws-sdk/client-secrets-manager
```

### 3. Rebuild and redeploy
```bash
npm run build
sam build
sam deploy
```

### 4. Verify
```bash
# Check Lambda can retrieve secrets
sam logs -n ProcessorFunction --stack-name opera-salesforce-sync --tail

# Should see: "Successfully retrieved and cached secret"
```

## Testing Secret Retrieval

### Test in AWS Console

1. Go to Lambda console
2. Open `opera-salesforce-processor` function
3. Create test event with sample SQS message
4. Run test
5. Check logs for "Retrieving Salesforce credentials from Secrets Manager"

### Test with AWS CLI

```bash
# Manually invoke processor with test event
aws lambda invoke \
  --function-name opera-salesforce-processor \
  --payload '{"Records":[{"body":"{\"operaEvent\":{\"eventType\":\"test\",\"reservationId\":\"TEST123\"}}"}]}' \
  response.json

# Check result
cat response.json
```

## Rollback Plan

If you need to rollback to environment variables:

### 1. Update `src/processor/salesforce.ts`
```typescript
// Revert createSalesforceClient to synchronous
export function createSalesforceClient(): SalesforceClient {
  return new SalesforceClient(
    process.env.SALESFORCE_LOGIN_URL!,
    process.env.SALESFORCE_USERNAME!,
    process.env.SALESFORCE_PASSWORD!,
    process.env.SALESFORCE_SECURITY_TOKEN!
  );
}
```

### 2. Update `template.yaml`
```yaml
# Restore old Parameters section
Parameters:
  SalesforceLoginUrl:
    Type: String
    Default: https://login.salesforce.com
  # ... etc
```

### 3. Redeploy
```bash
npm run build
sam build
sam deploy --guided
```

## Next Steps

1. ✅ Secrets Manager implemented
2. ⏭️ Optional: Implement webhook signature verification using `opera-sync/opera` secret
3. ⏭️ Optional: Set up automatic secret rotation
4. ⏭️ Optional: Use customer-managed KMS keys for additional control

## Questions?

See detailed documentation:
- [docs/SECRETS_MANAGEMENT.md](docs/SECRETS_MANAGEMENT.md) - Complete guide
- [README.md](README.md) - Updated setup instructions
