import { difficultyOf, RELAPSE_ANSWERS, type Relapse } from '../../../../shared/tools/risk-situations.ts';
import { useI18n } from '../../host.ts';

const GAUGE_CENTER = { x: 15, y: 15 };
const GAUGE_RADIUS = 11;
const point = (degrees: number, radius = GAUGE_RADIUS) => {
	const radians = (degrees * Math.PI) / 180;
	return `${(GAUGE_CENTER.x + radius * Math.cos(radians)).toFixed(2)} ${(GAUGE_CENTER.y - radius * Math.sin(radians)).toFixed(2)}`;
};
const SEGMENTS = [1, 2, 3, 4].map((level) => {
	const from = 180 - (level - 1) * 45 - 3;
	const to = 180 - level * 45 + 3;
	return {
		level,
		path: `M ${point(from)} A ${GAUGE_RADIUS} ${GAUGE_RADIUS} 0 0 1 ${point(to)}`,
		needle: from - 19.5
	};
});

/** The difficulty as text with a gauge whose needle and coloured segments rise from easy to very hard. */
export function DifficultyBadge({ value }: { value: string }) {
	const { m } = useI18n();
	const difficulty = difficultyOf(value);
	if (!difficulty) {
		return null;
	}
	const needle = SEGMENTS[difficulty.level - 1]!.needle;
	return (
		<span className={`bt-level bt-level--${difficulty.level}`}>
			<svg className="bt-level__gauge" viewBox="0 0 30 18" aria-hidden="true">
				{SEGMENTS.map((segment) => (
					<path
						key={segment.level}
						d={segment.path}
						className={`bt-level__segment bt-level__segment--${segment.level}${segment.level <= difficulty.level ? ' is-on' : ''}`}
					/>
				))}
				<path
					d={`M ${point(needle, 8)} L ${GAUGE_CENTER.x} ${GAUGE_CENTER.y}`}
					className="bt-level__needle"
				/>
				<circle cx={GAUGE_CENTER.x} cy={GAUGE_CENTER.y} r="2" className="bt-level__hub" />
			</svg>
			{m.riskSituations.difficulty[difficulty.value]}
		</span>
	);
}

export function RelapseDetails({ relapse }: { relapse: Relapse }) {
	const texts = useI18n().m.riskSituations;
	return (
		<dl className="bt-details bt-details--stacked">
			{RELAPSE_ANSWERS.map((id) => (
				<div key={id}>
					<dt>{texts.answers[id]}</dt>
					<dd className="bt-pre">{relapse[id] || texts.noAnswer}</dd>
				</div>
			))}
			<div>
				<dt>{texts.previousStrategy}</dt>
				<dd className="bt-pre">{relapse.previousStrategy || texts.noAnswer}</dd>
			</div>
			<div>
				<dt>{texts.newStrategy}</dt>
				<dd className="bt-pre">{relapse.newStrategy || texts.noAnswer}</dd>
			</div>
		</dl>
	);
}

/** A text with one `{title}` placeholder, the title shown in bold. */
export function WithTitle({ text, title }: { text: string; title: string }) {
	const [before, after = ''] = text.split('{title}');
	return (
		<>
			{before}
			<strong>{title}</strong>
			{after}
		</>
	);
}
