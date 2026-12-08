import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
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

const AREA_A = 'Wenn ich mein Verhalten ändere, dafür spricht';
const openAddRow = async (area = AREA_A) => {
	fireEvent.click(await screen.findByLabelText(`Argument hinzufügen: ${area}`));
	return screen.getByLabelText(`Neues Argument: ${area}`) as HTMLInputElement;
};

const page = <ToolPage toolId="balance" mode="client" backLabel="Meine Tools" onBack={() => undefined} />;

describe('Motivationswaage', () => {
	beforeEach(() => sessionStorage.clear());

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

	it('shows a collapsed add button per area that opens one editing row', async () => {
		const { host } = fakeHost({ 'GET /me/tools/balance': () => tool([]) });
		renderWith(host, page);
		const button = await screen.findByLabelText(`Argument hinzufügen: ${AREA_A}`);
		expect(button.textContent).toBe('Argument hinzufügen');
		expect(screen.getAllByText('Argument hinzufügen')).toHaveLength(4);
		expect(screen.queryByText('Beispiele anzeigen')).toBeNull();
		fireEvent.click(button);
		const field = screen.getByLabelText(`Neues Argument: ${AREA_A}`) as HTMLInputElement;
		expect(field.tagName).toBe('INPUT');
		expect(field.placeholder).toBe('Was spricht dafür?');
		expect(document.activeElement).toBe(field);
		expect(screen.queryByLabelText(`Argument hinzufügen: ${AREA_A}`)).toBeNull();
		const weight = screen.getByRole('radiogroup', { name: 'Wie wichtig?' });
		expect((within(weight).getByLabelText('ziemlich wichtig') as HTMLInputElement).checked).toBe(true);
		expect(within(weight).getAllByRole('radio')).toHaveLength(4);
		expect(screen.getByLabelText('Hinzufügen').getAttribute('type')).toBe('submit');
		expect(screen.getByText('Beispiele anzeigen')).toBeTruthy();
		fireEvent.click(
			screen.getByLabelText('Argument hinzufügen: Wenn ich mein Verhalten ändere, dagegen spricht')
		);
		expect(
			(
				screen.getByLabelText(
					'Neues Argument: Wenn ich mein Verhalten ändere, dagegen spricht'
				) as HTMLInputElement
			).placeholder
		).toBe('Was spricht dagegen?');
	});

	it('adds with Enter, keeps the row open with the focus in the text and resets the weight', async () => {
		const created: unknown[] = [];
		const { host } = fakeHost({
			'GET /me/tools/balance': () =>
				tool([entry('argument', { category: 'B', text: 'Der Rausch wird mir fehlen.', rating: 1 })]),
			'POST /me/tools/balance/entries': (body) => {
				created.push(body);
				return entry(body.kind, body.data);
			}
		});
		renderWith(host, page);
		expect(await screen.findByText('−10,0')).toBeTruthy();
		const field = await openAddRow();
		const row = field.closest('form') as HTMLElement;
		fireEvent.submit(row);
		expect(within(row).getByRole('alert').textContent).toBe('Bitte tragen Sie einen Vorteil ein.');
		expect(field.getAttribute('aria-invalid')).toBe('true');
		expect(created).toEqual([]);
		fireEvent.change(field, { target: { value: 'Mehr Geld' } });
		expect(within(row).queryByRole('alert')).toBeNull();
		fireEvent.click(within(row).getByLabelText('sehr wichtig'));
		fireEvent.submit(row);
		await waitFor(() =>
			expect(created).toEqual([{ kind: 'argument', data: { category: 'A', text: 'Mehr Geld', rating: 3 } }])
		);
		expect(field.value).toBe('');
		expect(document.activeElement).toBe(field);
		expect((within(row).getByLabelText('ziemlich wichtig') as HTMLInputElement).checked).toBe(true);
		expect(await screen.findByText('Mehr Geld')).toBeTruthy();
		expect(screen.getByText('+5,0')).toBeTruthy();
		fireEvent.change(field, { target: { value: 'Klarer Kopf' } });
		fireEvent.submit(row);
		await waitFor(() => expect(created).toHaveLength(2));
		expect(created[1]).toEqual({ kind: 'argument', data: { category: 'A', text: 'Klarer Kopf', rating: 2 } });
	});

	it('picks the weight with native radios that have a name per star', async () => {
		const { host } = fakeHost({ 'GET /me/tools/balance': () => tool([]) });
		renderWith(host, page);
		await openAddRow();
		const weight = screen.getByRole('radiogroup', { name: 'Wie wichtig?' });
		const radios = within(weight).getAllByRole('radio') as HTMLInputElement[];
		expect(radios.map((radio) => radio.labels?.[0]?.textContent)).toEqual([
			'gar nicht wichtig',
			'etwas wichtig',
			'ziemlich wichtig',
			'sehr wichtig'
		]);
		expect(new Set(radios.map((radio) => radio.name)).size).toBe(1);
		radios[1]!.focus();
		fireEvent.click(radios[1]!);
		expect(radios[1]!.checked).toBe(true);
		expect(radios[2]!.checked).toBe(false);
		const stars = [...weight.querySelectorAll('label')];
		expect(stars.map((star) => star.classList.contains('is-on'))).toEqual([false, true, false, false]);
		fireEvent.mouseEnter(stars[3]!);
		expect(stars.map((star) => star.classList.contains('is-on'))).toEqual([false, true, true, true]);
		fireEvent.mouseLeave(weight);
		fireEvent.click(radios[0]!);
		expect(stars.map((star) => star.classList.contains('is-on'))).toEqual([true, false, false, false]);
	});

	it('collapses on Escape and on leaving the empty row, but not with text in it', async () => {
		const { host } = fakeHost({ 'GET /me/tools/balance': () => tool([]) });
		renderWith(host, page);
		let field = await openAddRow();
		fireEvent.keyDown(field, { key: 'Escape' });
		expect(screen.queryByLabelText(`Neues Argument: ${AREA_A}`)).toBeNull();
		expect(document.activeElement).toBe(screen.getByLabelText(`Argument hinzufügen: ${AREA_A}`));

		field = await openAddRow();
		fireEvent.blur(field, { relatedTarget: document.body });
		expect(screen.queryByLabelText(`Neues Argument: ${AREA_A}`)).toBeNull();

		field = await openAddRow();
		fireEvent.blur(field, { relatedTarget: field.closest('form')!.querySelector('input[type=radio]') });
		expect(screen.getByLabelText(`Neues Argument: ${AREA_A}`)).toBeTruthy();
		fireEvent.change(field, { target: { value: 'Angefangen' } });
		fireEvent.blur(field, { relatedTarget: document.body });
		expect(screen.getByLabelText(`Neues Argument: ${AREA_A}`)).toBeTruthy();
		fireEvent.click(screen.getByText('Abbrechen'));
		expect(screen.queryByLabelText(`Neues Argument: ${AREA_A}`)).toBeNull();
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

	it('edits an argument in the same row as adding, Escape cancels, and the focus returns to the pencil', async () => {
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
		expect(field.value).toBe('Klarer Kopf');
		expect(document.activeElement).toBe(field);
		const row = field.closest('form') as HTMLElement;
		expect(row.className).toBe('bt-argedit');
		expect((within(row).getByLabelText('ziemlich wichtig') as HTMLInputElement).checked).toBe(true);
		expect(within(row).queryByText('Beispiele anzeigen')).toBeNull();
		fireEvent.change(field, { target: { value: 'Verworfen' } });
		fireEvent.keyDown(field, { key: 'Escape' });
		expect(screen.queryByLabelText('Vorteil bearbeiten')).toBeNull();
		expect(document.activeElement).toBe(screen.getByLabelText('Bearbeiten: Klarer Kopf'));

		fireEvent.click(screen.getByLabelText('Bearbeiten: Klarer Kopf'));
		fireEvent.change(screen.getByLabelText('Vorteil bearbeiten'), {
			target: { value: 'Wieder klar denken' }
		});
		fireEvent.click(screen.getByLabelText('sehr wichtig'));
		fireEvent.click(screen.getByLabelText('Speichern'));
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
		expect(within(contra!).getByText('Vorteile der Beibehaltung')).toBeTruthy();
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
		const field = await openAddRow();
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
		fireEvent.click(screen.getByLabelText('Add argument: If I change my behaviour, in favour of it'));
		const field = screen.getByLabelText('New argument: If I change my behaviour, in favour of it');
		expect((field as HTMLInputElement).placeholder).toBe('What speaks in favour?');
		fireEvent.submit(field.closest('form')!);
		expect(screen.getByRole('alert').textContent).toBe('Please enter an advantage.');
		expect(screen.getByRole('radiogroup', { name: 'How important?' })).toBeTruthy();
		expect(screen.getByLabelText('very important')).toBeTruthy();
	});

	it('offers the examples in the add row and fills the field with one', async () => {
		const { host } = fakeHost({ 'GET /me/tools/balance': () => tool([]) });
		renderWith(host, page);
		const field = await openAddRow();
		const row = field.closest('form') as HTMLElement;
		expect(screen.queryByText('Ich kann wieder klar denken.')).toBeNull();
		const toggle = within(row).getByText('Beispiele anzeigen');
		expect(toggle.getAttribute('aria-expanded')).toBe('false');
		fireEvent.click(toggle);
		fireEvent.click(screen.getByText('Ich kann wieder klar denken.'));
		expect(field.value).toBe('Ich kann wieder klar denken.');
		expect(document.activeElement).toBe(field);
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

	it('remembers for the visit whether the argument lists of the result are open', async () => {
		const { host } = fakeHost({ 'GET /me/tools/balance': mixed });
		const first = renderWith(host, page);
		fireEvent.click(await screen.findByText('Argumente anzeigen'));
		first.unmount();
		renderWith(host, page);
		const toggle = await screen.findByText('Argumente ausblenden');
		expect(toggle.closest('button')!.getAttribute('aria-expanded')).toBe('true');
	});
});
