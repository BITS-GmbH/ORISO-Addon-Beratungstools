import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ToolPage } from '../src/core/ToolPage.tsx';
import { TrafficLightCounsellor } from '../src/tools/traffic-light/TrafficLightCounsellor.tsx';
import { entry, fakeHost, renderWith } from './fakeHost.tsx';

const tool = (entries: unknown[]) => ({
	id: 'traffic-light',
	demo: false,
	shared: false,
	allowSharing: true,
	options: { intro: '' },
	entries
});

const page = () => (
	<ToolPage toolId="traffic-light" mode="client" backLabel="Meine Tools" onBack={() => undefined} />
);

const field = (name: RegExp) => screen.getByRole('region', { name }) as HTMLElement;

describe('Ampelmodell', () => {
	it('shows the instructions in the chosen form of address and an empty light', async () => {
		const { host } = fakeHost({ 'GET /me/tools/traffic-light': () => tool([]) }, { informal: true });
		renderWith(host, page());
		fireEvent.click(await screen.findByText('So nutzt du die Übung'));
		expect(
			screen.getByText('Klick in der Ampel auf eine Farbe, um eine Medienaktivität einzutragen.')
		).toBeTruthy();
		expect(within(field(/Rot: große Gefahr/)).getByText('Keine Aktivitäten.')).toBeTruthy();
		expect(screen.queryByText('Grün:')).toBeNull();
		const info = screen.getByRole('button', { name: 'Farberläuterungen' });
		expect(info.getAttribute('aria-expanded')).toBe('false');
		fireEvent.click(info);
		expect(info.getAttribute('aria-expanded')).toBe('true');
		expect(document.getElementById(info.getAttribute('aria-controls')!)?.textContent).toContain(
			'Grün: Diese Medienaktivität kannst du ohne Probleme anwenden.'
		);
		expect(screen.queryByText('+ Neue Aktivität eintragen')).toBeNull();
		fireEvent.click(screen.getByRole('button', { name: 'Neue Aktivität eintragen: Rot: große Gefahr' }));
		expect(screen.getByText('Gib eine neue Medienaktivität ein')).toBeTruthy();
		fireEvent.click(screen.getByText('Speichern'));
		expect(screen.getByRole('alert').textContent).toBe('Bitte trage eine Medienaktivität ein.');
	});

	it('shows the tool in English', async () => {
		const activity = entry('activity', { text: 'Instagram', level: 2 });
		const { host } = fakeHost({ 'GET /me/tools/traffic-light': () => tool([activity]) }, { locale: 'en' });
		renderWith(host, page());
		fireEvent.click(await screen.findByText('How to use this exercise'));
		expect(screen.getByText('Click a colour in the traffic light to enter a media activity.')).toBeTruthy();
		expect(within(field(/Red: great danger/)).getByText('No activities.')).toBeTruthy();
		expect(within(field(/Yellow: possible danger/)).getByText('1 activity')).toBeTruthy();
		expect(screen.getByRole('button', { name: 'What the colours mean' })).toBeTruthy();
		expect(screen.getByRole('button', { name: 'Add a new activity: Green: no danger' })).toBeTruthy();
		fireEvent.click(screen.getByLabelText('Instagram, possible danger: edit or delete'));
		expect(screen.getByText('Edit activity')).toBeTruthy();
		expect((screen.getByLabelText('possible danger (Yellow)') as HTMLInputElement).checked).toBe(true);
		expect(screen.getByText('Playing a computer game')).toBeTruthy();
		fireEvent.click(screen.getByText('Delete'));
		expect(screen.getByRole('group', { name: 'Confirm deletion' }).textContent).toContain(
			'Delete this activity?'
		);
	});

	it('adds an activity in the colour clicked, which can still be changed', async () => {
		let created: unknown = null;
		const { host } = fakeHost({
			'GET /me/tools/traffic-light': () => tool([]),
			'POST /me/tools/traffic-light/entries': (body) => {
				created = body;
				return entry(body.kind, body.data);
			}
		});
		renderWith(host, page());
		fireEvent.click(
			await screen.findByRole('button', { name: 'Neue Aktivität eintragen: Grün: keine Gefahr' })
		);
		expect(screen.getByText('Geben Sie eine neue Medienaktivität ein')).toBeTruthy();
		expect((screen.getByLabelText('keine Gefahr (Grün)') as HTMLInputElement).checked).toBe(true);
		fireEvent.click(screen.getByText('Speichern'));
		expect(screen.getByRole('alert').textContent).toBe('Bitte tragen Sie eine Medienaktivität ein.');
		fireEvent.click(screen.getByText('Einen Film gucken'));
		fireEvent.click(screen.getByLabelText('mögliche Gefahr (Gelb)'));
		fireEvent.click(screen.getByText('Speichern'));
		await waitFor(() =>
			expect(created).toEqual({ kind: 'activity', data: { text: 'Einen Film gucken', level: 2 } })
		);
		expect(await within(field(/Gelb: mögliche Gefahr/)).findByText('Einen Film gucken')).toBeTruthy();
	});

	it('edits and deletes an activity by clicking it', async () => {
		const activity = entry('activity', { text: 'Instagram', level: 2 });
		let updated: unknown = null;
		const { host, calls } = fakeHost({
			'GET /me/tools/traffic-light': () => tool([activity]),
			[`PUT /me/tools/traffic-light/entries/${activity.id}`]: (body) => {
				updated = body;
				return { ...activity, data: body.data };
			},
			[`DELETE /me/tools/traffic-light/entries/${activity.id}`]: () => undefined
		});
		renderWith(host, page());
		fireEvent.click(await screen.findByLabelText('Instagram, mögliche Gefahr: bearbeiten oder löschen'));
		expect((screen.getByLabelText('Medienaktivität') as HTMLInputElement).value).toBe('Instagram');
		expect((screen.getByLabelText('mögliche Gefahr (Gelb)') as HTMLInputElement).checked).toBe(true);
		fireEvent.click(screen.getByLabelText('große Gefahr (Rot)'));
		fireEvent.click(screen.getByText('Speichern'));
		await waitFor(() => expect(updated).toEqual({ data: { text: 'Instagram', level: 3 } }));
		expect(await within(field(/Rot: große Gefahr/)).findByText('Instagram')).toBeTruthy();

		fireEvent.click(screen.getByLabelText('Instagram, große Gefahr: bearbeiten oder löschen'));
		fireEvent.click(screen.getByText('Löschen'));
		const confirm = screen.getByRole('group', { name: 'Löschen bestätigen' });
		fireEvent.click(within(confirm).getByText('Löschen'));
		await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
		await waitFor(() => expect(screen.queryByText('Instagram')).toBeNull());
	});
});

describe('Ampelmodell for counsellors', () => {
	it('shows the light read only without legends and marks new activities', () => {
		const seen = entry('activity', { text: 'E-Mails schreiben', level: 1 });
		const fresh = entry('activity', { text: 'Ein Computerspiel spielen', level: 3 });
		render(
			<TrafficLightCounsellor
				entries={[seen, fresh]}
				options={{}}
				isNew={(e) => e.id === fresh.id}
				locale="de"
				linked={{}}
			/>
		);
		expect(screen.queryByText(/= große Gefahr/)).toBeNull();
		expect(screen.queryByText(/Finger weg/)).toBeNull();
		expect(within(field(/Rot: große Gefahr/)).getByText('Ein Computerspiel spielen')).toBeTruthy();
		expect(within(field(/Grün: keine Gefahr/)).getByText('E-Mails schreiben')).toBeTruthy();
		expect(screen.getAllByText('Neu')).toHaveLength(1);
		expect(screen.queryAllByRole('button')).toHaveLength(0);
	});
});
