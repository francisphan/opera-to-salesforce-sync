# OPERA 5.6 OXI XML Support

## Overview

The integration now supports **both** OPERA Cloud (JSON webhooks) and OPERA 5.6 On-Premises with OXI (XML messages).

## Supported Formats

### ✅ JSON (OPERA Cloud)
```json
{
  "eventType": "reservation.created",
  "reservationId": "12345",
  "guestName": "John Doe",
  "email": "john.doe@example.com",
  "phone": "+1234567890"
}
```

### ✅ XML (OPERA 5.6 OXI)
```xml
<OTA_HotelResNotifRQ>
  <HotelReservations>
    <HotelReservation>
      <ResGlobalInfo>
        <HotelReservationIDs>
          <HotelReservationID ResID_Value="12345"/>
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
</OTA_HotelResNotifRQ>
```

---

## How It Works

### Automatic Format Detection

The receiver Lambda automatically detects the format:

1. **Content-Type header** check:
   - `application/json` → Parse as JSON
   - `application/xml` or `text/xml` → Parse as XML

2. **Body inspection** (fallback):
   - Starts with `<` → Parse as XML
   - Otherwise → Parse as JSON

### XML Parsing

The XML parser (`src/shared/xml-parser.ts`) supports:

- ✅ **HotelReservationNotification** (OTA_HotelResNotifRQ)
- ✅ **ProfileNotification** (OTA_ProfileNotifRQ)
- ✅ **Generic messages** (fallback with raw data)

All XML is converted to the standard `OperaEvent` JSON format before queueing to SQS.

---

## OPERA 5.6 OXI Configuration

### Step 1: Configure OXI to POST to Lambda Function URL

In your OPERA 5.6 OXI configuration:

1. **Create External System**
   - Name: "Salesforce Sync"
   - Type: HTTP/HTTPS
   - URL: Your Lambda Function URL (from SAM deployment)
   - Method: POST
   - Content-Type: application/xml (or text/xml)

2. **Configure Business Events**
   - Reservation Created → Send to Salesforce Sync
   - Reservation Modified → Send to Salesforce Sync
   - Check-in → Send to Salesforce Sync
   - Check-out → Send to Salesforce Sync
   - Profile Updated → Send to Salesforce Sync

3. **Set Message Format**
   - Format: OTA (OpenTravel Alliance) XML
   - Version: 2003B or later

### Step 2: Optional - Configure Signature Verification

If OXI supports HMAC signatures:

1. Generate a signature key
2. Configure it in OXI
3. Store it in AWS Secrets Manager:
   ```bash
   aws secretsmanager update-secret \
     --secret-id opera-sync/opera \
     --secret-string '{"webhookSignatureKey":"your-key-here"}' \
     --region us-east-1
   ```

---

## Testing OXI Integration

### Test with Sample XML

```bash
# Get Lambda Function URL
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
                  <Address>
                    <AddressLine>123 Main St</AddressLine>
                    <CityName>New York</CityName>
                    <StateProv>NY</StateProv>
                    <PostalCode>10001</PostalCode>
                    <CountryName>USA</CountryName>
                  </Address>
                </Customer>
              </Profile>
            </ProfileInfo>
          </Profiles>
        </ResGuest>
      </ResGuests>
      <RoomStays>
        <RoomStay>
          <TimeSpan Start="2024-01-15" End="2024-01-20"/>
          <RoomTypes>
            <RoomType RoomTypeCode="KING"/>
          </RoomTypes>
        </RoomStay>
      </RoomStays>
    </HotelReservation>
  </HotelReservations>
</OTA_HotelResNotifRQ>'
```

Expected response:
```json
{
  "message": "Event received and queued successfully",
  "reservationId": "TEST12345"
}
```

### Verify in CloudWatch Logs

```bash
sam logs -n ReceiverFunction --tail
```

Look for:
```
Detected OXI XML format - parsing as XML
Parsed OXI reservation: { reservationId: 'TEST12345', eventType: 'reservation.created', guestName: 'John Doe' }
Successfully queued OPERA event
```

### Verify in Salesforce

```sql
SELECT Id, Name, Phone, Email__c, Opera_Reservation_Id__c
FROM Account
WHERE Opera_Reservation_Id__c = 'TEST12345'
```

---

## Supported OXI Message Types

### 1. Hotel Reservation Notification (Primary)

**Message Type:** `OTA_HotelResNotifRQ`

**Maps to event types:**
- `ResStatus="reserved"` → `reservation.created`
- `ResStatus="modified"` → `reservation.updated`
- `ResStatus="cancelled"` → `reservation.cancelled`
- `ResStatus="checkedin"` → `reservation.checkedin`
- `ResStatus="checkedout"` → `reservation.checkedout`

**Extracted fields:**
- Reservation ID
- Guest name (first + last)
- Email
- Phone
- Address (street, city, state, postal, country)
- Check-in/check-out dates
- Room type
- Hotel ID

**Repeated elements:**
- Each `HotelReservation` is queued as its own event
- Guest: the `ResGuest` with `PrimaryIndicator="true"`, otherwise the first
- Reservation ID: the `HotelReservationID` with `ResID_Type="14"` (Reservation), otherwise the first
- A message with a reservation that has no ID is rejected with 400 and nothing is queued

### 2. Profile Notification

**Message Type:** `OTA_ProfileNotifRQ`

**Maps to:** `profile.updated`

**Extracted fields:**
- Profile ID (used as reservationId)
- Guest name
- Email
- Phone
- Address

### 3. Generic Messages (Fallback)

For unrecognized message types, the parser:
- Logs a warning
- Attempts to extract common fields (a message without a reservation ID is rejected with 400)
- Includes raw parsed data for manual review
- Maps to: `generic.event`

---

## Architecture

```
OPERA 5.6 OXI
    ↓ (HTTP POST with XML)
Lambda Function URL
    ↓
Receiver Lambda
    ├─ Detect format (XML/JSON)
    ├─ Parse XML → OperaEvent JSON
    ├─ Verify signature (optional)
    └─ Queue to SQS
        ↓
[Rest of pipeline unchanged]
SQS → Processor → Salesforce
```

**Key benefits:**
- ✅ No middleware/EC2 required
- ✅ Automatic format detection
- ✅ Same codebase for Cloud & On-Premises
- ✅ XML parsed and normalized to JSON
- ✅ Rest of pipeline works identically

---

## Troubleshooting

### XML Parsing Errors

**Error:** `XML parsing failed`

**Check:**
1. Verify Content-Type header is set to `application/xml` or `text/xml`
2. Ensure XML is well-formed (no syntax errors)
3. Check CloudWatch logs for parsing details:
   ```bash
   sam logs -n ReceiverFunction --filter "XML"
   ```

### Missing Fields

**Issue:** Guest data not populating in Salesforce

**Check:**
1. Review CloudWatch logs for "Parsed OXI" messages
2. Verify OXI XML structure matches expected format
3. Add custom parsing logic in `xml-parser.ts` if needed

### Signature Verification Failing

**Issue:** All OXI requests return 401

**Fix:**
1. If OXI doesn't support signatures, remove the key from secrets:
   ```bash
   aws secretsmanager update-secret \
     --secret-id opera-sync/opera \
     --secret-string '{"webhookSignatureKey":""}' \
     --region us-east-1
   ```
2. Or configure OXI to send signature headers

---

## Customizing XML Parsing

If your OPERA installation uses custom XML fields:

**Edit:** `src/shared/xml-parser.ts`

**Add custom field extraction:**
```typescript
// In parseHotelReservationNotification()
const customField = reservation.CustomInfo?.MyField || '';

return {
  ...operaEvent,
  customField  // Add to OperaEvent
};
```

**Then update types:**
```typescript
// In src/shared/types.ts
export interface OperaEvent {
  // ... existing fields
  customField?: string;  // Add your field
}
```

**Rebuild and deploy:**
```bash
npm run build
sam build && sam deploy
```

---

## Migration Path

### From OPERA Cloud to OPERA 5.6

1. ✅ No code changes needed
2. ✅ Configure OXI to POST to existing Lambda Function URL
3. ✅ Test with sample XML
4. ✅ Switch OPERA to send events

### From Polling to OXI Push

If you were polling OPERA Web Services (OWS):

1. Remove polling Lambda/EventBridge schedule
2. Configure OXI to POST to Lambda Function URL
3. Test OXI integration
4. Decommission polling infrastructure

---

## Dependencies

- **fast-xml-parser** v4.5.0 - XML parsing library
- Zero additional AWS services
- Zero additional cost

---

## Performance

- **XML parsing overhead:** ~10-50ms per message
- **No impact** on overall processing time
- **Same Lambda timeout/memory** as JSON processing

---

## References

- [OXI Documentation](https://docs.oracle.com/en/industries/hospitality/integration-platform/ohipu/c_opera_xchange_interface_oxi.htm)
- [OpenTravel Alliance (OTA) Specs](https://www.opentraveldevelopersnetwork.com/)
- [fast-xml-parser](https://github.com/NaturalIntelligence/fast-xml-parser)
