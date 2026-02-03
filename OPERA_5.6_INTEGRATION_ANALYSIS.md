# OPERA 5.6.13.2 Integration Analysis

## Version Confirmed: OPERA 5.6.13.2 (On-Premises)

**Date:** 2026-02-03

---

## Available Integration Methods for OPERA 5.6 On-Premises

Based on research and Oracle documentation, OPERA 5.6.13.2 on-premises supports these integration methods:

### 1. ❌ OHIP (NOT Available)

**Oracle Hospitality Integration Platform (OHIP)** with modern REST APIs and webhook push is **only available for OPERA Cloud**, not on-premises installations.

**Source:** Oracle documentation states OHIP is "open only for OPERA Cloud with plans to enable OPERA 5 as well in the future."

**Impact:** The current webhook push architecture (OPERA → Lambda Function URL) will NOT work without modification.

---

### 2. ✅ OXI (OPERA Exchange Interface) - PRIMARY OPTION

**What it is:**
- XML-based messaging system
- Asynchronous message queue architecture
- Standard interface for OPERA 5.6 on-premises
- Supports "Business Events" concept (different from OPERA Cloud)

**How it works:**
```
OPERA Event Occurs
    ↓
OXI places XML message in outbound queue
    ↓
External system polls/listens to OXI queue
    ↓
Processes message and responds
```

**Key Characteristics:**
- Messages are placed in outbound queues (not pushed to external URLs)
- Two-way communication capability
- XML format (SOAP-based)
- Requires OXI license and configuration in OPERA

**Events Available via OXI:**
- ✅ New reservations
- ✅ Reservation updates
- ✅ Check-ins / Check-outs
- ✅ Guest profile changes
- ✅ Cancellations
- ✅ Room changes
- And many more...

**What this means for our architecture:**
- **Cannot** push directly to Lambda Function URL
- **Need middleware** to consume OXI messages and forward to Lambda Function URL
- Middleware must understand OXI XML format

**Architecture Required:**
```
OPERA 5.6 (OXI) → Middleware Listener → Lambda Function URL → Lambda → SQS → Lambda → Salesforce
                   (EC2 or Lambda)
```

---

### 3. ✅ OWS (OPERA Web Services) - ALTERNATIVE OPTION

**What it is:**
- SOAP-based web services API
- Collection of operations to query and update OPERA data
- Synchronous request/response

**How it works:**
- We call OPERA APIs to fetch data
- Polling-based (check for changes periodically)
- No event notifications

**Common Operations:**
- `FetchReservation`
- `FetchProfile`
- `CreateReservation`
- `UpdateReservation`

**What this means for our architecture:**
- **Polling required** - we ask "what's new?" every 30-60 seconds
- No real-time push notifications
- Higher API call volume

**Architecture Required:**
```
EventBridge (Schedule) → Lambda (Poll OWS) → Parse SOAP → SQS → Lambda → Salesforce
Every 30-60 seconds
```

---

### 4. ✅ Database Access - FALLBACK OPTION

**What it is:**
- Direct read access to OPERA's Oracle database
- Query tables for changes

**How it works:**
- We query database for new/updated records
- Use timestamps or sequence numbers to track changes
- Polling-based (every 30-60 seconds)

**Key Tables (typical OPERA schema):**
- `RESERVATION` - Reservation data
- `NAME` - Guest profiles
- `RESERVATION_NAME` - Links reservations to guests
- `RESERVATION_DAILY_ELEMENTS` - Stay details

**What this means for our architecture:**
- Requires VPN or AWS Direct Connect to database
- Requires read-only database credentials
- Need to understand OPERA database schema
- Change detection logic required

**Architecture Required:**
```
EventBridge (Schedule) → Lambda (Query DB) → Parse Results → SQS → Lambda → Salesforce
Every 30-60 seconds
```

---

## Recommended Architecture for OPERA 5.6.13.2

### Option A: OXI with Middleware (RECOMMENDED) ⭐

**Best for:** Real-time event processing, standard OPERA integration pattern

**Architecture:**
```
OPERA 5.6 OXI → Middleware Service → Lambda Function URL → Lambda (Receiver) → SQS → Lambda (Processor) → Salesforce
                (EC2 t3.micro)                                                               ↓
                                                                                     Dead Letter Queue
```

**Components:**

1. **OPERA OXI Configuration**
   - Configure Business Events for:
     - Reservation created
     - Reservation updated
     - Check-in
     - Check-out
     - Profile changed
   - Point to middleware endpoint

2. **Middleware Service (NEW)**
   - Small Node.js app running on EC2 (t3.micro = ~$7.50/month)
   - Listens for OXI messages
   - Parses XML to JSON
   - Forwards to Lambda Function URL
   - Can reuse existing Lambda Function URL endpoint

3. **Existing Components (UNCHANGED)**
   - Lambda Function URL
   - Lambda Receiver
   - SQS Queue + DLQ
   - Lambda Processor
   - Salesforce integration

**Pros:**
- ✅ Real-time event processing (< 5 second delay)
- ✅ Standard OPERA integration pattern
- ✅ Reliable (OXI is mature and proven)
- ✅ Reuses most existing architecture
- ✅ XML-to-JSON adapter is straightforward

**Cons:**
- ⚠️ Additional EC2 cost (~$7.50/month)
- ⚠️ Middleware is additional component to monitor
- ⚠️ Need to understand OXI XML format
- ⚠️ Requires OXI license/configuration access

**Cost Estimate:**
- EC2 t3.micro: ~$7.50/month
- Existing AWS services: ~$0.84-2.19/month
- **Total: ~$8.34-9.69/month**

**Timeline:** 2-3 weeks

---

### Option B: OWS Polling (SIMPLER ALTERNATIVE)

**Best for:** Simpler architecture, no middleware needed

**Architecture:**
```
EventBridge (Cron) → Lambda (Poll OWS) → Parse SOAP → SQS → Lambda (Processor) → Salesforce
Every 30-60 seconds                                            ↓
                                                        Dead Letter Queue
```

**Components:**

1. **EventBridge Schedule (NEW)**
   - Trigger Lambda every 30-60 seconds
   - Configurable interval

2. **Polling Lambda (NEW)**
   - Calls OPERA Web Services
   - Queries for reservations modified since last poll
   - Parses SOAP responses
   - Sends to SQS queue

3. **Existing Components (MODIFIED)**
   - SQS Queue (same)
   - Processor Lambda (same)
   - Salesforce integration (same)

**Pros:**
- ✅ No middleware/EC2 needed
- ✅ Simpler architecture (fewer components)
- ✅ Lower cost
- ✅ No VPN/network connectivity required

**Cons:**
- ⚠️ Not real-time (30-60 second delay minimum)
- ⚠️ SOAP parsing is more complex than REST
- ⚠️ Need to track "last sync" timestamps
- ⚠️ Higher Lambda invocation count (polling constantly)
- ⚠️ OWS may not have efficient "get recent changes" operation

**Cost Estimate:**
- EventBridge: Negligible
- Lambda invocations: ~$2-3/month
- **Total: ~$2.84-5.19/month**

**Timeline:** 2-3 weeks

---

### Option C: Database Polling (IF DATABASE ACCESS AVAILABLE)

**Best for:** When OXI/OWS aren't available or practical

**Architecture:**
```
EventBridge (Cron) → Lambda (Query DB) → Parse Results → SQS → Lambda (Processor) → Salesforce
Every 30-60 seconds      (via VPN)                               ↓
                                                          Dead Letter Queue
```

**Components:**

1. **VPN/Direct Connect (REQUIRED)**
   - AWS VPN to on-premises network
   - Or AWS Direct Connect
   - Lambda must reach Oracle database

2. **Polling Lambda (NEW)**
   - Queries OPERA Oracle database
   - Tracks last processed record (timestamp/sequence)
   - Parses query results
   - Sends to SQS queue

3. **Existing Components (MODIFIED)**
   - SQS Queue (same)
   - Processor Lambda (same)
   - Salesforce integration (same)

**Pros:**
- ✅ Direct access to source of truth
- ✅ Can query exactly what you need
- ✅ No dependency on OPERA interfaces
- ✅ Efficient change detection

**Cons:**
- ⚠️ Requires VPN/Direct Connect setup
- ⚠️ Need database credentials
- ⚠️ Need to understand OPERA database schema
- ⚠️ Schema changes could break integration
- ⚠️ Not real-time (30-60 second delay)
- ❌ VPN costs more (~$36/month + data transfer)

**Cost Estimate:**
- AWS Site-to-Site VPN: ~$36/month
- Lambda invocations: ~$2-3/month
- **Total: ~$38.84-41.19/month**

**Timeline:** 3-4 weeks

---

## Comparison Matrix

| Factor | OXI + Middleware | OWS Polling | Database Polling |
|--------|-----------------|-------------|------------------|
| **Real-Time** | ✅ Yes (<5s) | ⚠️ Near (30-60s) | ⚠️ Near (30-60s) |
| **Cost** | ~$8.34-9.69/mo | ~$2.84-5.19/mo | ~$38.84-41.19/mo |
| **Complexity** | Medium | Medium | High |
| **Timeline** | 2-3 weeks | 2-3 weeks | 3-4 weeks |
| **Reliability** | High | Medium | High |
| **Requires EC2** | ✅ Yes | ❌ No | ❌ No |
| **Requires VPN** | ❌ No | ❌ No | ✅ Yes |
| **OPERA Standard** | ✅ Yes (OXI) | ✅ Yes (OWS) | ⚠️ Workaround |
| **Event-Driven** | ✅ Yes | ❌ No (poll) | ❌ No (poll) |
| **Maintenance** | Medium | Low | Medium |

---

## My Recommendation: Option A (OXI + Middleware) ⭐

**Why:**
1. **Real-time** - Events processed within seconds, not minutes
2. **Standard pattern** - OXI is the official OPERA integration method
3. **Reliable** - OXI has been proven across thousands of hotels
4. **Reuses architecture** - Keeps existing SQS, Lambda, Salesforce components
5. **Reasonable cost** - ~$8.34-9.69/month is acceptable for real-time sync

**Trade-off:**
- Additional middleware component to maintain
- Small EC2 instance running 24/7
- But these are manageable and worth it for real-time capability

---

## Next Steps to Validate OXI Availability

### Questions for OPERA Administrator

1. **"Is OXI (OPERA Exchange Interface) enabled in our OPERA 5.6 installation?"**
   - If NO: May need to purchase/enable OXI module

2. **"Do we have any existing OXI integrations?"**
   - Examples: Channel manager, revenue management, CRM
   - If YES: Ask how those are configured

3. **"Can you provide access to OXI configuration?"**
   - Need to configure Business Events
   - Need to set external system endpoint

4. **"Can you provide sample OXI XML messages?"**
   - For new reservation
   - For reservation update
   - For check-in/check-out
   - For profile change

5. **"What's the OXI endpoint URL and authentication?"**
   - Where does middleware connect?
   - What credentials are needed?

6. **"Are there any network restrictions for outbound connections from the middleware?"**
   - Can EC2 instance reach OPERA OXI?
   - Firewall rules needed?

### If OXI is NOT Available

**Then ask about OWS (OPERA Web Services):**

1. **"Is OPERA Web Services enabled?"**
2. **"What's the WSDL endpoint URL?"**
3. **"What operations are available?"**
4. **"What's the authentication method?"**
5. **"Are there rate limits we should know about?"**

**If neither OXI nor OWS available:**

1. **"Can we get read-only database access?"**
2. **"What database? (Oracle, SQL Server)"**
3. **"Can you provide schema documentation?"**
4. **"Is there VPN access to the database?"**

---

## Updated Architecture Diagram (Recommended)

### Current Architecture (Webhook-Based)
```
❌ OPERA Cloud → Lambda Function URL → Lambda → SQS → Lambda → Salesforce
   (Won't work with OPERA 5.6 on-premises)
```

### New Architecture (OXI-Based)
```
✅ OPERA 5.6 OXI → Middleware → Lambda Function URL → Lambda → SQS → Lambda → Salesforce
                   (EC2 App)                                           ↓
                                                                Dead Letter Queue
```

**What changes:**
- Add middleware layer (new EC2 instance)
- Middleware listens for OXI messages
- Converts XML to JSON
- Forwards to existing Lambda Function URL

**What stays the same:**
- Lambda Function URL endpoint
- Lambda receiver (minor changes for JSON format)
- SQS queue architecture
- Lambda processor (no changes)
- Salesforce integration (no changes)
- CloudWatch monitoring (no changes)
- Secrets Manager (no changes)

---

## Code Changes Required

### New Components

1. **Middleware Service** (NEW)
   ```
   middleware/
   ├── src/
   │   ├── index.ts          # Main server
   │   ├── oxi-listener.ts   # OXI message handler
   │   ├── xml-parser.ts     # Parse OXI XML
   │   ├── transformer.ts    # XML → JSON adapter
   │   └── forwarder.ts      # POST to Lambda Function URL
   ├── package.json
   └── Dockerfile            # For EC2 deployment
   ```

2. **EC2 Infrastructure** (NEW)
   ```
   infrastructure/
   ├── middleware-ec2.yaml   # CloudFormation/SAM template
   └── userdata.sh          # EC2 initialization script
   ```

### Modified Components

1. **Receiver Lambda** (MINOR CHANGES)
   - Already accepts JSON
   - May need to adjust field names if middleware format differs
   - Validation logic may need updates

2. **Type Definitions** (UPDATE)
   ```typescript
   // src/shared/types.ts
   export interface OperaEvent {
     // Update based on actual OXI fields
     eventType: 'reservation.created' | 'reservation.updated' | ...
     reservationId: string;
     // OXI may have different field names than OPERA Cloud
   }
   ```

3. **Template** (ADD EC2 RESOURCES)
   ```yaml
   # template.yaml
   Resources:
     MiddlewareInstance:
       Type: AWS::EC2::Instance
       # ... EC2 configuration
   ```

### Unchanged Components

- ✅ Processor Lambda (`src/processor/handler.ts`)
- ✅ Salesforce client (`src/processor/salesforce.ts`)
- ✅ Transformer (`src/processor/transformer.ts`)
- ✅ Logger (`src/shared/logger.ts`)
- ✅ Secrets Manager client (`src/shared/secrets.ts`)

---

## Timeline Estimate (Option A: OXI + Middleware)

### Week 1: Discovery & Planning
- **Days 1-2:** Meet with OPERA admin, validate OXI availability
- **Days 3-4:** Get sample OXI XML messages, analyze format
- **Day 5:** Design middleware architecture, update documentation

### Week 2: Middleware Development
- **Days 1-2:** Build OXI listener and XML parser
- **Days 3-4:** Build XML-to-JSON transformer
- **Day 5:** Build Lambda Function URL forwarder, local testing

### Week 3: Integration & Testing
- **Days 1-2:** Deploy middleware to EC2, configure OPERA OXI
- **Days 3-4:** End-to-end testing with test OPERA events
- **Day 5:** Monitor, fix issues, verify in Salesforce

### Week 4: Production Deployment (Buffer)
- **Days 1-2:** Production deployment and monitoring
- **Days 3-5:** Documentation updates, knowledge transfer

**Total: 3-4 weeks**

---

## Critical Path Items

1. ✅ OPERA version confirmed (5.6.13.2)
2. ⬜ Validate OXI is enabled and accessible
3. ⬜ Get sample OXI XML messages
4. ⬜ Get OXI endpoint and credentials
5. ⬜ Design middleware service
6. ⬜ Build and test middleware
7. ⬜ Deploy to AWS
8. ⬜ Configure OPERA to send to middleware
9. ⬜ End-to-end testing
10. ⬜ Production launch

---

## Risk Assessment

### High Confidence
- ✅ OPERA 5.6 supports OXI
- ✅ OXI is mature and proven
- ✅ XML parsing is well-understood
- ✅ Existing AWS architecture is solid

### Medium Confidence
- ⚠️ OXI is enabled in their installation
- ⚠️ Can configure OXI external endpoint
- ⚠️ Network connectivity is straightforward
- ⚠️ OXI XML format matches expectations

### Low Confidence (Potential Blockers)
- ❌ OXI not enabled (would need to purchase/enable)
- ❌ Highly customized OPERA with non-standard fields
- ❌ Network restrictions prevent middleware deployment
- ❌ OPERA admin doesn't have configuration access

---

## Email Template for OPERA Administrator

```
Subject: OPERA 5.6 Integration - OXI Configuration Questions

Hi [OPERA Admin Name],

I'm designing the integration between our OPERA 5.6.13.2 PMS and Salesforce
to automatically sync guest data in real-time.

Based on research, OPERA 5.6 on-premises uses OXI (OPERA Exchange Interface)
for external integrations. I need to validate our environment and get some
configuration details.

Could we schedule a 30-minute call to discuss these questions?

## Questions:

1. Is OXI (OPERA Exchange Interface) enabled in our OPERA installation?
2. Do we have any existing OXI integrations? (channel manager, revenue mgmt, etc.)
3. Can you provide access to configure OXI Business Events?
4. Can you share sample OXI XML messages for:
   - New reservation created
   - Reservation updated
   - Check-in event
   - Check-out event
   - Guest profile changed
5. What's the OXI endpoint URL and authentication method?
6. Are there any network/firewall considerations for connecting to OXI?

## What We're Building:

A lightweight middleware service that:
- Listens for OXI messages from OPERA
- Transforms XML to JSON
- Sends to our AWS environment for Salesforce sync

Available times: [Suggest 2-3 time slots]

Thanks,
[Your Name]
```

---

## Conclusion

**Bottom Line:** OPERA 5.6.13.2 on-premises **cannot use the webhook push architecture** as currently designed.

**Required Change:** Add middleware layer to consume OXI messages and forward to Lambda Function URL.

**Confidence:** High that OXI + middleware approach will work, assuming OXI is enabled in their installation.

**Next Critical Step:** Confirm with OPERA admin that OXI is available and get sample XML messages.

---

## Sources

- [AltExsoft: How to Integrate with OPERA PMS](https://www.altexsoft.com/blog/opera-pms-integration/)
- [Oracle Hospitality: OPERA Exchange Interface (OXI) Documentation](https://docs.oracle.com/en/industries/hospitality/integration-platform/ohipu/c_opera_xchange_interface_oxi.htm)
- [E360 Hospitality: Opera PMS API for On-premises v5.6x](https://e360hospitality.com/opera-pms-technical/opera-pms-api/)
- [HConnect: Oracle Opera PMS Integration Platform](https://hconnect.io/opera)
- [Oaky: OXI Integration for OPERA On-Premise Users](https://oaky.com/en/blog/oaky-x-oxi-integration-for-opera-on-premise-users)
