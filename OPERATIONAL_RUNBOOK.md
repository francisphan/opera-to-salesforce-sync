# Operational Runbook

## Daily/Weekly Operations

### Monitoring Checklist (Weekly)

```bash
# Check Dead Letter Queue for failed messages
aws sqs get-queue-attributes \
  --queue-url $(aws cloudformation describe-stacks \
    --stack-name opera-salesforce-sync \
    --query 'Stacks[0].Outputs[?OutputKey==`DeadLetterQueueUrl`].OutputValue' \
    --output text) \
  --attribute-names ApproximateNumberOfMessages

# Check recent errors in processor
aws logs filter-log-events \
  --log-group-name /aws/lambda/opera-salesforce-processor \
  --start-time $(($(date +%s) - 604800))000 \
  --filter-pattern "ERROR"

# Check CloudWatch alarms
aws cloudwatch describe-alarms \
  --alarm-names opera-sync-dlq-messages opera-processor-errors opera-receiver-errors \
  --state-value ALARM
```

**Expected**: All checks should return empty/zero

## Common Failure Scenarios

### 1. Integration Stopped Working Completely

**Symptoms:**
- No new Accounts appearing in Salesforce
- Webhooks timing out or returning 500 errors

**Diagnosis:**
```bash
# Check Lambda errors
sam logs -n ProcessorFunction --stack-name opera-salesforce-sync | grep ERROR

# Check Salesforce authentication
aws secretsmanager get-secret-value \
  --secret-id opera-sync/salesforce \
  --query SecretString \
  --output text | jq .
```

**Common Causes:**

**A. Salesforce OAuth Token Expired**
```
Error: "INVALID_SESSION_ID" or "Salesforce authentication failed"
```

**Fix:**
1. Check if JWT certificate expired (usually 1-5 years)
2. Regenerate certificate following docs/OAUTH_CREDENTIALS.md
3. Update Connected App in Salesforce
4. Re-run: `./scripts/setup-secrets.sh us-east-1`
5. Test: Send webhook, verify in CloudWatch logs

**B. Salesforce Custom Field Deleted**
```
Error: "INVALID_FIELD" or "No such column 'Email__c'"
```

**Fix:**
1. Log into Salesforce Setup
2. Go to Object Manager → Account → Fields & Relationships
3. Verify custom fields exist:
   - `Email__c` (Email Address, Text 255)
   - `Opera_Reservation_Id__c` (External ID, Text 50, Unique)
4. Recreate if missing
5. Test integration

**C. AWS Lambda Runtime Deprecated**
```
Error: Lambda returns 502 or won't deploy
```

**Fix:**
1. Update package.json dependencies to latest versions
2. Update template.yaml Runtime to newer Node.js version
3. Test locally: `npm run build && sam build && sam local invoke`
4. Deploy: `sam deploy`

### 2. Messages in Dead Letter Queue

**Symptoms:**
- CloudWatch alarm: "opera-sync-dlq-messages"
- Messages failed after 3 retries

**Diagnosis:**
```bash
# View DLQ messages
aws sqs receive-message \
  --queue-url $(aws cloudformation describe-stacks \
    --stack-name opera-salesforce-sync \
    --query 'Stacks[0].Outputs[?OutputKey==`DeadLetterQueueUrl`].OutputValue' \
    --output text) \
  --max-number-of-messages 10

# Check processor logs for specific error
sam logs -n ProcessorFunction --stack-name opera-salesforce-sync | tail -100
```

**Common Causes:**

**A. Invalid Data from OPERA**
```
Error: "Missing required field: guestName"
```

**Fix:**
1. Contact OPERA admin - webhook misconfigured
2. Review OPERA webhook settings
3. Update src/processor/transformer.ts if OPERA changed data format

**B. Salesforce Validation Rule Failure**
```
Error: "FIELD_CUSTOM_VALIDATION_EXCEPTION"
```

**Fix:**
1. Check Salesforce Account validation rules
2. Adjust transformer.ts to meet validation requirements
3. Or relax Salesforce validation for sync records

**Recovery:**
```bash
# After fixing issue, manually replay DLQ messages
aws sqs receive-message --queue-url <DLQ_URL> > messages.json
# Process and delete messages manually or purge DLQ
aws sqs purge-queue --queue-url <DLQ_URL>
```

### 3. OPERA Webhook Format Changed

**Symptoms:**
- New fields missing in Salesforce
- Unexpected data in fields
- Errors about "cannot read property X of undefined"

**Diagnosis:**
```bash
# Check recent webhook payloads in logs
sam logs -n ReceiverFunction --stack-name opera-salesforce-sync | grep "Received webhook"
```

**Fix:**
1. Contact OPERA support for webhook documentation update
2. Update src/receiver/types.ts with new event structure
3. Update src/processor/transformer.ts mapping logic
4. Test with sample webhook
5. Deploy: `npm run build && sam build && sam deploy`

### 4. High AWS Costs

**Symptoms:**
- Monthly bill > $5 (expected: $1-2)

**Diagnosis:**
```bash
# Check Lambda invocations
aws cloudwatch get-metric-statistics \
  --namespace AWS/Lambda \
  --metric-name Invocations \
  --dimensions Name=FunctionName,Value=opera-salesforce-processor \
  --start-time 2024-01-01T00:00:00Z \
  --end-time 2024-01-31T23:59:59Z \
  --period 86400 \
  --statistics Sum
```

**Common Causes:**
- Retry loops (check DLQ)
- OPERA sending duplicate webhooks
- Lambda memory/timeout too high

**Fix:**
1. Check for errors causing retries
2. Optimize Lambda if needed
3. Set up AWS Budget alerts

## Maintenance Tasks

### Monthly

**Check for dependency updates:**
```bash
cd /path/to/opera-to-salesforce-sync
npm outdated

# If updates available, test carefully:
npm update
npm run build
sam build
sam local invoke ProcessorFunction --event test-events/sample.json
```

**Review CloudWatch metrics:**
- Lambda error rates
- Processing latency
- SQS queue depth

### Quarterly

**Update Node.js dependencies for security patches:**
```bash
npm audit
npm audit fix

# Test thoroughly
npm run build && sam build && sam deploy
```

**Review Salesforce API version:**
- Check if current API version is deprecated
- Salesforce announces deprecations 1-2 years in advance
- Update jsforce if needed

### Annually

**Certificate Rotation (if using JWT):**
1. Generate new certificate (see docs/OAUTH_CREDENTIALS.md)
2. Upload to Salesforce Connected App
3. Update secret: `./scripts/setup-secrets.sh us-east-1`
4. Test integration
5. Remove old certificate from Salesforce after verification

**AWS Runtime Updates:**
- Check if Node.js 20.x is still supported
- AWS announces deprecations 6-12 months in advance
- Plan migration to newer runtime if needed

## Emergency Contacts

**Salesforce Admin:**
- Name: _______________
- Email: _______________
- Phone: _______________

**OPERA Cloud Admin:**
- Name: _______________
- Email: _______________
- Support: https://docs.oracle.com/en/industries/hospitality/

**AWS Account Owner:**
- Name: _______________
- Email: _______________
- AWS Account ID: _______________

## Quick Reference

**Key AWS Resources:**
- Stack Name: `opera-salesforce-sync`
- Region: `us-east-1` (or your deployed region)
- Receiver Lambda: `opera-webhook-receiver`
- Processor Lambda: `opera-salesforce-processor`
- Main Queue: `opera-events-queue`
- Dead Letter Queue: `opera-events-dlq`
- Salesforce Secret: `opera-sync/salesforce`
- OPERA Secret: `opera-sync/opera`

**Useful Commands:**
```bash
# View all CloudFormation outputs
aws cloudformation describe-stacks \
  --stack-name opera-salesforce-sync \
  --query 'Stacks[0].Outputs'

# Tail processor logs
sam logs -n ProcessorFunction --stack-name opera-salesforce-sync --tail

# Test webhook locally
curl -X POST <WEBHOOK_URL> \
  -H "Content-Type: application/json" \
  -d '{"eventType":"reservation.created","reservationId":"TEST123","guestName":"Test User"}'

# Check secret values
aws secretsmanager get-secret-value \
  --secret-id opera-sync/salesforce \
  --query SecretString \
  --output text | jq .
```

## Escalation Path

**Level 1: Self-Service (This Runbook)**
- Check CloudWatch logs
- Review DLQ messages
- Verify secrets are valid

**Level 2: AWS Support**
- For Lambda/API Gateway/SQS issues
- For infrastructure problems

**Level 3: Salesforce Support**
- For Connected App issues
- For API deprecation questions

**Level 4: OPERA Support**
- For webhook format changes
- For webhook delivery issues

**Level 5: Developer**
- For code changes
- For data transformation issues
- For adding new features

## Testing After Changes

```bash
# 1. Build and deploy
npm run build
sam build
sam deploy

# 2. Send test webhook
curl -X POST $(aws cloudformation describe-stacks \
  --stack-name opera-salesforce-sync \
  --query 'Stacks[0].Outputs[?OutputKey==`WebhookUrl`].OutputValue' \
  --output text) \
  -H "Content-Type: application/json" \
  -d '{
    "eventType": "reservation.created",
    "reservationId": "TEST-'$(date +%s)'",
    "guestName": "Test User",
    "email": "test@example.com",
    "phone": "+1234567890"
  }'

# 3. Check logs
sam logs -n ProcessorFunction --tail

# 4. Verify in Salesforce
# Search for Account with name "Test User"
```

## Documentation Links

- [README.md](README.md) - Full project documentation
- [ACTUAL_CREDENTIALS_NEEDED.md](ACTUAL_CREDENTIALS_NEEDED.md) - Credential setup
- [docs/OAUTH_CREDENTIALS.md](docs/OAUTH_CREDENTIALS.md) - Salesforce OAuth setup
- [docs/SECRETS_MANAGEMENT.md](docs/SECRETS_MANAGEMENT.md) - AWS Secrets Manager
- [AWS_COST_ESTIMATE.md](AWS_COST_ESTIMATE.md) - Cost breakdown

## Version History

| Date | Change | Changed By |
|------|--------|------------|
| 2024-XX-XX | Initial runbook | - |
