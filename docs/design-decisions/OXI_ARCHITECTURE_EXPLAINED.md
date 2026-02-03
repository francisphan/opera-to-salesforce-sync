# OXI Architecture Explained: Queue vs Event Bus

## Short Answer

OXI is **not quite** like a modern event bus (like AWS EventBridge or Kafka). It's more like a **message queue system** using Oracle Advanced Queuing (Oracle AQ).

**But the good news:** OXI can be configured to **POST messages to your HTTP endpoint**, which simplifies the architecture significantly!

---

## How OXI Actually Works

### Message Flow

```
Action in OPERA (e.g., new reservation created)
    ↓
OPERA Business Events In Queue
    ↓
OPERA Business Events Out Queue
    ↓
OXI_HUB In Queue
    ↓
OXI_HUB Out Queue
    ↓
External System (Your Middleware)
```

### Queue Technology

- **Uses Oracle AQ (Advanced Queuing)** - Oracle's database queuing system
- Messages sit in outbound queue until consumed
- Asynchronous processing
- Built-in retry and error handling

---

## Three Ways Your Middleware Can Consume Messages

### Option 1: OXI POSTs to Your HTTP Endpoint (RECOMMENDED) ⭐

**How it works:**
```
OPERA Event Occurs
    ↓
OXI places message in outbound queue
    ↓
OXI_HUB reads from queue
    ↓
OXI_HUB POSTs XML to your HTTP endpoint
    ↓
Your middleware receives POST request
    ↓
Parse XML, transform to JSON
    ↓
Forward to API Gateway
```

**Configuration in OPERA:**
- Communication Method: **POST**
- POST URL: Your middleware endpoint (e.g., `https://your-ec2.com/oxi-webhook`)
- OXI pushes messages to you

**Pros:**
- ✅ Event-driven (OXI pushes to you)
- ✅ No polling needed
- ✅ Real-time delivery
- ✅ Simpler middleware code
- ✅ Most similar to current webhook architecture

**Cons:**
- ⚠️ Need to expose HTTP endpoint that OXI can reach
- ⚠️ Network connectivity (can OPERA reach your endpoint?)

**Middleware architecture:**
```javascript
// Simple Express.js server on EC2
app.post('/oxi-webhook', async (req, res) => {
  const xmlMessage = req.body;
  const jsonEvent = parseOxiXml(xmlMessage);
  await forwardToApiGateway(jsonEvent);
  res.status(200).send('OK');
});
```

**This is the recommended approach!** Similar to your current webhook design.

---

### Option 2: Your Middleware Polls OXI Queue

**How it works:**
```
Your middleware runs on schedule (every 5-10 seconds)
    ↓
Call OXI API to dequeue messages
    ↓
OXI returns XML messages from outbound queue
    ↓
Parse and process messages
    ↓
Forward to API Gateway
```

**Configuration in OPERA:**
- Communication Method: **Queue-based**
- External system polls OXI outbound queue

**Pros:**
- ✅ Middleware controls when to fetch messages
- ✅ No need to expose inbound endpoint
- ✅ Can batch process messages

**Cons:**
- ⚠️ Polling overhead (constant API calls)
- ⚠️ Slight delay (based on polling interval)
- ⚠️ More complex (need OXI API credentials)
- ⚠️ Need to track message acknowledgments

**Not recommended** - more complex than Option 1.

---

### Option 3: Direct Oracle AQ Listener (Advanced)

**How it works:**
```
Your middleware connects directly to Oracle AQ
    ↓
Subscribes to OXI outbound queue
    ↓
Receives messages as they arrive
    ↓
Parse and forward to API Gateway
```

**Configuration in OPERA:**
- Communication Method: **AQ (Advanced Queuing)**
- External system has direct database access

**Pros:**
- ✅ True message queue listener
- ✅ Real-time notification
- ✅ Native Oracle integration

**Cons:**
- ❌ Requires database connection to OPERA
- ❌ Requires VPN/Direct Connect
- ❌ Need Oracle AQ client libraries
- ❌ More complex deployment
- ❌ Requires database credentials

**Not recommended** - too complex for this use case.

---

## Recommended Architecture: OXI POST to Middleware

### Updated Architecture Diagram

```
OPERA 5.6 (OXI_HUB)
    |
    | HTTP POST (XML)
    | https://your-middleware.com/oxi-webhook
    ↓
Middleware HTTP Server (EC2 t3.micro)
    |
    | Parse XML → JSON
    | Transform to standard format
    ↓
API Gateway
    |
    | (Existing components unchanged)
    ↓
Lambda (Receiver)
    ↓
SQS Queue
    ↓
Lambda (Processor)
    ↓
Salesforce
```

### Middleware Components

```
middleware/
├── src/
│   ├── server.ts              # Express.js HTTP server
│   ├── routes/
│   │   └── oxi-webhook.ts     # POST /oxi-webhook endpoint
│   ├── parsers/
│   │   └── oxi-xml-parser.ts  # Parse OXI XML messages
│   ├── transformers/
│   │   └── xml-to-json.ts     # Convert to standard JSON
│   └── forwarders/
│       └── api-gateway.ts     # POST to existing API Gateway
├── package.json
├── Dockerfile
└── README.md
```

---

## Comparison: OXI vs Modern Event Bus

| Feature | Modern Event Bus (SNS/EventBridge) | OXI Queue System |
|---------|-----------------------------------|------------------|
| **Architecture** | Publish/Subscribe | Queue-based |
| **Message Format** | JSON (typically) | XML |
| **Delivery** | Push to subscribers | Push or Poll |
| **Multiple Consumers** | Yes (fan-out) | One consumer per message |
| **Message Ordering** | Not guaranteed | Queue order maintained |
| **Retry Logic** | Built-in | Built-in (Oracle AQ) |
| **Dead Letter Queue** | Yes | Yes (error queue) |
| **Real-time** | Yes | Yes (if using POST) |
| **Technology** | Cloud-native | Database-backed (Oracle) |

**Bottom line:** OXI is older technology but still reliable. With POST configuration, it works similarly to webhooks.

---

## Network Connectivity Requirements

### For OXI to POST to Your Middleware

**OXI needs to reach your middleware endpoint:**

#### Option A: Public Internet (Simplest)
```
OPERA On-Premises (OXI)
    ↓ Outbound HTTPS
Internet
    ↓
EC2 Instance (Public IP or Load Balancer)
```

**Requirements:**
- Middleware has public IP or Application Load Balancer
- OXI configured with public URL
- Firewall allows outbound HTTPS from OPERA network
- Use HTTPS with valid SSL certificate
- Optional: IP allowlist or authentication

**Security considerations:**
- Use API key or signature validation
- HTTPS only (TLS 1.2+)
- Consider IP allowlisting
- Rate limiting on middleware

---

#### Option B: VPN/Direct Connect (More Secure)
```
OPERA On-Premises (OXI)
    ↓ Private network
AWS VPN or Direct Connect
    ↓
EC2 Instance (Private IP in VPC)
```

**Requirements:**
- AWS Site-to-Site VPN or Direct Connect setup
- Middleware in private subnet
- OXI configured with private IP/URL
- More secure (no public exposure)

**Cost:**
- VPN: ~$36/month + data transfer
- Direct Connect: Much more expensive

**Usually not needed** unless you have strict security requirements.

---

## Configuration in OPERA OXI

### Communication Method Setup

In OPERA, you'll configure:

1. **External System:**
   - System code: e.g., "SALESFORCE"
   - Description: "Salesforce Integration"
   - Interface type: OXI

2. **Communication Method:**
   - Method type: **POST**
   - POST URL: `https://your-middleware-url.com/oxi-webhook`
   - Authentication: API key or basic auth (optional)
   - Content-Type: `application/xml` or `text/xml`

3. **Business Events:**
   - Select events to send:
     - ✅ Reservation Created
     - ✅ Reservation Updated
     - ✅ Check-In
     - ✅ Check-Out
     - ✅ Profile Changed
   - Map to OXI message types

4. **Message Format:**
   - XML schema: OXI standard format
   - Include fields: all guest/reservation data needed

---

## Sample OXI XML Message

What your middleware will receive:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<OTA_HotelResNotifRQ xmlns="http://www.opentravel.org/OTA/2003/05"
                     TimeStamp="2026-02-03T10:15:30"
                     Version="1.0">
  <HotelReservations>
    <HotelReservation>
      <ResGlobalInfo>
        <HotelReservationIDs>
          <HotelReservationID ResID_Type="14" ResID_Value="123456"/>
        </HotelReservationIDs>
        <TimeSpan Start="2026-03-15" End="2026-03-18"/>
      </ResGlobalInfo>
      <ResGuests>
        <ResGuest>
          <Profiles>
            <Profile>
              <Customer>
                <PersonName>
                  <GivenName>John</GivenName>
                  <Surname>Doe</Surname>
                </PersonName>
                <Email>john.doe@example.com</Email>
                <Telephone PhoneNumber="+1234567890"/>
                <Address>
                  <AddressLine>123 Main St</AddressLine>
                  <CityName>San Francisco</CityName>
                  <StateProv>CA</StateProv>
                  <PostalCode>94102</PostalCode>
                  <CountryName>USA</CountryName>
                </Address>
              </Customer>
            </Profile>
          </Profiles>
        </ResGuest>
      </ResGuests>
    </HotelReservation>
  </HotelReservations>
</OTA_HotelResNotifRQ>
```

Your middleware will:
1. Parse this XML
2. Extract relevant fields
3. Transform to JSON:

```json
{
  "eventType": "reservation.created",
  "reservationId": "123456",
  "guestName": "John Doe",
  "firstName": "John",
  "lastName": "Doe",
  "email": "john.doe@example.com",
  "phone": "+1234567890",
  "checkInDate": "2026-03-15",
  "checkOutDate": "2026-03-18",
  "address": {
    "street": "123 Main St",
    "city": "San Francisco",
    "state": "CA",
    "postalCode": "94102",
    "country": "USA"
  }
}
```

4. Forward to API Gateway (your existing endpoint)

---

## Middleware Code Example

### Simple HTTP Server

```typescript
// src/server.ts
import express from 'express';
import { parseOxiXml } from './parsers/oxi-xml-parser';
import { forwardToApiGateway } from './forwarders/api-gateway';

const app = express();
const port = process.env.PORT || 3000;

// Parse XML body
app.use(express.text({ type: ['application/xml', 'text/xml'] }));

// OXI webhook endpoint
app.post('/oxi-webhook', async (req, res) => {
  try {
    console.log('Received OXI message');

    // Parse XML to JSON
    const xmlBody = req.body;
    const jsonEvent = parseOxiXml(xmlBody);

    // Forward to API Gateway
    await forwardToApiGateway(jsonEvent);

    // Acknowledge receipt to OXI
    res.status(200).send('OK');

  } catch (error) {
    console.error('Error processing OXI message:', error);
    res.status(500).send('Error processing message');
  }
});

// Health check
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'healthy' });
});

app.listen(port, () => {
  console.log(`OXI middleware listening on port ${port}`);
});
```

### XML Parser

```typescript
// src/parsers/oxi-xml-parser.ts
import { XMLParser } from 'fast-xml-parser';

export function parseOxiXml(xmlString: string) {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
  });

  const parsed = parser.parse(xmlString);

  // Navigate OXI XML structure
  const reservation = parsed.OTA_HotelResNotifRQ
    ?.HotelReservations
    ?.HotelReservation;

  if (!reservation) {
    throw new Error('Invalid OXI XML format');
  }

  // Extract fields
  const resId = reservation.ResGlobalInfo
    ?.HotelReservationIDs
    ?.HotelReservationID
    ?['@_ResID_Value'];

  const guest = reservation.ResGuests?.ResGuest?.Profiles?.Profile?.Customer;

  // Transform to standard format
  return {
    eventType: 'reservation.created', // Determine from XML or endpoint
    reservationId: resId,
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

### API Gateway Forwarder

```typescript
// src/forwarders/api-gateway.ts
import axios from 'axios';

const API_GATEWAY_URL = process.env.API_GATEWAY_URL!;

export async function forwardToApiGateway(event: any) {
  try {
    const response = await axios.post(API_GATEWAY_URL, event, {
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: 5000,
    });

    console.log('Forwarded to API Gateway:', response.status);
    return response.data;

  } catch (error) {
    console.error('Failed to forward to API Gateway:', error);
    throw error;
  }
}
```

---

## Simplified Architecture Summary

### What Changes from Current Design

**Current (OPERA Cloud assumption):**
```
❌ OPERA Cloud → API Gateway
   (Direct webhook push in JSON)
```

**New (OPERA 5.6 OXI):**
```
✅ OPERA OXI → Middleware → API Gateway
   (OXI POST XML)  (Parse & Forward)  (Same JSON)
```

**What stays the same:**
- ✅ API Gateway endpoint
- ✅ Lambda Receiver (minor JSON adjustments)
- ✅ SQS Queue
- ✅ Lambda Processor (no changes)
- ✅ Salesforce integration (no changes)
- ✅ Monitoring, secrets, DLQ (no changes)

**What's new:**
- 🆕 Middleware HTTP server (EC2 t3.micro)
- 🆕 XML parser (fast-xml-parser)
- 🆕 OXI-to-JSON transformer

---

## Next Steps to Validate

### Questions for OPERA Administrator

1. **"Can OXI be configured to POST to an external HTTP endpoint?"**
   - If YES: Great! Use recommended architecture ✅
   - If NO: Need to use polling or queue listening

2. **"What URL format does OXI support?"**
   - Public internet URL? (https://...)
   - Private network only?

3. **"Can OPERA's network make outbound HTTPS calls to the internet?"**
   - Check firewall rules
   - May need to allowlist your middleware IP

4. **"What authentication methods does OXI support for outbound webhooks?"**
   - None (just POST)
   - Basic Auth
   - API Key in header
   - Custom signature

5. **"Can you provide a sample OXI XML message?"**
   - For new reservation
   - For check-in
   - For profile update

---

## Cost Update

### Original Estimate (Webhook-only)
- Lambda + SQS + API Gateway: ~$1-2/month

### Updated Estimate (OXI + Middleware)
- Middleware EC2 t3.micro: ~$7.50/month
- Lambda + SQS + API Gateway: ~$1-2/month
- **Total: ~$8.50-10/month**

Still very cost-effective!

---

## Conclusion

**Is OXI like an event bus you can listen to?**

Sort of! It's a **queue-based system** that can:
- ✅ POST messages to your HTTP endpoint (recommended)
- ⚠️ Be polled for messages (alternative)
- ⚠️ Be consumed via Oracle AQ listener (complex)

**Recommended approach:** Configure OXI to POST to your middleware endpoint.

**This is similar to your current webhook design**, just with one additional hop for XML parsing.

**Architecture complexity:** Low to Medium
**Development time:** 2-3 weeks
**Monthly cost:** ~$10
**Confidence:** High (OXI POST is a standard pattern)

---

## Sources

- [Oracle: OPERA Xchange Interface (OXI)](https://docs.oracle.com/cd/F29336_01/doc.201/f27480/c_opera_xchange_interface_oxi.htm)
- [Oracle: Messages To External System](https://docs.oracle.com/cd/E98457_01/opera_5_6_core_help/messages_to_external_system_oxi.htm)
- [Oracle: Communication Method Setup OXI](https://docs.oracle.com/cd/E98457_01/opera_5_6_core_help/communication_method_setup_oxi.htm)
- [Oracle: External System & Business Events Setup for OXI](https://docs.oracle.com/cd/E98457_01/opera_5_6_core_help/opera_external_system_and_business_events_setup_oxi.htm)
