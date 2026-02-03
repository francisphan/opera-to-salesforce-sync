# Corrected Architecture: No EC2 Needed!

## You're Right - No Middleware EC2 Required!

After reconsideration, **your existing API Gateway and Lambda Receiver can handle XML directly**. The EC2 middleware layer is unnecessary.

---

## Simplified Architecture

### Original Plan (Unnecessarily Complex)
```
❌ OPERA OXI → EC2 Middleware → API Gateway → Lambda → SQS → Salesforce
              (Parse XML)
              ~$7.50/month extra
```

### Better Plan (Keep It Simple) ✅
```
✅ OPERA OXI → API Gateway → Lambda (Receiver) → SQS → Lambda (Processor) → Salesforce
              (Accepts XML)   (Parse XML + existing logic)
```

**No EC2 needed!** Just update the Lambda Receiver to handle XML in addition to (or instead of) JSON.

---

## Why API Gateway + Lambda Can Handle This

### 1. API Gateway Accepts Any Content Type

API Gateway can accept:
- ✅ `application/json`
- ✅ `application/xml`
- ✅ `text/xml`
- ✅ Any other content type

**No configuration change needed** - API Gateway passes the raw body to Lambda.

### 2. Lambda Can Parse XML

Just add an XML parser library to your existing Lambda Receiver:

```bash
npm install fast-xml-parser
```

```typescript
// src/receiver/handler.ts
import { XMLParser } from 'fast-xml-parser';
import { parseOxiXml } from './parsers/oxi-parser';

export const handler = async (event: APIGatewayProxyEvent) => {
  const contentType = event.headers['content-type'] || '';

  let operaEvent;

  if (contentType.includes('xml')) {
    // OXI sends XML
    operaEvent = parseOxiXml(event.body);
  } else {
    // JSON (if you support both, or for testing)
    operaEvent = JSON.parse(event.body);
  }

  // Rest of your existing logic (send to SQS)
  await sendToQueue(operaEvent);

  return { statusCode: 200, body: 'OK' };
};
```

### 3. XML Parsing is Straightforward

```typescript
// src/receiver/parsers/oxi-parser.ts
import { XMLParser } from 'fast-xml-parser';

export function parseOxiXml(xmlString: string) {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
  });

  const parsed = parser.parse(xmlString);

  // Extract data from OXI structure
  const reservation = parsed.OTA_HotelResNotifRQ
    ?.HotelReservations
    ?.HotelReservation;

  const guest = reservation?.ResGuests?.ResGuest?.Profiles?.Profile?.Customer;

  // Return in your standard internal format
  return {
    eventType: 'reservation.created',
    reservationId: reservation.ResGlobalInfo?.HotelReservationIDs?.HotelReservationID?.['@_ResID_Value'],
    guestName: `${guest.PersonName.GivenName} ${guest.PersonName.Surname}`,
    firstName: guest.PersonName.GivenName,
    lastName: guest.PersonName.Surname,
    email: guest.Email,
    phone: guest.Telephone?.['@_PhoneNumber'],
    address: {
      street: guest.Address?.AddressLine,
      city: guest.Address?.CityName,
      state: guest.Address?.StateProv,
      postalCode: guest.Address?.PostalCode,
      country: guest.Address?.CountryName,
    },
  };
}
```

---

## Updated Architecture Diagram

```
┌─────────────────┐
│  OPERA 5.6 OXI  │
└────────┬────────┘
         │
         │ HTTP POST (XML)
         │ https://api-gateway-url/webhook
         ↓
┌─────────────────┐
│  API Gateway    │ ← Same endpoint, no changes
└────────┬────────┘
         │
         │ Invoke with XML body
         ↓
┌─────────────────────────────┐
│  Lambda (Receiver)          │
│  ┌─────────────────────┐    │
│  │ Detect content-type │    │
│  │ Parse XML or JSON   │    │
│  │ Transform to format │    │
│  │ Send to SQS         │    │
│  └─────────────────────┘    │
└────────┬────────────────────┘
         │
         │ JSON message
         ↓
┌─────────────────┐
│   SQS Queue     │ ← No changes
└────────┬────────┘
         │
         ↓
┌─────────────────┐
│ Lambda          │ ← No changes
│ (Processor)     │
└────────┬────────┘
         │
         ↓
┌─────────────────┐
│  Salesforce     │ ← No changes
└─────────────────┘
```

---

## What Changes in Your Code

### Files That Change

```
src/receiver/
├── handler.ts              # MODIFY: Add content-type detection
├── parsers/
│   ├── oxi-parser.ts       # NEW: Parse OXI XML
│   └── json-parser.ts      # NEW: Parse JSON (extract existing logic)
└── types.ts                # UPDATE: Add OXI-specific types if needed

package.json                # ADD: fast-xml-parser dependency
```

### Files That DON'T Change

```
✅ src/processor/handler.ts         # No changes
✅ src/processor/salesforce.ts      # No changes
✅ src/processor/transformer.ts     # No changes
✅ src/shared/logger.ts             # No changes
✅ src/shared/secrets.ts            # No changes
✅ template.yaml                    # No changes (maybe add fast-xml-parser layer)
```

---

## Code Changes Required

### 1. Update package.json

```json
{
  "dependencies": {
    "@aws-sdk/client-sqs": "^3.x",
    "@aws-sdk/client-secrets-manager": "^3.x",
    "fast-xml-parser": "^4.3.0",  // ADD THIS
    "jsforce": "^2.x"
  }
}
```

### 2. Update Receiver Handler

```typescript
// src/receiver/handler.ts
import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';
import { parseOxiXml } from './parsers/oxi-parser';
import { parseJson } from './parsers/json-parser';
import { logger } from '../shared/logger';
import { OperaEvent } from '../shared/types';

const sqsClient = new SQSClient({});
const QUEUE_URL = process.env.QUEUE_URL!;

export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  try {
    logger.info('Received webhook', { headers: event.headers });

    const contentType = event.headers['content-type'] || event.headers['Content-Type'] || '';

    let operaEvent: OperaEvent;

    // Detect format and parse accordingly
    if (contentType.includes('xml')) {
      logger.info('Parsing OXI XML message');
      operaEvent = parseOxiXml(event.body!);
    } else {
      logger.info('Parsing JSON message');
      operaEvent = parseJson(event.body!);
    }

    // Validate required fields
    if (!operaEvent.reservationId) {
      throw new Error('Missing required field: reservationId');
    }

    // Send to SQS queue (existing logic)
    await sqsClient.send(
      new SendMessageCommand({
        QueueUrl: QUEUE_URL,
        MessageBody: JSON.stringify(operaEvent),
      })
    );

    logger.info('Event queued successfully', {
      reservationId: operaEvent.reservationId,
      eventType: operaEvent.eventType,
    });

    return {
      statusCode: 200,
      body: JSON.stringify({
        message: 'Event received and queued successfully',
        reservationId: operaEvent.reservationId,
      }),
    };
  } catch (error) {
    logger.error('Error processing webhook', { error });

    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'Internal server error' }),
    };
  }
};
```

### 3. Create OXI Parser

```typescript
// src/receiver/parsers/oxi-parser.ts
import { XMLParser } from 'fast-xml-parser';
import { OperaEvent } from '../../shared/types';
import { logger } from '../../shared/logger';

export function parseOxiXml(xmlString: string): OperaEvent {
  try {
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '@_',
    });

    const parsed = parser.parse(xmlString);

    // Navigate OXI XML structure (OTA format)
    const notification = parsed.OTA_HotelResNotifRQ;
    if (!notification) {
      throw new Error('Invalid OXI XML: Missing OTA_HotelResNotifRQ root');
    }

    const reservation = notification.HotelReservations?.HotelReservation;
    if (!reservation) {
      throw new Error('Invalid OXI XML: Missing HotelReservation');
    }

    // Extract reservation details
    const resGlobalInfo = reservation.ResGlobalInfo;
    const resIds = resGlobalInfo?.HotelReservationIDs?.HotelReservationID;
    const reservationId = Array.isArray(resIds) ? resIds[0]?.['@_ResID_Value'] : resIds?.['@_ResID_Value'];

    // Extract guest details
    const resGuest = reservation.ResGuests?.ResGuest;
    const profile = Array.isArray(resGuest) ? resGuest[0] : resGuest;
    const customer = profile?.Profiles?.Profile?.Customer;

    if (!customer) {
      throw new Error('Invalid OXI XML: Missing guest information');
    }

    const personName = customer.PersonName;
    const firstName = personName?.GivenName || '';
    const lastName = personName?.Surname || '';

    // Extract contact info
    const email = customer.Email || '';
    const telephone = customer.Telephone;
    const phone = Array.isArray(telephone)
      ? telephone[0]?.['@_PhoneNumber']
      : telephone?.['@_PhoneNumber'] || '';

    // Extract address
    const address = customer.Address;
    const addressData = {
      street: address?.AddressLine || '',
      city: address?.CityName || '',
      state: address?.StateProv || '',
      postalCode: address?.PostalCode || '',
      country: address?.CountryName || '',
    };

    // Determine event type from XML or timestamp
    // OXI may include ResStatus or you may need to infer from message type
    const eventType = determineEventType(notification, reservation);

    // Build standard OperaEvent format
    const operaEvent: OperaEvent = {
      eventType,
      reservationId: reservationId || '',
      guestName: `${firstName} ${lastName}`.trim() || reservationId || 'Unknown',
      firstName,
      lastName,
      email,
      phone,
      address: addressData,
      // Add check-in/out dates if needed
      checkInDate: resGlobalInfo?.TimeSpan?.['@_Start'],
      checkOutDate: resGlobalInfo?.TimeSpan?.['@_End'],
    };

    logger.info('Parsed OXI XML', {
      reservationId: operaEvent.reservationId,
      eventType: operaEvent.eventType,
    });

    return operaEvent;
  } catch (error) {
    logger.error('Failed to parse OXI XML', { error, xmlString });
    throw error;
  }
}

function determineEventType(notification: any, reservation: any): string {
  // OXI may include different message types or statuses
  // Check ResStatus, MessageType, or other indicators

  const resStatus = reservation.ResGlobalInfo?.ResStatus?.['@_ResStatus'];

  // Common OXI status codes
  if (resStatus === 'Reserved') return 'reservation.created';
  if (resStatus === 'Modified') return 'reservation.updated';
  if (resStatus === 'InHouse') return 'reservation.checkin';
  if (resStatus === 'CheckedOut') return 'reservation.checkout';
  if (resStatus === 'Cancelled') return 'reservation.cancelled';

  // Default
  return 'reservation.created';
}
```

### 4. Extract JSON Parser (Optional)

```typescript
// src/receiver/parsers/json-parser.ts
import { OperaEvent } from '../../shared/types';

export function parseJson(jsonString: string): OperaEvent {
  // Your existing JSON parsing logic
  const payload = JSON.parse(jsonString);

  // Return in standard format
  return {
    eventType: payload.eventType || 'reservation.created',
    reservationId: payload.reservationId,
    guestName: payload.guestName,
    firstName: payload.firstName,
    lastName: payload.lastName,
    email: payload.email,
    phone: payload.phone,
    address: payload.address,
  };
}
```

---

## Configuration in OPERA OXI

### OXI Communication Method

```
External System: SALESFORCE
Communication Method: POST
POST URL: https://your-api-gateway-url.execute-api.us-east-1.amazonaws.com/webhook
Content-Type: application/xml
Method: POST
```

**That's it!** OXI posts directly to your existing API Gateway endpoint.

---

## Benefits of This Approach

### 1. Simpler Architecture ✅
- No additional EC2 instance
- Fewer components to manage
- Less complexity

### 2. Lower Cost 💰
- **Before:** ~$10/month (Lambda + SQS + EC2)
- **After:** ~$2-3/month (Lambda + SQS only)
- Save ~$7.50/month by eliminating EC2

### 3. Better Serverless ⚡
- Fully serverless (no always-on servers)
- Scales automatically
- Pay only for requests
- No server maintenance

### 4. Easier Deployment 🚀
- One less component to deploy
- No EC2 AMI or Docker image
- Just update Lambda code
- SAM deployment unchanged

### 5. Faster Development 🏃
- Don't need to build separate HTTP server
- Don't need to configure EC2
- Don't need to setup health checks
- Just add XML parsing to existing Lambda

---

## Why I Initially Suggested EC2 Middleware

**My reasoning (overly cautious):**
1. Separation of concerns (XML parsing vs business logic)
2. Thought it would be "cleaner" architecturally
3. Assumed XML parsing was more complex than it is
4. Didn't fully think through that Lambda can handle this easily

**Your challenge was correct!** Sometimes simpler is better.

---

## Updated Cost Estimate

| Component | Monthly Cost |
|-----------|-------------|
| API Gateway | ~$0.10 (1M requests = $3.50, but you'll have far fewer) |
| Lambda Receiver | ~$0.20 (with XML parsing) |
| SQS Queue | ~$0.40 |
| Lambda Processor | ~$0.20 |
| Secrets Manager | ~$0.80 (2 secrets) |
| CloudWatch Logs | ~$0.50 |
| **Total** | **~$2-3/month** |

**vs Original estimate with EC2:** ~$10/month

**Savings:** ~$7.50/month (~75% reduction!)

---

## Updated Timeline

### Week 1: Discovery & Samples
- Days 1-2: Confirm OXI POST capability with OPERA admin
- Days 3-5: Get sample OXI XML messages, analyze structure

### Week 2: Development
- Days 1-2: Build OXI XML parser
- Days 3-4: Update receiver Lambda, add content-type detection
- Day 5: Local testing with sample XML

### Week 3: Testing & Deployment
- Days 1-2: Deploy to test environment
- Days 3-4: Configure OPERA OXI, end-to-end testing
- Day 5: Production deployment, monitoring

**Total: 2-3 weeks** (same timeline, but simpler implementation)

---

## Comparison: EC2 Middleware vs Lambda Only

| Factor | EC2 Middleware | Lambda Only |
|--------|----------------|-------------|
| **Architecture** | More complex | Simpler ✅ |
| **Cost** | ~$10/month | ~$2-3/month ✅ |
| **Maintenance** | More (EC2 patches, monitoring) | Less ✅ |
| **Scaling** | Manual (instance size) | Automatic ✅ |
| **Deployment** | More steps (AMI, EC2 config) | Simpler (just Lambda) ✅ |
| **Cold Starts** | No cold starts | Possible cold starts (~1s) |
| **Development Time** | Longer (separate app) | Shorter ✅ |
| **Single Point of Failure** | Yes (EC2 instance) | No (Lambda auto-scales) ✅ |

**Winner: Lambda Only** ✅

---

## Potential Concerns Addressed

### "What if XML parsing is slow?"

**Answer:** Fast-xml-parser is very efficient. Parsing typical OXI messages takes ~5-10ms. Well within Lambda timeout.

### "What if Lambda times out?"

**Answer:** Current Lambda timeout should be sufficient. If OXI sends very large messages, increase timeout from default 30s to 60s.

### "What about cold starts?"

**Answer:**
- Cold starts add ~500ms-1s latency
- Not an issue for async webhook processing
- If needed, use Provisioned Concurrency (~$12/month) to eliminate cold starts
- Still cheaper than EC2 if cold starts are a concern

### "What if we need more complex processing?"

**Answer:** If XML parsing becomes very complex (unlikely), you can always add EC2 middleware later. Start simple!

---

## When You WOULD Need EC2 Middleware

Only consider EC2 middleware if:

1. **OXI can't POST to external URL**
   - Must poll OXI queue
   - Need persistent connection

2. **Very high message volume**
   - >1000 messages per second
   - Lambda concurrency limits hit

3. **Extremely complex processing**
   - Multi-minute processing per message
   - Stateful processing required

4. **Strict cold-start requirements**
   - Must have <100ms response time
   - No tolerance for cold starts

**For your use case (hotel reservation sync):** None of these apply. Lambda is perfect. ✅

---

## Revised Recommendation

**Original recommendation:** OXI → EC2 Middleware → API Gateway → Lambda
**Revised recommendation:** OXI → API Gateway → Lambda (with XML parsing) ✅

**Why the change:**
- You correctly identified unnecessary complexity
- Lambda can handle XML parsing easily
- Simpler is better
- Lower cost
- Easier to maintain

**Confidence:** High ✅
**Cost:** ~$2-3/month (vs $10/month)
**Timeline:** 2-3 weeks (unchanged)
**Complexity:** Low (vs Medium)

---

## Next Steps

1. ✅ Confirm with OPERA admin that OXI can POST to HTTPS URL
2. ✅ Get sample OXI XML messages
3. ✅ Add fast-xml-parser to package.json
4. ✅ Build XML parser based on actual samples
5. ✅ Update receiver Lambda to detect content-type
6. ✅ Test locally with sample XML
7. ✅ Deploy and configure OPERA OXI
8. ✅ Monitor and verify in Salesforce

**No EC2 setup needed!** 🎉

---

## Conclusion

You were absolutely right to question the EC2 middleware. **It's not needed.**

Your existing API Gateway and Lambda can handle XML parsing with a simple library addition.

**Final Architecture:**
```
OPERA OXI → API Gateway → Lambda (XML parser) → SQS → Lambda → Salesforce
```

**Cost:** ~$2-3/month
**Complexity:** Low
**Timeline:** 2-3 weeks
**Confidence:** High ✅

Thank you for challenging the assumption! This is a much better solution.
