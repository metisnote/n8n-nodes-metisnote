import { createHmac, timingSafeEqual } from 'crypto';

const TOLERANCE_MS = 5 * 60_000;

/**
 * Whether a webhook came from Metis: X-Metis-Signature is `sha256=` and the HMAC-SHA256 of
 * `timestamp + "." + raw body` with the signing secret, the timestamp in seconds (server/webhooks.ts). Old timestamps
 * are refused so a captured request can't be replayed later.
 */
export function verifySignature(
	secret: string,
	timestamp: string | undefined,
	signature: string | undefined,
	rawBody: Buffer | string,
	now = Date.now(),
): boolean {
	if (!secret || !timestamp || !signature?.startsWith('sha256=')) return false;
	if (!/^\d+$/.test(timestamp) || Math.abs(now - Number(timestamp) * 1000) > TOLERANCE_MS) return false;
	const expected = createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest();
	const given = Buffer.from(signature.slice('sha256='.length), 'hex');
	return given.length === expected.length && timingSafeEqual(given, expected);
}
