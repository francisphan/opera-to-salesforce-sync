# OPERA On-Premises Integration Options

## Critical Question: Can OPERA Push Events?

**Short Answer:** It depends on the OPERA version and modules installed.

## OPERA On-Premises Integration Capabilities

### Option 1: OHIP (Oracle Hospitality Integration Platform) ✅ Can Push

**If your organization has OHIP:**
- OHIP can push events to external HTTPS endpoints (like API Gateway)
- Similar to OPERA Cloud Business Events
- Real-time webhook delivery
- JSON or XML payloads
- **This is what you want** - webhook architecture works as designed

**How to check:**
- Ask OPERA admin: "Do we have OHIP (Oracle Hospitality Integration Platform)?"
- Or: "Can OPERA send real-time notifications to external HTTP endpoints?"

**If YES:** Current webhook architecture works with minimal changes ✅

---

### Option 2: OXI (OPERA Exchange Interface) ⚠️ Cannot Push Directly

**Standard OPERA on-premises interface:**
- XML-based integration protocol
- Typically requires middleware (listening server)
- OPERA acts as XML message server
- **Cannot** natively push to external HTTPS endpoints
- Requires an integration server on-premises or in cloud

**Architecture would need:**
```
OPERA (OXI) → Integration Server → API Gateway → Lambda → SQS → Lambda → Salesforce
                (Middleware)
```

**Middleware options:**
- Custom app running on EC2 that:
  - Connects to OPERA OXI
  - Receives XML messages
  - Forwards to API Gateway
- Third-party integration platform (Mulesoft, Dell Boomi, etc.)

**If this is your situation:** Need to add middleware component ⚠️

---

### Option 3: Database Polling ⚠️ We Poll OPERA

**If OPERA cannot push events at all:**
- We periodically query OPERA's database for changes
- Common for older OPERA installations
- Requires database access (usually Oracle database)
- Near real-time (poll every 30-60 seconds)

**Architecture changes needed:**
```
EventBridge (Schedule) → Lambda (Poll) → OPERA DB → SQS → Lambda (Processor) → Salesforce
```

**Requirements:**
- Read-only database credentials
- Network access to database (VPN or Direct Connect)
- Knowledge of OPERA database schema
- Change tracking strategy (timestamps, sequence numbers)

**If this is your situation:** Significant architecture change needed ⚠️

---

### Option 4: Web Services API (OPERA WS_*) ⚠️ We Poll OPERA

**OPERA SOAP-based web services:**
- Traditional SOAP APIs (getReservation, getProfile, etc.)
- We poll for changes via API calls
- Requires OPERA Web Services enabled
- Usually on-premises endpoint

**Architecture changes needed:**
```
EventBridge (Schedule) → Lambda (Poll) → OPERA API → SQS → Lambda (Processor) → Salesforce
```

**Challenges:**
- May not have "list recent changes" endpoint
- May need to track what's already synced
- Higher API call volume

**If this is your situation:** Polling architecture needed ⚠️

---

### Option 5: File-Based Integration 📁 OPERA Exports Files

**OPERA exports data files:**
- Scheduled CSV or XML exports
- Placed on SFTP server or file share
- Batch processing (not real-time)

**Architecture changes needed:**
```
OPERA → SFTP/S3 → S3 Event → Lambda (Parse) → SQS → Lambda (Processor) → Salesforce
```

**If this is your situation:** Batch architecture needed ⚠️

---

## Questions to Ask OPERA Administrator

### Critical Questions (Ask These First)

1. **"Do we have OHIP (Oracle Hospitality Integration Platform)?"**
   - If YES → Webhook architecture works ✅
   - If NO → Continue to next questions

2. **"What OPERA version are we running?"**
   - Example: "OPERA Property Management System v5.6.1"
   - Newer versions (5.6+) may have more options

3. **"Can OPERA send real-time event notifications to an external HTTPS endpoint?"**
   - If YES → Describe the mechanism (OHIP, custom, etc.)
   - If NO → Ask about alternatives

4. **"What integration methods have been used for other OPERA integrations at this property?"**
   - Examples: Revenue management system, POS, CRM, etc.
   - This tells you what's proven to work in their environment

### Follow-Up Questions (Based on Initial Answers)

**If they have OHIP:**
- What events can OHIP publish?
- What format? (JSON or XML)
- How do we configure external endpoints?
- Is there documentation or examples?

**If they have OXI:**
- Is there an integration server already in use?
- Can we add another listener/consumer?
- What events are available?

**If database access is the option:**
- What database? (Oracle, SQL Server, etc.)
- Can you provide read-only credentials?
- Network access details (VPN required?)
- Table names for reservations and guest data

**If Web Services API:**
- Is OPERA Web Services enabled?
- What's the WSDL endpoint URL?
- What operations are available?
- Authentication method?

**If file exports:**
- What data can be exported?
- How often can exports run?
- Where are files placed? (SFTP, network share, etc.)

---

## Architectural Decision Tree

```
Start: OPERA On-Premises Integration

├─ Do they have OHIP?
│  ├─ YES → Use webhook architecture ✅ (minimal changes)
│  │         Confidence: HIGH
│  │         Timeline: 1-2 weeks
│  │
│  └─ NO → Continue...
│
├─ Can OPERA push to external endpoints at all?
│  ├─ YES (custom integration) → Use webhook with middleware
│  │         Confidence: MEDIUM
│  │         Timeline: 2-3 weeks
│  │
│  └─ NO → Continue...
│
├─ Is OXI available with internal middleware?
│  ├─ YES → Connect to existing middleware → API Gateway
│  │         Confidence: MEDIUM
│  │         Timeline: 2-4 weeks
│  │
│  └─ NO → Continue...
│
├─ Can we access OPERA database?
│  ├─ YES → Polling architecture with DB queries
│  │         Confidence: MEDIUM
│  │         Timeline: 3-4 weeks
│  │
│  └─ NO → Continue...
│
├─ Are Web Services APIs available?
│  ├─ YES → Polling architecture with API calls
│  │         Confidence: LOW-MEDIUM
│  │         Timeline: 3-5 weeks
│  │
│  └─ NO → Continue...
│
└─ Can OPERA export files?
   ├─ YES → Batch file processing architecture
   │         Confidence: MEDIUM
   │         Timeline: 2-3 weeks
   │         Note: NOT real-time
   │
   └─ NO → ⚠️ ESCALATE - May need Oracle Hospitality support
             or third-party integration platform
```

---

## Architecture Comparison

| Approach | Real-Time? | Complexity | AWS Cost | Timeline | Confidence |
|----------|-----------|------------|----------|----------|------------|
| OHIP Webhooks | ✅ Yes | Low | ~$1-2/mo | 1-2 weeks | High |
| OXI + Middleware | ✅ Yes | Medium-High | ~$50-150/mo* | 2-4 weeks | Medium |
| Database Polling | ⚠️ Near (30-60s) | Medium | ~$5-10/mo | 3-4 weeks | Medium |
| API Polling | ⚠️ Near (60s+) | Medium | ~$5-15/mo | 3-5 weeks | Low-Med |
| File Batch | ❌ No (15-60min) | Low-Medium | ~$1-5/mo | 2-3 weeks | Medium |

*Middleware cost = EC2 instance running 24/7

---

## Recommended Next Steps

### Step 1: Discovery Call with OPERA Admin (This Week)

**Prepare a 30-minute meeting to discuss:**

1. OPERA version and modules installed
2. Current integrations and how they work
3. Available integration options (OHIP, OXI, API, Database)
4. Network topology (can AWS reach OPERA? Can OPERA reach AWS?)
5. Authorization to proceed with integration approach

**Document answers in a new file:** `OPERA_DISCOVERY_NOTES.md`

### Step 2: Technical Deep Dive (Next Week)

Based on discovery findings:

**If OHIP available:**
- Get OHIP configuration documentation
- Request test endpoint access
- Get sample event payloads
- **Decision:** Proceed with webhook architecture ✅

**If OXI only:**
- Assess if middleware already exists
- Evaluate EC2 middleware vs. third-party platform
- Get OXI documentation and sample messages
- **Decision:** Design middleware component

**If database access:**
- Get database schema documentation
- Get read-only credentials for dev/test
- Identify relevant tables (RESERVATION, NAME, etc.)
- **Decision:** Design polling architecture

**If API access:**
- Get WSDL or API documentation
- Test authentication and basic calls
- Identify relevant operations
- **Decision:** Design polling architecture

**If file exports:**
- Define export schedule and format
- Setup SFTP or S3 bucket
- Get sample export files
- **Decision:** Design batch architecture

### Step 3: Architecture Design Document (Week 2-3)

Create detailed architecture based on findings:
- Component diagram
- Data flow
- Error handling
- Monitoring strategy
- Cost estimate
- Timeline

### Step 4: Implementation (Week 3+)

Proceed with development based on chosen architecture.

---

## Risk Assessment by Approach

### OHIP Webhooks (Best Case)
- ✅ Real-time, reliable
- ✅ Low cost
- ✅ Simple architecture
- ⚠️ Requires OHIP license (may not have)

### OXI + Middleware
- ✅ Real-time, reliable
- ⚠️ Additional EC2 cost (~$50/mo)
- ⚠️ Middleware is single point of failure
- ⚠️ More components to maintain
- ❌ More complex deployment

### Database Polling
- ✅ Near real-time (30-60s delay)
- ✅ Reliable if database is source of truth
- ⚠️ Requires VPN/Direct Connect
- ⚠️ Database schema changes could break integration
- ⚠️ Need robust change detection logic

### API Polling
- ⚠️ Near real-time (60s+ delay)
- ⚠️ May not have efficient "get changes" API
- ⚠️ Higher API call volume
- ❌ Slower due to polling overhead
- ❌ May hit rate limits

### File Batch
- ❌ Not real-time (15-60 min delay)
- ✅ Simple and reliable
- ✅ Good for historical data migration
- ⚠️ File format may not include all needed data
- ❌ Doesn't meet "real-time" requirement

---

## Critical Blockers to Watch For

### 🚨 Red Flags (May Need Escalation)

1. **"We can't provide any external integration access"**
   - May need Oracle Hospitality support engagement
   - May need third-party integration platform (Mulesoft, etc.)

2. **"OPERA is highly customized"**
   - Custom fields may not be accessible via standard APIs
   - May need database access

3. **"We don't know, our OPERA vendor manages it"**
   - Need to loop in vendor
   - May have SLAs or restrictions

4. **"No one has integrated with our OPERA before"**
   - Higher risk, more discovery needed
   - May need Oracle Hospitality consulting

---

## Email Template for OPERA Admin

Use this to initiate the discovery conversation:

```
Subject: OPERA Integration Options - Salesforce Sync Project

Hi [OPERA Admin Name],

I'm working on integrating our OPERA system with Salesforce to automatically sync
guest data when reservations are created, updated, checked in/out, or profiles change.

To design the right integration approach, I need to understand our OPERA environment
and integration capabilities. Could we schedule a 30-minute call this week to discuss?

Here are the key questions I'd like to cover:

1. Do we have OHIP (Oracle Hospitality Integration Platform)?
2. What version of OPERA PMS are we running?
3. Can OPERA send real-time event notifications to external systems?
4. What integration methods have been used for other OPERA integrations here?
5. Do we have OXI (OPERA Exchange Interface) enabled?
6. Is there API or database access available for integration purposes?

Based on your answers, I'll design the appropriate integration architecture.

Available times: [Suggest 2-3 time slots]

Thanks,
[Your Name]
```

---

## Conclusion

**The current webhook architecture is optimistic** - it assumes OPERA can push events to API Gateway, which requires OHIP or custom integration capabilities.

**Most likely scenario for standard OPERA on-premises:** Polling architecture (database or API) will be needed.

**Critical next step:** Discovery call with OPERA admin to determine actual capabilities before proceeding with development.

**Recommendation:** Pause current development until you confirm the integration method OPERA supports. Making architectural assumptions now could waste significant time.
