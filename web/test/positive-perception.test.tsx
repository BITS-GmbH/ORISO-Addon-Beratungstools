import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Entry } from '../../shared/api.ts';
import { IntroProvider } from '../src/core/ToolIntro.tsx';
import { PositivePerceptionClient } from '../src/tools/positive-perception/PositivePerceptionClient.tsx';
import { PositivePerceptionCounsellor } from '../src/tools/positive-perception/PositivePerceptionCounsellor.tsx';
import { entry, fakeHost, renderWith } from './fakeHost.tsx';

const tool = {
	id: 'positive-perception',
	demo: false,
	shared: false,
	allowSharing: true,
	options: {},
	entries: []
} as const;

const fakeStore = () => ({
	create: vi.fn(async () => undefined),
	update: vi.fn(async () => undefined),
	remove: vi.fn(async () => undefined),
	putKeyed: vi.fn(async () => undefined),
	removeKeyed: vi.fn(async () => undefined)
});

describe('Positives Wahrnehmen', () => {
	it('leads through the pages and shows the reaction of the chosen remark', () => {
		const onDone = vi.fn();
		renderWith(
			fakeHost({}, { informal: true }).host,
			<IntroProvider toolId="positive-perception" custom="" firstVisit>
				<PositivePerceptionClient
					tool={tool as never}
					entries={[]}
					store={fakeStore() as never}
					informal={true}
					locale="de"
					download={async () => undefined}
					onDone={onDone}
				/>
			</IntroProvider>
		);
		expect(screen.getByText(/positive Verhaltensweisen deines Kindes/)).toBeTruthy();
		fireEvent.click(screen.getByText('Weiter'));
		expect(screen.getByText(/Klicke auf die Kommentare/)).toBeTruthy();
		expect(screen.getByText('Wähle links eine Bemerkung aus.')).toBeTruthy();
		const remark = screen.getByText('„Es war ja klar, dass du das wieder vergisst.“').closest('button')!;
		fireEvent.click(remark);
		expect(remark.getAttribute('aria-pressed')).toBe('true');
		expect(screen.getByText('ich bin unzuverlässig')).toBeTruthy();
		expect(screen.getByText('traurig, weiterhin unzuverlässig')).toBeTruthy();
		fireEvent.click(screen.getByText('„Wie geschickt du damit bist.“'));
		expect(remark.getAttribute('aria-pressed')).toBe('false');
		expect(screen.getByText('ich kann was')).toBeTruthy();
		fireEvent.click(screen.getByText('Weiter'));
		expect(screen.getByText('Seite 3 von 6')).toBeTruthy();
		const negative = screen.getByAltText(/Ein Elternteil schimpft/).closest('figure') as HTMLElement;
		expect(within(negative).getByText('Negativer Kommentar')).toBeTruthy();
		expect(
			within(negative).getByText(/Folgen für das Selbstbild und das Verhalten deines Kindes/)
		).toBeTruthy();
		expect(within(negative).getByText(/ich bin dumm/)).toBeTruthy();
		const positive = screen.getByAltText(/lobend den Arm/).closest('figure') as HTMLElement;
		expect(within(positive).getByText(/Selbstvertrauen deines Kindes/)).toBeTruthy();
		expect((within(positive).getByRole('img') as HTMLImageElement).src).toMatch(
			/\/illustrations\/elternteil-lobt\.png$/
		);
		fireEvent.click(screen.getByText('Weiter'));
		expect(screen.getByText('Positive Verhaltensweisen meines Kindes')).toBeTruthy();
		fireEvent.click(screen.getByText('Weiter'));
		expect(screen.getByText('Seite 5 von 6')).toBeTruthy();
		expect(screen.getByText(/Trage zuerst auf der vorigen Seite/)).toBeTruthy();
		fireEvent.click(screen.getByText('Weiter'));
		expect(screen.getByText('Zusammenfassung')).toBeTruthy();
		expect(screen.getByText('Darum ging es in dem Tool:')).toBeTruthy();
		expect(screen.getByText(/Deshalb solltest du dein Kind im Alltag/)).toBeTruthy();
		expect(screen.queryByText('Weiter')).toBeNull();
		expect(onDone).not.toHaveBeenCalled();
		fireEvent.click(screen.getByText('Fertig'));
		expect(onDone).toHaveBeenCalled();
	});

	it('saves, edits and deletes praiseworthy behaviours', async () => {
		const store = fakeStore();
		const saved = entry('behaviour', { text: 'Hausaufgaben gemacht' });
		render(
			<PositivePerceptionClient
				tool={tool as never}
				entries={[saved]}
				store={store as never}
				informal={false}
				locale="de"
				download={async () => undefined}
				onDone={() => undefined}
			/>
		);
		fireEvent.click(screen.getByLabelText('Positive Verhaltensweisen bearbeiten'));
		expect(screen.getByText('Seite 4 von 6')).toBeTruthy();
		expect(screen.getByText('Positive Verhaltensweisen meines Kindes')).toBeTruthy();
		fireEvent.click(screen.getByText('Hinweis ausblenden'));
		expect(screen.queryByText(/Bedenken Sie dabei/)).toBeNull();
		fireEvent.click(screen.getByText('Hinweis einblenden'));
		expect(screen.getByText(/Bedenken Sie dabei/)).toBeTruthy();

		const input = screen.getByLabelText('Was möchten Sie loben?');
		expect(screen.getByText(/^Eine Verhaltensweise oder Aktivität Ihres Kindes/)).toBeTruthy();
		fireEvent.click(screen.getByText('Speichern'));
		expect(store.create).not.toHaveBeenCalled();
		fireEvent.change(input, { target: { value: ' Pünktlich zu Hause ' } });
		fireEvent.click(screen.getByText('Speichern'));
		expect(store.create).toHaveBeenCalledWith('behaviour', { text: 'Pünktlich zu Hause' });

		fireEvent.click(screen.getByLabelText('Bearbeiten: Hausaufgaben gemacht'));
		fireEvent.change(input, { target: { value: 'Hausaufgaben ohne Erinnerung gemacht' } });
		fireEvent.click(screen.getByText('Änderung speichern'));
		expect(store.update).toHaveBeenCalledWith(saved.id, { text: 'Hausaufgaben ohne Erinnerung gemacht' });

		fireEvent.click(screen.getByLabelText('Löschen: Hausaufgaben gemacht'));
		const item = screen.getByText('Diesen Eintrag löschen?').parentElement as HTMLElement;
		fireEvent.click(within(item).getByText('Löschen'));
		await waitFor(() => expect(store.remove).toHaveBeenCalledWith(saved.id));
	});
});

describe('Positives Wahrnehmen: summary', () => {
	const client = (entries: Entry[], store = fakeStore(), onDone = vi.fn()) => {
		render(
			<PositivePerceptionClient
				tool={tool as never}
				entries={entries}
				store={store as never}
				informal={false}
				locale="de"
				download={async () => undefined}
				onDone={onDone}
			/>
		);
		return { store, onDone };
	};
	const plan = () =>
		entry('praise-plan', { behaviour: 'Abwasch erledigt', praise: 'Danke fürs Abwaschen!' }, 'main');

	it('starts first visits at page 1', () => {
		client([]);
		expect(screen.getByText('Seite 1 von 6')).toBeTruthy();
		expect(screen.queryByText('Fertig')).toBeNull();
	});

	it('lands returning users on the summary with behaviours and plan', () => {
		client([
			entry('behaviour', { text: 'Abwasch erledigt' }),
			entry('behaviour', { text: 'Hausaufgaben gemacht' }),
			plan()
		]);
		expect(screen.getByText('Seite 6 von 6')).toBeTruthy();
		expect(screen.getByText('Darum ging es in dem Tool:')).toBeTruthy();
		const behaviours = screen.getByRole('region', { name: 'Positive Verhaltensweisen meines Kindes' });
		expect(within(behaviours).getByText('Abwasch erledigt')).toBeTruthy();
		expect(within(behaviours).getByText('Hausaufgaben gemacht')).toBeTruthy();
		const praise = screen.getByRole('region', { name: 'Geplantes Lob' });
		expect(
			within(praise).getByText('Welches Verhalten, welche Aktivität meines Kindes könnte ich loben?')
		).toBeTruthy();
		expect(within(praise).getByText('Abwasch erledigt')).toBeTruthy();
		expect(within(praise).getByText('Danke fürs Abwaschen!')).toBeTruthy();
	});

	it('offers to fill empty sections', () => {
		client([entry('behaviour', { text: 'Abwasch erledigt' })]);
		expect(screen.getByText('Sie haben noch kein Lob geplant.')).toBeTruthy();
		expect(screen.queryByLabelText('Geplantes Lob bearbeiten')).toBeNull();
		fireEvent.click(screen.getByText('Lob planen'));
		expect(screen.getByText('Seite 5 von 6')).toBeTruthy();
	});

	it('returns to the summary after editing the behaviours, by Weiter or Zurück', () => {
		client([entry('behaviour', { text: 'Abwasch erledigt' })]);
		fireEvent.click(screen.getByLabelText('Positive Verhaltensweisen bearbeiten'));
		expect(screen.getByText('Seite 4 von 6')).toBeTruthy();
		fireEvent.click(screen.getByText('Weiter'));
		expect(screen.getByText('Seite 6 von 6')).toBeTruthy();
		fireEvent.click(screen.getByLabelText('Positive Verhaltensweisen bearbeiten'));
		fireEvent.click(screen.getByText('Zurück'));
		expect(screen.getByText('Seite 6 von 6')).toBeTruthy();
	});

	it('returns to the summary once the edited plan is saved', async () => {
		const store = fakeStore();
		store.putKeyed.mockResolvedValue(plan() as never);
		client([plan()], store);
		fireEvent.click(screen.getByLabelText('Geplantes Lob bearbeiten'));
		fireEvent.change(screen.getByLabelText('Wie kann ich mein Kind loben? Was genau möchte ich sagen?'), {
			target: { value: 'Danke!' }
		});
		fireEvent.click(screen.getByText('Speichern'));
		expect(store.putKeyed).toHaveBeenCalledWith('praise-plan', 'main', {
			behaviour: 'Abwasch erledigt',
			praise: 'Danke!'
		});
		await waitFor(() => expect(screen.getByText('Seite 6 von 6')).toBeTruthy());
	});

	it('finishes with Fertig and starts over at page 1', () => {
		const { onDone } = client([plan()]);
		fireEvent.click(screen.getByText('Übung von vorn ansehen'));
		expect(screen.getByText('Seite 1 von 6')).toBeTruthy();
		for (let page = 2; page <= 6; page++) {
			fireEvent.click(screen.getByText('Weiter'));
			expect(screen.getByText(`Seite ${page} von 6`)).toBeTruthy();
		}
		fireEvent.click(screen.getByText('Fertig'));
		expect(onDone).toHaveBeenCalledTimes(1);
	});
});

describe('Positives Wahrnehmen: praise plan', () => {
	it('plans a praise for one of the saved behaviours', () => {
		const store = fakeStore();
		const saved = entry('behaviour', { text: 'Hausaufgaben gemacht' });
		render(
			<PositivePerceptionClient
				tool={tool as never}
				entries={[saved]}
				store={store as never}
				informal={false}
				locale="de"
				download={async () => undefined}
				onDone={() => undefined}
			/>
		);
		fireEvent.click(screen.getByText('Lob planen'));
		expect(screen.getByText('Seite 5 von 6')).toBeTruthy();
		expect(screen.getByAltText(/Ein Elternteil denkt nach/)).toBeTruthy();
		fireEvent.click(screen.getByText('Speichern'));
		expect(screen.getByText('Bitte wählen Sie ein Verhalten aus oder schreiben Sie ein Lob.')).toBeTruthy();
		expect(store.putKeyed).not.toHaveBeenCalled();
		fireEvent.change(
			screen.getByLabelText('Welches Verhalten, welche Aktivität meines Kindes könnte ich loben?'),
			{
				target: { value: 'Hausaufgaben gemacht' }
			}
		);
		fireEvent.change(screen.getByLabelText('Wie kann ich mein Kind loben? Was genau möchte ich sagen?'), {
			target: { value: ' Toll, wie selbstständig du warst! ' }
		});
		fireEvent.click(screen.getByText('Speichern'));
		expect(store.putKeyed).toHaveBeenCalledWith('praise-plan', 'main', {
			behaviour: 'Hausaufgaben gemacht',
			praise: 'Toll, wie selbstständig du warst!'
		});
		expect(screen.getByRole('status').textContent).toContain('Gespeichert');
		expect(screen.getByText(/Vermeiden Sie bei der Umsetzung versteckte Vorwürfe/)).toBeTruthy();
	});

	it('edits the plan from the summary and keeps a behaviour deleted since', () => {
		const plan = entry('praise-plan', { behaviour: 'Früher gespeichert', praise: 'Danke!' }, 'main');
		render(
			<PositivePerceptionClient
				tool={tool as never}
				entries={[plan]}
				store={fakeStore() as never}
				informal={false}
				locale="de"
				download={async () => undefined}
				onDone={() => undefined}
			/>
		);
		fireEvent.click(screen.getByLabelText('Geplantes Lob bearbeiten'));
		expect(screen.getByText('Seite 5 von 6')).toBeTruthy();
		const select = screen.getByLabelText(
			'Welches Verhalten, welche Aktivität meines Kindes könnte ich loben?'
		) as HTMLSelectElement;
		expect(select.value).toBe('Früher gespeichert');
		expect(
			(
				screen.getByLabelText(
					'Wie kann ich mein Kind loben? Was genau möchte ich sagen?'
				) as HTMLTextAreaElement
			).value
		).toBe('Danke!');
	});

	it('shows counsellors the planned praise', () => {
		const plan = entry(
			'praise-plan',
			{ behaviour: 'Abwasch erledigt', praise: 'Danke fürs Abwaschen!' },
			'main'
		);
		render(
			<PositivePerceptionCounsellor
				entries={[plan]}
				options={{}}
				isNew={() => true}
				locale="de"
				linked={{}}
			/>
		);
		expect(screen.getByText('Geplantes Lob')).toBeTruthy();
		expect(screen.getByText('Abwasch erledigt')).toBeTruthy();
		expect(screen.getByText('Danke fürs Abwaschen!')).toBeTruthy();
		expect(screen.getByText('Noch keine Einträge.')).toBeTruthy();
	});
});

describe('Positives Wahrnehmen in English', () => {
	it('shows the pages, the scheme and the praise list in English', () => {
		renderWith(
			fakeHost({}, { locale: 'en' }).host,
			<IntroProvider toolId="positive-perception" custom="" firstVisit={false}>
				<PositivePerceptionClient
					tool={tool as never}
					entries={[]}
					store={fakeStore() as never}
					informal={false}
					locale="en"
					download={async () => undefined}
					onDone={() => undefined}
				/>
			</IntroProvider>
		);
		expect(screen.getByText('Page 1 of 6')).toBeTruthy();
		expect(screen.queryByText(/your child’s positive behaviour/)).toBeNull();
		fireEvent.click(screen.getByText('How does this exercise help you?'));
		expect(screen.getByText(/your child’s positive behaviour/)).toBeTruthy();
		fireEvent.click(screen.getByText('Next'));
		expect(screen.getByText('Choose a comment on the left.')).toBeTruthy();
		fireEvent.click(screen.getByText('“I knew you’d forget that again.”'));
		expect(screen.getByText('How the child sees themselves')).toBeTruthy();
		expect(screen.getByText('I am unreliable')).toBeTruthy();
		expect(screen.getAllByText('negative')).toHaveLength(2);
		fireEvent.click(screen.getByText('Next'));
		fireEvent.click(screen.getByText('Next'));
		expect(screen.getByText('Noticing the positive')).toBeTruthy();
		expect(screen.getByText('Coming home on time')).toBeTruthy();
		expect(screen.getByLabelText('What would you like to praise?')).toBeTruthy();
		expect(screen.getByText('No entries yet.')).toBeTruthy();
		expect(screen.getByText('Back')).toBeTruthy();
	});

	it('lists the behaviours for counsellors in English', () => {
		const saved = entry('behaviour', { text: 'Did the washing-up' });
		renderWith(
			fakeHost({}, { locale: 'en' }).host,
			<PositivePerceptionCounsellor
				entries={[saved]}
				options={{}}
				isNew={() => true}
				locale="en"
				linked={{}}
			/>
		);
		expect(screen.getByText('Behaviours and activities to praise')).toBeTruthy();
		expect(screen.getByText('New')).toBeTruthy();
		expect(screen.getByText(/^Last changed on 20\/11\/2026/)).toBeTruthy();
	});
});

describe('Positives Wahrnehmen for counsellors', () => {
	it('lists the saved behaviours read only and marks new ones', () => {
		const old = entry('behaviour', { text: 'Abwasch erledigt' });
		const fresh = entry('behaviour', { text: 'An Omas Geburtstag gedacht' });
		render(
			<PositivePerceptionCounsellor
				entries={[old, fresh]}
				options={{}}
				isNew={(e) => e === fresh}
				locale="de"
				linked={{}}
			/>
		);
		expect(screen.getByText('Abwasch erledigt')).toBeTruthy();
		expect(screen.getByText('An Omas Geburtstag gedacht')).toBeTruthy();
		expect(screen.getAllByText('Neu')).toHaveLength(1);
		expect(screen.queryAllByRole('button')).toHaveLength(0);
	});
});
