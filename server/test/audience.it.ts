import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { signToken, startApp, tokens, type TestContext } from './helpers.ts';

let t: TestContext;
const own = (tenantId = 1) =>
	signToken({ aud: ['befragungen'], sub: 'addon:befragungen', roles: ['addon'], tenantId });

const ids = async (query: string, token = own()) =>
	(await t.call('GET', `/internal/audience?${query}`, token)).body.userIds;

const release = (
	asker: string,
	tool: string,
	at: string,
	by = 'consultant-1',
	withdrawn: string | null = null
) =>
	t.pool.query(
		'INSERT INTO releases (tenant_id, asker_id, tool, released_by, released_at, withdrawn_at) VALUES (1, ?, ?, ?, ?, ?)',
		[asker, tool, by, new Date(at), withdrawn && new Date(withdrawn)]
	);

const use = (owner: string, tool: string, first: string, last: string) =>
	t.pool.query(
		`INSERT INTO entries (id, tenant_id, owner_id, tool, kind, data, created_at, updated_at)
		VALUES (UUID(), 1, ?, ?, 'answer', '{}', ?, ?)`,
		[owner, tool, new Date(first), new Date(last)]
	);

beforeAll(async () => {
	t = await startApp(['befragungen']);
	await release('a-unused', 'balance', '2026-11-01T10:00:00Z');
	await release('b-used', 'balance', '2026-11-05T10:00:00Z', 'consultant-2');
	await use('b-used', 'balance', '2026-11-06T10:00:00Z', '2026-11-06T10:00:00Z');
	await use('b-used', 'balance', '2026-11-08T10:00:00Z', '2026-11-12T10:00:00Z');
	await release('c-withdrawn', 'balance', '2026-11-01T10:00:00Z', 'consultant-1', '2026-11-02T10:00:00Z');
	await release('d-goals', 'goals', '2026-11-01T10:00:00Z');
	await use('demo:consultant-1', 'balance', '2026-11-06T10:00:00Z', '2026-11-06T10:00:00Z');
});
afterAll(async () => {
	await t.close();
});

describe('audience of an evaluation', () => {
	it('finds clients with a released tool they do or do not use', async () => {
		expect(await ids('role=asker&tool=balance&released=true')).toEqual(['a-unused', 'b-used']);
		expect(await ids('role=asker&tool=balance&released=true&used=false')).toEqual(['a-unused']);
		expect(await ids('role=asker&tool=balance&released=true&releasedUntil=2026-11-02T00:00:00Z')).toEqual([
			'a-unused'
		]);
		expect(await ids('role=asker&used=true')).toEqual(['b-used']);
		expect(await ids('role=asker&tool=goals&tool=balance&released=true')).toEqual([
			'a-unused',
			'b-used',
			'd-goals'
		]);
	});

	it('finds clients by the first and the last use', async () => {
		expect(
			await ids('role=asker&firstUsedFrom=2026-11-06T00:00:00Z&firstUsedUntil=2026-11-07T00:00:00Z')
		).toEqual(['b-used']);
		expect(await ids('role=asker&firstUsedFrom=2026-11-07T00:00:00Z')).toEqual([]);
		expect(await ids('role=asker&lastUsedFrom=2026-11-12T00:00:00Z')).toEqual(['b-used']);
	});

	it('finds counsellors who released a tool', async () => {
		expect(await ids('role=consultant')).toEqual(['consultant-1', 'consultant-2']);
		expect(await ids('role=consultant&tool=goals')).toEqual(['consultant-1']);
	});

	it('answers in pages and only for the Träger of the token', async () => {
		const first = await t.call('GET', '/internal/audience?role=asker&released=true&limit=2', own());
		expect(first.body).toEqual({ userIds: ['a-unused', 'b-used'], next: 'b-used' });
		const second = await t.call(
			'GET',
			'/internal/audience?role=asker&released=true&limit=2&after=b-used',
			own()
		);
		expect(second.body).toEqual({ userIds: ['d-goals'], next: null });
		expect(await ids('role=asker', own(2))).toEqual([]);
	});

	it('refuses users, its own tokens and criteria it does not know', async () => {
		const status = async (query: string, token: string) =>
			(await t.call('GET', `/internal/audience?${query}`, token)).status;
		const counsellor = signToken({ aud: ['befragungen'], sub: 'consultant-1', roles: ['consultant'] });
		expect(await status('role=asker', counsellor)).toBe(403);
		expect(await status('role=asker', tokens.counsellor())).toBe(403);
		expect(await status('role=asker&unknown=1', own())).toBe(400);
		expect(await status('role=consultant&used=true', own())).toBe(400);
		expect(await status('role=asker&tool=nothing', own())).toBe(404);
	});
});
