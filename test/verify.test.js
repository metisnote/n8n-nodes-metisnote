// Runs against the build: npm run build && npm test
const { test } = require('node:test');
const assert = require('node:assert');
const { createHmac } = require('node:crypto');
const { verifySignature } = require('../dist/nodes/MetisTrigger/verify.js');

const secret = 'whsec_test';
const body = '{"type":"row.created","row":{"id":"row_1"}}';
const now = 1_800_000_000_000;
const ts = String(now / 1000);
const sign = (t, b) => `sha256=${createHmac('sha256', secret).update(`${t}.${b}`).digest('hex')}`;

test('accepts what the Metis server signs', () => assert.ok(verifySignature(secret, ts, sign(ts, body), Buffer.from(body), now)));
test('refuses a changed body', () => assert.ok(!verifySignature(secret, ts, sign(ts, body), body + ' ', now)));
test('refuses the wrong secret', () => assert.ok(!verifySignature('whsec_other', ts, sign(ts, body), body, now)));
test('refuses an old timestamp', () => assert.ok(!verifySignature(secret, ts, sign(ts, body), body, now + 10 * 60_000)));
test('refuses no secret or no header', () => {
	assert.ok(!verifySignature('', ts, sign(ts, body), body, now));
	assert.ok(!verifySignature(secret, ts, undefined, body, now));
	assert.ok(!verifySignature(secret, ts, 'sha256=zz', body, now));
});
