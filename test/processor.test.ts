import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import { SalesforceClient } from '../src/processor/salesforce';
import { handler } from '../src/processor/handler';

// No AWS and no Salesforce: the secret and the client's two calls are stubbed
process.env.SALESFORCE_SECRET_NAME = 'test';
SecretsManagerClient.prototype.send = (async () => ({
  SecretString: JSON.stringify({ instanceUrl: 'https://sf.example.com', clientId: 'x', clientSecret: 'x', refreshToken: 'x' })
})) as any;

let attempted: string[] = [];
SalesforceClient.prototype.connect = async () => {};
SalesforceClient.prototype.createAccount = async (account) => {
  attempted.push(account.Name);
  if (account.Name === 'THROWS') throw new Error('network');
  const success = account.Name !== 'BAD';
  return { id: success ? '001' : '', success, errors: success ? [] : ['rejected'] };
};

function batch(...names: string[]): any {
  return {
    Records: names.map(name => ({
      messageId: `m-${name}`,
      body: name === 'NOT JSON' ? '{' : JSON.stringify({
        operaEvent: { eventType: 'reservation.created', reservationId: name, guestName: name }
      })
    }))
  };
}

beforeEach(() => { attempted = []; });

test('only the failed records are returned for redelivery, and the rest are processed', async () => {
  const result = await handler(batch('A', 'BAD', 'THROWS', 'NOT JSON', 'C'));
  assert.deepEqual(attempted, ['A', 'BAD', 'THROWS', 'C']);
  assert.deepEqual(result, {
    batchItemFailures: [
      { itemIdentifier: 'm-BAD' },
      { itemIdentifier: 'm-THROWS' },
      { itemIdentifier: 'm-NOT JSON' }
    ]
  });
});

test('a clean batch reports no failures', async () => {
  assert.deepEqual(await handler(batch('A', 'B')), { batchItemFailures: [] });
});

test('a batch that fails completely throws, so the Lambda Errors alarm still sees an outage', async () => {
  await assert.rejects(handler(batch('BAD', 'THROWS')));
  assert.deepEqual(attempted, ['BAD', 'THROWS']);
});
