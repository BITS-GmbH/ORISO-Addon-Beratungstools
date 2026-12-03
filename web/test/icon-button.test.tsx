import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CSS } from '../src/styles.ts';
import { IconButton } from '../src/ui.tsx';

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
