import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ToolsHome } from '../src/core/ToolsHome.tsx';
import { entry, fakeHost, renderWith } from './fakeHost.tsx';

const tool = (id: string, extra: Record<string, unknown> = {}) => ({
	id,
	released: true,
	releasedAt: '2026-11-20T09:00:00Z',
	hasEntries: false,
	shared: false,
	sharedSince: null,
	lastChangedAt: null,
	newCount: 0,
	exportRange: false,
	...extra
});

const navigation = {
	slot: 'consultant.navigation',
	user: { id: 'c1', username: 'c1', roles: ['consultant'] }
};

const clients = [
	{
		sessionId: 4711,
		name: 'Mona',
		newCount: 2,
		lastActivityAt: '2026-11-24T10:00:00Z',
		tools: [
			tool('goals', { shared: true, hasEntries: true, newCount: 2, lastChangedAt: '2026-11-24T10:00:00Z' }),
			tool('balance', { hasEntries: true })
		]
	},
	{
		sessionId: 4712,
		name: null,
		newCount: 0,
		lastActivityAt: '2026-11-21T09:00:00Z',
		tools: [tool('balance')]
	}
];

describe('Tools outside a case', () => {
	it('opens on the clients and keeps the preview as a second tab', async () => {
		const { host } = fakeHost(
			{
				'GET /counsellor/clients': () => ({ clients }),
				'GET /demo/tools': () => ({ tools: ['goals'] })
			},
			navigation
		);
		renderWith(host, <ToolsHome />);
		expect(screen.getByRole('tab', { name: 'Meine Ratsuchenden' }).getAttribute('aria-selected')).toBe(
			'true'
		);
		expect(await screen.findByText('Mona')).toBeTruthy();
		expect(screen.getByText('Gespräch 4712')).toBeTruthy();
		expect(screen.getByText('2 neue Einträge')).toBeTruthy();

		fireEvent.click(screen.getByRole('tab', { name: 'Vorschau' }));
		expect(await screen.findByText('Tool-Vorschau')).toBeTruthy();
	});

	it('filters by name, tool and new entries', async () => {
		const { host } = fakeHost({ 'GET /counsellor/clients': () => ({ clients }) }, navigation);
		renderWith(host, <ToolsHome />);
		await screen.findByText('Mona');

		fireEvent.change(screen.getByLabelText('Nach Namen suchen'), { target: { value: 'mo' } });
		expect(screen.queryByText('Gespräch 4712')).toBeNull();
		fireEvent.change(screen.getByLabelText('Nach Namen suchen'), { target: { value: '' } });

		fireEvent.change(screen.getByLabelText('Tool'), { target: { value: 'goals' } });
		expect(screen.queryByText('Gespräch 4712')).toBeNull();
		fireEvent.change(screen.getByLabelText('Tool'), { target: { value: '' } });

		fireEvent.click(screen.getByLabelText('Nur mit neuen Einträgen'));
		expect(screen.getByText('Mona')).toBeTruthy();
		expect(screen.queryByText('Gespräch 4712')).toBeNull();
	});

	it('shows the shared entries of a client, marks them as seen and links to the case', async () => {
		const { host, calls } = fakeHost(
			{
				'GET /counsellor/clients': () => ({ clients }),
				'GET /counsellor/clients/4711/tools/goals/entries': () => ({
					id: 'goals',
					options: { intro: '' },
					entries: [entry('answer', { text: 'Mein Alltag' }, 'situation', '2026-11-24T10:00:00.000Z')],
					seenAt: null,
					sharedSince: '2026-11-22T09:00:00Z',
					exportRange: false,
					linked: {}
				}),
				'POST /counsellor/clients/4711/tools/goals/seen': () => ({ seenAt: '2026-11-24T10:00:00.000Z' })
			},
			navigation
		);
		renderWith(host, <ToolsHome />);
		fireEvent.click(await screen.findByText('Mona'));
		expect(screen.queryByRole('button', { name: /^Motivationswaage/ })).toBeNull();
		fireEvent.click(screen.getByRole('button', { name: /^Ausgangssituation und Ziele/ }));

		expect(await screen.findByText('Mein Alltag')).toBeTruthy();
		await waitFor(() =>
			expect(calls).toContainEqual({
				method: 'POST',
				path: '/counsellor/clients/4711/tools/goals/seen',
				body: { until: '2026-11-24T10:00:00.000Z' }
			})
		);
		expect(screen.queryByText('Als PDF exportieren')).toBeNull();
		fireEvent.click(screen.getByText('Gespräch öffnen'));
		expect(host.navigate).toHaveBeenCalledWith(
			'/sessions/consultant/sessionView/session/4711?addon=beratungstools%2Ftools%2Fconsultant.session'
		);
	});

	it('explains where clients come from when there are none', async () => {
		const { host } = fakeHost({ 'GET /counsellor/clients': () => ({ clients: [] }) }, navigation);
		renderWith(host, <ToolsHome />);
		expect(await screen.findByText('Noch keine Ratsuchenden mit freigeschalteten Tools')).toBeTruthy();
	});
});
