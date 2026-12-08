import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ToolPage } from '../src/core/ToolPage.tsx';
import { BalanceCounsellor } from '../src/tools/balance/BalanceCounsellor.tsx';
import { entry, fakeHost, renderWith } from './fakeHost.tsx';

const tool = (entries: unknown[]) => ({
	id: 'balance',
	demo: false,
	shared: false,
	allowSharing: false,
	options: { intro: '', poles: 'keine Veränderung / Ich möchte etwas ändern!' },
	entries
});

describe('Motivationswaage', () => {
	it('stays inactive without points and asks to work on the exercise first', async () => {
		const { host } = fakeHost({ 'GET /me/tools/balance': () => tool([]) });
		renderWith(
			host,
			<ToolPage toolId="balance" mode="client" backLabel="Meine Tools" onBack={() => undefined} />
		);
		expect(await screen.findAllByText('Bitte bearbeiten Sie zunächst die Übung.')).toHaveLength(2);
		expect(screen.queryByRole('switch')).toBeNull();
		expect(screen.getByText('Ich möchte etwas ändern!')).toBeTruthy();
	});

	it('adds a rated argument and moves the scale', async () => {
		let created: unknown = null;
		const { host } = fakeHost({
			'GET /me/tools/balance': () =>
				tool([entry('argument', { category: 'B', text: 'Der Rausch wird mir fehlen.', rating: 1 })]),
			'POST /me/tools/balance/entries': (body) => {
				created = body;
				return entry(body.kind, body.data);
			}
		});
		renderWith(
			host,
			<ToolPage toolId="balance" mode="client" backLabel="Meine Tools" onBack={() => undefined} />
		);
		expect(await screen.findByText('−10,0')).toBeTruthy();
		fireEvent.click(screen.getAllByText('Hinzufügen')[0]!);
		fireEvent.click(screen.getByText('Eintrag hinzufügen'));
		expect(screen.getByRole('alert').textContent).toBe('Bitte tragen Sie einen Vorteil ein.');
		fireEvent.change(screen.getByLabelText('Neuer Vorteil'), { target: { value: 'Mehr Geld' } });
		fireEvent.click(screen.getByText('Eintrag hinzufügen'));
		expect(screen.getByRole('alert').textContent).toBe(
			'Bitte bewerten Sie, wie wichtig dieser Aspekt für Sie ist.'
		);
		fireEvent.click(screen.getByLabelText('sehr wichtig (★★★)'));
		fireEvent.click(screen.getByText('Eintrag hinzufügen'));
		await waitFor(() =>
			expect(created).toEqual({ kind: 'argument', data: { category: 'A', text: 'Mehr Geld', rating: 3 } })
		);
		expect(await screen.findByText('+5,0, PRO-Tendenz')).toBeTruthy();
	});

	it('deletes an argument only after confirmation', async () => {
		const argument = entry('argument', { category: 'A', text: 'Weg damit', rating: 2 });
		const { host, calls } = fakeHost({
			'GET /me/tools/balance': () => tool([argument]),
			[`DELETE /me/tools/balance/entries/${argument.id}`]: () => undefined
		});
		renderWith(
			host,
			<ToolPage toolId="balance" mode="client" backLabel="Meine Tools" onBack={() => undefined} />
		);
		fireEvent.click(
			await screen.findByLabelText('Bearbeiten: Wenn ich mein Verhalten ändere … Dafür spricht …')
		);
		fireEvent.click(screen.getByLabelText('Löschen: Weg damit'));
		const item = screen.getByText('Diesen Eintrag löschen?').parentElement as HTMLElement;
		fireEvent.click(within(item).getByText('Löschen'));
		await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
		await waitFor(() => expect(screen.queryByText('Weg damit')).toBeNull());
	});

	it('addresses the client informally', async () => {
		const { host } = fakeHost({ 'GET /me/tools/balance': () => tool([]) }, { informal: true });
		renderWith(
			host,
			<ToolPage toolId="balance" mode="client" backLabel="Meine Tools" onBack={() => undefined} />
		);
		expect(await screen.findAllByText('Bitte bearbeite zunächst die Übung.')).toHaveLength(2);
		fireEvent.click(screen.getAllByText('Hinzufügen')[0]!);
		fireEvent.click(screen.getByText('Eintrag hinzufügen'));
		expect(screen.getByRole('alert').textContent).toBe('Bitte trage einen Vorteil ein.');
		expect(screen.getByText('Deine eingetragenen Vorteile, wenn du dein Ziel erreichst:')).toBeTruthy();
	});

	it('shows the exercise in English', async () => {
		const { host } = fakeHost(
			{
				'GET /me/tools/balance': () =>
					tool([entry('argument', { category: 'B', text: 'Der Rausch wird mir fehlen.', rating: 1 })])
			},
			{ locale: 'en' }
		);
		renderWith(
			host,
			<ToolPage toolId="balance" mode="client" backLabel="My tools" onBack={() => undefined} />
		);
		expect(await screen.findByText('−10.0')).toBeTruthy();
		expect(screen.getByText('Maximum CON tendency')).toBeTruthy();
		expect(screen.getByText('I want to change something!')).toBeTruthy();
		expect(screen.getByText('CON 1 point')).toBeTruthy();
		expect(screen.getByText('If I change my behaviour …')).toBeTruthy();
		expect(screen.getByText('What speaks against a change?')).toBeTruthy();
		fireEvent.click(screen.getByLabelText('Add: If I change my behaviour … In favour of it …'));
		expect(screen.getByText('I can think clearly again.')).toBeTruthy();
		fireEvent.click(screen.getByText('Add entry'));
		expect(screen.getByRole('alert').textContent).toBe('Please enter an advantage.');
		expect(screen.getByLabelText('very important (★★★)')).toBeTruthy();
		expect(screen.getByText('The advantages you entered if you reach your goal:')).toBeTruthy();
	});

	it('shows the examples while adding arguments, and hides them on request', async () => {
		const { host } = fakeHost({ 'GET /me/tools/balance': () => tool([]) });
		renderWith(
			host,
			<ToolPage toolId="balance" mode="client" backLabel="Meine Tools" onBack={() => undefined} />
		);
		fireEvent.click((await screen.findAllByText('Hinzufügen'))[0]!);
		expect(screen.getByText('Ich kann wieder klar denken.')).toBeTruthy();
		const toggle = screen.getByText('Beispiele ausblenden');
		expect(toggle.getAttribute('aria-expanded')).toBe('true');
		fireEvent.click(toggle);
		expect(screen.queryByText('Ich kann wieder klar denken.')).toBeNull();
		fireEvent.click(screen.getByText('Beispiele anzeigen'));
		expect(screen.getByText('Ich kann wieder klar denken.')).toBeTruthy();
	});

	const mixedEntries = [
		entry('argument', { category: 'A', text: 'Klarer Kopf', rating: 3 }),
		entry('argument', { category: 'B', text: 'Rausch fehlt', rating: 1 }),
		entry('argument', { category: 'C', text: 'Meine Ruhe', rating: 2 }),
		entry('argument', { category: 'D', text: 'Gesundheit', rating: 2 })
	];
	const mixed = () => tool(mixedEntries);

	it('groups the result into CONTRA on the left and PRO on the right', async () => {
		const { host } = fakeHost({ 'GET /me/tools/balance': mixed });
		const { container } = renderWith(
			host,
			<ToolPage toolId="balance" mode="client" backLabel="Meine Tools" onBack={() => undefined} />
		);
		await screen.findByText('Klarer Kopf');
		const groups = [...container.querySelectorAll('.bt-sidegroup')] as HTMLElement[];
		expect(groups.map((group) => group.className)).toEqual([
			'bt-sidegroup bt-sidegroup--contra',
			'bt-sidegroup bt-sidegroup--pro'
		]);
		const [contra, pro] = groups as [HTMLElement, HTMLElement];
		expect(within(contra).getByText('Was spricht gegen eine Veränderung?')).toBeTruthy();
		expect(within(contra).getByText('CONTRA 3 Punkte')).toBeTruthy();
		expect(within(contra).getByText('Rausch fehlt')).toBeTruthy();
		expect(within(contra).getByText('Meine Ruhe')).toBeTruthy();
		expect(within(pro).getByText('Was spricht für eine Veränderung?')).toBeTruthy();
		expect(within(pro).getByText('PRO 5 Punkte')).toBeTruthy();
		expect(within(pro).getByText('Klarer Kopf')).toBeTruthy();
		expect(within(pro).getByText('Gesundheit')).toBeTruthy();
	});

	it('groups the counsellor view the same way', () => {
		const { container } = render(
			<div className="bt">
				<BalanceCounsellor
					entries={mixedEntries}
					options={{ poles: 'keine Veränderung / Ich möchte etwas ändern!' }}
					locale="de"
					linked={{}}
					isNew={() => false}
				/>
			</div>
		);
		const [contra, pro] = [...container.querySelectorAll('.bt-sidegroup')] as HTMLElement[];
		expect(within(contra!).getByText('Meine Ruhe')).toBeTruthy();
		expect(within(contra!).getByText('Vorteile, wenn sich nichts ändert')).toBeTruthy();
		expect(within(pro!).getByText('Gesundheit')).toBeTruthy();
	});

	it('shows the areas with their hints behind the info button', async () => {
		const { host } = fakeHost({ 'GET /me/tools/balance': mixed });
		renderWith(
			host,
			<ToolPage toolId="balance" mode="client" backLabel="Meine Tools" onBack={() => undefined} />
		);
		expect(await screen.findByText('Wenn ich mein Verhalten nicht ändere …')).toBeTruthy();
		expect(screen.queryByText('Was bleibt angenehm? Was behalte ich?')).toBeNull();
		const info = screen.getByLabelText('Hinweis: Wenn ich mein Verhalten nicht ändere … Dafür spricht …');
		fireEvent.click(info);
		expect(info.getAttribute('aria-expanded')).toBe('true');
		expect(screen.getByText('Was bleibt angenehm? Was behalte ich?')).toBeTruthy();
	});

	it('saves the conclusion right below the result automatically while typing', async () => {
		let saved: unknown = null;
		const { host } = fakeHost({
			'GET /me/tools/balance': mixed,
			'PUT /me/tools/balance/keyed/conclusion/main': (body) => {
				saved = body;
				return entry('conclusion', body.data);
			}
		});
		renderWith(
			host,
			<ToolPage toolId="balance" mode="client" backLabel="Meine Tools" onBack={() => undefined} />
		);
		const field = await screen.findByLabelText('Was bedeutet das Ergebnis für mich?');
		expect(screen.queryByText('Fazit speichern')).toBeNull();
		fireEvent.change(field, { target: { value: 'Ich versuche es.' } });
		await waitFor(() => expect(saved).toEqual({ data: { text: 'Ich versuche es.' } }), { timeout: 3000 });
		expect((await screen.findAllByText('Automatisch gespeichert')).length).toBeGreaterThan(0);
	});

	it('shows a fixed marker from CONTRA to PRO in the editor and leads back to the overview', async () => {
		const { host } = fakeHost({
			'GET /me/tools/balance': () =>
				tool([entry('argument', { category: 'A', text: 'Klarer Kopf', rating: 2 })])
		});
		const { container } = renderWith(
			host,
			<ToolPage toolId="balance" mode="client" backLabel="Meine Tools" onBack={() => undefined} />
		);
		fireEvent.click(
			await screen.findByLabelText('Bearbeiten: Wenn ich mein Verhalten ändere … Dafür spricht …')
		);
		const marker = container.querySelector('.bt-mini__marker') as HTMLElement;
		expect(marker.style.left).toBe('100%');
		expect(container.querySelector('.bt-mini input, .bt-mini [role="slider"]')).toBeNull();
		fireEvent.click(screen.getByText('Zur Übersicht'));
		expect(await screen.findByText('Wenn ich mein Verhalten nicht ändere …')).toBeTruthy();
	});
});
