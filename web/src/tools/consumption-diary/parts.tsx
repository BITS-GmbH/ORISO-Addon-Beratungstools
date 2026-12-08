import type { Entry } from '../../../../shared/api.ts';
import { phaseLabel, timeRange, type Area, type Phase } from '../../../../shared/tools/consumption-diary.ts';
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { useI18n } from '../../host.ts';

/** "nein / ja" as two radio buttons, compact enough for the week grid. */
export function YesNo({
	label,
	value,
	onChange,
	disabled,
	empty
}: {
	label: string;
	value: boolean | null;
	onChange: (value: boolean) => void;
	disabled?: boolean;
	/** Not answered yet: drawn apart from "nein". */
	empty?: boolean;
}) {
	const { m } = useI18n();
	return (
		<span className={`bt-yesno${empty ? ' is-empty' : ''}`} role="radiogroup" aria-label={label}>
			{(
				[
					[false, m.consumptionDiary.no],
					[true, m.consumptionDiary.yes]
				] as const
			).map(([option, text]) => (
				<button
					key={String(option)}
					type="button"
					role="radio"
					aria-checked={value === option}
					disabled={disabled}
					onClick={() => onChange(option)}
				>
					{text}
				</button>
			))}
		</span>
	);
}

/** One phase in a few words: time and what was consumed. */
export function PhaseSnippet({ phase, area }: { phase: Entry<Phase>; area: Area }) {
	const i18n = useI18n();
	const texts = i18n.m.consumptionDiary.phase;
	const { data } = phase;
	const when = timeRange(data, i18n);
	return (
		<span className="bt-item__text">
			{when && <strong>{i18n.t(texts.when, { time: when })} </strong>}
			{phaseLabel(data, area, i18n)}
		</span>
	);
}

export const closeOnEscape = (onClose: () => void) => (event: KeyboardEvent) => {
	if (event.key === 'Escape') {
		event.stopPropagation();
		onClose();
	}
};

/** Moves the focus to the first field inside once it is shown, or else to its first button. */
export const useFocusFirst = <T extends HTMLElement>() => {
	const ref = useRef<T>(null);
	useEffect(() => {
		const element = ref.current;
		const target =
			element?.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea') ??
			element?.querySelector<HTMLElement>('button');
		target?.focus({ preventScroll: true });
		element?.scrollIntoView?.({ block: 'nearest' });
	}, []);
	return ref;
};
