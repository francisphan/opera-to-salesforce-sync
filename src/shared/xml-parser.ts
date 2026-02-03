/**
 * XML Parser for OPERA OXI Messages
 * Converts OXI XML format to OperaEvent JSON format
 */

import { XMLParser } from 'fast-xml-parser';
import { OperaEvent } from './types';
import { logger } from './logger';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  parseAttributeValue: true,
  trimValues: true
});

/**
 * Parse OXI XML message and convert to OperaEvent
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
export function parseOxiXml(xmlString: string): OperaEvent {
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
      return parseHotelReservationNotification(root);
    } else if (rootKey.includes('ProfileNotif')) {
      return parseProfileNotification(root);
    } else {
      // Generic fallback - try to extract common fields
      return parseGenericOxiMessage(root, rootKey);
    }

  } catch (error) {
    logger.error('Failed to parse OXI XML', error);
    throw new Error(`XML parsing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Parse Hotel Reservation Notification (most common for reservations)
 */
function parseHotelReservationNotification(root: any): OperaEvent {
  try {
    const reservation = root.HotelReservations?.HotelReservation;
    if (!reservation) {
      throw new Error('No HotelReservation found in message');
    }

    // Extract reservation ID
    const reservationId =
      reservation.ResGlobalInfo?.HotelReservationIDs?.HotelReservationID?.['@_ResID_Value'] ||
      reservation['@_ResID_Value'] ||
      'UNKNOWN';

    // Extract guest information
    const guest = reservation.ResGuests?.ResGuest?.Profiles?.ProfileInfo?.Profile?.Customer;
    const personName = guest?.PersonName;
    const firstName = personName?.GivenName || '';
    const surname = personName?.Surname || '';
    const guestName = `${firstName} ${surname}`.trim() || 'Unknown Guest';

    // Extract contact information
    const email = guest?.Email || guest?.Email?.['#text'] || '';
    const phone = guest?.Telephone?.['@_PhoneNumber'] || guest?.Telephone?.PhoneNumber || '';

    // Extract address
    const address = guest?.Address ? {
      street: guest.Address.AddressLine || '',
      city: guest.Address.CityName || '',
      state: guest.Address.StateProv || '',
      postalCode: guest.Address.PostalCode || '',
      country: guest.Address.CountryName || ''
    } : undefined;

    // Extract room stay information
    const roomStay = reservation.RoomStays?.RoomStay;
    const timeSpan = roomStay?.TimeSpan;
    const checkInDate = timeSpan?.['@_Start'] || '';
    const checkOutDate = timeSpan?.['@_End'] || '';
    const roomType = roomStay?.RoomTypes?.RoomType?.['@_RoomTypeCode'] || '';

    // Extract hotel ID
    const hotelId =
      reservation.ResGlobalInfo?.HotelCode ||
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
 * Parse Profile Notification (guest profile updates)
 */
function parseProfileNotification(root: any): OperaEvent {
  try {
    const profile = root.Profile?.Customer;
    if (!profile) {
      throw new Error('No Profile found in message');
    }

    const personName = profile.PersonName;
    const firstName = personName?.GivenName || '';
    const surname = personName?.Surname || '';
    const guestName = `${firstName} ${surname}`.trim() || 'Unknown Guest';

    const email = profile.Email || '';
    const phone = profile.Telephone?.['@_PhoneNumber'] || '';

    const address = profile.Address ? {
      street: profile.Address.AddressLine || '',
      city: profile.Address.CityName || '',
      state: profile.Address.StateProv || '',
      postalCode: profile.Address.PostalCode || '',
      country: profile.Address.CountryName || ''
    } : undefined;

    const profileId = profile['@_ProfileID'] || 'UNKNOWN';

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
 * Generic parser for unknown OXI message types
 */
function parseGenericOxiMessage(root: any, messageType: string): OperaEvent {
  logger.warn('Using generic OXI parser - message type not specifically handled', { messageType });

  // Try to extract common fields from various locations
  const reservationId =
    root.ReservationID ||
    root['@_ReservationID'] ||
    root['@_ID'] ||
    'UNKNOWN';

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
