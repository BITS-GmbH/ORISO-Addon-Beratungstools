import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Store } from '../src/store.ts';
import { signToken, startApp, tokens, type TestContext } from './helpers.ts';

let t: TestContext;
let store: Store;
const asker = tokens.asker();
const counsellor = tokens.counsellor();
const reader = signToken({
	aud: ['dokumentation'],
	sub: 'consultant-1',
	roles: ['consultant'],
	askerId: 'asker-1',
	sessionId: 4711,
	agencyId: 10
});
const overviewReader = (sub = 'consultant-1') =>
	signToken({ aud: ['dokumentation'], sub, roles: ['consultant'] });

beforeAll(async () => {
	t = await startApp(['dokumentation']);
	store = new Store(t.pool);
});
afterAll(async () => {
	await t.close();
});

describe('settings snapshots', () => {
	it('fall back from the agency to the Träger', async () => {
		const now = new Date(t.clock.now);
		expect(await store.settingsSnapshot(7, 3)).toBeNull();
		await store.saveSettingsSnapshot(7, 0, { goals: false }, now);
		expect(await store.settingsSnapshot(7, 3)).toEqual({ goals: false });
		expect(await store.settingsSnapshot(7)).toEqual({ goals: false });
		await store.saveSettingsSnapshot(7, 3, { goals: true }, now);
		await store.saveSettingsSnapshot(7, 3, { goals: true, balance: false }, now);
		expect(await store.settingsSnapshot(7, 3)).toEqual({ goals: true, balance: false });
		expect(await store.settingsSnapshot(7, 4)).toEqual({ goals: false });
	});
});

describe('internal reads', () => {
	it('read the shared tool of a case as text with the snapshot of a regular request', async () => {
		t.host.settingsValue = { goalsIntro: 'Hallo' };
		await t.call('POST', '/api/case/tools/goals/release', counsellor);
		await t.call('PUT', '/api/me/tools/goals/keyed/answer/situation', asker, {
			data: { text: 'Viel Stress' }
		});
		await t.call('PUT', '/api/me/tools/goals/share', asker, { shared: true });
		await vi.waitFor(async () =>
			expect(await store.settingsSnapshot(1, 10)).toEqual({ goalsIntro: 'Hallo' })
		);

		expect((await t.call('GET', '/api/case/tools', reader)).status).toBe(403);
		const tools = await t.call('GET', '/internal/case/tools', reader);
		expect(tools.body.tools).toEqual([
			{ id: 'goals', title: 'Ausgangssituation und Ziele', lastChangedAt: expect.any(String) }
		]);
		const text = await t.call('GET', '/internal/case/tools/goals/text', reader);
		expect(text.body.text).toContain('Aktuelle Situation: Viel Stress');
		expect(text.body.html).toContain('<tr><td>Aktuelle Situation</td><td>Viel Stress</td></tr>');
		expect((await t.call('GET', '/api/case/tools', counsellor)).body.tools[0].newCount).toBe(1);
	});

	describe('outside a case, with a navigation token and a session', () => {
		const text = (token: string, tool: string, query: string) =>
			t.call('GET', `/internal/case/tools/${tool}/text?${query}`, token);

		beforeAll(async () => {
			await t.core.directory.settled();
			await t.call('POST', '/api/case/tools/balance/release', counsellor);
			t.host.contextValue = {
				sessions: [
					{ id: 4711, agencyId: 10, consultantId: 'consultant-1' },
					{ id: 4712, agencyId: 10, consultantId: 'consultant-1' },
					{ id: 4800, agencyId: 10, consultantId: 'consultant-2' }
				]
			};
			await store.recordSession(1, 4800, 'asker-2', new Date(t.clock.now));
			t.clock.advance(31_000);
		});

		it('read the shared tools of one of the counsellor sessions as text and html', async () => {
			const tools = await t.call('GET', '/internal/case/tools?sessionId=4711', overviewReader());
			expect(tools.status).toBe(200);
			expect(tools.body.tools.map((tool: { id: string }) => tool.id)).toEqual(['goals']);
			const goals = await text(overviewReader(), 'goals', 'sessionId=4711');
			expect(goals.status).toBe(200);
			expect(goals.body.text).toContain('Aktuelle Situation: Viel Stress');
			expect(goals.body.html).toContain('<tr><td>Aktuelle Situation</td><td>Viel Stress</td></tr>');
		});

		it('never return a tool the client does not share', async () => {
			expect((await text(overviewReader(), 'balance', 'sessionId=4711')).status).toBe(403);
		});

		it('answer 404 for foreign, unknown and unmapped sessions', async () => {
			expect((await t.call('GET', '/internal/case/tools?sessionId=4800', overviewReader())).status).toBe(404);
			expect((await text(overviewReader(), 'goals', 'sessionId=4800')).status).toBe(404);
			expect((await text(overviewReader(), 'goals', 'sessionId=9999')).status).toBe(404);
			expect((await text(overviewReader(), 'goals', 'sessionId=4712')).status).toBe(404);
			expect((await text(overviewReader('consultant-2'), 'goals', 'sessionId=4711')).status).toBe(404);
		});

		it('ignore a client named in the request and need a session', async () => {
			expect((await text(overviewReader(), 'goals', 'askerId=asker-1')).status).toBe(400);
			expect((await text(overviewReader(), 'goals', 'sessionId=4800&askerId=asker-1')).status).toBe(404);
		});

		it('are for counsellors only', async () => {
			const asker = signToken({ aud: ['dokumentation'], sub: 'asker-1', roles: ['user'] });
			expect((await text(asker, 'goals', 'sessionId=4711')).status).toBe(403);
		});

		it('keep the client of a case token, whatever session is asked for', async () => {
			const goals = await text(reader, 'goals', 'sessionId=4800');
			expect(goals.status).toBe(200);
			expect(goals.body.text).toContain('Viel Stress');
		});

		it('stop as soon as the client stops sharing', async () => {
			await t.call('PUT', '/api/me/tools/goals/share', asker, { shared: false });
			expect((await text(overviewReader(), 'goals', 'sessionId=4711')).status).toBe(403);
			const tools = await t.call('GET', '/internal/case/tools?sessionId=4711', overviewReader());
			expect(tools.body.tools).toEqual([]);
		});
	});
});
