import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CounsellorClient } from '../../shared/api.ts';
import type { HostContext } from '../src/host.ts';
import { signToken, startApp, tokens, type TestContext } from './helpers.ts';

let t: TestContext;

const caseToken = (askerId: string, sessionId: number, counsellor = 'consultant-1') =>
	tokens.counsellor(askerId, counsellor, { sessionId, agencyId: 10 });
const navToken = (counsellor = 'consultant-1') => tokens.counsellor(null, counsellor);
const answer = (text: string) => ({ data: { text } });

/** Sessions per counsellor and client, and the client profile the host shows in a case. */
const sessions = [
	{ id: 4711, agencyId: 10, consultantId: 'consultant-1', askerId: 'asker-1' },
	{ id: 4712, agencyId: 10, consultantId: 'consultant-1', askerId: 'asker-3' },
	{ id: 4800, agencyId: 10, consultantId: 'consultant-2', askerId: 'asker-2' }
];
const profiles: Record<string, string> = { 'asker-1': 'Mona', 'asker-2': 'Kai' };

const settle = async () => {
	await t.core.directory.settled();
	await t.core.notifier.settled();
};

const clients = async (token = navToken()): Promise<CounsellorClient[]> => {
	t.clock.advance(31_000);
	const response = await t.call('GET', '/api/counsellor/clients', token);
	expect(response.status).toBe(200);
	return response.body.clients;
};

beforeAll(async () => {
	t = await startApp();
	t.host.contextFor = (claims, subject): HostContext => {
		const ref = (session: (typeof sessions)[number]) => ({
			id: session.id,
			agencyId: session.agencyId,
			consultantId: session.consultantId
		});
		if (subject === 'asker') {
			const session = sessions.find((candidate) => candidate.id === claims.sessionId);
			return {
				sessions: sessions.filter((candidate) => candidate.askerId === claims.askerId).map(ref),
				clientProfile: session && {
					sessionId: session.id,
					username: `user_${session.askerId}`,
					displayName: profiles[session.askerId] ?? null
				}
			};
		}
		const own = sessions.filter(
			(candidate) => candidate.consultantId === claims.sub || candidate.askerId === claims.sub
		);
		return { sessions: own.map(ref) };
	};
});
afterAll(async () => {
	await t.close();
});

describe('my clients outside a case', () => {
	it('is for counsellors only and empty before any case was opened', async () => {
		expect((await t.call('GET', '/api/counsellor/clients', tokens.asker())).status).toBe(403);
		expect(await clients()).toEqual([]);
	});

	it('lists a client once a tool is released, named as in the client profile of the case', async () => {
		await t.call('POST', '/api/case/tools/release', caseToken('asker-1', 4711), {
			tools: ['goals', 'balance']
		});
		await settle();
		const [client, ...others] = await clients();
		expect(others).toEqual([]);
		expect(client).toMatchObject({ sessionId: 4711, name: 'Mona', newCount: 0 });
		expect(client?.tools.map((tool) => [tool.id, tool.shared])).toEqual([
			['goals', false],
			['balance', false]
		]);
		expect(client?.lastActivityAt).toBe(client?.tools[0]?.releasedAt);
	});

	it('shows only what the client shares, with the same "new" count as the case', async () => {
		const asker = tokens.asker('asker-1');
		await t.call('PUT', '/api/me/tools/goals/keyed/answer/situation', asker, answer('Mein Alltag'));
		await t.call('PUT', '/api/me/tools/balance/share', asker, { shared: false });
		let [client] = await clients();
		expect(client?.tools.find((tool) => tool.id === 'goals')).toMatchObject({
			shared: false,
			hasEntries: true,
			newCount: 0,
			lastChangedAt: null
		});
		expect((await t.call('GET', '/api/counsellor/clients/4711/tools/goals/entries', navToken())).status).toBe(
			403
		);

		await t.call('PUT', '/api/me/tools/goals/share', asker, { shared: true });
		await settle();
		[client] = await clients();
		expect(client?.newCount).toBe(1);
		const caseTile = (await t.call('GET', '/api/case/tools', caseToken('asker-1', 4711))).body.tools.find(
			(tool: { id: string }) => tool.id === 'goals'
		);
		expect(client?.tools.find((tool) => tool.id === 'goals')).toEqual(caseTile);
		expect(
			(await t.call('GET', '/api/counsellor/clients/4711/tools/balance/entries', navToken())).status
		).toBe(403);

		const entries = await t.call('GET', '/api/counsellor/clients/4711/tools/goals/entries', navToken());
		expect(entries.status).toBe(200);
		expect(entries.body.entries.map((entry: { data: { text: string } }) => entry.data.text)).toEqual([
			'Mein Alltag'
		]);
		const last = entries.body.entries[0].updatedAt;
		expect(
			(await t.call('POST', '/api/counsellor/clients/4711/tools/goals/seen', navToken(), { until: last }))
				.status
		).toBe(200);
		[client] = await clients();
		expect(client?.newCount).toBe(0);
		expect(
			(await t.call('GET', '/api/case/tools', caseToken('asker-1', 4711))).body.tools.find(
				(tool: { id: string }) => tool.id === 'goals'
			).newCount
		).toBe(0);
	});

	it('closes the entries again as soon as the client stops sharing', async () => {
		await t.call('PUT', '/api/me/tools/goals/share', tokens.asker('asker-1'), { shared: false });
		expect((await t.call('GET', '/api/counsellor/clients/4711/tools/goals/entries', navToken())).status).toBe(
			403
		);
		const [client] = await clients();
		expect(client?.tools.every((tool) => !tool.shared && tool.lastChangedAt === null)).toBe(true);
		await t.call('PUT', '/api/me/tools/goals/share', tokens.asker('asker-1'), { shared: true });
	});

	it('never shows a session of another counsellor, nor reads through it', async () => {
		await t.call('POST', '/api/case/tools/goals/release', caseToken('asker-2', 4800, 'consultant-2'));
		await t.call('PUT', '/api/me/tools/goals/keyed/answer/situation', tokens.asker('asker-2'), answer('x'));
		await t.call('PUT', '/api/me/tools/goals/share', tokens.asker('asker-2'), { shared: true });
		await settle();

		expect((await clients()).map((client) => client.name)).toEqual(['Mona']);
		expect((await clients(navToken('consultant-2'))).map((client) => client.name)).toEqual(['Kai']);
		for (const path of [
			'/api/counsellor/clients/4800/tools/goals/entries',
			'/api/counsellor/clients/9999/tools/goals/entries',
			'/api/counsellor/clients/abc/tools/goals/entries'
		]) {
			expect((await t.call('GET', path, navToken())).status).toBe(404);
		}
		expect(
			(await t.call('POST', '/api/counsellor/clients/4800/tools/goals/seen', navToken(), {})).status
		).toBe(404);
	});

	it('learns the client of a session from the client, named by username until a case is opened', async () => {
		const asker = tokens.asker('asker-3');
		await t.call('POST', '/api/case/tools/goals/release', caseToken('asker-3', 4712));
		await t.call('DELETE', '/api/case/tools/goals/release', caseToken('asker-3', 4712));
		await settle();
		await t.pool.query('DELETE FROM case_sessions WHERE asker_id = ?', ['asker-3']);
		await t.pool.query('DELETE FROM client_names WHERE asker_id = ?', ['asker-3']);
		await t.pool.query(
			"INSERT INTO releases (tenant_id, asker_id, tool, released_by, released_at) VALUES (1, 'asker-3', 'balance', 'consultant-1', NOW(3))"
		);
		expect((await clients()).map((client) => client.sessionId)).toEqual([4711]);

		expect((await t.call('GET', '/api/me/tools', asker)).status).toBe(200);
		await settle();
		const listed = await clients();
		expect(listed.map((client) => [client.sessionId, client.name])).toContainEqual([4712, 'user_asker-3']);
	});

	it('puts clients with new entries first', async () => {
		const asker = tokens.asker('asker-3');
		await t.call('PUT', '/api/me/tools/balance/share', asker, { shared: true });
		t.clock.advance(60_000);
		await t.call('PUT', '/api/me/tools/goals/keyed/answer/goal', tokens.asker('asker-1'), answer('Weniger'));
		const listed = await clients();
		expect(listed.map((client) => [client.sessionId, client.newCount > 0])).toEqual([
			[4711, true],
			[4712, false]
		]);
	});

	it('answers 503 when the host cannot list the sessions', async () => {
		const previous = t.host.contextFor;
		t.host.contextFor = () => null;
		const token = signToken({ sub: 'consultant-9', username: 'c9', roles: ['consultant'] });
		expect((await t.call('GET', '/api/counsellor/clients', token)).status).toBe(503);
		t.host.contextFor = previous;
	});

	it('forgets sessions and names of a deleted client', async () => {
		await t.call('POST', '/events', tokens.service(), { id: 'e1', type: 'user.deleted', userId: 'asker-1' });
		const rows = (await t.pool.query(
			"SELECT (SELECT COUNT(*) FROM case_sessions WHERE asker_id = 'asker-1') + (SELECT COUNT(*) FROM client_names WHERE asker_id = 'asker-1') AS count"
		)) as Array<{ count: number }>;
		const count = rows[0]?.count;
		expect(Number(count)).toBe(0);
	});
});
