import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { SQSClient } from '@aws-sdk/client-sqs';
import { notification, reservation } from './fixtures';

// Read at module load, so set before importing the handler.
// OPERA_SECRET_NAME stays unset: no signature check and no call to AWS.
process.env.SQS_QUEUE_URL = 'https://sqs.example.com/queue';
delete process.env.OPERA_SECRET_NAME;

let sent: any[] = [];
SQSClient.prototype.send = (async (command: any) => { sent.push(command.input); }) as any;

async function post(body: string) {
  const { handler } = await import('../src/receiver/handler');
  return handler({ body, headers: {}, requestContext: { requestId: 'req-1' } } as any);
}

beforeEach(() => { sent = []; });

test('a numeric reservation ID is sent to SQS as a string', async () => {
  const response = await post(notification(reservation({ ids: '<HotelReservationID ResID_Value="12345"/>' })));
  assert.equal(response.statusCode, 200);
  assert.equal(JSON.parse(response.body).reservationId, '12345');
  assert.equal(sent.length, 1);
  assert.strictEqual(sent[0].MessageAttributes.reservationId.StringValue, '12345');
});

test('each reservation in a message is queued on its own', async () => {
  const response = await post(notification(
    reservation() + reservation({ ids: '<HotelReservationID ResID_Value="R2"/>' })
  ));
  assert.equal(response.statusCode, 200);
  assert.deepEqual(sent.map(m => JSON.parse(m.MessageBody).operaEvent.reservationId), ['R1', 'R2']);
});

test('a message without a reservation ID is rejected and nothing is queued', async () => {
  for (const body of [
    notification(reservation({ ids: '' })),
    notification(reservation() + reservation({ ids: '' })),
    '<OTA_ProfileNotifRQ><Profile><Customer/><Customer/></Profile></OTA_ProfileNotifRQ>',
    '<SomethingElse><Note>hello</Note></SomethingElse>'
  ]) {
    const response = await post(body);
    assert.equal(response.statusCode, 400, body);
  }
  assert.equal(sent.length, 0);
});

test('a JSON event is still queued', async () => {
  const response = await post(JSON.stringify({ eventType: 'reservation.created', reservationId: 'J1' }));
  assert.equal(response.statusCode, 200);
  assert.equal(JSON.parse(response.body).reservationId, 'J1');
  assert.equal(sent.length, 1);
});

test('a numeric reservation ID in a JSON event is sent to SQS as a string', async () => {
  const response = await post(JSON.stringify({ eventType: 'reservation.created', reservationId: 12345 }));
  assert.equal(response.statusCode, 200);
  assert.equal(sent.length, 1);
  assert.strictEqual(sent[0].MessageAttributes.reservationId.StringValue, '12345');
  assert.strictEqual(JSON.parse(sent[0].MessageBody).operaEvent.reservationId, '12345');
});
