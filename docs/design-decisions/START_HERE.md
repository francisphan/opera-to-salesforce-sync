# 🚀 OPERA → Salesforce Sync - Quick Start

## ⚡ TL;DR

**Webhook-based integration** that syncs OPERA Cloud reservations to Salesforce Accounts.

- ✅ **Secure**: OAuth 2.0, AWS Secrets Manager with KMS encryption
- ✅ **Resilient**: SQS queue with automatic retries and Dead Letter Queue
- ✅ **Simple**: No OPERA OAuth needed (webhook-only)

---

## 📋 What You Need

### Salesforce OAuth 2.0 (REQUIRED)

**Option A: JWT Bearer Token Flow** ⭐ Recommended
- Instance URL
- Client ID (Consumer Key)
- Client Secret
- Username (identifier, not for password auth!)
- Private Key (from certificate)

**Option B: Refresh Token Flow**
- Instance URL
- Client ID
- Client Secret
- Refresh Token

### OPERA Webhook Key (OPTIONAL but recommended)
- Webhook Signature Key (for verification)

**You do NOT need:**
- ❌ Salesforce username/password
- ❌ OPERA OAuth credentials
- ❌ OPERA API access

---

## 🎯 Setup Steps

### 1. Read Credential Guide

📖 **[ACTUAL_CREDENTIALS_NEEDED.md](ACTUAL_CREDENTIALS_NEEDED.md)** - Detailed credential guide

### 2. Set Up Salesforce OAuth

📖 **[docs/OAUTH_CREDENTIALS.md](docs/OAUTH_CREDENTIALS.md)** - Step-by-step Salesforce setup

**Quick steps:**
```bash
# Generate certificate (JWT flow)
openssl genrsa -out server.key 2048
openssl req -new -key server.key -out server.csr
openssl x509 -req -days 365 -in server.csr -signkey server.key -out server.crt

# Create Connected App in Salesforce
# Upload server.crt to Connected App
# Get Client ID and Client Secret
```

### 3. Store Secrets

```bash
chmod +x scripts/setup-secrets.sh
./scripts/setup-secrets.sh us-east-1
```

The script will prompt for:
- Salesforce OAuth credentials
- OPERA webhook signature key (optional)

### 4. Deploy

```bash
npm install
npm run build
sam build
sam deploy --guided
```

### 5. Configure OPERA Webhook

- Get API Gateway URL from deployment output
- Add webhook in OPERA Cloud admin
- Point to: `https://<api-id>.execute-api.us-east-1.amazonaws.com/prod/webhook`

### 6. Test

```bash
# Send test webhook
curl -X POST <your-webhook-url> \
  -H "Content-Type: application/json" \
  -d '{"eventType":"reservation.created","reservationId":"TEST123","guestName":"John Doe"}'

# Check logs
sam logs -n ProcessorFunction --tail

# Verify in Salesforce
# Search for account "John Doe"
```

---

## 📚 Documentation

### Essential Reading (in order)

1. **[ACTUAL_CREDENTIALS_NEEDED.md](ACTUAL_CREDENTIALS_NEEDED.md)** - What credentials you need
2. **[docs/OAUTH_CREDENTIALS.md](docs/OAUTH_CREDENTIALS.md)** - Salesforce OAuth setup
3. **[docs/SECRETS_MANAGEMENT.md](docs/SECRETS_MANAGEMENT.md)** - AWS Secrets Manager guide
4. **[README.md](README.md)** - Full project documentation

### Additional Resources

- **[AUDIT_REPORT.md](AUDIT_REPORT.md)** - What was refactored and why
- **[REFACTORING_COMPLETE.md](REFACTORING_COMPLETE.md)** - Refactoring details
- **[docs/QUERYING_INCOMPLETE_RECORDS.md](docs/QUERYING_INCOMPLETE_RECORDS.md)** - Salesforce queries for incomplete data

### Future Enhancements

- **[archive/future-enhancements/README.md](archive/future-enhancements/README.md)** - When you need OPERA API access

---

## 🏗️ Architecture

```
OPERA Cloud → API Gateway → Lambda (Receiver) → SQS → Lambda (Processor) → Salesforce
                                                  ↓
                                            Dead Letter Queue
```

**Data Flow:**
1. OPERA sends webhook to API Gateway
2. Receiver validates signature, queues to SQS
3. Processor transforms and syncs to Salesforce
4. Failed messages retry 3x, then move to DLQ
5. CloudWatch logs everything

---

## ❓ Common Questions

### "Do I need OPERA OAuth?"

**No!** This is a webhook-based integration. OPERA calls your API (not the other way around).

You only need OPERA OAuth if you want to:
- Call OPERA APIs to fetch additional data
- Implement bidirectional sync (Salesforce → OPERA)

See: [archive/future-enhancements/README.md](archive/future-enhancements/README.md)

### "Do I need Salesforce password?"

**No!** OAuth 2.0 means:
- No password storage
- No password transmission
- No security token needed
- Just cryptographic signatures (JWT) or refresh tokens

### "Which setup script do I run?"

**`scripts/setup-secrets.sh`** - That's the only one!

Old scripts have been removed or archived.

### "What if I need to call OPERA APIs?"

See: [archive/future-enhancements/README.md](archive/future-enhancements/README.md)

You'll need:
- OPERA OAuth credentials from Oracle
- Run archived setup script: `archive/future-enhancements/setup-oauth-secrets.sh`
- Use archived OPERA client: `archive/future-enhancements/opera-client.ts`

---

## ✅ Verification Checklist

After deployment:

- [ ] API Gateway URL received
- [ ] Webhook configured in OPERA
- [ ] Test webhook sent successfully
- [ ] CloudWatch logs show processing
- [ ] Salesforce Account created
- [ ] No errors in CloudWatch
- [ ] DLQ is empty

---

## 🆘 Troubleshooting

### Webhook not received
- Check API Gateway endpoint in OPERA
- Verify webhook is enabled
- Test with curl

### Salesforce auth failed
- Verify Connected App is deployed
- Check username is pre-authorized
- Confirm private key matches certificate

### Messages in DLQ
- Check processor Lambda logs
- Verify Salesforce field mapping
- Check for validation errors

Full troubleshooting: [README.md#troubleshooting](README.md#troubleshooting)

---

## 📞 Support

- **Documentation**: Start with [ACTUAL_CREDENTIALS_NEEDED.md](ACTUAL_CREDENTIALS_NEEDED.md)
- **Salesforce OAuth**: [docs/OAUTH_CREDENTIALS.md](docs/OAUTH_CREDENTIALS.md)
- **AWS Secrets**: [docs/SECRETS_MANAGEMENT.md](docs/SECRETS_MANAGEMENT.md)
- **Issues**: Check CloudWatch logs first

---

## 🎉 You're Ready!

The integration is:
- ✅ Secure (OAuth 2.0, KMS encryption)
- ✅ Resilient (SQS, retries, DLQ)
- ✅ Production-ready
- ✅ Well-documented
- ✅ Easy to deploy

**Next step:** Read [ACTUAL_CREDENTIALS_NEEDED.md](ACTUAL_CREDENTIALS_NEEDED.md) and get started!
