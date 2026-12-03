import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CSS } from '../src/styles.ts';
import { IconButton, LabelledTextarea } from '../src/ui.tsx';

describe('IconButton', () => {
	it('is named by its label and shows the short form as tooltip', () => {
		const onClick = vi.fn();
		render(<IconButton icon="edit" label="Bearbeiten: Feier" onClick={onClick} />);
		const button = screen.getByRole('button', { name: 'Bearbeiten: Feier' });
		expect(button.querySelector('.bt-tip')!.textContent).toBe('Bearbeiten');
		fireEvent.click(button);
		expect(onClick).toHaveBeenCalledOnce();
	});

	it('takes an explicit tooltip', () => {
		render(
			<IconButton
				icon="download"
				label="Alle als PDF herunterladen"
				tooltip="PDF"
				onClick={() => undefined}
			/>
		);
		expect(screen.getByRole('button').querySelector('.bt-tip')!.textContent).toBe('PDF');
	});

	it('shows the tooltip on hover and on keyboard focus', () => {
		expect(CSS).toContain('.bt-iconbtn:hover .bt-tip, .bt-iconbtn:focus-visible .bt-tip { display: block; }');
	});
});

describe('LabelledTextarea', () => {
	it('puts label and hint above an empty field and links both to it', () => {
		const { container } = render(
			<LabelledTextarea
				id="situation"
				label="Risikosituation"
				hint="Beschreiben Sie eine typische Situation."
				value=""
				onChange={() => undefined}
			/>
		);
		const field = screen.getByLabelText('Risikosituation');
		expect(field.tagName).toBe('TEXTAREA');
		expect((field as HTMLTextAreaElement).value).toBe('');
		expect(field.getAttribute('aria-describedby')).toBe('situation-hint');
		expect(document.getElementById('situation-hint')!.textContent).toBe(
			'Beschreiben Sie eine typische Situation.'
		);
		const order = [...container.querySelectorAll('label, p, textarea')].map((element) => element.tagName);
		expect(order).toEqual(['LABEL', 'P', 'TEXTAREA']);
	});
});
