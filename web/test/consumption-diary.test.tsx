import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { addDays, formatDayShort, localToday, weekStart } from '../../shared/days.ts';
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
		const group = await screen.findByRole('radiogroup', {
			name: `${formatDayShort(today)}: Haben Sie Alkohol getrunken?`
		});
		fireEvent.click(within(group).getByText('nein'));
		await waitFor(() =>
			expect(calls[0]).toEqual({ data: { topic: 'alcohol', consumed: false }, day: today })
		);
		fireEvent.click(screen.getByLabelText(`Tagesansicht für ${formatDayShort(today)}`));
		const panel = await screen.findByRole('region', { name: /^Einträge vom / });
		expect(within(panel).getByText('An diesem Tag wurde nicht konsumiert.')).toBeTruthy();
		expect(within(panel).getByText('Noch keine Angabe für diesen Tag.')).toBeTruthy();
		fireEvent.click(within(panel).getByLabelText('Mehr Infos: Alkohol'));
		expect(within(panel).getByText(/Sie haben heute keinen Alkohol getrunken\? Wunderbar!/)).toBeTruthy();
		fireEvent.change(within(panel).getByLabelText('Was nehmen Sie sich für morgen vor?'), {
			target: { value: 'Laufen gehen' }
		});
		fireEvent.click(within(panel).getByText('Speichern'));
		await waitFor(() => expect(calls.at(-1)).toEqual({ data: { plan: 'Laufen gehen' }, day: today }));
		expect(within(panel).getByText('Gespeichert')).toBeTruthy();
	});

	it('adds an entry in the day view and asks before "nein" deletes the entries', async () => {
		const created: any[] = [];
		const { host } = fakeHost({
			'GET /me/tools/consumption-diary': () =>
				tool([
					topics(['alcohol']),
					record('day-summary', { topic: 'alcohol', consumed: true }, today, `${today}_alcohol`)
				]),
			'POST /me/tools/consumption-diary/entries': (body) => {
				created.push(body);
				return record(body.kind, body.data, body.day);
			},
			[`PUT /me/tools/consumption-diary/keyed/day-summary/${today}_alcohol`]: (body) =>
				record('day-summary', body.data, today, `${today}_alcohol`)
		});
		open(host);
		fireEvent.click(await screen.findByLabelText(`Tagesansicht für ${formatDayShort(today)}`));
		const panel = await screen.findByRole('region', { name: /^Einträge vom / });
		expect(within(panel).getByText('bisher kein Eintrag')).toBeTruthy();
		fireEvent.click(within(panel).getByRole('button', { name: 'Hinzufügen: Alkohol' }));
		expect(within(panel).getByText('Alkohol: Konsumphase eintragen')).toBeTruthy();
		fireEvent.click(within(panel).getByText('Konsumphase speichern'));
		expect(within(panel).getByRole('alert')).toBeTruthy();
		fireEvent.change(within(panel).getByLabelText('Getränk'), { target: { value: 'beer' } });
		fireEvent.change(within(panel).getByLabelText('Größe'), { target: { value: '0,5 l' } });
		fireEvent.change(within(panel).getByLabelText('Anzahl'), { target: { value: '2' } });
		fireEvent.click(within(panel).getByText('eintragen'));
		expect(within(panel).getByText('2x 0,5 l Bier')).toBeTruthy();
		fireEvent.change(within(panel).getByLabelText('Uhrzeit (Beginn)'), { target: { value: '19:00' } });
		fireEvent.change(within(panel).getByLabelText('Mit wem und wo haben Sie getrunken?'), {
			target: { value: 'Kneipe' }
		});
		fireEvent.click(within(panel).getByText('Konsumphase speichern'));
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
		expect(await within(panel).findByText('19:00 Uhr:')).toBeTruthy();
		fireEvent.click(
			within(within(panel).getByRole('radiogroup', { name: 'Haben Sie heute Alkohol getrunken?' })).getByText(
				'nein'
			)
		);
		expect(
			within(panel).getByText(
				'Alle für diesen Tag eingetragenen Konsumphasen werden gelöscht. Trotzdem fortfahren?'
			)
		).toBeTruthy();
		fireEvent.click(within(panel).getByText('Abbrechen'));
		expect(within(panel).getByText('19:00 Uhr:')).toBeTruthy();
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
			await screen.findByRole('radiogroup', {
				name: `${formatDayShort(today)}: Haben Sie Nikotin konsumiert?`
			})
		).toBeTruthy();
		fireEvent.click(screen.getByLabelText(`Tagesansicht für ${formatDayShort(today)}`));
		const panel = await screen.findByRole('region', { name: /^Einträge vom / });
		expect(
			within(panel).getByText('Haben Sie heute das Verhalten gezeigt, das Sie verändern möchten?')
		).toBeTruthy();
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

	it('shows the history of one area with gaps, days without use and the PDF', async () => {
		const download = vi.fn(async () => undefined);
		const yesterday = addDays(today, -1);
		renderWith(
			fakeHost({}).host,
			<History
				diary={diaryOf([
					topics(['alcohol', 'cannabis']),
					record('phase', { topic: 'alcohol', items: [{ drink: 'beer', size: '0,5 l', count: 2 }] }, today),
					record('day-summary', { topic: 'alcohol', consumed: false }, yesterday, `${yesterday}_alcohol`)
				])}
				today={today}
				download={download}
			/>
		);
		expect(screen.getByRole('img', { name: /^Diagramm Alkohol: Gramm Alkohol pro Tag, / })).toBeTruthy();
		expect(screen.getByText('1 von 7 Tagen mit Konsum')).toBeTruthy();
		const overview = screen.getByRole('region', { name: 'Mein Konsumverlauf' });
		expect(within(overview).getByText('1 von 7')).toBeTruthy();
		expect(within(overview).getAllByText('Noch kein Vergleich möglich')).toHaveLength(2);
		expect(within(overview).getByText('Aktuell konsumfrei').nextSibling?.textContent).toBe('0 Tage');
		expect(within(overview).getByText('Längste konsumfreie Phase').nextSibling?.textContent).toBe('1 Tag');
		expect(screen.getByText(/1 konsumfreier Tag, 5 Tage ohne Angabe/)).toBeTruthy();
		expect(screen.getAllByText('38 g Alkohol').length).toBeGreaterThan(0);
		fireEvent.click(screen.getByRole('radio', { name: 'Letzte 30 Tage' }));
		expect(screen.getByText('1 von 30 Tagen mit Konsum')).toBeTruthy();
		fireEvent.change(screen.getByLabelText('Bereich'), { target: { value: 'cannabis' } });
		expect(screen.getByText('0 von 30 Tagen mit Konsum')).toBeTruthy();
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
				name: `${formatDayShort(today, 'en')}: Did you drink alcohol?`
			})
		).toBeTruthy();
		expect(screen.getByText('My week', { selector: 'h3' })).toBeTruthy();
		fireEvent.click(screen.getByLabelText(`Day view for ${formatDayShort(today, 'en')}`));
		expect(await screen.findByText('Did you drink alcohol today?')).toBeTruthy();
		expect(screen.getByText('19:00:')).toBeTruthy();
		expect(screen.getByText('2x 0.5 l Beer')).toBeTruthy();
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
			name: `${formatDayShort(today)}: Hast du Glücksspiele gespielt?`
		});
		fireEvent.click(within(group).getByText('nein'));
		fireEvent.click(screen.getByLabelText(`Tagesansicht für ${formatDayShort(today)}`));
		expect(await screen.findByText('An diesem Tag wurde nicht gespielt.')).toBeTruthy();
		fireEvent.click(screen.getByLabelText('Mehr Infos: Glücksspiel'));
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
