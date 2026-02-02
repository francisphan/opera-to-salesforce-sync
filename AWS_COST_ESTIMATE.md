# AWS Cost Estimate - OPERA to Salesforce Sync

## Overview

Cost estimate for webhook-based integration processing OPERA Cloud Business Events.

**Region:** us-east-1 (pricing as of 2024)

---

## Traffic Assumptions

### Mid-Sized Property (100-200 rooms)

**Daily events:** ~150
- New reservations: 40-50
- Modifications: 30-40
- Cancellations: 10-15
- Check-ins: 40-50
- Check-outs: 30-40

**Monthly:** 4,500 events

### Large Property / Hotel Group (500+ rooms or multiple properties)

**Daily events:** ~750
- Scaled up from mid-sized property
- Multiple properties or high-volume single property

**Monthly:** 22,500 events

### Enterprise (Multiple hotel chains)

**Daily events:** ~5,000
- Large hotel management company
- Multiple brands/properties

**Monthly:** 150,000 events

---

## Cost Breakdown by Service

### 1. AWS Lambda

**Configuration:**
- **ReceiverFunction:** 256 MB, ~200ms avg execution
- **ProcessorFunction:** 256 MB, ~2s avg execution

**Requests:**
- 1 receiver invocation per webhook
- 1 processor invocation per SQS message
- Total: 2 Lambda invocations per event

**Pricing:**
- First 1,000,000 requests/month: **FREE**
- Additional requests: $0.20 per 1M requests
- Duration: $0.0000166667 per GB-second

#### Mid-Sized Property (4,500 events/month)

```
Requests:
- Receiver: 4,500 invocations
- Processor: 4,500 invocations
- Total: 9,000 invocations/month

Request cost: $0.00 (within free tier)

Duration cost:
- Receiver: 4,500 × 0.2s × 0.25 GB = 225 GB-seconds
  = 225 × $0.0000166667 = $0.00375

- Processor: 4,500 × 2s × 0.25 GB = 2,250 GB-seconds
  = 2,250 × $0.0000166667 = $0.0375

Total Lambda: $0.04/month
```

#### Large Property (22,500 events/month)

```
Requests: 45,000 invocations/month
Request cost: $0.00 (within free tier)

Duration cost:
- Receiver: 22,500 × 0.2s × 0.25 GB = 1,125 GB-seconds = $0.019
- Processor: 22,500 × 2s × 0.25 GB = 11,250 GB-seconds = $0.19

Total Lambda: $0.21/month
```

#### Enterprise (150,000 events/month)

```
Requests: 300,000 invocations/month
Request cost: $0.00 (within free tier)

Duration cost:
- Receiver: 150,000 × 0.2s × 0.25 GB = 7,500 GB-seconds = $0.13
- Processor: 150,000 × 2s × 0.25 GB = 75,000 GB-seconds = $1.25

Total Lambda: $1.38/month
```

---

### 2. API Gateway (HTTP API)

**Pricing:**
- First 1M requests/month: $1.00 per million

#### Mid-Sized Property

```
Requests: 4,500/month
Cost: 4,500 / 1,000,000 × $1.00 = $0.0045

Total API Gateway: $0.00/month (rounds to $0.00)
```

#### Large Property

```
Requests: 22,500/month
Cost: 22,500 / 1,000,000 × $1.00 = $0.023

Total API Gateway: $0.02/month
```

#### Enterprise

```
Requests: 150,000/month
Cost: 150,000 / 1,000,000 × $1.00 = $0.15

Total API Gateway: $0.15/month
```

---

### 3. SQS (Simple Queue Service)

**Requests per event:**
- 1 SendMessage (from Receiver)
- 1 ReceiveMessage (by Processor)
- 1 DeleteMessage (after processing)
- Total: 3 SQS requests per event

**Pricing:**
- First 1M requests/month: **FREE**
- After: $0.40 per 1M requests

#### Mid-Sized Property

```
SQS Requests: 4,500 events × 3 = 13,500 requests/month
Cost: $0.00 (within free tier)

Total SQS: $0.00/month
```

#### Large Property

```
SQS Requests: 22,500 × 3 = 67,500 requests/month
Cost: $0.00 (within free tier)

Total SQS: $0.00/month
```

#### Enterprise

```
SQS Requests: 150,000 × 3 = 450,000 requests/month
Cost: $0.00 (within free tier)

Total SQS: $0.00/month
```

---

### 4. AWS Secrets Manager

**Secrets:**
- `opera-sync/salesforce` (Salesforce OAuth)
- `opera-sync/opera` (OPERA webhook key)

**Pricing:**
- $0.40 per secret per month
- $0.05 per 10,000 API calls

**API Calls:**
- Retrieved on Lambda cold start
- Cached in Lambda container (5-15 min lifetime)
- Estimate: ~100-500 retrievals/month (depending on traffic pattern)

#### All Traffic Levels

```
Secret storage: 2 secrets × $0.40 = $0.80/month
API calls: 500 / 10,000 × $0.05 = $0.0025

Total Secrets Manager: $0.80/month
```

---

### 5. CloudWatch

**Components:**
- Logs (from both Lambda functions)
- Alarms (3 alarms: DLQ, Receiver Errors, Processor Errors)

**Pricing:**
- Log ingestion: First 5 GB/month **FREE**, then $0.50/GB
- Log storage: $0.03/GB/month
- Alarms: First 10 alarms **FREE**

**Log volume estimate:**
- Each event generates ~2-4 KB of logs (structured JSON)
- Receiver: ~1 KB per event
- Processor: ~2 KB per event
- Total: ~3 KB per event

#### Mid-Sized Property

```
Log ingestion: 4,500 events × 3 KB = 13.5 MB/month
Log storage: 13.5 MB (negligible)
Alarms: 3 alarms (within free tier)

Total CloudWatch: $0.00/month
```

#### Large Property

```
Log ingestion: 22,500 × 3 KB = 67.5 MB/month
Log storage: 67.5 MB (negligible)
Alarms: 3 alarms (within free tier)

Total CloudWatch: $0.00/month
```

#### Enterprise

```
Log ingestion: 150,000 × 3 KB = 450 MB/month = 0.45 GB
Log storage: 0.45 GB × $0.03 = $0.01
Alarms: 3 alarms (within free tier)

Total CloudWatch: $0.01/month
```

---

## Total Monthly Cost Summary

### Mid-Sized Property (4,500 events/month)

| Service | Cost |
|---------|------|
| Lambda | $0.04 |
| API Gateway | $0.00 |
| SQS | $0.00 |
| Secrets Manager | $0.80 |
| CloudWatch | $0.00 |
| **TOTAL** | **$0.84/month** |

**Per event:** $0.000187 (~$0.0002 per event)

---

### Large Property (22,500 events/month)

| Service | Cost |
|---------|------|
| Lambda | $0.21 |
| API Gateway | $0.02 |
| SQS | $0.00 |
| Secrets Manager | $0.80 |
| CloudWatch | $0.00 |
| **TOTAL** | **$1.03/month** |

**Per event:** $0.000046 (~$0.00005 per event)

---

### Enterprise (150,000 events/month)

| Service | Cost |
|---------|------|
| Lambda | $1.38 |
| API Gateway | $0.15 |
| SQS | $0.00 |
| Secrets Manager | $0.80 |
| CloudWatch | $0.01 |
| **TOTAL** | **$2.34/month** |

**Per event:** $0.000016 (~$0.00002 per event)

---

## Cost Comparison by Volume

```
             Monthly    Annual     Per Event
Mid-Size     $0.84      $10.08     $0.0002
Large        $1.03      $12.36     $0.00005
Enterprise   $2.34      $28.08     $0.00002
```

---

## Key Insights

### 1. Secrets Manager is the Main Cost Driver

At low-to-medium volumes, **Secrets Manager ($0.80/month)** is 95%+ of the total cost.

This is a **fixed cost** regardless of traffic volume.

### 2. Excellent Scaling Economics

As volume increases, **per-event cost drops dramatically**:
- Mid-size: $0.0002/event
- Large: $0.00005/event (75% cheaper)
- Enterprise: $0.00002/event (90% cheaper)

### 3. AWS Free Tier is Generous

Most services stay within free tier limits:
- ✅ Lambda: 1M requests/month free
- ✅ SQS: 1M requests/month free
- ✅ CloudWatch: 5 GB ingestion + 10 alarms free

### 4. Extremely Cost-Effective

Even at enterprise scale: **$2.34/month** for a production-grade integration with:
- High availability
- Automatic retries
- Dead letter queue
- Comprehensive monitoring
- Secure credential management

---

## Cost Optimization Tips

### Already Implemented ✅

1. **Lambda container reuse** - Secrets cached in memory
2. **Batch processing** - SQS batch size of 10
3. **Right-sized memory** - 256 MB is optimal for this workload
4. **HTTP API** - Cheaper than REST API ($1.00 vs $3.50 per million)

### Optional Optimizations

#### 1. Use Parameter Store Instead of Secrets Manager

**Current:** Secrets Manager at $0.80/month
**Alternative:** SSM Parameter Store (Standard) at $0.00/month

**Trade-offs:**
- ❌ No automatic rotation
- ❌ No built-in versioning
- ✅ Free for standard parameters
- ✅ Still encrypted with KMS

**Savings:** $0.80/month

**Recommendation:** Only if budget is extremely tight. Secrets Manager is worth it for automatic rotation capability and better audit trail.

#### 2. Reduce Lambda Memory (if performance allows)

**Current:** 256 MB
**Alternative:** 128 MB

**Savings:** ~50% on duration costs
**Impact:** ~$0.10-0.70/month depending on volume

**Recommendation:** Test performance first. Current 256 MB is already quite lean.

#### 3. Adjust Log Retention

**Current:** CloudWatch Logs (indefinite retention)
**Alternative:** Set retention to 7-30 days

**Savings:** Negligible at current volumes (<$0.01/month)

**Recommendation:** Keep current setup for debugging/audit trail.

---

## Additional Cost Scenarios

### With High Error Rates (10% failures)

Failures retry 3 times before going to DLQ:

**Additional Lambda invocations:**
- 10% × 3 retries = 30% additional processor invocations
- Mid-size: +1,350 invocations = +$0.01/month
- Large: +6,750 invocations = +$0.06/month
- Enterprise: +45,000 invocations = +$0.40/month

**Recommendation:** Fix errors quickly. Retry costs are minimal but add up.

### With Development/Staging Environments

**Cost multiplier:** 2-3x

If you have dev + staging + production:
- Mid-size: $0.84 × 3 = $2.52/month
- Large: $1.03 × 3 = $3.09/month
- Enterprise: $2.34 × 3 = $7.02/month

**Recommendation:** Use separate AWS accounts with AWS Organizations for consolidated billing and credits.

---

## Comparison to Alternatives

### vs. Traditional EC2 Integration Server

**EC2 Option:**
- t3.small instance (2 vCPU, 2 GB RAM): $15/month
- Plus EBS storage: $8/month
- Plus data transfer: $2-5/month
- **Total:** ~$25-30/month

**Serverless (this integration):** $0.84-2.34/month

**Savings:** 90-97% cheaper

### vs. Third-Party Integration Platform (e.g., Zapier, Workato)

**Third-party SaaS:**
- Typical pricing: $100-500/month
- Per-task pricing: $0.01-0.03 per event
- At 4,500 events: $45-135/month

**Serverless (this integration):** $0.84/month

**Savings:** 98-99% cheaper

---

## Annual Cost Projections

### Including Growth

Assuming 20% year-over-year growth:

**Mid-Sized Property:**
- Year 1: $10.08
- Year 2: $12.10
- Year 3: $14.52

**Large Property:**
- Year 1: $12.36
- Year 2: $14.83
- Year 3: $17.80

**Enterprise:**
- Year 1: $28.08
- Year 2: $33.70
- Year 3: $40.44

**Even with growth, costs remain negligible.**

---

## ROI Considerations

### Development Time Saved

**Building this integration:**
- Custom development: 80-120 hours
- Developer cost: $50-150/hour
- Total: $4,000-18,000

**Using this solution:** Already built ✅

### Operational Savings

**Manual data entry alternative:**
- 5 minutes per reservation
- At 150 reservations/day: 750 min/day = 12.5 hours/day
- At $20/hour: $250/day = $7,500/month

**Automation savings:** $7,500/month - $0.84/month = **$7,499/month saved**

**Payback period:** Immediate

---

## Cost Alerts & Budgets

### Recommended AWS Budget Setup

```bash
aws budgets create-budget \
  --account-id YOUR_ACCOUNT_ID \
  --budget '{
    "BudgetName": "OPERA-Salesforce-Integration",
    "BudgetLimit": {
      "Amount": "5",
      "Unit": "USD"
    },
    "TimeUnit": "MONTHLY",
    "BudgetType": "COST"
  }'
```

**Alert at:**
- 50% of budget ($2.50)
- 80% of budget ($4.00)
- 100% of budget ($5.00)

This catches any unexpected cost increases while allowing normal operation.

---

## Summary

### The Bottom Line

**For most hotels: ~$1/month** for a production-grade, serverless integration.

**Key factors:**
- ✅ Extremely cost-effective
- ✅ Scales automatically
- ✅ No server maintenance
- ✅ Pay only for what you use
- ✅ Most costs within AWS free tier

**Secrets Manager ($0.80/month) is the primary cost**, but it provides:
- KMS encryption
- Automatic rotation capability
- Audit trail via CloudTrail
- Versioning
- Cross-region replication

**Cost per event drops as volume increases**, making this even more cost-effective at scale.

---

## Questions?

**"Can I reduce costs further?"**
- Yes, use SSM Parameter Store instead of Secrets Manager (saves $0.80/month)
- Trade-off: Loss of automatic rotation and some security features

**"What if traffic spikes 10x?"**
- Mid-size (45,000 events): ~$1.50/month
- Large (225,000 events): ~$3.50/month
- Still incredibly cheap due to serverless architecture

**"What about data transfer costs?"**
- Negligible (<$0.01/month) - small JSON payloads
- Salesforce API calls go over internet (included)

**"Hidden costs?"**
- None - All costs accounted for
- SAM deployment uses S3 (negligible, ~$0.01/month)

---

**This integration costs less than a cup of coffee per month.** ☕
