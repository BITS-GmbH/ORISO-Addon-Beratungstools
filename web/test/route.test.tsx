import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ClientApp } from '../src/core/ClientApp.tsx';
import { CounsellorApp } from '../src/core/CounsellorApp.tsx';
import { ToolsHome } from '../src/core/ToolsHome.tsx';
import { entry, fakeHost, renderRouted } from './fakeHost.tsx';

const caseTool = (id: string, extra: Record<string, unknown> = {}) => ({
	id,
	released: true,
	releasedAt: '2026-11-20T09:00:00Z',
	hasEntries: true,
	shared: true,
	sharedSince: '2026-11-21T09:00:00Z',
	lastChangedAt: null,
	newCount: 0,
	exportRange: false,
	...extra
});

const counsellor = {
	slot: 'consultant.session',
	sessionId: 4711,
	askerId: 'a1',
	user: { id: 'c1', username: 'c1', roles: ['consultant'] }
};

const entries = {
	id: 'goals',
	options: { intro: '' },
	entries: [entry('answer', { text: 'Mein Alltag' }, 'situation')],
	seenAt: null,
	sharedSince: '2026-11-21T09:00:00Z',
	exportRange: false,
	linked: {}
};

describe('views in the host URL', () => {
	it('opens a tool of the client as a history entry and goes back with the browser', async () => {
		const { host } = fakeHost({
			'GET /me/tools': () => ({
				tools: [
					{ id: 'goals', releasedAt: '2026-11-20T09:00:00Z', opened: true, shared: false, hasEntries: false }
				]
			}),
			'GET /me/tools/goals': () => ({
				id: 'goals',
				demo: false,
				shared: false,
				allowSharing: true,
				options: { intro: '' },
				entries: []
			})
		});
		const { history, back } = renderRouted(host, <ClientApp />);
		fireEvent.click(await screen.findByText('Ausgangssituation und Ziele'));
		expect(history).toEqual(['', 'tool/goals']);
		expect(await screen.findByRole('switch')).toBeTruthy();

		back();
		expect(await screen.findByText('Meine Tools')).toBeTruthy();
		expect(screen.queryByRole('switch')).toBeNull();
	});

	it('renders the view of a reloaded or linked URL and leads one level up', async () => {
		const { host } = fakeHost(
			{
				'GET /case/tools': () => ({ sessionId: 4711, tools: [caseTool('goals')] }),
				'GET /case/tools/goals/entries': () => entries,
				'POST /case/tools/goals/seen': () => ({ seenAt: '2026-11-24T10:00:00.000Z' })
			},
			counsellor
		);
		const { history } = renderRouted(host, <CounsellorApp />, 'tool/goals/entries');
		expect(await screen.findByText('Mein Alltag')).toBeTruthy();

		fireEvent.click(screen.getByRole('button', { name: /Zur Übersicht/ }));
		expect(await screen.findByText('Einträge ansehen')).toBeTruthy();
		fireEvent.click(screen.getByText('‹ Alle Tools'));
		expect(await screen.findByText('Freigeschaltet')).toBeTruthy();
		expect(history).toEqual(['tool/goals/entries', 'tool/goals', '']);
	});

	it('shows the main page when the host leads to the app root, e.g. from the navigation', async () => {
		const { host } = fakeHost(
			{ 'GET /case/tools': () => ({ sessionId: 4711, tools: [caseTool('goals')] }) },
			counsellor
		);
		const { back } = renderRouted(host, <CounsellorApp />, '');
		fireEvent.click(await screen.findByText('Ausgangssituation und Ziele'));
		expect(await screen.findByText('Einträge ansehen')).toBeTruthy();
		back();
		expect(await screen.findByText('Freigeschaltet')).toBeTruthy();
	});

	it('keeps the tab and an opened client tool outside a case in the URL', async () => {
		const { host } = fakeHost(
			{
				'GET /counsellor/clients': () => ({
					clients: [
						{ sessionId: 4711, name: 'Mona', newCount: 0, lastActivityAt: null, tools: [caseTool('goals')] }
					]
				}),
				'GET /counsellor/clients/4711/tools/goals/entries': () => entries,
				'POST /counsellor/clients/4711/tools/goals/seen': () => ({ seenAt: '2026-11-24T10:00:00.000Z' }),
				'GET /demo/tools': () => ({ tools: ['goals'] })
			},
			{ slot: 'consultant.navigation', user: { id: 'c1', username: 'c1', roles: ['consultant'] } }
		);
		const { history, back } = renderRouted(host, <ToolsHome />, 'client/4711/tool/goals');
		expect(await screen.findByText('Mein Alltag')).toBeTruthy();

		fireEvent.click(screen.getByRole('tab', { name: 'Vorschau' }));
		expect(await screen.findByText('Tool-Vorschau')).toBeTruthy();
		expect(history.at(-1)).toBe('preview');
		back();
		expect(await screen.findByText('Mein Alltag')).toBeTruthy();
	});
});
