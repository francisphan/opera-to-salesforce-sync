# OPERA PMS to Salesforce Sync

AWS Lambda-based integration that listens to OPERA PMS Business Events via webhooks and syncs data to Salesforce using an SQS queue for resilient processing.

## Architecture

```
OPERA PMS → Lambda Function URL → Lambda (Receiver) → SQS Queue → Lambda (Processor) → Salesforce
                                                           ↓
                                                   Dead Letter Queue
```

## Features

- **Webhook Receiver**: Accepts OPERA PMS webhook events via Lambda Function URL
- **Resilient Processing**: Uses SQS queue with automatic retries and Dead Letter Queue
- **Salesforce Integration**: Creates Account records in Salesforce
- **Secure Secrets Management**: Uses AWS Secrets Manager with KMS encryption for credentials
- **Incomplete Data Handling**: Accepts records with missing email/phone and marks them for follow-up
- **CloudWatch Monitoring**: Structured logging and alarms for errors and DLQ messages
- **Serverless Architecture**: Built with AWS SAM for easy deployment and scaling

## Technology Stack

- **Language**: TypeScript (Node.js 20.x)
- **Infrastructure**: AWS SAM (Serverless Application Model)
- **AWS Services**: Lambda, SQS, CloudWatch, Secrets Manager (with KMS encryption)
- **External APIs**: OPERA PMS webhooks, Salesforce REST API

## Project Structure

```
opera-to-salesforce-sync/
├── src/
│   ├── receiver/
│   │   ├── handler.ts           # Webhook receiver Lambda
│   │   └── types.ts              # OPERA event types
│   ├── processor/
│   │   ├── handler.ts           # SQS processor Lambda
│   │   ├── salesforce.ts        # Salesforce client
│   │   └── transformer.ts       # OPERA → Salesforce mapping
│   └── shared/
│       ├── types.ts             # Shared TypeScript types
│       ├── logger.ts            # Structured logging utility
│       └── secrets.ts           # AWS Secrets Manager client
├── scripts/
│   └── setup-secrets.sh         # Helper script to store secrets
├── docs/
│   └── QUERYING_INCOMPLETE_RECORDS.md  # Salesforce queries guide
├── template.yaml                # SAM infrastructure template
├── package.json                 # Node.js dependencies
├── tsconfig.json                # TypeScript configuration
└── README.md                    # This file
```

## Prerequisites

- [Node.js 20.x](https://nodejs.org/)
- [AWS CLI](https://aws.amazon.com/cli/) configured with credentials
- [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html)
- Salesforce account with API access
- OPERA PMS account with webhook configuration access

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Credentials

**📖 READ THIS FIRST:** [ACTUAL_CREDENTIALS_NEEDED.md](ACTUAL_CREDENTIALS_NEEDED.md) - Complete credential guide

The integration uses:
- **Salesforce OAuth 2.0** - For pushing data to Salesforce (REQUIRED)
- **OPERA Webhook Signature** - For verifying webhooks (OPTIONAL but recommended)

**You do NOT need OPERA OAuth** - This is a webhook-based integration (OPERA calls you).

#### Quick Setup

**Step 1:** Set up Salesforce OAuth (choose one):
- **JWT Bearer Flow** (Recommended) - [Setup Guide](docs/OAUTH_CREDENTIALS.md#option-1-jwt-bearer-token-flow-recommended)
  - Create Connected App in Salesforce
  - Generate certificate and private key
  - Upload certificate to Connected App
- **Refresh Token Flow** - [Setup Guide](docs/OAUTH_CREDENTIALS.md#option-2-refresh-token-flow)
  - Obtain refresh token through OAuth web flow

**Step 2:** Run the setup script:

```bash
chmod +x scripts/setup-secrets.sh
./scripts/setup-secrets.sh us-east-1
```

**The script will prompt you for:**

**Salesforce OAuth** (choose one flow):
- **JWT Bearer Flow** (Recommended for server-to-server):
  - Instance URL
  - Client ID (Consumer Key)
  - Client Secret
  - Username (identifier only, not for password auth)
  - Private Key (from certificate)
- **Refresh Token Flow** (Alternative):
  - Instance URL
  - Client ID
  - Client Secret
  - Refresh Token

**OPERA Webhook** (optional but recommended):
- Webhook Signature Key (for verifying webhooks are from OPERA)

This creates two KMS-encrypted secrets in Secrets Manager:
- `opera-sync/salesforce` - Salesforce OAuth 2.0 credentials (REQUIRED)
- `opera-sync/opera` - OPERA webhook signature key (OPTIONAL)

> **Security**: OAuth 2.0 tokens are more secure than passwords. Secrets Manager encrypts credentials with KMS. Lambda functions retrieve and cache tokens at runtime.

### 3. Build the Project

```bash
npm run build
```

This compiles TypeScript and bundles Lambda functions.

### 4. Deploy to AWS

```bash
sam build
sam deploy --guided
```

During the guided deployment, provide:
- **Stack Name**: `opera-salesforce-sync`
- **AWS Region**: Same region where you created secrets (e.g., `us-east-1`)
- **SalesforceSecretName**: `opera-sync/salesforce` (default)
- **OperaSecretName**: `opera-sync/opera` (default, optional)
- **AlertEmails**: Email addresses for alarm notifications (comma-separated without spaces, up to 5, optional)
  - Example: `admin@example.com,ops@example.com`
  - Leave empty to skip email notifications
- Confirm changeset: `y`
- Allow SAM CLI IAM role creation: `y`

The Lambda functions are automatically granted permission to read these secrets.

After deployment, note the **WebhookUrl** in the outputs.

#### Optional: Subscribe Additional Emails to Alerts

If you want to add more email addresses after deployment:

```bash
./scripts/subscribe-alerts.sh us-east-1 newadmin@example.com
```

Each email will receive a confirmation email from AWS SNS that must be confirmed.

### 5. Configure OPERA PMS Webhooks

1. Log into your OPERA PMS admin portal (Cloud or on-premises)
2. Navigate to webhook configuration
3. Add new webhook endpoint:
   - **URL**: The WebhookUrl from SAM deployment output
   - **Method**: POST
   - **Events**: Select reservation events you want to sync
4. Save and test the webhook

## Configuration

### Salesforce Field Mapping

The integration maps OPERA events to Salesforce Account fields:

| OPERA Field | Salesforce Field | Notes |
|------------|------------------|-------|
| `guestName` / `firstName` + `lastName` | `Name` | Required, fallback to reservation ID |
| `phone` | `Phone` | Optional |
| `email` | `Email__c` | Custom field, optional |
| `reservationId` | `Opera_Reservation_Id__c` | Custom field for future upsert |
| `address.street` | `BillingStreet` | Optional |
| `address.city` | `BillingCity` | Optional |
| `address.state` | `BillingState` | Optional |
| `address.postalCode` | `BillingPostalCode` | Optional |
| `address.country` | `BillingCountry` | Optional |

### Incomplete Data Handling

If an event is missing `email` or `phone`, the integration will:
1. Still create the Account record
2. Set `Description` to: `Synced from OPERA PMS - Missing: Email, Phone`
3. Log a warning in CloudWatch

See [docs/QUERYING_INCOMPLETE_RECORDS.md](docs/QUERYING_INCOMPLETE_RECORDS.md) for queries to find and follow up on incomplete records.

### Switching from Create to Upsert

The integration currently uses `create()` which allows duplicate records. To prevent duplicates:

1. **In Salesforce**:
   - Create custom field `Opera_Reservation_Id__c` on Account object
   - Mark it as **External ID** and **Unique**

2. **In Code** (src/processor/salesforce.ts):
   - Change `createAccount()` to `upsertAccount()`
   - The code is already structured to support this

## Testing

### Test Webhook Receiver

```bash
curl -X POST https://your-function-url.lambda-url.us-east-1.on.aws/ \
  -H "Content-Type: application/json" \
  -d '{
    "eventType": "reservation.created",
    "reservationId": "TEST12345",
    "guestName": "John Doe",
    "email": "john.doe@example.com",
    "phone": "+1234567890"
  }'
```

Expected response:
```json
{
  "message": "Event received and queued successfully",
  "reservationId": "TEST12345"
}
```

### Verify in CloudWatch

1. Go to AWS CloudWatch Logs
2. Check log groups:
   - `/aws/lambda/opera-webhook-receiver`
   - `/aws/lambda/opera-salesforce-processor`
3. Look for structured JSON logs

### Verify in Salesforce

1. Navigate to Accounts tab
2. Search for "John Doe" or use SOQL:

```sql
SELECT Id, Name, Phone, Email__c, Opera_Reservation_Id__c
FROM Account
WHERE Opera_Reservation_Id__c = 'TEST12345'
```

### Test Error Handling

Send invalid data to trigger error paths:

```bash
# Missing required fields
curl -X POST https://your-function-url.lambda-url.us-east-1.on.aws/ \
  -H "Content-Type: application/json" \
  -d '{"invalid": "data"}'
```

Check Dead Letter Queue:
```bash
aws sqs receive-message --queue-url https://sqs.us-east-1.amazonaws.com/.../opera-events-dlq
```

## Monitoring

### CloudWatch Alarms

The deployment creates alarms for:

1. **DLQ Messages**: Triggers when messages appear in Dead Letter Queue
2. **Processor Errors**: Triggers when processor Lambda has >5 errors in 5 minutes
3. **Receiver Errors**: Triggers when the receiver answers >5 webhooks with a 5xx error in 5 minutes

**Email Notifications**: If you provided `AlertEmails` during deployment, you'll receive email notifications when these alarms trigger. Each email address must confirm the subscription via the confirmation email from AWS SNS.

To add more email addresses after deployment:
```bash
./scripts/subscribe-alerts.sh us-east-1 newemail@example.com
```

### Metrics to Monitor

- **Webhook receive rate**: Invocations of ReceiverFunction
- **SQS queue depth**: ApproximateNumberOfMessagesVisible
- **Processing latency**: Duration of ProcessorFunction
- **Error rates**: Errors metric for both Lambda functions
- **DLQ message count**: Monitor for failed messages

### Viewing Logs

```bash
# Receiver logs
sam logs -n ReceiverFunction --stack-name opera-salesforce-sync --tail

# Processor logs
sam logs -n ProcessorFunction --stack-name opera-salesforce-sync --tail
```

## Troubleshooting

### Webhook not receiving events

1. Check Lambda Function URL is correct in OPERA
2. Verify Lambda function logs in CloudWatch
3. Test webhook with curl command above

### Events not reaching Salesforce

1. Check SQS queue has messages: CloudWatch → SQS → opera-events-queue
2. Check processor Lambda logs for errors
3. Verify Salesforce credentials in Secrets Manager
4. Check Dead Letter Queue for failed messages

### Salesforce authentication errors

If you see "Salesforce authentication failed" in logs:

1. **Verify secrets are stored correctly:**
   ```bash
   aws secretsmanager get-secret-value \
     --secret-id opera-sync/salesforce \
     --region us-east-1 \
     --query SecretString \
     --output text | jq .
   ```

2. **Test credentials manually:**
   ```bash
   # Retrieve secret and test with jsforce
   SECRET=$(aws secretsmanager get-secret-value --secret-id opera-sync/salesforce --query SecretString --output text)

   node -e "
   const secret = $SECRET;
   const jsforce = require('jsforce');
   const conn = new jsforce.Connection({ loginUrl: secret.loginUrl });
   conn.login(secret.username, secret.password + secret.securityToken, (err, userInfo) => {
     if (err) console.error('Error:', err);
     else console.log('Success! User ID:', userInfo.id);
   });
   "
   ```

3. **Check Lambda IAM permissions:**
   - Verify the ProcessorFunction has `secretsmanager:GetSecretValue` permission
   - Check CloudWatch logs for "AccessDeniedException"

4. **Update credentials if needed:**
   ```bash
   ./scripts/setup-secrets.sh us-east-1
   ```

### Secrets Manager errors

**Error: "Secret not found"**
- Ensure you ran `setup-secrets.sh` before deploying
- Verify the secret name matches the parameter in SAM template
- Check the region matches between secret and deployment

**Error: "AccessDeniedException"**
- Lambda needs `secretsmanager:GetSecretValue` permission
- Check the IAM policy in template.yaml includes correct secret ARN

### Messages in Dead Letter Queue

1. View messages in DLQ:
   ```bash
   aws sqs receive-message --queue-url YOUR_DLQ_URL
   ```

2. Identify the error from processor logs

3. Fix the underlying issue (mapping, validation, secrets, etc.)

4. Manually replay messages or let them expire

## Managing Secrets

### View current secrets

```bash
# List all secrets
aws secretsmanager list-secrets --region us-east-1

# View Salesforce secret (without decryption)
aws secretsmanager describe-secret --secret-id opera-sync/salesforce --region us-east-1

# View secret value (decrypted)
aws secretsmanager get-secret-value --secret-id opera-sync/salesforce --region us-east-1
```

### Update secrets

```bash
# Use the setup script
./scripts/setup-secrets.sh us-east-1

# Or update manually
aws secretsmanager update-secret \
  --secret-id opera-sync/salesforce \
  --secret-string '{"loginUrl":"https://login.salesforce.com","username":"new-user@example.com","password":"newpass","securityToken":"newtoken"}' \
  --region us-east-1
```

Lambda functions will automatically use the updated credentials on their next invocation (or after cache expiry).

### Rotate secrets

1. Update the secret in Secrets Manager (see above)
2. Lambda functions cache secrets for the container lifetime
3. To force refresh, update the Lambda function environment variable:
   ```bash
   aws lambda update-function-configuration \
     --function-name opera-salesforce-processor \
     --environment Variables={SALESFORCE_SECRET_NAME=opera-sync/salesforce,FORCE_REFRESH=$(date +%s)}
   ```

### Delete secrets

```bash
# Schedule deletion (recoverable for 7-30 days)
aws secretsmanager delete-secret \
  --secret-id opera-sync/salesforce \
  --recovery-window-in-days 7 \
  --region us-east-1

# Cancel deletion
aws secretsmanager restore-secret \
  --secret-id opera-sync/salesforce \
  --region us-east-1
```

## Cleanup

To remove all AWS resources:

```bash
sam delete --stack-name opera-salesforce-sync
```

## Future Enhancements

- [ ] Add webhook signature verification for security (secrets ready in `opera-sync/opera`)
- [ ] Support multiple Salesforce objects (Contact, custom objects)
- [ ] Configurable field mapping (DynamoDB or JSON config)
- [ ] Bidirectional sync (Salesforce → OPERA)
- [ ] Webhook replay mechanism from DLQ
- [ ] Circuit breaker for Salesforce failures
- [ ] CI/CD pipeline with automated tests
- [ ] CloudWatch dashboard with metrics
- [ ] Support for multiple event types with different handlers
- [ ] Automatic secret rotation with AWS Secrets Manager rotation Lambda

## Documentation

- [Querying Incomplete Records](docs/QUERYING_INCOMPLETE_RECORDS.md) - SOQL queries and follow-up workflows
- [AWS SAM Documentation](https://docs.aws.amazon.com/serverless-application-model/)
- [jsforce Documentation](https://jsforce.github.io/)

## License

MIT
