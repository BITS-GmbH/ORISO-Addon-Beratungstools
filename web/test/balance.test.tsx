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

const page = <ToolPage toolId="balance" mode="client" backLabel="Meine Tools" onBack={() => undefined} />;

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

	it('adds a rated argument inline and keeps the focus in the add row', async () => {
		let created: unknown = null;
		const { host } = fakeHost({
			'GET /me/tools/balance': () =>
				tool([entry('argument', { category: 'B', text: 'Der Rausch wird mir fehlen.', rating: 1 })]),
			'POST /me/tools/balance/entries': (body) => {
				created = body;
				return entry(body.kind, body.data);
			}
		});
		renderWith(host, page);
		expect(await screen.findByText('−10,0')).toBeTruthy();
		const field = screen.getByLabelText('Neues Argument: Wenn ich mein Verhalten ändere, dafür spricht');
		const row = field.closest('form') as HTMLElement;
		fireEvent.click(within(row).getByText('Hinzufügen'));
		expect(within(row).getByRole('alert').textContent).toBe('Bitte tragen Sie einen Vorteil ein.');
		fireEvent.change(field, { target: { value: 'Mehr Geld' } });
		fireEvent.submit(row);
		expect(within(row).getByRole('alert').textContent).toBe(
			'Bitte bewerten Sie, wie wichtig dieser Aspekt für Sie ist.'
		);
		fireEvent.change(
			screen.getByLabelText('Gewichtung des neuen Arguments: Wenn ich mein Verhalten ändere, dafür spricht'),
			{ target: { value: '3' } }
		);
		fireEvent.submit(row);
		await waitFor(() =>
			expect(created).toEqual({ kind: 'argument', data: { category: 'A', text: 'Mehr Geld', rating: 3 } })
		);
		expect((field as HTMLInputElement).value).toBe('');
		expect(document.activeElement).toBe(field);
		expect(await screen.findByText('Mehr Geld')).toBeTruthy();
		expect(screen.getByText('+5,0')).toBeTruthy();
	});

	it('lists the arguments of each area with their weight, and a hint when empty', async () => {
		const { host } = fakeHost({
			'GET /me/tools/balance': () =>
				tool([
					entry('argument', { category: 'A', text: 'Klarer Kopf', rating: 3 }),
					entry('argument', { category: 'A', text: 'Mehr Geld', rating: 1 })
				])
		});
		renderWith(host, page);
		const list = await screen.findByRole('list', {
			name: 'Wenn ich mein Verhalten ändere … Dafür spricht …'
		});
		const rows = within(list).getAllByRole('listitem');
		expect(rows.map((row) => row.querySelector('.bt-item__text')?.textContent)).toEqual([
			'Klarer Kopf',
			'Mehr Geld'
		]);
		expect(within(rows[0]!).getByRole('img').getAttribute('aria-label')).toBe('sehr wichtig');
		expect(within(rows[1]!).getByLabelText('Bearbeiten: Mehr Geld')).toBeTruthy();
		expect(within(rows[1]!).getByLabelText('Löschen: Mehr Geld')).toBeTruthy();
		expect(screen.getAllByText('Noch keine Einträge.')).toHaveLength(3);
	});

	it('edits an argument in its row, Escape cancels, and the focus returns to the pencil', async () => {
		const argument = entry('argument', { category: 'A', text: 'Klarer Kopf', rating: 2 });
		let updated: unknown = null;
		const { host } = fakeHost({
			'GET /me/tools/balance': () => tool([argument]),
			[`PUT /me/tools/balance/entries/${argument.id}`]: (body) => {
				updated = body;
				return { ...argument, data: body.data };
			}
		});
		renderWith(host, page);
		fireEvent.click(await screen.findByLabelText('Bearbeiten: Klarer Kopf'));
		const field = screen.getByLabelText('Vorteil bearbeiten') as HTMLInputElement;
		expect(document.activeElement).toBe(field);
		fireEvent.change(field, { target: { value: 'Verworfen' } });
		fireEvent.keyDown(field, { key: 'Escape' });
		expect(screen.queryByLabelText('Vorteil bearbeiten')).toBeNull();
		expect(document.activeElement).toBe(screen.getByLabelText('Bearbeiten: Klarer Kopf'));

		fireEvent.click(screen.getByLabelText('Bearbeiten: Klarer Kopf'));
		fireEvent.change(screen.getByLabelText('Vorteil bearbeiten'), {
			target: { value: 'Wieder klar denken' }
		});
		fireEvent.change(screen.getByLabelText('Wie wichtig ist dieser Aspekt für Sie?'), {
			target: { value: '3' }
		});
		fireEvent.click(screen.getByText('Speichern'));
		await waitFor(() =>
			expect(updated).toEqual({ data: { category: 'A', text: 'Wieder klar denken', rating: 3 } })
		);
		const pencil = await screen.findByLabelText('Bearbeiten: Wieder klar denken');
		expect(document.activeElement).toBe(pencil);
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
		fireEvent.click(await screen.findByText('Argumente anzeigen'));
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

	it('deletes an argument only after confirmation', async () => {
		const argument = entry('argument', { category: 'A', text: 'Weg damit', rating: 2 });
		const { host, calls } = fakeHost({
			'GET /me/tools/balance': () => tool([argument]),
			[`DELETE /me/tools/balance/entries/${argument.id}`]: () => undefined
		});
		renderWith(host, page);
		fireEvent.click(await screen.findByLabelText('Löschen: Weg damit'));
		const confirm = screen.getByRole('group', { name: 'Diesen Eintrag löschen?' });
		fireEvent.click(within(confirm).getByText('Abbrechen'));
		expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
		fireEvent.click(screen.getByLabelText('Löschen: Weg damit'));
		fireEvent.click(
			within(screen.getByRole('group', { name: 'Diesen Eintrag löschen?' })).getByText('Löschen')
		);
		await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
		await waitFor(() => expect(screen.queryByText('Weg damit')).toBeNull());
	});

	it('addresses the client informally', async () => {
		const { host } = fakeHost({ 'GET /me/tools/balance': () => tool([]) }, { informal: true });
		renderWith(host, page);
		expect(await screen.findAllByText('Bitte bearbeite zunächst die Übung.')).toHaveLength(2);
		const field = screen.getByLabelText('Neues Argument: Wenn ich mein Verhalten ändere, dafür spricht');
		fireEvent.submit(field.closest('form')!);
		expect(screen.getByRole('alert').textContent).toBe('Bitte trage einen Vorteil ein.');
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
		expect(screen.getByText('Show arguments')).toBeTruthy();
		const field = screen.getByLabelText('New argument: If I change my behaviour, in favour of it');
		fireEvent.submit(field.closest('form')!);
		expect(screen.getByRole('alert').textContent).toBe('Please enter an advantage.');
		expect(screen.getAllByText('very important (★★★)').length).toBeGreaterThan(0);
	});

	it('offers the examples in the add row and fills the field with one', async () => {
		const { host } = fakeHost({ 'GET /me/tools/balance': () => tool([]) });
		renderWith(host, page);
		const field = (await screen.findByLabelText(
			'Neues Argument: Wenn ich mein Verhalten ändere, dafür spricht'
		)) as HTMLInputElement;
		const row = field.closest('form') as HTMLElement;
		expect(screen.queryByText('Ich kann wieder klar denken.')).toBeNull();
		const toggle = within(row).getByText('Beispiele anzeigen');
		expect(toggle.getAttribute('aria-expanded')).toBe('false');
		fireEvent.click(toggle);
		fireEvent.click(screen.getByText('Ich kann wieder klar denken.'));
		expect(field.value).toBe('Ich kann wieder klar denken.');
		fireEvent.click(within(row).getByText('Beispiele ausblenden'));
		expect(screen.queryByText('Ich kann wieder klar denken.')).toBeNull();
	});

	it('keeps the argument lists of the result closed until asked for', async () => {
		const { host } = fakeHost({ 'GET /me/tools/balance': mixed });
		const { container } = renderWith(host, page);
		const toggle = await screen.findByText('Argumente anzeigen');
		const result = container.querySelector('.bt-sides') as HTMLElement;
		expect(within(result).getByText('PRO 5 Punkte')).toBeTruthy();
		expect(within(result).queryByText('Gesundheit')).toBeNull();
		expect(toggle.getAttribute('aria-expanded')).toBe('false');
		fireEvent.click(toggle);
		expect(within(result).getByText('Gesundheit')).toBeTruthy();
		fireEvent.click(screen.getByText('Argumente ausblenden'));
		expect(within(result).queryByText('Gesundheit')).toBeNull();
	});
});
