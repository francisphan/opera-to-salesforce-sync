# OPERA On-Premises Integration Changes

## Overview

**Current State:** Designed for OPERA Cloud webhooks (REST/JSON Business Events)
**New Requirement:** OPERA on-premises system
**Good News:** OPERA on-premises can push to AWS endpoints via outbound HTTPS

## Architecture Impact

### What Can Stay the Same ✅

The core architecture remains valid:
```
OPERA On-Prem → API Gateway → Lambda (Receiver) → SQS Queue → Lambda (Processor) → Salesforce
                                                        ↓
                                                  Dead Letter Queue
```

**Unchanged components:**
- API Gateway (receives HTTPS requests)
- SQS queue for resilient processing
- Processor Lambda (Salesforce integration)
- Dead Letter Queue
- CloudWatch monitoring
- Secrets Manager for credentials

### What Needs to Change 🔄

#### 1. Webhook Receiver Lambda

**Current:** Expects OPERA Cloud Business Events format (JSON)
**Needs:** Adapt to OPERA on-premises format

**Unknown factors:**
- Does OPERA on-premises support "Business Events" like Cloud?
- What is the payload format? (JSON vs XML/SOAP)
- What authentication does it use? (Basic Auth, API keys, OAuth, signature?)
- What events are available? (reservation created, updated, check-in, check-out, profile changes)

#### 2. Event Type Definitions

**Current:** Defined for OPERA Cloud events
**Needs:** Updated type definitions for on-premises events

**Required events:**
- New reservations created
- Reservation updates
- Check-ins/Check-outs
- Guest profile changes

#### 3. Authentication

**Current:** Optional webhook signature verification
**Needs:** Depends on what OPERA on-premises provides

**Possible options:**
- Basic Authentication (username/password in header)
- API Key validation
- IP allowlist
- Webhook signatures (like current implementation)
- Mutual TLS

#### 4. Payload Parsing

**Current:** JSON parsing with specific schema
**Needs:** May need XML/SOAP parsing if that's what on-premises uses

**Possible formats:**
- JSON (best case - minimal changes)
- XML/SOAP (common for on-premises OPERA - requires XML parser)
- Custom format (requires reverse engineering)

#### 5. Data Mapping

**Current:** Maps OPERA Cloud fields to Salesforce
**Needs:** Map on-premises OPERA fields (may have different names/structure)

## Critical Information Needed

### 1. OPERA On-Premises Version & Integration Capabilities

**Questions for OPERA admin:**
- What version of OPERA on-premises? (v5.x, v5.6+, etc.)
- Does it support "Interface" or "Business Events"?
- Can it make HTTPS POST requests to external endpoints?
- What notification mechanisms are available?

**Likely answers:**
- OPERA v5.x with OXI (OPERA Exchange Interface)
- OR OPERA v5.6+ with Business Events (similar to Cloud)
- OR Custom HTTP notifications via PMS interface

### 2. Payload Format Sample

**Need from OPERA admin:**
- Sample payload for each event type:
  - New reservation
  - Reservation update
  - Check-in
  - Check-out
  - Guest profile change

**Expected format options:**
- JSON (ideal)
- XML/SOAP (common)
- Custom delimited format

### 3. Authentication Mechanism

**Need from OPERA admin:**
- What authentication does OPERA on-premises require us to support?
- Do we need to provide credentials?
- Is there IP allowlisting?
- Certificate requirements?

### 4. Event Configuration

**Need from OPERA admin:**
- How are external notifications configured in on-premises OPERA?
- What events can be configured?
- Can we filter by property/hotel?
- Rate limits or throttling?

## Recommended Next Steps

### Phase 1: Discovery (This Week)

1. **Contact OPERA Administrator**
   - Schedule meeting with on-premises OPERA admin
   - Request information about integration capabilities
   - Get OPERA version number and documentation

2. **Request Documentation**
   - Integration/Interface documentation
   - API specifications
   - Sample payloads for events

3. **Get Test Environment Access**
   - Credentials for test OPERA system
   - Ability to trigger test events
   - Access to configuration interface

4. **Sample Payloads**
   - Request actual examples of:
     - New reservation
     - Reservation update
     - Check-in event
     - Check-out event
     - Guest profile update

### Phase 2: Architecture Updates (Week 2)

Based on discovery findings:

1. **Update Type Definitions**
   - Define TypeScript types for on-premises payloads
   - Create adapters/transformers if format differs significantly

2. **Update Receiver Lambda**
   - Add payload parsing (JSON vs XML)
   - Add authentication validation
   - Add event type routing

3. **Update Transformer**
   - Map on-premises fields to Salesforce
   - Handle any new/different field names

4. **Update Documentation**
   - README with on-premises setup
   - Field mapping tables
   - Configuration guide

### Phase 3: Testing (Week 3)

1. **Unit Tests**
   - Test payload parsing
   - Test authentication
   - Test field mapping

2. **Integration Testing**
   - Deploy to test environment
   - Configure OPERA to send to test API Gateway
   - Verify end-to-end flow

3. **Error Handling**
   - Test invalid payloads
   - Test authentication failures
   - Verify DLQ behavior

### Phase 4: Production Deployment (Week 4)

1. **Deploy to Production**
2. **Configure OPERA Production**
3. **Monitor Initial Events**
4. **Document Lessons Learned**

## Potential Architecture Variations

### Option A: OPERA Supports JSON Business Events (Best Case)

**If OPERA on-premises has Business Events similar to Cloud:**
- Minimal code changes
- Update type definitions
- Adjust field mappings
- Update authentication
- **Effort:** 2-3 days

### Option B: OPERA Uses XML/SOAP (Common Case)

**If on-premises uses OXI or SOAP interface:**
- Add XML parsing (fast-xml-parser or xml2js)
- Create XML-to-JSON adapter
- Update type definitions
- More complex field mapping
- **Effort:** 1-2 weeks

### Option C: OPERA Uses Database Triggers (Edge Case)

**If OPERA can only notify via database:**
- May need polling instead of push
- Add scheduled Lambda (EventBridge)
- Query database for changes
- Requires VPN/Direct Connect
- **Effort:** 2-3 weeks
- **Architecture:** Significantly different

### Option D: OPERA Uses File Exports (Edge Case)

**If OPERA exports data files:**
- Setup S3 bucket
- Add S3 event trigger
- Parse CSV/XML files
- Batch processing instead of real-time
- **Effort:** 1-2 weeks
- **Architecture:** Different (batch vs streaming)

## Decision Matrix

| Factor | Keep Webhook Arch | Switch to Polling | Switch to File-Based |
|--------|-------------------|-------------------|---------------------|
| OPERA can push HTTPS | ✅ Yes | ❌ Unnecessary | ❌ Unnecessary |
| Real-time sync needed | ✅ Yes | ⚠️ Near real-time | ❌ Batch only |
| Minimal infrastructure | ✅ Yes | ⚠️ More complex | ✅ Yes |
| Handles bursts well | ✅ SQS buffering | ❌ May overwhelm | ✅ Batch friendly |
| Cost efficiency | ✅ Pay per event | ⚠️ Always polling | ✅ Pay per batch |

**Recommendation:** Keep webhook architecture since OPERA can push to AWS endpoints.

## Code Changes Overview

### Files That Will Change

```
src/receiver/
├── handler.ts          # Add XML parsing, auth validation
├── types.ts            # Update for on-premises event types
└── parser.ts           # NEW: Format-agnostic parser

src/processor/
└── transformer.ts      # Update field mappings for on-premises

src/shared/
├── types.ts            # Update shared types
└── auth.ts             # NEW: Authentication helpers

template.yaml           # May need API Gateway auth settings
```

### Files That Won't Change

```
src/processor/
├── handler.ts          # Salesforce processing stays same
└── salesforce.ts       # Salesforce client stays same

src/shared/
├── logger.ts           # Logging stays same
└── secrets.ts          # Secrets Manager stays same

scripts/
└── setup-secrets.sh    # May add OPERA auth credentials
```

## Risk Assessment

### Low Risk (High Confidence)
- ✅ OPERA can push to AWS endpoints
- ✅ Core architecture remains valid
- ✅ Salesforce integration unchanged
- ✅ Queue/retry mechanism unchanged

### Medium Risk (Need More Info)
- ⚠️ Payload format (JSON vs XML)
- ⚠️ Authentication method
- ⚠️ Event types available
- ⚠️ Field name differences

### High Risk (Potential Blockers)
- ❌ If OPERA can't push in real-time (would need polling)
- ❌ If payload is highly proprietary/undocumented
- ❌ If no guest data in events (would need second API call)
- ❌ If events are unreliable/missing (would need reconciliation)

## Estimated Timeline

**Optimistic (JSON Business Events):** 1 week
**Realistic (XML/SOAP Interface):** 2-3 weeks
**Pessimistic (Custom/Undocumented):** 4-6 weeks

## Open Questions

### For OPERA Administrator

1. What version of OPERA on-premises are you running?
2. Does your OPERA support "Business Events" or "OXI Interface"?
3. Can you provide documentation for external integrations?
4. Can you provide sample payloads for reservation events?
5. What authentication do you use for outbound webhooks?
6. Can OPERA push to HTTPS endpoints outside your network?
7. Are there rate limits or throttling we should know about?
8. Can we get access to a test environment?

### For Project Stakeholders

1. What's the priority for going live? (affects how thorough we are)
2. Is real-time sync required, or is batch acceptable? (affects architecture choice)
3. Do you have a relationship with OPERA support? (can they help with integration questions)
4. What's your risk tolerance for data loss during transition?

## Next Actions

**Immediate (Today):**
1. ✅ Document the change (this file)
2. ⬜ Schedule meeting with OPERA admin
3. ⬜ Send list of questions to OPERA admin
4. ⬜ Request access to OPERA test environment

**This Week:**
1. ⬜ Get sample payloads from OPERA admin
2. ⬜ Determine payload format (JSON vs XML)
3. ⬜ Identify authentication mechanism
4. ⬜ Get integration documentation

**Next Week:**
1. ⬜ Begin code changes based on findings
2. ⬜ Update type definitions
3. ⬜ Implement payload parser
4. ⬜ Update field mappings

## Documentation That Needs Updating

- [ ] README.md - Change "OPERA Cloud" to "OPERA On-Premises"
- [ ] ARCHITECTURE.md - Update if it exists
- [ ] ACTUAL_CREDENTIALS_NEEDED.md - Add on-premises auth
- [ ] Setup guides - Update webhook configuration steps
- [ ] Field mapping tables - Update for on-premises field names
- [ ] Testing procedures - Update test payloads

## Conclusion

The shift to OPERA on-premises is **manageable** since they can push to AWS endpoints. The webhook architecture remains valid, but we need:

1. **Discovery:** Understand on-premises format and capabilities
2. **Adaptation:** Update receiver to parse on-premises payloads
3. **Testing:** Verify end-to-end with real on-premises data

**Confidence Level:** Medium-High
**Biggest Unknown:** Payload format (JSON vs XML vs proprietary)
**Critical Path:** Getting sample payloads from OPERA admin
