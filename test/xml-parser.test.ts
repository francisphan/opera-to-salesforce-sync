import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOxiXml } from '../src/shared/xml-parser';
import { customer, guest, notification, reservation } from './fixtures';

test('an XML declaration does not hide the message', () => {
  const [event] = parseOxiXml(`<?xml version="1.0" encoding="UTF-8"?>\n${notification(reservation())}`);
  assert.equal(event.eventType, 'reservation.created');
  assert.equal(event.reservationId, 'R1');
  assert.equal(event.guestName, 'Jo Doe');
});

test('identifiers, phones and postcodes keep their exact text', () => {
  const [event] = parseOxiXml(notification(reservation({
    ids: '<HotelReservationID ResID_Value="0012345"/>',
    guests: guest(customer({
      extra: '<Telephone PhoneNumber="+5402615550123"/><Address><PostalCode>02139</PostalCode></Address>'
    }))
  })));
  assert.equal(event.reservationId, '0012345');
  assert.equal(event.phone, '+5402615550123');
  assert.equal(event.address?.postalCode, '02139');
});

test('elements that carry attributes are read as text', () => {
  const [event] = parseOxiXml(notification(reservation({
    guests: guest(customer({
      email: '<Email EmailType="1">jo@example.com</Email>',
      extra: '<Address><StateProv StateCode="NY">New York</StateProv><CountryName Code="US">USA</CountryName></Address>'
    }))
  })));
  assert.equal(event.email, 'jo@example.com');
  assert.equal(event.address?.state, 'New York');
  assert.equal(event.address?.country, 'USA');
});

test('two guests: the primary guest is used, else the first', () => {
  const first = customer({ given: 'Ann', email: '<Email>ann@example.com</Email>' });
  const second = customer({ given: 'Jo' });

  const [unmarked] = parseOxiXml(notification(reservation({ guests: guest(first) + guest(second) })));
  assert.equal(unmarked.guestName, 'Ann Doe');
  assert.equal(unmarked.email, 'ann@example.com');

  const [marked] = parseOxiXml(notification(reservation({
    guests: guest(first) + guest(second, 'PrimaryIndicator="true"')
  })));
  assert.equal(marked.guestName, 'Jo Doe');
  assert.equal(marked.email, 'jo@example.com');
});

test('two reservation IDs: the reservation-type ID is used, else the first', () => {
  const [typed] = parseOxiXml(notification(reservation({
    ids: '<HotelReservationID ResID_Type="10" ResID_Value="H9"/><HotelReservationID ResID_Type="14" ResID_Value="R1"/>'
  })));
  assert.equal(typed.reservationId, 'R1');

  const [untyped] = parseOxiXml(notification(reservation({
    ids: '<HotelReservationID ResID_Value="A1"/><HotelReservationID ResID_Value="B2"/>'
  })));
  assert.equal(untyped.reservationId, 'A1');
});

test('two reservations give two events', () => {
  const events = parseOxiXml(notification(
    reservation() + reservation({
      ids: '<HotelReservationID ResID_Value="R2"/>',
      guests: guest(customer({ given: 'Ann' }))
    })
  ));
  assert.deepEqual(events.map(e => [e.reservationId, e.guestName]), [['R1', 'Jo Doe'], ['R2', 'Ann Doe']]);
});

test('other repeated elements do not lose the guest or the stay', () => {
  const [event] = parseOxiXml(notification(reservation({
    guests: `<ResGuest><Profiles>
      <ProfileInfo><Profile><CompanyInfo><CompanyName>Example Travel</CompanyName></CompanyInfo></Profile></ProfileInfo>
      <ProfileInfo><Profile>${customer({
        extra: '<Telephone PhoneNumber="111"/><Telephone PhoneNumber="222"/>' +
          '<Address><AddressLine>1 Main St</AddressLine><AddressLine>Floor 2</AddressLine></Address>'
      })}</Profile></ProfileInfo>
    </Profiles></ResGuest>`,
    stays: '<RoomStay><TimeSpan Start="2024-01-15" End="2024-01-20"/><RoomTypes><RoomType RoomTypeCode="KING"/></RoomTypes></RoomStay>' +
      '<RoomStay><TimeSpan Start="2024-01-20" End="2024-01-22"/></RoomStay>'
  })));
  assert.equal(event.guestName, 'Jo Doe');
  assert.equal(event.phone, '111');
  assert.equal(event.address?.street, '1 Main St\nFloor 2');
  assert.equal(event.checkInDate, '2024-01-15');
  assert.equal(event.roomType, 'KING');
});

test('a profile notification takes its ID from the Customer or the Profile', () => {
  const inner = '<PersonName><GivenName>Jo</GivenName><Surname>Doe</Surname></PersonName>';
  const [onCustomer] = parseOxiXml(
    `<OTA_ProfileNotifRQ><Profile><Customer ProfileID="007">${inner}</Customer></Profile></OTA_ProfileNotifRQ>`);
  assert.equal(onCustomer.reservationId, '007');
  assert.equal(onCustomer.guestName, 'Jo Doe');

  const [onProfile] = parseOxiXml(
    `<OTA_ProfileNotifRQ><Profile ProfileID="008"><Customer>${inner}</Customer></Profile></OTA_ProfileNotifRQ>`);
  assert.equal(onProfile.reservationId, '008');
});
