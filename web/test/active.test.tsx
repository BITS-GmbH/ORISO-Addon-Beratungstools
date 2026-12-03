import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ToolPage } from '../src/core/ToolPage.tsx';
import { ActiveCounsellor } from '../src/tools/active/ActiveCounsellor.tsx';
import { entry, fakeHost, renderWith } from './fakeHost.tsx';

const tool = (entries: unknown[]) => ({
	id: 'active',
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
		<ToolPage toolId="active" mode="client" backLabel="Meine Tools" onBack={() => undefined} />
	);

describe('Aktiv sein', () => {
	it('plans an activity from a suggestion, with an optional companion', async () => {
		let created: any = null;
		const { host } = fakeHost({
			'GET /me/tools/active': () => tool([]),
			'POST /me/tools/active/entries': (body) => {
				created = body;
				return entry(body.kind, body.data);
			}
		});
		open(host);
		expect(await screen.findByText('Noch keine Aktivitäten eingetragen.')).toBeTruthy();
		fireEvent.click(screen.getByText('Aktivität hinzufügen'));
		expect(screen.getByRole('alert').textContent).toBe('Bitte tragen Sie eine Aktivität ein.');
		fireEvent.change(screen.getByLabelText('Begleitung (optional)'), { target: { value: 'Peter' } });
		fireEvent.click(screen.getByText('Vorschläge für Aktivitäten'));
		expect(screen.getByLabelText('Aktivität eintragen')).toBeTruthy();
		expect(screen.getByText('Eingetragene Aktivitäten')).toBeTruthy();
		fireEvent.click(screen.getByRole('tab', { name: 'Genuss' }));
		fireEvent.click(screen.getByText('Pizza bestellen'));
		expect(screen.queryByRole('tab', { name: 'Genuss' })).toBeNull();
		expect((screen.getByLabelText('Aktivität eintragen') as HTMLInputElement).value).toBe('Pizza bestellen');
		expect((screen.getByLabelText('Begleitung (optional)') as HTMLInputElement).value).toBe('Peter');
		fireEvent.click(screen.getByText('Aktivität hinzufügen'));
		expect(screen.getByRole('alert').textContent).toBe('Bitte wählen Sie ein Herausforderungslevel aus.');
		fireEvent.click(screen.getByRole('radio', { name: '2 von 5' }));
		fireEvent.click(screen.getByText('Aktivität hinzufügen'));
		await waitFor(() =>
			expect(created).toEqual({
				kind: 'activity',
				data: { title: 'Pizza bestellen', repeat: 'none', companion: 'Peter', level: 2 }
			})
		);
		expect(await screen.findByText('Herausforderungslevel: 2 von 5')).toBeTruthy();
		expect(await screen.findByText('Nächster Termin: kein Termin')).toBeTruthy();
	});

	it('asks for a date when a repetition is chosen', async () => {
		const { host } = fakeHost({ 'GET /me/tools/active': () => tool([]) });
		open(host);
		fireEvent.change(await screen.findByLabelText('Aktivität eintragen'), { target: { value: 'Joggen' } });
		fireEvent.change(screen.getByLabelText('Aktivität wiederholen?'), { target: { value: 'weekly' } });
		fireEvent.click(screen.getByText('Aktivität hinzufügen'));
		expect(screen.getByRole('alert').textContent).toContain('Datum');
	});

	it('edits an activity on click and deletes only after confirmation', async () => {
		const activity = entry('activity', {
			title: 'Schwimmen',
			date: '2099-01-05',
			time: '18:00',
			repeat: 'none'
		});
		let updated: any = null;
		const { host, calls } = fakeHost({
			'GET /me/tools/active': () => tool([activity]),
			[`PUT /me/tools/active/entries/${activity.id}`]: (body) => {
				updated = body;
				return { ...activity, data: body.data };
			},
			[`DELETE /me/tools/active/entries/${activity.id}`]: () => undefined
		});
		open(host);
		expect(await screen.findByText('Nächster Termin: Montag, 05.01.2099, 18:00 Uhr')).toBeTruthy();
		fireEvent.click(screen.getByLabelText('Bearbeiten: Schwimmen'));
		fireEvent.change(screen.getByLabelText('Aktivität eintragen'), { target: { value: 'Schwimmen gehen' } });
		fireEvent.click(screen.getByRole('radio', { name: '5 von 5, sehr herausfordernd' }));
		fireEvent.click(screen.getByText('Änderung speichern'));
		await waitFor(() => expect(updated?.data).toMatchObject({ title: 'Schwimmen gehen', level: 5 }));
		fireEvent.click(await screen.findByLabelText('Löschen: Schwimmen gehen'));
		const item = screen.getByText('Diese Aktivität löschen?').parentElement as HTMLElement;
		fireEvent.click(within(item).getByText('Löschen'));
		await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
	});

	it('shows the activities read only with "neu" markers for counsellors', () => {
		const seen = entry('activity', { title: 'Lesen', repeat: 'none' }, null, '2026-11-01T09:00:00.000Z');
		const fresh = entry('activity', {
			title: 'Kino',
			date: '2099-01-05',
			repeat: 'none',
			companion: 'Marie'
		});
		render(
			<div className="bt">
				<ActiveCounsellor
					entries={[seen, fresh]}
					linked={{}}
					options={{}}
					locale="de"
					isNew={(e) => e.updatedAt > '2026-11-10'}
				/>
			</div>
		);
		expect(screen.getAllByText('Neu')).toHaveLength(1);
		expect(screen.getByText('Montag, 05.01.2099')).toBeTruthy();
		expect(screen.getByText('Marie')).toBeTruthy();
		expect(screen.queryByText('Löschen')).toBeNull();
	});

	it('speaks English to an English client', async () => {
		let created: any = null;
		const activity = entry('activity', {
			title: 'Schwimmen',
			date: '2099-01-05',
			time: '18:00',
			repeat: 'weekly',
			companion: 'Marie'
		});
		const { host } = fakeHost(
			{
				'GET /me/tools/active': () => tool([activity]),
				'POST /me/tools/active/entries': (body) => {
					created = body;
					return entry(body.kind, body.data);
				}
			},
			{ locale: 'en' }
		);
		open(host);
		expect(await screen.findByText('Next date: Monday, 05/01/2099, 18:00')).toBeTruthy();
		expect(screen.getByText('Repeats: weekly on Monday')).toBeTruthy();
		expect(screen.getByText('Company: Marie')).toBeTruthy();
		expect(screen.getByText('Export dates')).toBeTruthy();
		fireEvent.click(screen.getByText('Add activity'));
		expect(screen.getByRole('alert').textContent).toBe('Please enter an activity.');
		fireEvent.click(screen.getByText('Ideas for activities'));
		fireEvent.click(screen.getByRole('tab', { name: 'Treats' }));
		fireEvent.click(screen.getByText('Order a pizza'));
		expect((screen.getByLabelText('Enter an activity') as HTMLInputElement).value).toBe('Order a pizza');
		fireEvent.click(screen.getByRole('radio', { name: '1 of 5, very easy' }));
		fireEvent.click(screen.getByText('Add activity'));
		await waitFor(() =>
			expect(created).toEqual({
				kind: 'activity',
				data: { title: 'Order a pizza', repeat: 'none', level: 1 }
			})
		);
	});

	it('addresses the client informally in German', async () => {
		const { host } = fakeHost({ 'GET /me/tools/active': () => tool([]) }, { informal: true });
		open(host);
		fireEvent.click(await screen.findByText('Aktivität hinzufügen'));
		expect(screen.getByRole('alert').textContent).toBe('Bitte trage eine Aktivität ein.');
		fireEvent.click(screen.getByText('So nutzt du die Übung'));
		expect(screen.getByText(/^Trag unten deine geplanten Aktivitäten ein/)).toBeTruthy();
	});

	it('asks after a past date whether the activity took place, "offen" until answered', async () => {
		const past = entry('activity', { title: 'Schwimmen', date: '2026-01-05', time: '18:00', repeat: 'none' });
		const future = entry('activity', { title: 'Kino', date: '2099-01-05', repeat: 'none', level: 2 });
		let updated: any = null;
		const { host } = fakeHost({
			'GET /me/tools/active': () => tool([past, future]),
			[`PUT /me/tools/active/entries/${past.id}`]: (body) => {
				updated = body;
				return { ...past, data: body.data };
			}
		});
		open(host);
		expect(
			await screen.findByText('Haben Sie die Aktivität am Montag, 05.01.2026 durchgeführt?')
		).toBeTruthy();
		expect(screen.getAllByText(/^Durchführung am/)).toHaveLength(1);
		expect(screen.getByText('offen')).toBeTruthy();
		fireEvent.click(screen.getByRole('radio', { name: 'teilweise durchgeführt' }));
		fireEvent.change(screen.getByLabelText('Reflexion (optional)'), { target: { value: ' Nur kurz. ' } });
		fireEvent.click(screen.getByText('Rückmeldung speichern'));
		await waitFor(() =>
			expect(updated?.data).toEqual({
				title: 'Schwimmen',
				date: '2026-01-05',
				time: '18:00',
				repeat: 'none',
				reviews: [{ day: '2026-01-05', outcome: 'partly', note: 'Nur kurz.' }]
			})
		);
		expect(await screen.findByText('Reflexion: Nur kurz.')).toBeTruthy();
		expect(screen.getByText('Rückmeldung ändern')).toBeTruthy();
	});

	it('keeps the answers when an activity is edited', async () => {
		const reviews = [{ day: '2026-01-05', outcome: 'done' }];
		const past = entry('activity', {
			title: 'Lesen',
			date: '2026-01-05',
			repeat: 'none',
			level: 2,
			reviews
		});
		let updated: any = null;
		const { host } = fakeHost({
			'GET /me/tools/active': () => tool([past]),
			[`PUT /me/tools/active/entries/${past.id}`]: (body) => {
				updated = body;
				return { ...past, data: body.data };
			}
		});
		open(host);
		fireEvent.click(await screen.findByLabelText('Bearbeiten: Lesen'));
		fireEvent.change(screen.getByLabelText('Begleitung (optional)'), { target: { value: 'Ali' } });
		fireEvent.click(screen.getByText('Änderung speichern'));
		await waitFor(() => expect(updated?.data).toMatchObject({ companion: 'Ali', level: 2, reviews }));
	});

	it('shows counsellors the level and whether past dates took place', () => {
		const answered = entry('activity', {
			title: 'Laufen',
			date: '2026-01-05',
			repeat: 'none',
			level: 4,
			reviews: [{ day: '2026-01-05', outcome: 'not', note: 'Es hat geregnet.' }]
		});
		const unanswered = entry('activity', { title: 'Malen', date: '2026-01-06', repeat: 'none' });
		render(
			<div className="bt">
				<ActiveCounsellor
					entries={[answered, unanswered]}
					linked={{}}
					options={{}}
					locale="de"
					isNew={() => false}
				/>
			</div>
		);
		expect(screen.getByText('4 von 5')).toBeTruthy();
		expect(screen.getByText('keine Angabe')).toBeTruthy();
		expect(screen.getByText('Montag, 05.01.2026: nicht durchgeführt')).toBeTruthy();
		expect(screen.getByText('Reflexion: Es hat geregnet.')).toBeTruthy();
		expect(screen.getByText('Dienstag, 06.01.2026: offen')).toBeTruthy();
	});

	it('shows the counsellor view in English', () => {
		const custom = entry('activity', {
			title: 'Kurs',
			date: '2099-01-05',
			repeat: 'custom',
			dates: ['2099-01-12']
		});
		const { host } = fakeHost({}, { locale: 'en' });
		renderWith(
			host,
			<ActiveCounsellor
				entries={[custom]}
				linked={{}}
				options={{}}
				locale="en"
				isNew={(e) => e.updatedAt > '2026-11-10'}
			/>
		);
		expect(screen.getByText('Next date')).toBeTruthy();
		expect(screen.getByText('Monday, 05/01/2099')).toBeTruthy();
		expect(screen.getByText('on single dates')).toBeTruthy();
		expect(screen.getByText('Monday, 05/01/2099: planned')).toBeTruthy();
		expect(screen.getByText('Monday, 12/01/2099: planned')).toBeTruthy();
		expect(screen.getByText('New')).toBeTruthy();
	});

	it('plans a series every two weeks on chosen weekdays, ending after 12 weeks without an end', async () => {
		let created: any = null;
		const { host } = fakeHost({
			'GET /me/tools/active': () => tool([]),
			'POST /me/tools/active/entries': (body) => {
				created = body;
				return entry(body.kind, body.data);
			}
		});
		open(host);
		fireEvent.change(await screen.findByLabelText('Aktivität eintragen'), { target: { value: 'Schwimmen' } });
		fireEvent.change(screen.getByLabelText('Datum auswählen (optional)'), {
			target: { value: '2099-01-07' }
		});
		fireEvent.change(screen.getByLabelText('Aktivität wiederholen?'), { target: { value: 'custom' } });
		expect(
			screen.getByText('Ohne Angabe endet die Wiederholung nach 12 Wochen, am 31.03.2099.')
		).toBeTruthy();
		fireEvent.change(screen.getByLabelText('Alle wie viele Wochen?'), { target: { value: '2' } });
		fireEvent.click(screen.getByRole('checkbox', { name: 'Montag' }));
		expect(
			screen.getByText('Wiederholung: alle 2 Wochen am Montag und Mittwoch, bis 31.03.2099')
		).toBeTruthy();
		fireEvent.click(screen.getByRole('checkbox', { name: 'Mittwoch' }));
		fireEvent.click(screen.getByRole('checkbox', { name: 'Donnerstag' }));
		fireEvent.click(screen.getByLabelText('endet nach einer Anzahl von Terminen'));
		fireEvent.change(screen.getByLabelText('Anzahl der Termine'), { target: { value: '6' } });
		fireEvent.click(screen.getByRole('radio', { name: '3 von 5' }));
		fireEvent.click(screen.getByText('Aktivität hinzufügen'));
		await waitFor(() =>
			expect(created?.data).toEqual({
				title: 'Schwimmen',
				date: '2099-01-07',
				repeat: 'custom',
				custom: 'weeks',
				every: 2,
				weekdays: [1, 4],
				count: 6,
				level: 3
			})
		);
		expect(
			await screen.findByText('Wiederholung: alle 2 Wochen am Montag und Donnerstag, 6 Termine')
		).toBeTruthy();
		fireEvent.click(screen.getByText('Alle 6 Termine'));
		expect(screen.getAllByText('geplant')).toHaveLength(6);
	});

	it('changes only one date of a series or this and all following dates', async () => {
		const series = entry('activity', {
			title: 'Laufen',
			date: '2099-01-05',
			time: '18:00',
			repeat: 'weekly',
			until: '2099-01-26',
			level: 2
		});
		const updates: any[] = [];
		const creates: any[] = [];
		const { host } = fakeHost({
			'GET /me/tools/active': () => tool([series]),
			[`PUT /me/tools/active/entries/${series.id}`]: (body) => {
				updates.push(body.data);
				return { ...series, data: body.data };
			},
			'POST /me/tools/active/entries': (body) => {
				creates.push(body.data);
				return entry(body.kind, body.data);
			}
		});
		open(host);
		fireEvent.click(await screen.findByText('Alle 4 Termine'));
		fireEvent.click(screen.getByLabelText('Termin bearbeiten: Montag, 12.01.2099'));
		expect(screen.getByLabelText('Nur den Termin am Montag, 12.01.2099')).toHaveProperty('checked', true);
		expect(screen.queryByLabelText('Aktivität wiederholen?')).toBeNull();
		fireEvent.change(screen.getByLabelText('Datum auswählen (optional)'), {
			target: { value: '2099-01-13' }
		});
		fireEvent.click(screen.getByText('Änderung speichern'));
		await waitFor(() =>
			expect(updates.at(-1)?.changes).toEqual([
				{ day: '2099-01-12', date: '2099-01-13', time: '18:00', title: 'Laufen', level: 2 }
			])
		);
		expect(creates).toHaveLength(0);

		fireEvent.click(screen.getByLabelText('Termin bearbeiten: Montag, 19.01.2099'));
		fireEvent.click(screen.getByLabelText('Diesen und alle folgenden Termine'));
		fireEvent.change(screen.getByLabelText('Uhrzeit auswählen (optional)'), { target: { value: '07:30' } });
		fireEvent.click(screen.getByText('Änderung speichern'));
		await waitFor(() => expect(creates).toHaveLength(1));
		expect(updates.at(-1)).toMatchObject({ date: '2099-01-05', until: '2099-01-18' });
		expect(creates[0]).toEqual({
			title: 'Laufen',
			date: '2099-01-19',
			time: '07:30',
			repeat: 'weekly',
			until: '2099-01-26',
			level: 2
		});
	});

	it('deletes one date of a series or this and all following', async () => {
		const series = entry('activity', {
			title: 'Laufen',
			date: '2099-01-05',
			repeat: 'weekly',
			count: 4,
			level: 2
		});
		const updates: any[] = [];
		const { host } = fakeHost({
			'GET /me/tools/active': () => tool([series]),
			[`PUT /me/tools/active/entries/${series.id}`]: (body) => {
				updates.push(body.data);
				return { ...series, data: body.data };
			}
		});
		open(host);
		fireEvent.click(await screen.findByText('Alle 4 Termine'));
		fireEvent.click(screen.getByLabelText('Termin löschen: Montag, 12.01.2099'));
		expect(screen.getByText('Welche Termine löschen?')).toBeTruthy();
		fireEvent.click(screen.getByText('Nur den Termin am Montag, 12.01.2099'));
		await waitFor(() => expect(updates.at(-1)?.skipped).toEqual(['2099-01-12']));
		expect(await screen.findByText('entfällt')).toBeTruthy();
		fireEvent.click(screen.getByLabelText('Termin löschen: Montag, 19.01.2099'));
		fireEvent.click(screen.getByText('Diesen und alle folgenden'));
		await waitFor(() =>
			expect(updates.at(-1)).toMatchObject({ until: '2099-01-18', skipped: ['2099-01-12'] })
		);
		expect(updates.at(-1).count).toBeUndefined();
	});
});
