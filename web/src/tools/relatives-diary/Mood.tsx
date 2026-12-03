import { moodLabel, MOODS } from '../../../../shared/tools/relatives-diary.ts';
import { useI18n } from '../../host.ts';

const MOUTHS: Record<number, string> = {
	1: 'M8 17c1.2-2.2 6.8-2.2 8 0',
	2: 'M8.5 16.2c1.4-1 5.6-1 7 0',
	3: 'M8.5 15.5h7',
	4: 'M8.5 14.8c1.4 1 5.6 1 7 0',
	5: 'M8 14c1.2 2.6 6.8 2.6 8 0'
};

const COLORS: Record<number, { face: string; line: string }> = {
	1: { face: '#f6a39c', line: '#9c1f17' },
	2: { face: '#fbc58e', line: '#a2480c' },
	3: { face: '#fbe27a', line: '#7a6100' },
	4: { face: '#c3e79a', line: '#3f6f17' },
	5: { face: '#7fd69a', line: '#15602a' }
};

export const MoodFace = ({ mood }: { mood: number }) => {
	const { face, line } = COLORS[mood] ?? COLORS[3]!;
	return (
		<svg viewBox="0 0 24 24" aria-hidden fill="none" stroke={line} strokeWidth={1.6} strokeLinecap="round">
			<circle cx="12" cy="12" r="10" fill={face} />
			<circle cx="9" cy="10" r="1.1" fill={line} stroke="none" />
			<circle cx="15" cy="10" r="1.1" fill={line} stroke="none" />
			<path d={MOUTHS[mood]} strokeWidth={1.8} />
		</svg>
	);
};

/** The mood of a day as a face with its label, or nothing. */
export function MoodIndicator({ mood, withLabel = true }: { mood: number | undefined; withLabel?: boolean }) {
	const { m } = useI18n();
	if (!mood) {
		return null;
	}
	const label = moodLabel(m, mood);
	return (
		<span className="bt-mood" title={label}>
			<MoodFace mood={mood} />
			{withLabel ? label : <span className="bt-visually-hidden">{label}</span>}
		</span>
	);
}

/** Five faces from "sehr schlecht" to "sehr gut" as radio buttons. */
export function MoodPicker({
	legend,
	value,
	onChange,
	name
}: {
	legend: string;
	value: number | undefined;
	onChange: (mood: number | undefined) => void;
	name: string;
}) {
	const { m } = useI18n();
	return (
		<fieldset className="bt-moods">
			<legend>{legend}</legend>
			{MOODS.map((option) => {
				const id = `${name}-${option.value}`;
				return (
					<span key={option.value}>
						<input
							type="radio"
							id={id}
							name={name}
							value={option.value}
							checked={value === option.value}
							onChange={() => onChange(option.value)}
							onClick={() => value === option.value && onChange(undefined)}
						/>
						<label htmlFor={id}>
							<MoodFace mood={option.value} />
							{m.relativesDiary.moods[option.id]}
						</label>
					</span>
				);
			})}
		</fieldset>
	);
}
