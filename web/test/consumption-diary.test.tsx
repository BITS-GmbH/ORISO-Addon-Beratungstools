import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { addDays, formatDayShort, formatPeriod, localToday, weekStart } from '../../shared/days.ts';
import { diaryOf } from '../../shared/tools/consumption-diary.ts';
import { ToolPage } from '../src/core/ToolPage.tsx';
import { ConsumptionCounsellor } from '../src/tools/consumption-diary/ConsumptionCounsellor.tsx';
import { History } from '../src/tools/consumption-diary/History.tsx';
import { fakeHost, renderWith } from './fakeHost.tsx';

const today = localToday();
let counter = 0;

const record = (
	kind: string,
	data: unknown,
	day: string | null = null,
	key: string | null = null,
	updatedAt = '2026-11-20T09:00:00.000Z'
) => ({
	id: `${kind}-${++counter}`,
	kind,
	key,
	day,
	data,
	createdAt: updatedAt,
	updatedAt
});

const topics = (list: string[]) => record('topics', { topics: list }, null, 'main');

const tool = (entries: unknown[]) => ({
	id: 'consumption-diary',
	demo: false,
	shared: false,
	allowSharing: false,
	options: { intro: '' },
	entries,
	linked: {}
});

const open = (host: ReturnType<typeof fakeHost>['host']) =>
	renderWith(
		host,
		<ToolPage toolId="consumption-diary" mode="client" backLabel="Meine Tools" onBack={() => undefined} />
	);

describe('Konsumtagebuch', () => {
	it('starts with the choice of topics', async () => {
		let saved: any = null;
		const { host } = fakeHost({
			'GET /me/tools/consumption-diary': () => tool([]),
			'PUT /me/tools/consumption-diary/keyed/topics/main': (body) => {
				saved = body;
				return record('topics', body.data, null, 'main');
			}
		});
		open(host);
		expect(await screen.findByText('Wobei hilft Ihnen das Tagebuch?')).toBeTruthy();
		expect(screen.getByText('Diese Themen dokumentieren:')).toBeTruthy();
		expect(screen.queryByText('weiteres Thema hinzufügen')).toBeNull();
		fireEvent.click(screen.getByText('Tagebuch starten'));
		expect(screen.getByRole('alert').textContent).toBe('Bitte wählen Sie mindestens ein Thema.');
		fireEvent.click(screen.getByLabelText('Alkohol'));
		fireEvent.click(screen.getByLabelText('Glücksspiel'));
		fireEvent.click(screen.getByText('Tagebuch starten'));
		await waitFor(() => expect(saved).toEqual({ data: { topics: ['alcohol', 'gambling'], custom: [] } }));
		expect(await screen.findByText('Meine Woche', { selector: 'h3' })).toBeTruthy();
		expect(screen.getAllByText('Haben Sie Alkohol getrunken?').length).toBeGreaterThan(0);
		expect(screen.getAllByText('Haben Sie Glücksspiele gespielt?').length).toBeGreaterThan(0);
		fireEvent.click(screen.getByText('Einstellungen'));
		expect(screen.getByText('weiteres Thema hinzufügen')).toBeTruthy();
		expect(screen.queryByLabelText('Cannabis')).toBeNull();
		fireEvent.click(screen.getByText('weiteres Thema hinzufügen'));
		expect(screen.getByLabelText('Cannabis')).toBeTruthy();
		expect(screen.queryByText('weiteres Thema hinzufügen')).toBeNull();
	});

	it('offers no further topic when all topics are chosen', async () => {
		const { host } = fakeHost({
			'GET /me/tools/consumption-diary': () => tool([topics(['alcohol', 'cannabis', 'gambling', 'media'])])
		});
		open(host);
		fireEvent.click(await screen.findByText('Einstellungen'));
		expect(screen.getByLabelText('Medien')).toBeTruthy();
		expect(screen.queryByText('weiteres Thema hinzufügen')).toBeNull();
	});

	it('saves the topics as soon as one is switched, without a save button', async () => {
		const saved: any[] = [];
		const { host } = fakeHost({
			'GET /me/tools/consumption-diary': () => tool([topics(['alcohol'])]),
			'PUT /me/tools/consumption-diary/keyed/topics/main': (body) => {
				saved.push(body);
				return record('topics', body.data, null, 'main');
			}
		});
		open(host);
		fireEvent.click(await screen.findByText('Einstellungen'));
		expect(screen.queryByText('Speichern')).toBeNull();
		fireEvent.click(screen.getByText('weiteres Thema hinzufügen'));
		fireEvent.click(screen.getByLabelText('Cannabis'));
		await waitFor(() =>
			expect(saved.at(-1)).toEqual({ data: { topics: ['alcohol', 'cannabis'], custom: [] } })
		);
		fireEvent.click(screen.getByLabelText('Alkohol'));
		await waitFor(() => expect(saved.at(-1)).toEqual({ data: { topics: ['cannabis'], custom: [] } }));
		fireEvent.click(screen.getByLabelText('Cannabis'));
		expect(screen.getByRole('alert').textContent).toBe('Bitte wählen Sie mindestens ein Thema.');
		expect(saved).toHaveLength(2);
	});

	it('creates, renames and deletes own areas; deleting keeps the entries', async () => {
		const saved: any[] = [];
		const { host } = fakeHost({
			'GET /me/tools/consumption-diary': () => tool([topics(['alcohol'])]),
			'PUT /me/tools/consumption-diary/keyed/topics/main': (body) => {
				saved.push(body.data);
				return record('topics', body.data, null, 'main');
			}
		});
		open(host);
		fireEvent.click(await screen.findByText('Einstellungen'));
		fireEvent.click(screen.getByText('Eigenen Bereich anlegen'));
		fireEvent.click(screen.getByText('Anlegen'));
		expect(screen.getByRole('alert').textContent).toBe('Bitte geben Sie eine Bezeichnung ein.');
		fireEvent.change(screen.getByLabelText('Bezeichnung'), { target: { value: ' Nikotin ' } });
		fireEvent.click(screen.getByText('Anlegen'));
		expect(screen.getByRole('alert').textContent).toBe('Bitte wählen Sie eine Einheit.');
		fireEvent.change(screen.getByLabelText('Einheit'), { target: { value: 'cigarette' } });
		fireEvent.click(screen.getByText('Anlegen'));
		await waitFor(() => expect(saved).toHaveLength(1));
		const [area] = saved[0].custom;
		expect(area).toMatchObject({ type: 'substance', name: 'Nikotin', unit: 'cigarette' });
		expect(area.id).toMatch(/^c-[a-z0-9]+$/);
		expect(saved[0].topics).toEqual(['alcohol', area.id]);
		expect(screen.getByText('Substanz, Einheit: Zigaretten')).toBeTruthy();

		fireEvent.click(screen.getByLabelText('Umbenennen: Nikotin'));
		fireEvent.change(screen.getByLabelText('Bezeichnung'), { target: { value: 'Zigaretten' } });
		fireEvent.click(screen.getByText('Speichern'));
		await waitFor(() => expect(saved.at(-1).custom[0].name).toBe('Zigaretten'));

		fireEvent.click(screen.getByLabelText('Löschen: Zigaretten'));
		expect(screen.getByText(/bisherige Einträge bleiben gespeichert/)).toBeTruthy();
		fireEvent.click(screen.getByRole('button', { name: 'Löschen' }));
		await waitFor(() =>
			expect(saved.at(-1)).toEqual({
				topics: ['alcohol'],
				custom: [{ ...area, name: 'Zigaretten', deleted: true }]
			})
		);
		expect(screen.queryByText('Zigaretten')).toBeNull();
	});

	it('answers "nein" from the week and shows days without use apart from days without entry', async () => {
		const calls: any[] = [];
		const { host } = fakeHost({
			'GET /me/tools/consumption-diary': () => tool([topics(['alcohol', 'gambling'])]),
			[`PUT /me/tools/consumption-diary/keyed/day-summary/${today}_alcohol`]: (body) => {
				calls.push(body);
				return record('day-summary', body.data, today, `${today}_alcohol`);
			},
			[`PUT /me/tools/consumption-diary/keyed/day-note/${today}`]: (body) => {
				calls.push(body);
				return record('day-note', body.data, today, today);
			}
		});
		open(host);
		const table = await screen.findByRole('table');
		expect(
			within(table)
				.getAllByRole('columnheader')
				.map((cell) => cell.textContent)
		).toEqual(['Tag', 'Haben Sie Alkohol getrunken?', 'Haben Sie Glücksspiele gespielt?']);
		const group = screen.getByRole('radiogroup', { name: `Alkohol am ${formatDayShort(today)}` });
		expect(group.className).toContain('is-empty');
		fireEvent.click(within(group).getByText('nein'));
		await waitFor(() =>
			expect(calls[0]).toEqual({ data: { topic: 'alcohol', consumed: false }, day: today })
		);
		await waitFor(() => expect(group.className).not.toContain('is-empty'));
		expect(
			screen.getByRole('radiogroup', { name: `Glücksspiel am ${formatDayShort(today)}` }).className
		).toContain('is-empty');
		expect(screen.queryByRole('group')).toBeNull();
		expect(screen.queryByRole('rowgroup', { name: /^Einträge vom / })).toBeNull();

		fireEvent.click(screen.getByLabelText(`Tagesansicht für ${formatDayShort(today)}`));
		const day = await screen.findByRole('rowgroup', { name: /^Einträge vom / });
		fireEvent.click(within(day).getByRole('button', { name: 'Resümee des Tages schreiben' }));
		expect(document.activeElement).toBe(
			within(day).getByLabelText(/^Wie bewerten Sie den heutigen Tag im Hinblick auf Ihren Alkoholkonsum/)
		);
		expect(within(day).getByText(/^Sie haben heute keinen Alkohol getrunken\? Wunderbar!/)).toBeTruthy();
		fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' });
		expect(within(day).queryByLabelText('Was nehmen Sie sich für morgen vor?')).toBeNull();
		fireEvent.click(within(day).getByRole('button', { name: 'Resümee des Tages schreiben' }));
		fireEvent.change(within(day).getByLabelText('Was nehmen Sie sich für morgen vor?'), {
			target: { value: 'Laufen gehen' }
		});
		fireEvent.click(within(day).getByText('Speichern'));
		await waitFor(() => expect(calls.at(-1)).toEqual({ data: { plan: 'Laufen gehen' }, day: today }));
		expect(within(day).getByText('Gespeichert')).toBeTruthy();
		expect(await within(day).findByText('Laufen gehen')).toBeTruthy();
	});

	it('opens the input right after "ja", shows the entry in its column and asks before "nein" deletes it', async () => {
		const created: any[] = [];
		const answers: any[] = [];
		const { host } = fakeHost({
			'GET /me/tools/consumption-diary': () => tool([topics(['alcohol', 'cannabis'])]),
			'POST /me/tools/consumption-diary/entries': (body) => {
				created.push(body);
				return record(body.kind, body.data, body.day);
			},
			[`PUT /me/tools/consumption-diary/keyed/day-summary/${today}_alcohol`]: (body) => {
				answers.push(body);
				return record('day-summary', body.data, today, `${today}_alcohol`);
			}
		});
		open(host);
		const group = await screen.findByRole('radiogroup', { name: `Alkohol am ${formatDayShort(today)}` });
		const yes = within(group).getByText('ja');
		yes.focus();
		fireEvent.click(yes);
		await waitFor(() =>
			expect(answers[0]).toEqual({ data: { topic: 'alcohol', consumed: true }, day: today })
		);
		const form = screen.getByRole('group', { name: 'Alkohol: Konsumphase eintragen' });
		expect(document.activeElement).toBe(within(form).getByLabelText('Getränk'));
		expect(within(form).queryByLabelText('Mit wem und wo haben Sie getrunken?')).toBeNull();
		fireEvent.click(within(form).getByText('Konsumphase speichern'));
		expect(within(form).getByRole('alert')).toBeTruthy();
		fireEvent.change(within(form).getByLabelText('Getränk'), { target: { value: 'beer' } });
		fireEvent.change(within(form).getByLabelText('Größe'), { target: { value: '0,5 l' } });
		fireEvent.change(within(form).getByLabelText('Anzahl'), { target: { value: '2' } });
		fireEvent.change(within(form).getByLabelText('Uhrzeit (Beginn)'), { target: { value: '19:00' } });
		fireEvent.click(within(form).getByText('Mehr Angaben'));
		fireEvent.change(within(form).getByLabelText('Mit wem und wo haben Sie getrunken?'), {
			target: { value: 'Kneipe' }
		});
		fireEvent.click(within(form).getByText('Konsumphase speichern'));
		await waitFor(() =>
			expect(created[0]).toEqual({
				kind: 'phase',
				day: today,
				data: {
					topic: 'alcohol',
					items: [{ drink: 'beer', size: '0,5 l', count: 2 }],
					start: '19:00',
					context: 'Kneipe'
				}
			})
		);
		expect(document.activeElement).toBe(yes);
		const day = screen.getByRole('rowgroup', { name: /^Einträge vom / });
		const slot = (await within(day).findByRole('rowheader', { name: '19:00 Uhr' })).closest(
			'tr'
		) as HTMLElement;
		const [alcohol, cannabis] = within(slot).getAllByRole('cell');
		expect(within(alcohol as HTMLElement).getByText('2x 0,5 l Bier')).toBeTruthy();
		expect(cannabis?.textContent).toBe('');

		fireEvent.click(within(day).getByRole('button', { name: '2x 0,5 l Bier, Konsumphase bearbeiten' }));
		const edit = within(day).getByRole('group', { name: 'Alkohol: Konsumphase bearbeiten' });
		expect(
			(within(edit).getByLabelText('Mit wem und wo haben Sie getrunken?') as HTMLTextAreaElement).value
		).toBe('Kneipe');
		fireEvent.keyDown(edit, { key: 'Escape' });
		expect(within(day).queryByRole('group')).toBeNull();

		fireEvent.click(within(group).getByText('nein'));
		expect(
			screen.getByRole('alertdialog', {
				name: 'Alle für diesen Tag eingetragenen Konsumphasen werden gelöscht. Trotzdem fortfahren?'
			})
		).toBeTruthy();
		fireEvent.click(screen.getByText('Abbrechen'));
		expect(screen.queryByRole('alertdialog')).toBeNull();
		expect(within(day).getByText('2x 0,5 l Bier')).toBeTruthy();
		expect(answers).toHaveLength(1);
	});

	it('shows the summary of the day as its own block and adds up items of one kind', async () => {
		const notes: any[] = [];
		const long = 'Am Abend war es schwer. '.repeat(8).trim();
		const { host } = fakeHost({
			'GET /me/tools/consumption-diary': () =>
				tool([
					topics(['cannabis']),
					record('day-summary', { topic: 'cannabis', consumed: true }, today, `${today}_cannabis`),
					record(
						'phase',
						{
							topic: 'cannabis',
							start: '23:00',
							end: '01:00',
							items: [
								{ unit: 'joint', count: 2 },
								{ unit: 'bong', count: 3 },
								{ unit: 'bong', count: 2 },
								{ unit: 'bong', count: 99 }
							]
						},
						today
					),
					record('day-note', { rating: long, plan: 'Früher schlafen' }, today, today)
				]),
			[`PUT /me/tools/consumption-diary/keyed/day-note/${today}`]: (body) => {
				notes.push(body);
				return record('day-note', body.data, today, today);
			}
		});
		open(host);
		fireEvent.click(await screen.findByLabelText(`Tagesansicht für ${formatDayShort(today)}`));
		const day = await screen.findByRole('rowgroup', { name: /^Einträge vom / });
		expect(within(day).getByRole('rowheader', { name: '23:00 bis 01:00 Uhr (Folgetag)' })).toBeTruthy();
		expect(within(day).getByText('2x Joint, 104x Bong')).toBeTruthy();
		expect(within(day).queryByRole('rowheader', { name: 'Resümee des Tages' })).toBeNull();
		const summaryCell = within(day).getByText('Resümee des Tages').closest('td') as HTMLTableCellElement;
		expect(summaryCell.colSpan).toBe(2);
		expect(within(summaryCell).getByText('Früher schlafen')).toBeTruthy();
		const more = within(summaryCell).getByRole('button', { name: 'mehr' });
		expect(within(summaryCell).getByText(long).className).toContain('--clamped');
		fireEvent.click(more);
		expect(more.getAttribute('aria-expanded')).toBe('true');
		expect(within(summaryCell).getByText(long).className).not.toContain('--clamped');

		fireEvent.click(within(summaryCell).getByRole('button', { name: 'Resümee des Tages, bearbeiten' }));
		const plan = within(day).getByLabelText('Was nehmen Sie sich für morgen vor?');
		fireEvent.change(plan, { target: { value: 'Um 22 Uhr ins Bett' } });
		fireEvent.click(within(day).getByText('Speichern'));
		await waitFor(() => expect(notes.at(-1)?.data).toEqual({ rating: long, plan: 'Um 22 Uhr ins Bett' }));
		expect(document.activeElement).toBe(
			within(day).getByRole('button', { name: 'Resümee des Tages, bearbeiten' })
		);

		fireEvent.click(within(day).getByRole('button', { name: '2x Joint, 104x Bong, Konsumphase bearbeiten' }));
		const form = within(day).getByRole('group', { name: 'Cannabis: Konsumphase bearbeiten' });
		expect(within(form).getByText('Endet am Folgetag')).toBeTruthy();
		fireEvent.click(within(form).getByText('Mehr Angaben'));
		expect(within(form).queryByLabelText('Datum')).toBeNull();
	});

	const answeredDay = (answers: unknown[] = []) => {
		const entries = [
			record(
				'topics',
				{
					topics: ['alcohol', 'gambling', 'cannabis', 'c-shopping'],
					custom: [{ id: 'c-shopping', type: 'behaviour', name: 'Online-Shopping' }]
				},
				null,
				'main'
			),
			record('day-summary', { topic: 'alcohol', consumed: true }, today, `${today}_alcohol`),
			record('day-summary', { topic: 'gambling', consumed: false }, today, `${today}_gambling`)
		];
		return fakeHost({
			'GET /me/tools/consumption-diary': () => tool(entries),
			[`PUT /me/tools/consumption-diary/keyed/day-summary/${today}_cannabis`]: (body) => {
				answers.push(body);
				return record('day-summary', body.data, today, `${today}_cannabis`);
			}
		}).host;
	};

	it('shows per area of the open day "+", the no-use sentence or "Noch keine Angabe"', async () => {
		const answers: any[] = [];
		open(answeredDay(answers));
		const shopping = await screen.findByRole('columnheader', { name: '„Online-Shopping“' });
		expect(shopping.getAttribute('title')).toBe(
			'Haben Sie heute das Verhalten gezeigt, das Sie verändern möchten?'
		);
		expect(screen.getByRole('columnheader', { name: 'Haben Sie Alkohol getrunken?' })).toBeTruthy();
		expect(
			screen.getByRole('radiogroup', {
				name: `Haben Sie heute das Verhalten gezeigt, das Sie verändern möchten? Online-Shopping am ${formatDayShort(today)}`
			})
		).toBeTruthy();
		fireEvent.click(screen.getByLabelText(`Tagesansicht für ${formatDayShort(today)}`));
		const day = await screen.findByRole('rowgroup', { name: /^Einträge vom / });
		const addRow = within(day).getByRole('rowheader', { name: 'Neuer Eintrag' }).closest('tr') as HTMLElement;
		const [alcohol, cannabis, gambling] = within(addRow).getAllByRole('cell');
		expect(within(alcohol as HTMLElement).getByRole('button', { name: 'Hinzufügen: Alkohol' })).toBeTruthy();
		expect(gambling?.textContent).toBe('An diesem Tag wurde nicht gespielt.');
		expect(within(gambling as HTMLElement).queryByRole('button')).toBeNull();
		expect(within(cannabis as HTMLElement).getByText('Noch keine Angabe')).toBeTruthy();
		fireEvent.click(within(cannabis as HTMLElement).getByRole('button', { name: 'Hinzufügen: Cannabis' }));
		await waitFor(() =>
			expect(answers[0]).toEqual({ data: { topic: 'cannabis', consumed: true }, day: today })
		);
		const form = within(day).getByRole('group', { name: 'Cannabis: Konsum eintragen' });
		expect(document.activeElement).toBe(within(form).getByLabelText('Joints'));
	});

	it('shows the same three states per area in a narrow container', async () => {
		const measure = vi
			.spyOn(HTMLElement.prototype, 'getBoundingClientRect')
			.mockReturnValue({ width: 390 } as DOMRect);
		try {
			open(answeredDay());
			fireEvent.click(await screen.findByLabelText(`Tagesansicht für ${formatDayShort(today)}`));
			const day = await screen.findByRole('region', { name: /^Einträge vom / });
			expect(screen.getAllByText('„Online-Shopping“').length).toBeGreaterThan(0);
			expect(within(day).getByRole('button', { name: 'Hinzufügen: Alkohol' })).toBeTruthy();
			expect(within(day).getByText('An diesem Tag wurde nicht gespielt.')).toBeTruthy();
			expect(within(day).queryByRole('button', { name: 'Hinzufügen: Glücksspiel' })).toBeNull();
			expect(within(day).getAllByText('Noch keine Angabe')).toHaveLength(2);
			expect(within(day).getByRole('button', { name: 'Hinzufügen: Cannabis' })).toBeTruthy();
		} finally {
			measure.mockRestore();
		}
	});

	it('returns the focus to the write button after closing an empty summary', async () => {
		const { host } = fakeHost({
			'GET /me/tools/consumption-diary': () => tool([topics(['alcohol'])])
		});
		open(host);
		fireEvent.click(await screen.findByLabelText(`Tagesansicht für ${formatDayShort(today)}`));
		const day = await screen.findByRole('rowgroup', { name: /^Einträge vom / });
		fireEvent.click(within(day).getByRole('button', { name: 'Resümee des Tages schreiben' }));
		fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' });
		expect(document.activeElement).toBe(
			within(day).getByRole('button', { name: 'Resümee des Tages schreiben' })
		);
	});

	it('stacks the days in a narrow container and groups the entries per area', async () => {
		const measure = vi
			.spyOn(HTMLElement.prototype, 'getBoundingClientRect')
			.mockReturnValue({ width: 390 } as DOMRect);
		try {
			const { host } = fakeHost({
				'GET /me/tools/consumption-diary': () =>
					tool([
						topics(['alcohol', 'cannabis']),
						record('day-summary', { topic: 'alcohol', consumed: true }, today, `${today}_alcohol`),
						record(
							'phase',
							{ topic: 'alcohol', start: '19:00', items: [{ drink: 'beer', size: '0,5 l', count: 2 }] },
							today
						)
					])
			});
			open(host);
			expect(
				await screen.findByRole('radiogroup', { name: `Cannabis am ${formatDayShort(today)}` })
			).toBeTruthy();
			expect(screen.queryByRole('table')).toBeNull();
			fireEvent.click(screen.getByLabelText(`Tagesansicht für ${formatDayShort(today)}`));
			const day = await screen.findByRole('region', { name: /^Einträge vom / });
			expect(within(day).getByText('19:00 Uhr:')).toBeTruthy();
			expect(within(day).getByText('2x 0,5 l Bier')).toBeTruthy();
			fireEvent.click(within(day).getByRole('button', { name: 'Hinzufügen: Cannabis' }));
			const form = within(day).getByRole('group', { name: 'Cannabis: Konsum eintragen' });
			expect(document.activeElement).toBe(within(form).getByLabelText('Joints'));
			fireEvent.keyDown(form, { key: 'Escape' });
			expect(within(day).queryByRole('group')).toBeNull();
			expect(within(day).getByRole('button', { name: 'Resümee des Tages schreiben' })).toBeTruthy();
		} finally {
			measure.mockRestore();
		}
	});

	it('records own substances with decimals and own behaviour with free activities', async () => {
		const created: any[] = [];
		const custom = [
			{ id: 'c-nikotin1', type: 'substance', name: 'Nikotin', unit: 'cigarette' },
			{ id: 'c-shopping', type: 'behaviour', name: 'Online-Shopping' }
		];
		const { host } = fakeHost({
			'GET /me/tools/consumption-diary': () =>
				tool([record('topics', { topics: ['c-nikotin1', 'c-shopping'], custom }, null, 'main')]),
			'POST /me/tools/consumption-diary/entries': (body) => {
				created.push(body);
				return record(body.kind, body.data, body.day);
			},
			[`PUT /me/tools/consumption-diary/keyed/day-summary/${today}_c-nikotin1`]: (body) =>
				record('day-summary', body.data, today, `${today}_c-nikotin1`),
			[`PUT /me/tools/consumption-diary/keyed/day-summary/${today}_c-shopping`]: (body) =>
				record('day-summary', body.data, today, `${today}_c-shopping`)
		});
		open(host);
		expect(
			await screen.findByRole('radiogroup', { name: `Nikotin am ${formatDayShort(today)}` })
		).toBeTruthy();
		expect(screen.getByRole('columnheader', { name: 'Haben Sie Nikotin konsumiert?' })).toBeTruthy();
		fireEvent.click(screen.getByLabelText(`Tagesansicht für ${formatDayShort(today)}`));
		const panel = await screen.findByRole('rowgroup', { name: /^Einträge vom / });
		fireEvent.click(within(panel).getByRole('button', { name: 'Hinzufügen: Nikotin' }));
		fireEvent.click(within(panel).getByText('Eintrag speichern'));
		expect(within(panel).getByRole('alert').textContent).toBe('Bitte geben Sie eine Menge größer als 0 ein.');
		fireEvent.change(within(panel).getByLabelText('Menge (Zigaretten)'), { target: { value: '2.5' } });
		fireEvent.click(within(panel).getByText('Eintrag speichern'));
		await waitFor(() =>
			expect(created[0]).toEqual({ kind: 'phase', day: today, data: { topic: 'c-nikotin1', amount: 2.5 } })
		);
		expect(await within(panel).findByText('2,5 Zigaretten')).toBeTruthy();

		fireEvent.click(within(panel).getByRole('button', { name: 'Hinzufügen: Online-Shopping' }));
		fireEvent.click(within(panel).getByText('Mehr Angaben'));
		expect(within(panel).getByText('Wo und mit wem haben Sie das Verhalten ausgeübt?')).toBeTruthy();
		expect(within(panel).getByText(/Waren Sie allein oder mit anderen Personen zusammen\?/)).toBeTruthy();
		fireEvent.change(within(panel).getByLabelText('Aktivität'), { target: { value: 'Schuhe ansehen' } });
		fireEvent.change(within(panel).getByLabelText('Minuten'), { target: { value: '75' } });
		expect((within(panel).getByLabelText('Minuten') as HTMLInputElement).value).toBe('59');
		fireEvent.change(within(panel).getByLabelText('Minuten'), { target: { value: '45' } });
		fireEvent.click(within(panel).getByText('Eintrag speichern'));
		await waitFor(() =>
			expect(created[1]).toEqual({
				kind: 'phase',
				day: today,
				data: { topic: 'c-shopping', items: [{ activity: 'Schuhe ansehen', minutes: 45 }] }
			})
		);
	});

	it('records joints and bongs directly with the entry, without an extra add step', async () => {
		const created: any[] = [];
		const { host } = fakeHost({
			'GET /me/tools/consumption-diary': () => tool([topics(['cannabis'])]),
			'POST /me/tools/consumption-diary/entries': (body) => {
				created.push(body);
				return record(body.kind, body.data, body.day);
			},
			[`PUT /me/tools/consumption-diary/keyed/day-summary/${today}_cannabis`]: (body) =>
				record('day-summary', body.data, today, `${today}_cannabis`)
		});
		open(host);
		await screen.findByRole('radiogroup', { name: `Cannabis am ${formatDayShort(today)}` });
		fireEvent.click(screen.getByLabelText(`Tagesansicht für ${formatDayShort(today)}`));
		const panel = await screen.findByRole('rowgroup', { name: /^Einträge vom / });
		fireEvent.click(within(panel).getByRole('button', { name: 'Hinzufügen: Cannabis' }));
		expect(within(panel).queryByText('Protokollierter Konsum:')).toBeNull();
		fireEvent.change(within(panel).getByLabelText('Joints'), { target: { value: '2' } });
		fireEvent.change(within(panel).getByLabelText('Bongs'), { target: { value: '1' } });
		fireEvent.click(within(panel).getByText('Konsumphase speichern'));
		await waitFor(() =>
			expect(created[0]).toEqual({
				kind: 'phase',
				day: today,
				data: {
					topic: 'cannabis',
					items: [
						{ unit: 'joint', count: 2 },
						{ unit: 'bong', count: 1 }
					]
				}
			})
		);
	});

	const historyDiary = () => {
		const yesterday = addDays(today, -1);
		return diaryOf([
			topics(['alcohol', 'cannabis']),
			record('phase', { topic: 'alcohol', items: [{ drink: 'beer', size: '0,5 l', count: 2 }] }, today),
			record('day-summary', { topic: 'alcohol', consumed: false }, yesterday, `${yesterday}_alcohol`),
			record('phase', { topic: 'cannabis', items: [{ unit: 'joint', count: 2 }] }, yesterday)
		]);
	};

	it('stacks the history of all areas over the same days with one overview row per area', async () => {
		const download = vi.fn(async () => undefined);
		const { container } = renderWith(
			fakeHost({}).host,
			<History diary={historyDiary()} today={today} download={download} />
		);
		expect((screen.getByLabelText('Bereich') as HTMLSelectElement).value).toBe('all');
		const alcohol = screen.getByRole('img', { name: /^Diagramm Alkohol: Gramm Alkohol pro Tag, / });
		const cannabis = screen.getByRole('img', { name: /^Diagramm Cannabis: Konsumeinheiten pro Tag, / });
		const slots = (chart: Element) => chart.querySelectorAll('.bt-chart__day').length;
		expect(slots(alcohol)).toBe(7);
		expect(slots(cannabis)).toBe(7);
		expect(alcohol.getAttribute('width')).toBe(cannabis.getAttribute('width'));
		expect(alcohol.querySelectorAll('.bt-chart__day.is-none')).toHaveLength(1);
		expect(alcohol.querySelectorAll('.bt-chart__day.is-empty')).toHaveLength(5);
		expect(screen.getAllByText('1 von 7 Tagen mit Konsum')).toHaveLength(2);
		const overview = screen.getByRole('region', { name: 'Mein Konsumverlauf' });
		const rows = within(overview).getAllByRole('row');
		expect(rows.map((row) => within(row).queryAllByRole('rowheader')[0]?.textContent ?? '')).toEqual([
			'',
			'Alkohol',
			'Cannabis'
		]);
		expect(within(rows[1]!).getByText('1 von 7')).toBeTruthy();
		fireEvent.click(screen.getByRole('radio', { name: 'Letzte 30 Tage' }));
		expect(slots(screen.getByRole('img', { name: /^Diagramm Alkohol/ }))).toBe(30);
		expect(slots(screen.getByRole('img', { name: /^Diagramm Cannabis/ }))).toBe(30);
		const table = container.querySelector('.bt-history__table table') as HTMLTableElement;
		expect([...table.querySelectorAll('thead th')].map((cell) => cell.textContent)).toEqual([
			'Datum',
			'Alkohol',
			'Cannabis'
		]);
		expect(table.querySelectorAll('tbody tr')).toHaveLength(30);
		fireEvent.click(screen.getByText('Als PDF exportieren'));
		await waitFor(() =>
			expect(download).toHaveBeenCalledWith('history', { area: 'all', from: addDays(today, -29), to: today })
		);
	});

	it('compares each area with the period before in percent, as totals, or says it has no answers', () => {
		const day = (offset: number) => addDays(today, offset);
		renderWith(
			fakeHost({}).host,
			<History
				diary={diaryOf([
					topics(['alcohol', 'cannabis', 'media']),
					record('phase', { topic: 'alcohol', items: [{ drink: 'beer', size: '0,5 l', count: 2 }] }, day(-8)),
					record('phase', { topic: 'alcohol', items: [{ drink: 'beer', size: '0,5 l', count: 3 }] }, today),
					record('day-summary', { topic: 'cannabis', consumed: false }, day(-9), `${day(-9)}_cannabis`),
					record('phase', { topic: 'cannabis', items: [{ unit: 'joint', count: 2 }] }, day(-1)),
					record('phase', { topic: 'media', items: [{ activity: 'rpg', minutes: 90 }] }, today)
				])}
				today={today}
			/>
		);
		const overview = screen.getByRole('region', { name: 'Mein Konsumverlauf' });
		const row = (name: string) =>
			within(overview).getByRole('rowheader', { name }).parentElement as HTMLElement;
		expect(within(row('Alkohol')).getByText('+50 %').className).not.toContain('is-better');
		expect(within(row('Alkohol')).getByText('38 g → 57 g')).toBeTruthy();
		expect(within(row('Cannabis')).getByText('0 Konsumeinheiten → 2 Konsumeinheiten')).toBeTruthy();
		expect(within(row('Cannabis')).queryByText(/%/)).toBeNull();
		expect(within(row('Medien')).getByText('keine Angaben im Zeitraum davor')).toBeTruthy();
		expect(within(overview).getByText(`Vergleich mit ${formatPeriod(day(-13), day(-7), 'de')}`)).toBeTruthy();
		fireEvent.change(screen.getByLabelText('Bereich', { selector: 'select' }), {
			target: { value: 'alcohol' }
		});
		const single = screen.getByRole('region', { name: 'Mein Konsumverlauf' });
		expect(within(single).getByText('+50 %')).toBeTruthy();
		expect(within(single).getByText('38 g → 57 g')).toBeTruthy();
	});

	it('shows only the areas the client keeps, even when others have older entries', () => {
		renderWith(
			fakeHost({}).host,
			<History
				diary={diaryOf([
					topics(['alcohol']),
					record('phase', { topic: 'alcohol', items: [{ drink: 'beer', size: '0,5 l', count: 1 }] }, today),
					record('phase', { topic: 'gambling', items: [{ activity: 'slots', minutes: 30 }] }, today)
				])}
				today={today}
			/>
		);
		expect(screen.getByRole('img', { name: /^Diagramm Alkohol/ })).toBeTruthy();
		expect(screen.queryByRole('img', { name: /^Diagramm Glücksspiel/ })).toBeNull();
		expect(screen.queryByText('Glücksspiel')).toBeNull();
	});

	it('marks a day in every chart and shows the values of all areas, also by keyboard', () => {
		renderWith(fakeHost({}).host, <History diary={historyDiary()} today={today} />);
		const charts = screen.getByRole('group', { name: /^Verlauf je Bereich/ });
		fireEvent.keyDown(charts, { key: 'End' });
		expect(document.querySelectorAll('.bt-chart__cursor')).toHaveLength(2);
		expect(within(charts).getByText(`${formatDayShort(today, 'de')}`)).toBeTruthy();
		expect(within(charts).getByText(/Alkohol: 38 g Alkohol/)).toBeTruthy();
		expect(within(charts).getByText(/Cannabis: keine Angabe/)).toBeTruthy();
		fireEvent.keyDown(charts, { key: 'ArrowLeft' });
		expect(within(charts).getByText(/Alkohol: kein Konsum/)).toBeTruthy();
		expect(within(charts).getByText(/Cannabis: 2 Konsumeinheiten/)).toBeTruthy();
		fireEvent.keyDown(charts, { key: 'Escape' });
		expect(document.querySelectorAll('.bt-chart__cursor')).toHaveLength(0);
	});

	it('narrows the history to one area with gaps, days without use and the PDF', async () => {
		const download = vi.fn(async () => undefined);
		renderWith(fakeHost({}).host, <History diary={historyDiary()} today={today} download={download} />);
		fireEvent.change(screen.getByLabelText('Bereich'), { target: { value: 'alcohol' } });
		expect(screen.getAllByRole('img')).toHaveLength(1);
		expect(screen.getByRole('img', { name: /^Diagramm Alkohol: Gramm Alkohol pro Tag, / })).toBeTruthy();
		expect(screen.getByRole('img').getAttribute('height')).toBe('250');
		expect(screen.getByText('1 von 7 Tagen mit Konsum')).toBeTruthy();
		const overview = screen.getByRole('region', { name: 'Mein Konsumverlauf' });
		expect(within(overview).getByText('1 von 7')).toBeTruthy();
		expect(within(overview).getAllByText('keine Angaben im Zeitraum davor')).toHaveLength(2);
		expect(
			within(overview).getByText(
				`Vergleich mit ${formatPeriod(addDays(today, -13), addDays(today, -7), 'de')}`
			)
		).toBeTruthy();
		expect(within(overview).getByText('Aktuell konsumfrei').nextSibling?.textContent).toBe('0 Tage');
		expect(within(overview).getByText('Längste konsumfreie Phase').nextSibling?.textContent).toBe('1 Tag');
		expect(screen.getByText(/1 konsumfreier Tag, 5 Tage ohne Angabe/)).toBeTruthy();
		expect(screen.getAllByText('38 g Alkohol').length).toBeGreaterThan(0);
		fireEvent.click(screen.getByRole('radio', { name: 'Letzte 30 Tage' }));
		expect(screen.getByText('1 von 30 Tagen mit Konsum')).toBeTruthy();
		fireEvent.change(screen.getByLabelText('Bereich'), { target: { value: 'cannabis' } });
		expect(screen.getByText('1 von 30 Tagen mit Konsum')).toBeTruthy();
		expect(screen.queryByRole('img', { name: /^Diagramm Alkohol/ })).toBeNull();
		fireEvent.click(screen.getByText('Als PDF exportieren'));
		await waitFor(() =>
			expect(download).toHaveBeenCalledWith('history', {
				area: 'cannabis',
				from: addDays(today, -29),
				to: today
			})
		);
	});

	it('shows counsellors the week with sums per topic and the details of a day', () => {
		const scrolled = vi.fn();
		Element.prototype.scrollIntoView = scrolled;
		const monday = weekStart(today);
		render(
			<div className="bt">
				<ConsumptionCounsellor
					entries={[
						topics(['alcohol', 'gambling']),
						record('day-summary', { topic: 'alcohol', consumed: true }, monday, `${monday}_alcohol`),
						record('day-note', { plan: 'Weniger' }, monday, monday),
						record(
							'phase',
							{ topic: 'alcohol', items: [{ drink: 'beer', size: '0,5 l', count: 3 }], trigger: 'Stress' },
							monday
						),
						record(
							'day-summary',
							{ topic: 'gambling', consumed: false },
							monday,
							`${monday}_gambling`,
							'2026-01-01T00:00:00.000Z'
						)
					]}
					linked={{}}
					options={{}}
					locale="de"
					isNew={(e) => e.updatedAt > '2026-06-01'}
				/>
			</div>
		);
		const tile = screen.getByText(formatDayShort(monday)).closest('button') as HTMLElement;
		expect(within(tile).getByText('3 Getränke, ca. 57 g Alkohol')).toBeTruthy();
		expect(within(tile).getByText('kein Konsum')).toBeTruthy();
		expect(within(tile).getByText('Neu')).toBeTruthy();
		fireEvent.click(tile);
		expect(scrolled).toHaveBeenCalledWith(expect.objectContaining({ block: 'nearest' }));
		expect(document.activeElement).toBe(screen.getByRole('region', { name: /^Einträge vom / }));
		expect(screen.getByText('Stress')).toBeTruthy();
		expect(screen.getByText('Weniger')).toBeTruthy();
		expect(screen.getByText('An diesem Tag wurde nicht gespielt.')).toBeTruthy();
		expect(screen.queryByText('Hinzufügen')).toBeNull();
		expect(screen.getAllByText('Resümee neu')).toHaveLength(1);
	});

	it('marks no summary as new for a topic answered without a summary', () => {
		const monday = weekStart(today);
		render(
			<div className="bt">
				<ConsumptionCounsellor
					entries={[
						topics(['cannabis']),
						record('day-summary', { topic: 'cannabis', consumed: true }, monday, `${monday}_cannabis`),
						record('phase', { topic: 'cannabis', items: [{ unit: 'joint', count: 2 }] }, monday)
					]}
					linked={{}}
					options={{}}
					locale="de"
					isNew={() => true}
				/>
			</div>
		);
		fireEvent.click(screen.getByText(formatDayShort(monday)).closest('button') as HTMLElement);
		expect(screen.getAllByText('Neu').length).toBeGreaterThan(0);
		expect(screen.queryByText('Resümee neu')).toBeNull();
	});

	it('speaks English', async () => {
		const { host } = fakeHost(
			{
				'GET /me/tools/consumption-diary': () =>
					tool([
						topics(['alcohol']),
						record('day-summary', { topic: 'alcohol', consumed: true }, today, `${today}_alcohol`),
						record(
							'phase',
							{ topic: 'alcohol', start: '19:00', items: [{ drink: 'beer', size: '0,5 l', count: 2 }] },
							today
						)
					])
			},
			{ locale: 'en' }
		);
		open(host);
		expect(
			await screen.findByRole('radiogroup', {
				name: `Alcohol on ${formatDayShort(today, 'en')}`
			})
		).toBeTruthy();
		expect(screen.getByText('My week', { selector: 'h3' })).toBeTruthy();
		fireEvent.click(screen.getByLabelText(`Day view for ${formatDayShort(today, 'en')}`));
		expect(await screen.findByRole('rowheader', { name: '19:00' })).toBeTruthy();
		expect(screen.getByRole('button', { name: '2x 0.5 l Beer, Edit phase' })).toBeTruthy();
		fireEvent.click(screen.getByRole('button', { name: 'Write review of the day' }));
		expect(screen.getByText('How would you rate today with regard to your alcohol use?')).toBeTruthy();
		fireEvent.click(screen.getByRole('button', { name: 'Add: Alcohol' }));
		expect(screen.getByText('Alcohol: add a phase of drinking')).toBeTruthy();
		fireEvent.change(screen.getByLabelText('Drink'), { target: { value: 'wine' } });
		expect(screen.getByRole('option', { name: '0.375 l' })).toBeTruthy();
	});

	it('words the day of an own behaviour as the behaviour it is about', async () => {
		const { host } = fakeHost({
			'GET /me/tools/consumption-diary': () =>
				tool([
					record(
						'topics',
						{
							topics: ['c-shopping'],
							custom: [{ id: 'c-shopping', type: 'behaviour', name: 'Online-Shopping' }]
						},
						null,
						'main'
					),
					record('day-summary', { topic: 'c-shopping', consumed: false }, today, `${today}_c-shopping`)
				])
		});
		open(host);
		fireEvent.click(await screen.findByLabelText(`Tagesansicht für ${formatDayShort(today)}`));
		fireEvent.click(await screen.findByRole('button', { name: 'Resümee des Tages schreiben' }));
		expect(
			await screen.findByText(/^Sie haben heute das Verhalten nicht gezeigt, das Sie verändern möchten\./)
		).toBeTruthy();
		expect(
			screen.getByText(
				'Wie bewerten Sie den heutigen Tag im Hinblick auf das Verhalten, das Sie verändern möchten?'
			)
		).toBeTruthy();
		expect(screen.getByText(/Denken Sie dabei an Ihr persönliches Veränderungsziel\./)).toBeTruthy();
		expect(screen.getByText(/auf das Verhalten zu verzichten, es zeitlich zu begrenzen/)).toBeTruthy();
	});

	it('addresses the client informally in German', async () => {
		const { host } = fakeHost(
			{
				'GET /me/tools/consumption-diary': () => tool([topics(['gambling'])]),
				[`PUT /me/tools/consumption-diary/keyed/day-summary/${today}_gambling`]: (body) =>
					record('day-summary', body.data, today, `${today}_gambling`)
			},
			{ informal: true }
		);
		open(host);
		const group = await screen.findByRole('radiogroup', {
			name: `Glücksspiel am ${formatDayShort(today)}`
		});
		expect(screen.getByRole('columnheader', { name: 'Hast du Glücksspiele gespielt?' })).toBeTruthy();
		fireEvent.click(within(group).getByText('nein'));
		await waitFor(() => expect(group.className).not.toContain('is-empty'));
		fireEvent.click(screen.getByLabelText(`Tagesansicht für ${formatDayShort(today)}`));
		fireEvent.click(await screen.findByRole('button', { name: 'Resümee des Tages schreiben' }));
		expect(screen.getByText(/^Du hast heute keine Glücksspiele gespielt\? Wunderbar!/)).toBeTruthy();
		expect(screen.getByLabelText('Was nimmst du dir für morgen vor?')).toBeTruthy();
	});

	it('shows counsellors the week in English', () => {
		const monday = weekStart(today);
		renderWith(
			fakeHost({}, { locale: 'en' }).host,
			<ConsumptionCounsellor
				entries={[
					topics(['alcohol']),
					record('phase', { topic: 'alcohol', items: [{ drink: 'beer', size: '0,5 l', count: 3 }] }, monday)
				]}
				linked={{}}
				options={{}}
				locale="en"
				isNew={() => false}
			/>
		);
		expect(screen.getByText('Topics recorded: Alcohol')).toBeTruthy();
		expect(screen.getByText('3 drinks, about 57 g of alcohol')).toBeTruthy();
	});
});
