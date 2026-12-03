import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, tokens, type TestContext } from './helpers.ts';

let t: TestContext;
const asker = tokens.asker('asker-aktiv');
const counsellor = tokens.counsellor('asker-aktiv');

beforeAll(async () => {
	t = await startApp();
});
afterAll(async () => {
	await t.close();
});

describe('Aktiv sein', () => {
	it('keeps activities of "Aktiv sein" with a level and answers', async () => {
		await t.call('POST', '/api/case/tools/active/release', counsellor);
		const created = await t.call('POST', '/api/me/tools/active/entries', asker, {
			kind: 'activity',
			data: { title: 'Schwimmen', date: '2026-01-05', repeat: 'none' }
		});
		expect(created.status).toBe(201);
		const answered = await t.call('PUT', `/api/me/tools/active/entries/${created.body.id}`, asker, {
			data: {
				...created.body.data,
				level: 2,
				reviews: [{ day: '2026-01-05', outcome: 'done', note: 'Gut.' }]
			}
		});
		expect(answered.body.data).toEqual({
			title: 'Schwimmen',
			date: '2026-01-05',
			repeat: 'none',
			level: 2,
			reviews: [{ day: '2026-01-05', outcome: 'done', note: 'Gut.' }]
		});
	});
});
