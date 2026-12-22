/**
 * XML Parser for OPERA OXI Messages
 * Converts OXI XML format to OperaEvent JSON format
 */

import { XMLParser } from 'fast-xml-parser';
import { OperaAddress, OperaEvent } from './types';
import { logger } from './logger';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  // Keep every value as text: IDs, phones and postcodes are not numbers
  parseAttributeValue: false,
  parseTagValue: false,
  ignoreDeclaration: true,
  ignorePiTags: true,
  trimValues: true
});

/**
 * The parser returns an array only when an element is repeated
 */
function asArray(value: any): any[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

/**
 * Text of an element, or of its first occurrence if repeated.
 * An element with attributes is parsed as an object with its text in '#text'.
 */
function text(value: any): string {
  const first = asArray(value)[0];
  return (typeof first === 'object' ? first?.['#text'] : first) || '';
}

/**
 * Parse OXI XML message and convert to OperaEvents, one per reservation or profile.
 * reservationId is empty when the message has none; the receiver rejects those.
 *
 * OXI XML structure (typical):
 * <OTA_HotelResNotifRQ>
 *   <HotelReservations>
 *     <HotelReservation>
 *       <ResGlobalInfo>
 *         <HotelReservationIDs>
 *           <HotelReservationID ResID_Value="12345"/>
 *         </HotelReservationIDs>
 *       </ResGlobalInfo>
 *       <ResGuests>
 *         <ResGuest>
 *           <Profiles>
 *             <ProfileInfo>
 *               <Profile>
 *                 <Customer>
 *                   <PersonName>
 *                     <GivenName>John</GivenName>
 *                     <Surname>Doe</Surname>
 *                   </PersonName>
 *                   <Email>john.doe@example.com</Email>
 *                   <Telephone PhoneNumber="1234567890"/>
 *                   <Address>
 *                     <AddressLine>123 Main St</AddressLine>
 *                     <CityName>New York</CityName>
 *                     <StateProv>NY</StateProv>
 *                     <PostalCode>10001</PostalCode>
 *                     <CountryName>USA</CountryName>
 *                   </Address>
 *                 </Customer>
 *               </Profile>
 *             </ProfileInfo>
 *           </Profiles>
 *         </ResGuest>
 *       </ResGuests>
 *       <RoomStays>
 *         <RoomStay>
 *           <TimeSpan Start="2024-01-15" End="2024-01-20"/>
 *           <RoomTypes>
 *             <RoomType RoomTypeCode="KING"/>
 *           </RoomTypes>
 *         </RoomStay>
 *       </RoomStays>
 *     </HotelReservation>
 *   </HotelReservations>
 * </OTA_HotelResNotifRQ>
 */
export function parseOxiXml(xmlString: string): OperaEvent[] {
  try {
    const parsed = xmlParser.parse(xmlString);

    // Log the parsed structure for debugging
    logger.info('Parsed OXI XML structure', {
      rootKeys: Object.keys(parsed),
      sample: JSON.stringify(parsed).substring(0, 500)
    });

    // Determine the root element (OXI uses different message types)
    const rootKey = Object.keys(parsed)[0];
    const root = parsed[rootKey];

    // Extract based on OTA message type
    if (rootKey.includes('HotelResNotif')) {
      const reservations = asArray(root.HotelReservations?.HotelReservation);
      if (reservations.length === 0) {
        throw new Error('No HotelReservation found in message');
      }
      return reservations.map(reservation => parseHotelReservation(reservation, root));
    } else if (rootKey.includes('ProfileNotif')) {
      const profiles = asArray(root.Profile);
      if (profiles.length === 0) {
        throw new Error('No Profile found in message');
      }
      return profiles.map(parseProfile);
    } else {
      // Generic fallback - try to extract common fields
      return [parseGenericOxiMessage(root, rootKey)];
    }

  } catch (error) {
    logger.error('Failed to parse OXI XML', error);
    throw new Error(`XML parsing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Parse one HotelReservation of a Hotel Reservation Notification (most common for reservations)
 */
function parseHotelReservation(reservation: any, root: any): OperaEvent {
  try {
    // Extract reservation ID: OTA ID type 14 is "Reservation", otherwise take the first
    const ids = asArray(reservation.ResGlobalInfo?.HotelReservationIDs?.HotelReservationID)
      .filter(id => id?.['@_ResID_Value']);
    const reservationId =
      (ids.find(id => id['@_ResID_Type'] === '14') || ids[0])?.['@_ResID_Value'] ||
      reservation['@_ResID_Value'] ||
      '';

    // Extract guest information: the guest marked primary, otherwise the first
    const guests = asArray(reservation.ResGuests?.ResGuest);
    const primaryGuest =
      guests.find(g => ['true', '1'].includes(g?.['@_PrimaryIndicator'])) || guests[0];
    // A guest can also carry company or travel agent profiles, which have no Customer
    const guest = asArray(primaryGuest?.Profiles?.ProfileInfo)
      .map(info => info?.Profile?.Customer)
      .find(customer => customer);
    const personName = asArray(guest?.PersonName)[0];
    const firstName = text(personName?.GivenName);
    const surname = text(personName?.Surname);
    const guestName = `${firstName} ${surname}`.trim() || 'Unknown Guest';

    // Extract contact information
    const email = text(guest?.Email);
    const telephone = asArray(guest?.Telephone)[0];
    const phone = telephone?.['@_PhoneNumber'] || text(telephone?.PhoneNumber);

    // Extract address
    const address = parseAddress(guest?.Address);

    // Extract room stay information
    const roomStay = asArray(reservation.RoomStays?.RoomStay)[0];
    const timeSpan = roomStay?.TimeSpan;
    const checkInDate = timeSpan?.['@_Start'] || '';
    const checkOutDate = timeSpan?.['@_End'] || '';
    const roomType = asArray(roomStay?.RoomTypes?.RoomType)[0]?.['@_RoomTypeCode'] || '';

    // Extract hotel ID
    const hotelId =
      text(reservation.ResGlobalInfo?.HotelCode) ||
      reservation['@_HotelCode'] ||
      root['@_HotelCode'] ||
      '';

    // Determine event type based on message attributes or status
    const resStatus = reservation['@_ResStatus'] || 'reserved';
    const eventType = mapResStatusToEventType(resStatus);

    const operaEvent: OperaEvent = {
      eventType,
      reservationId,
      timestamp: new Date().toISOString(),
      hotelId,
      guestName,
      firstName,
      lastName: surname,
      email,
      phone,
      address,
      checkInDate,
      checkOutDate,
      roomType
    };

    logger.info('Parsed OXI reservation', {
      reservationId,
      eventType,
      guestName
    });

    return operaEvent;

  } catch (error) {
    logger.error('Failed to parse HotelReservationNotification', error);
    throw error;
  }
}

/**
 * Parse one Profile of a Profile Notification (guest profile updates)
 */
function parseProfile(root: any): OperaEvent {
  try {
    const profile = asArray(root?.Customer)[0];
    if (!profile) {
      throw new Error('No Profile found in message');
    }

    const personName = asArray(profile.PersonName)[0];
    const firstName = text(personName?.GivenName);
    const surname = text(personName?.Surname);
    const guestName = `${firstName} ${surname}`.trim() || 'Unknown Guest';

    const email = text(profile.Email);
    const phone = asArray(profile.Telephone)[0]?.['@_PhoneNumber'] || '';

    const address = parseAddress(profile.Address);

    const profileId = profile['@_ProfileID'] || root['@_ProfileID'] || '';

    return {
      eventType: 'profile.updated',
      reservationId: profileId,
      timestamp: new Date().toISOString(),
      guestName,
      firstName,
      lastName: surname,
      email,
      phone,
      address
    };

  } catch (error) {
    logger.error('Failed to parse ProfileNotification', error);
    throw error;
  }
}

/**
 * Parse the first Address of a Customer
 */
function parseAddress(value: any): OperaAddress | undefined {
  const address = asArray(value)[0];
  return address ? {
    street: asArray(address.AddressLine).map(text).filter(Boolean).join('\n'),
    city: text(address.CityName),
    state: text(address.StateProv),
    postalCode: text(address.PostalCode),
    country: text(address.CountryName)
  } : undefined;
}

/**
 * Generic parser for unknown OXI message types
 */
function parseGenericOxiMessage(root: any, messageType: string): OperaEvent {
  logger.warn('Using generic OXI parser - message type not specifically handled', { messageType });

  // Try to extract common fields from various locations
  const reservationId =
    text(root.ReservationID) ||
    root['@_ReservationID'] ||
    root['@_ID'] ||
    '';

  return {
    eventType: 'generic.event',
    reservationId,
    timestamp: new Date().toISOString(),
    guestName: 'See raw XML for details',
    // Include the entire parsed object for manual review
    rawData: root
  };
}

/**
 * Map OPERA reservation status to event type
 */
function mapResStatusToEventType(status: string): string {
  const statusMap: Record<string, string> = {
    'reserved': 'reservation.created',
    'modified': 'reservation.updated',
    'cancelled': 'reservation.cancelled',
    'checkedin': 'reservation.checkedin',
    'checkedout': 'reservation.checkedout',
    'noshow': 'reservation.noshow'
  };

  return statusMap[status.toLowerCase()] || 'reservation.created';
}

/**
 * Detect if content is XML
 */
export function isXml(content: string): boolean {
  const trimmed = content.trim();
  return trimmed.startsWith('<') && trimmed.includes('>');
}
