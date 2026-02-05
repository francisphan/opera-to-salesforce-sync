# OPERA to Salesforce Integration - Deployment Approaches Comparison

**Document Version:** 1.0
**Date:** February 2026
**Audience:** Operations and IT Teams

---

## Executive Summary

This document compares two approaches for synchronizing OPERA PMS data with Salesforce:

1. **File-Based Approach**: Executable running on OPERA server that processes batch exports
2. **OXI Webhook Approach**: Real-time cloud integration using AWS Lambda

Both approaches achieve the same business goal (syncing guest/reservation data to Salesforce) but differ significantly in architecture, deployment complexity, cost, and latency.

---

## Quick Comparison Table

| Factor | File-Based Approach | OXI Webhook Approach |
|--------|-------------------|---------------------|
| **Sync Latency** | 2-4 hours (batch) | Real-time (< 5 seconds) |
| **Infrastructure** | OPERA server only | AWS (Lambda, SQS, CloudWatch) |
| **Monthly Cost** | $0 | ~$8-10/month (AWS services) |
| **OPERA License Required** | Standard (no OXI) | OXI license required |
| **Setup Complexity** | Moderate | Low |
| **Ongoing Maintenance** | Low | Very Low (serverless) |
| **Scalability** | Limited by batch frequency | Automatic (serverless) |
| **Error Recovery** | Manual retry of failed files | Automatic with DLQ |
| **Network Requirements** | Internet access from server | OPERA must reach AWS |

---

## Approach 1: File-Based Executable on OPERA Server

### Overview

A standalone executable application runs directly on the OPERA server (or any Windows server with access to OPERA export files). The application monitors a designated directory for batch export files created by OPERA's scheduled export feature.

### Architecture Diagram

```
OPERA PMS Server
    ↓
Scheduled Export (Every 2-4 hours)
    ↓
Export Directory (C:\OPERA\Exports\)
    ↓
File Watcher (opera-sync.exe)
    ↓
Parse & Transform (CSV/XML → JSON)
    ↓
Salesforce API (HTTPS)
    ↓
Salesforce Account Records
```

**File Workflow:**
```
New File → EXPORT_DIR/ → Processing → Success → PROCESSED_DIR/
                                    → Failure → FAILED_DIR/ + Email Alert
```

### Components

#### 1. OPERA Server Configuration
- **OPERA Export Schedule**: Configure OPERA to export reservation/guest data to a specific directory
- **Export Format**: CSV or XML (both supported)
- **Export Frequency**: Typically every 2-4 hours (configurable in OPERA)
- **Export Location**: Local directory (e.g., `C:\OPERA\Exports\Reservations\`)

#### 2. Sync Application
- **Type**: Standalone Windows executable (`opera-sync.exe`) OR Node.js script
- **Size**: ~80 MB (includes Node.js runtime if using .exe)
- **Installation**: Copy single file + configuration to server
- **Service**: Runs as Windows Service (auto-starts with server)

#### 3. Directory Structure
```
C:\OPERA\Sync\
├── opera-sync.exe          # Main executable
├── .env                    # Configuration file
└── logs/
    ├── opera-sync.log      # Activity log
    └── opera-sync-errors.log

C:\OPERA\Exports\
├── Reservations/           # New exports appear here
├── Processed/              # Successful files moved here
└── Failed/                 # Failed files moved here
```

### Deployment Steps

#### Prerequisites
- Windows Server (2012+ or later) with network access to Salesforce
- Access to OPERA server or shared network drive with export files
- Salesforce Connected App configured with OAuth 2.0
- Administrator access to configure Windows Service

#### Step 1: Configure OPERA Exports
```powershell
# In OPERA PMS:
# 1. Navigate to System Configuration → Interfaces → File Export
# 2. Create new export definition:
#    - Name: "Salesforce Reservation Export"
#    - Format: CSV or XML
#    - Fields: ReservationID, GuestName, Email, Phone, CheckIn, CheckOut, etc.
#    - Destination: C:\OPERA\Exports\Reservations\
#    - Schedule: Every 4 hours (or as needed)
# 3. Save and enable the export
```

#### Step 2: Obtain Salesforce Credentials
```bash
# On development machine:
cd opera-file-sync/
npm install
node get-refresh-token.js

# Follow prompts to authenticate
# Copy the credentials displayed
```

**You will receive:**
- `SF_CLIENT_ID`
- `SF_CLIENT_SECRET`
- `SF_REFRESH_TOKEN`
- `SF_INSTANCE_URL`

#### Step 3: Configure the Application
```powershell
# Create configuration file
notepad C:\OPERA\Sync\.env
```

**Minimum configuration (.env):**
```ini
# Salesforce Credentials
SF_INSTANCE_URL=https://your-instance.salesforce.com
SF_CLIENT_ID=3MVG9...
SF_CLIENT_SECRET=A1B2C3...
SF_REFRESH_TOKEN=5Aep861...

# Directory Configuration
EXPORT_DIR=C:\OPERA\Exports\Reservations
PROCESSED_DIR=C:\OPERA\Exports\Processed
FAILED_DIR=C:\OPERA\Exports\Failed

# File Processing
FILE_FORMAT=auto
SYNC_MODE=upsert
SF_EXTERNAL_ID_FIELD=Opera_Reservation_Id__c
BATCH_SIZE=200

# Logging
LOG_LEVEL=warn

# Email Notifications (Optional)
EMAIL_ENABLED=true
SMTP_HOST=smtp.gmail.com
SMTP_USER=notifications@yourcompany.com
SMTP_PASSWORD=your-app-password
EMAIL_TO=it-team@yourcompany.com

# Error Handling
ERROR_THRESHOLD=3
ERROR_NOTIFICATION_THROTTLE=15
```

#### Step 4: Update Field Mappings
```javascript
// Edit parsers to match your OPERA export format
// File: src/parsers/csv-parser.js (or xml-parser.js)

function transformRecord(row) {
  return {
    // Map OPERA fields → Salesforce fields
    Opera_Reservation_Id__c: row['RESERVATION_ID'],
    Name: row['GUEST_NAME'],
    Email__c: row['EMAIL'],
    Phone: row['PHONE_NUMBER'],
    // ... additional mappings
  };
}
```

**Critical:** Field mappings must match your OPERA export format and Salesforce object schema.

#### Step 5: Build Executable (if using .exe)
```powershell
# On development machine
npm run build:exe

# Copy to server
copy dist\opera-sync.exe \\OPERA-SERVER\C$\OPERA\Sync\
```

#### Step 6: Test the Application
```powershell
# Manual test
cd C:\OPERA\Sync
.\opera-sync.exe

# Place test file
copy samples\sample-export.csv C:\OPERA\Exports\Reservations\

# Verify processing
# Check logs\opera-sync.log
# Check Salesforce for new records
```

#### Step 7: Install as Windows Service
```powershell
# Download NSSM (Non-Sucking Service Manager)
# https://nssm.cc/download

# Install service
nssm install OperaSalesforceSync "C:\OPERA\Sync\opera-sync.exe"
nssm set OperaSalesforceSync AppDirectory "C:\OPERA\Sync"
nssm set OperaSalesforceSync DisplayName "OPERA to Salesforce Sync"
nssm set OperaSalesforceSync Description "Syncs OPERA exports to Salesforce"
nssm set OperaSalesforceSync Start SERVICE_AUTO_START

# Configure service recovery
nssm set OperaSalesforceSync AppExit Default Restart
nssm set OperaSalesforceSync AppRestartDelay 5000

# Start service
nssm start OperaSalesforceSync

# Verify service status
sc query OperaSalesforceSync
```

### Ongoing Operations

#### Monitoring
**Log Files:**
```powershell
# View recent activity
Get-Content C:\OPERA\Sync\logs\opera-sync.log -Tail 50 -Wait

# View errors only
Get-Content C:\OPERA\Sync\logs\opera-sync-errors.log -Tail 20
```

**Email Alerts:** Automatic notifications for:
- Failed file processing (after 3 consecutive errors)
- Salesforce connection failures
- Service recovery

**Windows Event Viewer:**
- Service start/stop events
- Application crashes

#### Maintenance Tasks
**Daily:**
- Monitor email alerts for errors
- Review failed files directory

**Weekly:**
- Check log file sizes (rotate if needed)
- Verify service is running: `sc query OperaSalesforceSync`

**Monthly:**
- Review processed files count
- Clean old files from Processed directory
- Test Salesforce connectivity

**Quarterly:**
- Rotate Salesforce refresh token (if needed)
- Review and optimize field mappings

#### Troubleshooting

**Problem: Files not being processed**
```powershell
# Check service status
sc query OperaSalesforceSync

# If stopped, restart
nssm restart OperaSalesforceSync

# Check logs for errors
Get-Content C:\OPERA\Sync\logs\opera-sync-errors.log -Tail 50
```

**Problem: Salesforce authentication errors**
```powershell
# Re-obtain credentials
node get-refresh-token.js

# Update .env file
notepad C:\OPERA\Sync\.env

# Restart service
nssm restart OperaSalesforceSync
```

**Problem: No records created in Salesforce**
- Verify field mappings match OPERA export format
- Check Salesforce object has all required fields
- Review logs for specific error messages
- Test with sample file containing known good data

### Cost Analysis

**Infrastructure Costs:**
- OPERA Server: $0 (existing)
- Additional software: $0 (free/open source)
- AWS Services: $0 (not used)

**License Costs:**
- OPERA: $0 (uses standard export feature)
- Salesforce API: $0 (included with licenses)

**Personnel Time:**
- Initial setup: 4-6 hours
- Monthly maintenance: 1-2 hours

**Total Monthly Cost: $0**

---

## Approach 2: OXI Webhook with AWS Lambda

### Overview

OPERA's OXI (OPERA Exchange Interface) posts XML messages directly to an AWS Lambda Function URL in real-time as events occur. AWS Lambda processes the XML, queues messages to SQS, and another Lambda function syncs to Salesforce.

### Architecture Diagram

```
OPERA PMS (OXI)
    ↓
HTTP POST (XML)
    ↓
AWS Lambda Function URL
    ↓
Lambda Receiver Function
    ├── Parse OXI XML
    ├── Validate signature
    └── Queue to SQS
        ↓
    SQS Queue (opera-events-queue)
        ↓
    Lambda Processor Function
        ├── Dequeue messages
        ├── Transform data
        └── Upsert to Salesforce
            ↓
        Salesforce Account Records

    [Failed Messages → DLQ → CloudWatch Alarm → SNS → Email]
```

### Components

#### 1. OPERA OXI Configuration
- **OXI License**: Required (check with Oracle/OPERA vendor)
- **External System Setup**: Configure AWS endpoint as external system
- **Business Events**: Select events to trigger (new reservation, update, check-in, etc.)
- **Message Format**: OTA XML standard
- **Delivery Method**: HTTP POST to Lambda Function URL

#### 2. AWS Infrastructure
**Lambda Functions:**
- **ReceiverFunction**: Receives OXI webhooks, parses XML, queues to SQS
- **ProcessorFunction**: Processes SQS messages, syncs to Salesforce

**SQS Queues:**
- **Main Queue**: Buffers events between receiver and processor
- **Dead Letter Queue**: Captures failed messages after retry exhaustion

**Supporting Services:**
- **Lambda Function URL**: Public HTTPS endpoint for OXI to POST to
- **CloudWatch Logs**: Centralized logging for all Lambda invocations
- **CloudWatch Alarms**: Alert on errors and DLQ messages
- **SNS Topic**: Email notifications for alarms
- **Secrets Manager**: Secure storage for Salesforce and OXI credentials
- **KMS**: Encryption for secrets

#### 3. Infrastructure as Code
- **SAM Template** (`template.yaml`): Defines all AWS resources
- **Deployment**: Automated via AWS SAM CLI

### Deployment Steps

#### Prerequisites
- AWS Account with administrative access
- AWS CLI installed and configured
- AWS SAM CLI installed
- OPERA OXI license and configuration access
- Salesforce Connected App configured with OAuth 2.0
- Network connectivity: OPERA server → AWS (outbound HTTPS)

#### Step 1: Configure Salesforce OAuth
```bash
# Follow JWT Bearer Flow or Refresh Token Flow
# See docs/OAUTH_CREDENTIALS.md for detailed steps

# You will need:
# - Salesforce Instance URL
# - Client ID (Consumer Key)
# - Client Secret
# - Private Key (JWT) OR Refresh Token
```

#### Step 2: Store Credentials in AWS Secrets Manager
```bash
# Navigate to project directory
cd opera-to-salesforce-sync/

# Run setup script
chmod +x scripts/setup-secrets.sh
./scripts/setup-secrets.sh us-east-1

# Follow prompts to enter:
# - Salesforce credentials
# - OXI webhook signature key (optional)
```

**Creates two secrets:**
- `opera-sync/salesforce`: Salesforce OAuth credentials
- `opera-sync/opera`: OXI webhook signature key

#### Step 3: Build and Deploy AWS Infrastructure
```bash
# Install dependencies
npm install

# Build TypeScript code
npm run build

# Build SAM application
sam build

# Deploy (first time - guided)
sam deploy --guided

# Deployment prompts:
# - Stack name: opera-salesforce-sync
# - AWS Region: us-east-1 (or your preferred region)
# - SalesforceSecretName: opera-sync/salesforce
# - OperaSecretName: opera-sync/opera
# - AlertEmails: it-team@yourcompany.com,ops@yourcompany.com
# - Confirm changeset: y
# - Allow IAM role creation: y
```

**Deployment creates:**
- 2 Lambda functions
- 2 SQS queues (main + DLQ)
- Lambda Function URL (public endpoint)
- CloudWatch log groups
- CloudWatch alarms
- SNS topic for alerts
- IAM roles and policies

**Deployment outputs:**
```
CloudFormation outputs:
  WebhookUrl: https://abc123xyz.lambda-url.us-east-1.on.aws/
  ReceiverFunctionName: opera-webhook-receiver
  ProcessorFunctionName: opera-salesforce-processor
  QueueUrl: https://sqs.us-east-1.amazonaws.com/.../opera-events-queue
```

**Save the WebhookUrl** - you'll need it for OPERA configuration.

#### Step 4: Configure OPERA OXI
```
# In OPERA System Configuration:

1. Navigate to: Configuration → Interfaces → OXI

2. Create External System:
   - System Code: SALESFORCE
   - Description: Salesforce Integration
   - Interface Type: OXI
   - Communication Method: POST
   - POST URL: https://abc123xyz.lambda-url.us-east-1.on.aws/
   - Content-Type: application/xml
   - Authentication: None (or configure signature if using)

3. Configure Business Events:
   - Reservation Created → Send to SALESFORCE
   - Reservation Updated → Send to SALESFORCE
   - Check-In → Send to SALESFORCE
   - Check-Out → Send to SALESFORCE
   - Profile Updated → Send to SALESFORCE

4. Configure Message Format:
   - Format: OTA (OpenTravel Alliance) XML
   - Version: 2003B or later
   - Include all guest/reservation fields needed

5. Save and Enable
```

#### Step 5: Test the Integration
```bash
# Get the webhook URL from deployment outputs
WEBHOOK_URL=$(aws cloudformation describe-stacks \
  --stack-name opera-salesforce-sync \
  --query 'Stacks[0].Outputs[?OutputKey==`WebhookUrl`].OutputValue' \
  --output text)

# Send test XML
curl -X POST $WEBHOOK_URL \
  -H "Content-Type: application/xml" \
  -d '<?xml version="1.0" encoding="UTF-8"?>
<OTA_HotelResNotifRQ xmlns="http://www.opentravel.org/OTA/2003/05">
  <HotelReservations>
    <HotelReservation ResStatus="reserved">
      <ResGlobalInfo>
        <HotelReservationIDs>
          <HotelReservationID ResID_Value="TEST12345"/>
        </HotelReservationIDs>
      </ResGlobalInfo>
      <ResGuests>
        <ResGuest>
          <Profiles>
            <ProfileInfo>
              <Profile>
                <Customer>
                  <PersonName>
                    <GivenName>John</GivenName>
                    <Surname>Doe</Surname>
                  </PersonName>
                  <Email>john.doe@example.com</Email>
                  <Telephone PhoneNumber="1234567890"/>
                </Customer>
              </Profile>
            </ProfileInfo>
          </Profiles>
        </ResGuest>
      </ResGuests>
    </HotelReservation>
  </HotelReservations>
</OTA_HotelResNotifRQ>'

# Expected response:
# {"message":"Event received and queued successfully","reservationId":"TEST12345"}
```

**Verify in CloudWatch:**
```bash
# View receiver logs
sam logs -n ReceiverFunction --stack-name opera-salesforce-sync --tail

# View processor logs
sam logs -n ProcessorFunction --stack-name opera-salesforce-sync --tail
```

**Verify in Salesforce:**
```sql
SELECT Id, Name, Phone, Email__c, Opera_Reservation_Id__c
FROM Account
WHERE Opera_Reservation_Id__c = 'TEST12345'
```

#### Step 6: Configure Email Alerts (Optional)
```bash
# Confirm SNS subscription (check your email inbox)
# Click the confirmation link in the email from AWS

# Add additional email addresses
./scripts/subscribe-alerts.sh us-east-1 additional-admin@yourcompany.com
```

### Ongoing Operations

#### Monitoring

**CloudWatch Dashboard:**
```bash
# Access via AWS Console:
# CloudWatch → Log groups
#   - /aws/lambda/opera-webhook-receiver
#   - /aws/lambda/opera-salesforce-processor

# Or via CLI
aws logs tail /aws/lambda/opera-webhook-receiver --follow
```

**Key Metrics to Monitor:**
- Lambda invocations (should match OPERA event rate)
- Lambda errors (should be near zero)
- SQS queue depth (should drain quickly)
- DLQ message count (should be zero)

**CloudWatch Alarms:**
- **DLQ Messages Alarm**: Triggers when messages appear in Dead Letter Queue
- **Processor Errors Alarm**: Triggers when >5 errors in 5 minutes
- **Receiver Errors Alarm**: Triggers when >5 errors in 5 minutes

**Email Notifications:** Automatic via SNS when alarms trigger

#### Maintenance Tasks

**Daily:**
- Review CloudWatch alarms (should be green)
- Check for email alerts

**Weekly:**
- Review Lambda execution metrics
- Verify SQS queue is processing messages
- Check DLQ for any failed messages

**Monthly:**
- Review CloudWatch Logs Insights for patterns
- Verify Salesforce sync accuracy
- Update Lambda code if needed

**Quarterly:**
- Review AWS costs
- Update Lambda memory/timeout if needed
- Rotate Salesforce credentials

#### Troubleshooting

**Problem: OPERA webhooks not reaching Lambda**
```bash
# Check OPERA OXI configuration
# - Verify URL matches Lambda Function URL
# - Check OPERA logs for outbound POST failures
# - Verify firewall allows outbound HTTPS

# Test endpoint manually
curl -X POST https://your-lambda-url/ \
  -H "Content-Type: application/xml" \
  -d '<test>data</test>'

# Should return 200 OK (even if parsing fails)
```

**Problem: Messages in Dead Letter Queue**
```bash
# View DLQ messages
aws sqs receive-message \
  --queue-url https://sqs.us-east-1.amazonaws.com/.../opera-events-dlq \
  --max-number-of-messages 10

# Common causes:
# - Salesforce field validation errors
# - Missing required fields in XML
# - Salesforce API rate limits

# Check processor Lambda logs for specific errors
sam logs -n ProcessorFunction --stack-name opera-salesforce-sync

# Fix root cause, then manually replay from DLQ or let messages expire
```

**Problem: Salesforce authentication failures**
```bash
# Check secrets are correct
aws secretsmanager get-secret-value \
  --secret-id opera-sync/salesforce \
  --query SecretString --output text | jq .

# Update secrets if needed
./scripts/setup-secrets.sh us-east-1

# Lambda will pick up new secrets on next invocation
# Or update Lambda environment variable to force refresh
```

### Cost Analysis

**AWS Services (Monthly):**
- Lambda invocations: ~$0.50-1.00 (based on event volume)
- Lambda Function URL: $0 (included)
- SQS requests: ~$0.20-0.50
- CloudWatch Logs: ~$0.10-0.50
- Secrets Manager: ~$0.40 (2 secrets)
- CloudWatch Alarms: $0.20 (2 alarms)
- SNS: $0 (low volume)

**Estimated Total: ~$1.40-2.60/month**

**Additional Costs:**
- OPERA OXI License: Varies (check with vendor)
- Salesforce API: $0 (included with licenses)

**Personnel Time:**
- Initial setup: 2-4 hours
- Monthly maintenance: 30 minutes

**Total Monthly Cost: ~$8-10/month** (AWS + OXI license amortized)

---

## Detailed Comparison

### Latency & Performance

| Aspect | File-Based | OXI Webhook |
|--------|-----------|-------------|
| **Sync Frequency** | Every 2-4 hours (batch schedule) | Real-time (< 5 seconds) |
| **New Reservation** | 2-4 hour delay | Immediate |
| **Guest Update** | 2-4 hour delay | Immediate |
| **Throughput** | Limited by batch processing | Unlimited (auto-scaling) |
| **Peak Handling** | Single-threaded processing | Parallel Lambda execution |

**Best For:**
- **File-Based**: Scenarios where 2-4 hour latency is acceptable
- **OXI Webhook**: Real-time requirements, high-volume properties

### Infrastructure & Deployment

| Aspect | File-Based | OXI Webhook |
|--------|-----------|-------------|
| **Server Requirements** | Windows Server with .NET or Node.js | None (serverless) |
| **Installation** | Manual file copy + service setup | Automated via SAM CLI |
| **Scaling** | Manual (limited by server resources) | Automatic (AWS managed) |
| **High Availability** | Single point of failure | Multi-AZ by default |
| **Backup/Recovery** | Manual service restart | Automatic retry with DLQ |

**Best For:**
- **File-Based**: Small-to-medium properties, existing server infrastructure
- **OXI Webhook**: Any size property, cloud-first strategy

### Operational Complexity

| Aspect | File-Based | OXI Webhook |
|--------|-----------|-------------|
| **Initial Setup** | Moderate (4-6 hours) | Low (2-4 hours) |
| **Ongoing Maintenance** | Low (1-2 hours/month) | Very Low (30 min/month) |
| **Monitoring** | Log files + email alerts | CloudWatch dashboards + alarms |
| **Troubleshooting** | Windows logs + application logs | CloudWatch Logs Insights |
| **Updates** | Manual file replacement + restart | CI/CD deployable |

**Best For:**
- **File-Based**: Teams comfortable with Windows server management
- **OXI Webhook**: Teams with AWS experience or cloud-first strategy

### Cost Considerations

| Cost Type | File-Based | OXI Webhook |
|-----------|-----------|-------------|
| **Infrastructure** | $0 (use existing server) | ~$1.40-2.60/month (AWS) |
| **Licenses** | $0 (standard OPERA) | OXI license (varies) |
| **Personnel** | 1-2 hours/month | 30 min/month |
| **Total Monthly** | $0 | ~$8-10/month |

**Best For:**
- **File-Based**: Budget-conscious, no OXI license
- **OXI Webhook**: Cost acceptable for real-time sync

### Reliability & Error Handling

| Aspect | File-Based | OXI Webhook |
|--------|-----------|-------------|
| **Automatic Retry** | No (manual retry of failed files) | Yes (SQS + DLQ with retries) |
| **Error Notification** | Email alerts | CloudWatch alarms + email |
| **Failed Message Handling** | Move to Failed directory | Dead Letter Queue |
| **Recovery** | Manual file reprocessing | Automatic or manual DLQ replay |
| **Monitoring** | Log files | CloudWatch metrics + dashboards |

**Best For:**
- **File-Based**: Simple error handling, manual intervention acceptable
- **OXI Webhook**: Automatic recovery, enterprise-grade monitoring

### Network & Security

| Aspect | File-Based | OXI Webhook |
|--------|-----------|-------------|
| **Network Access** | Outbound HTTPS to Salesforce | Outbound HTTPS from OPERA to AWS |
| **Firewall Rules** | Salesforce API endpoints | Lambda Function URL |
| **Authentication** | Salesforce OAuth 2.0 | Salesforce OAuth + optional OXI signature |
| **Credentials Storage** | .env file (local) | AWS Secrets Manager (encrypted) |
| **Audit Trail** | Application logs | CloudWatch Logs (centralized) |

**Best For:**
- **File-Based**: Restrictive networks (only Salesforce access needed)
- **OXI Webhook**: Open outbound HTTPS, security best practices

### Scalability

| Aspect | File-Based | OXI Webhook |
|--------|-----------|-------------|
| **Event Volume** | Limited by processing speed | Unlimited (auto-scaling) |
| **Concurrent Processing** | Single file at a time | Parallel Lambda invocations |
| **Peak Load Handling** | Queue in directory | SQS buffers + auto-scaling |
| **Resource Limits** | Server CPU/Memory | AWS account limits (very high) |

**Best For:**
- **File-Based**: Predictable, low-to-medium volume
- **OXI Webhook**: Variable volume, high peak loads

---

## Decision Matrix

### Choose File-Based Approach If:

- ✅ **Budget is primary concern** (no additional infrastructure costs)
- ✅ **OXI license not available** (standard OPERA export is sufficient)
- ✅ **2-4 hour sync latency is acceptable** (batch processing is fine)
- ✅ **Existing Windows server available** (can host the executable)
- ✅ **Simple error handling acceptable** (manual intervention for failures)
- ✅ **Small-to-medium property** (manageable data volume)
- ✅ **Team experienced with Windows server management**
- ✅ **Restrictive network environment** (only Salesforce access allowed)

### Choose OXI Webhook Approach If:

- ✅ **Real-time sync required** (immediate updates needed)
- ✅ **OXI license available** (already licensed or budget approved)
- ✅ **High volume or variable load** (need auto-scaling)
- ✅ **Cloud-first strategy** (prefer serverless architecture)
- ✅ **Enterprise-grade monitoring required** (CloudWatch integration)
- ✅ **Automatic error recovery preferred** (DLQ + retries)
- ✅ **Team has AWS experience** (or willing to learn)
- ✅ **Future extensibility important** (easier to add features)

### Can't Decide? Consider Hybrid Approach:

**Start with File-Based, Migrate to OXI Later:**
- Begin with file-based to prove concept with zero cost
- Monitor for latency or volume issues
- Migrate to OXI when budget approved or requirements change

**Both scenarios use same Salesforce integration**, making migration straightforward.

---

## Migration Between Approaches

### From File-Based → OXI Webhook

**Steps:**
1. Ensure OXI license is active
2. Deploy AWS infrastructure (SAM template)
3. Configure OPERA OXI to post to Lambda URL
4. Run both approaches in parallel for 1 week (validation)
5. Disable file-based service
6. Monitor OXI webhook for 1 week
7. Decommission file-based executable

**Data Consistency:** Use `Opera_Reservation_Id__c` as external ID to prevent duplicates during transition.

### From OXI Webhook → File-Based

**Steps:**
1. Configure OPERA file exports
2. Deploy file-based executable
3. Run both approaches in parallel for 1 week
4. Disable OXI configuration in OPERA
5. Delete AWS stack: `sam delete --stack-name opera-salesforce-sync`
6. Monitor file-based processing for 1 week

**Note:** Losing real-time sync capability. Ensure stakeholders approve latency change.

---

## Appendix: Reference Documentation

### File-Based Approach
- **Main Repository**: `~/workspace/opera-file-sync/`
- **Setup Guide**: `opera-file-sync/SETUP_CHECKLIST.md`
- **Field Mapping**: `opera-file-sync/FIELD_MAPPING.md`
- **Windows Service**: `opera-file-sync/WINDOWS_SERVICE.md`
- **Build Guide**: `opera-file-sync/BUILD.md`

### OXI Webhook Approach
- **Main Repository**: `~/workspace/opera-to-salesforce-sync/`
- **Main README**: `opera-to-salesforce-sync/README.md`
- **OXI Support**: `opera-to-salesforce-sync/OXI_SUPPORT.md`
- **OAuth Setup**: `opera-to-salesforce-sync/docs/OAUTH_CREDENTIALS.md`
- **Operational Runbook**: `opera-to-salesforce-sync/OPERATIONAL_RUNBOOK.md`

### Common Documentation
- **Salesforce Field Setup**: Required for both approaches
- **OAuth 2.0 Configuration**: Required for both approaches
- **Network Requirements**: Verify firewall rules for chosen approach

---

## Support & Questions

**For File-Based Approach Issues:**
- Check logs: `C:\OPERA\Sync\logs\opera-sync.log`
- Review: `opera-file-sync/README.md` troubleshooting section
- Test connectivity: `npm run test`

**For OXI Webhook Approach Issues:**
- Check CloudWatch Logs via AWS Console
- Review: `opera-to-salesforce-sync/OPERATIONAL_RUNBOOK.md`
- Test endpoint: `curl -X POST <webhook-url>`

**For Both Approaches:**
- Salesforce authentication issues: Re-run OAuth flow
- Field mapping issues: Verify Salesforce object schema
- Network connectivity: Check firewall rules and DNS resolution

---

**Document maintained by:** IT Operations Team
**Last updated:** February 2026
**Next review:** May 2026
