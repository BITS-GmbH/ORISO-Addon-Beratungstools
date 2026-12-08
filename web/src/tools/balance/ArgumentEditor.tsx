import {
	Fragment,
	useEffect,
	useId,
	useRef,
	useState,
	type FocusEvent,
	type FormEvent,
	type KeyboardEvent
} from 'react';
import { CATEGORIES, MAX_TEXT_LENGTH, RATINGS, type CategoryId } from '../../../../shared/tools/balance.ts';
import { useI18n } from '../../host.ts';
import { Icon } from '../../ui.tsx';

export const DEFAULT_RATING = 2;

const STAR = 'M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z';
const NONE =
	'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM4 12a8 8 0 0 1 12.9-6.31L5.69 16.9A7.95 7.95 0 0 1 4 12zm8 8a7.95 7.95 0 0 1-4.9-1.69L18.31 7.1A8 8 0 0 1 12 20z';

export interface ArgumentData {
	category: CategoryId;
	text: string;
	rating: number;
}

export type CloseReason = 'cancel' | 'blur' | 'saved';

/**
 * One argument row in edit mode: the text, the weight as stars and a check button. Adding keeps the
 * row open for the next argument; an empty row closes again when the focus leaves it.
 */
export function ArgumentEditor({
	mode,
	category,
	initial = { text: '', rating: DEFAULT_RATING },
	examples = [],
	onSave,
	onClose
}: {
	mode: 'add' | 'edit';
	category: CategoryId;
	initial?: { text: string; rating: number };
	examples?: string[];
	onSave: (data: ArgumentData) => void;
	onClose: (reason: CloseReason) => void;
}) {
	const { m, t } = useI18n();
	const texts = m.balance;
	const kind = texts.argumentKinds[CATEGORIES[category].kind];
	const id = useId();
	const inputId = `${id}-text`;
	const errorId = `${id}-error`;
	const input = useRef<HTMLInputElement>(null);
	const pointerInside = useRef(false);
	const [text, setText] = useState(initial.text);
	const [rating, setRating] = useState(initial.rating);
	const [problem, setProblem] = useState<string | null>(null);
	const [showExamples, setShowExamples] = useState(false);

	useEffect(() => {
		input.current?.focus();
	}, []);

	const submit = (event: FormEvent) => {
		event.preventDefault();
		const trimmed = text.trim();
		if (!trimmed) {
			setProblem(kind.missing);
			input.current?.focus();
			return;
		}
		setProblem(null);
		onSave({ category, text: trimmed, rating });
		if (mode === 'edit') {
			onClose('saved');
			return;
		}
		setText('');
		setRating(DEFAULT_RATING);
		input.current?.focus();
	};

	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			onClose('cancel');
		}
	};

	const onBlur = (event: FocusEvent<HTMLFormElement>) => {
		const next = event.relatedTarget as Node | null;
		if (mode === 'add' && !text.trim() && !pointerInside.current && !event.currentTarget.contains(next)) {
			onClose('blur');
		}
	};

	const markPointer = () => {
		pointerInside.current = true;
		setTimeout(() => (pointerInside.current = false), 0);
	};

	return (
		<form
			className="bt-argedit"
			onSubmit={submit}
			onKeyDown={onKeyDown}
			onBlur={onBlur}
			onPointerDown={markPointer}
			noValidate
		>
			<div className="bt-item bt-argedit__row" data-invalid={problem ? '' : undefined}>
				<label className="bt-visually-hidden" htmlFor={inputId}>
					{mode === 'add' ? t(texts.newArgument, { area: texts.areaNames[category] }) : kind.edit}
				</label>
				<input
					ref={input}
					id={inputId}
					className="bt-argedit__input"
					type="text"
					autoComplete="off"
					value={text}
					maxLength={MAX_TEXT_LENGTH}
					placeholder={kind.placeholder}
					aria-invalid={problem ? true : undefined}
					aria-describedby={problem ? errorId : undefined}
					onChange={(event) => {
						setText(event.target.value);
						setProblem(null);
					}}
				/>
				<span className="bt-argedit__controls">
					<WeightPicker value={rating} onChange={setRating} />
					<button
						type="submit"
						className="bt-iconbtn bt-iconbtn--primary"
						aria-label={mode === 'add' ? texts.add : texts.save}
					>
						<Icon name="check" />
						<span className="bt-tip" aria-hidden="true">
							{mode === 'add' ? texts.add : texts.save}
						</span>
					</button>
					<button type="button" className="bt-argedit__cancel" onClick={() => onClose('cancel')}>
						{m.common.cancel}
					</button>
				</span>
			</div>
			<div className="bt-argedit__meta">
				{problem && (
					<p id={errorId} role="alert" className="bt-small bt-alert">
						{problem}
					</p>
				)}
				{mode === 'add' && (
					<button
						type="button"
						className="bt-linkbtn bt-argedit__examples"
						aria-expanded={showExamples}
						onClick={() => setShowExamples(!showExamples)}
					>
						{showExamples ? texts.hideExamples : texts.showExamples}
					</button>
				)}
			</div>
			{mode === 'add' &&
				showExamples &&
				(examples.length ? (
					<div className="bt-chips">
						{examples.map((example) => (
							<button
								key={example}
								type="button"
								className="bt-chip"
								onClick={() => {
									setText(example);
									setProblem(null);
									input.current?.focus();
								}}
							>
								{example}
							</button>
						))}
					</div>
				) : (
					<p className="bt-muted bt-small">{texts.allExamplesUsed}</p>
				))}
		</form>
	);
}

/** "Wie wichtig?" as a radio group: "gar nicht wichtig" and one to three stars. */
export function WeightPicker({ value, onChange }: { value: number; onChange: (value: number) => void }) {
	const { m } = useI18n();
	const name = useId();
	const [preview, setPreview] = useState<number | null>(null);
	const shown = preview ?? value;
	return (
		<span
			role="radiogroup"
			aria-label={m.balance.weight}
			className="bt-weight"
			onMouseLeave={() => setPreview(null)}
		>
			{[...RATINGS].reverse().map((option) => {
				const optionId = `${name}-${option.value}`;
				const label = m.balance.ratings[option.id];
				const on = option.value === 0 ? shown === 0 : option.value <= shown;
				return (
					<Fragment key={option.value}>
						<input
							id={optionId}
							className="bt-visually-hidden"
							type="radio"
							name={name}
							value={option.value}
							checked={value === option.value}
							onChange={() => onChange(option.value)}
						/>
						<label
							htmlFor={optionId}
							title={label}
							className={`bt-weight__${option.value === 0 ? 'none' : 'star'}${on ? ' is-on' : ''}`}
							onMouseEnter={() => setPreview(option.value)}
						>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path d={option.value === 0 ? NONE : STAR} />
							</svg>
							<span className="bt-visually-hidden">{label}</span>
						</label>
					</Fragment>
				);
			})}
		</span>
	);
}
