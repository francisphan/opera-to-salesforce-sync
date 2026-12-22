/**
 * Builders for sample OXI messages (invented people only)
 */

export function customer({ given = 'Jo', email = '<Email>jo@example.com</Email>', extra = '' } = {}): string {
  return `<Customer><PersonName><GivenName>${given}</GivenName><Surname>Doe</Surname></PersonName>${email}${extra}</Customer>`;
}

export function guest(customerXml = customer(), attributes = ''): string {
  return `<ResGuest ${attributes}><Profiles><ProfileInfo><Profile>${customerXml}</Profile></ProfileInfo></Profiles></ResGuest>`;
}

export function reservation({
  ids = '<HotelReservationID ResID_Value="R1"/>',
  guests = guest(),
  stays = ''
} = {}): string {
  return `<HotelReservation ResStatus="reserved">
    <ResGlobalInfo><HotelReservationIDs>${ids}</HotelReservationIDs></ResGlobalInfo>
    <ResGuests>${guests}</ResGuests>
    <RoomStays>${stays}</RoomStays>
  </HotelReservation>`;
}

export function notification(reservations: string): string {
  return `<OTA_HotelResNotifRQ xmlns="http://www.opentravel.org/OTA/2003/05"><HotelReservations>${reservations}</HotelReservations></OTA_HotelResNotifRQ>`;
}
