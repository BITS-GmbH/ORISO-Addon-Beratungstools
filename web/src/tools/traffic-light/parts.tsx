import { useId, useState, type ReactNode } from 'react';
import type { Entry } from '../../../../shared/api.ts';
import {
	ACTIVITY_KIND,
	LEVEL_COLOURS,
	LEVEL_VALUES,
	levelLabel,
	type Activity,
	type Level
} from '../../../../shared/tools/traffic-light.ts';
import { useI18n } from '../../host.ts';
import { Icon, IconButton } from '../../ui.tsx';

export type Item = Activity & { id: string; entry: Entry };

export const activitiesOf = (entries: Entry[]): Item[] =>
	entries
		.filter((e) => e.kind === ACTIVITY_KIND)
		.map((e) => ({ ...(e.data as Activity), id: e.id, entry: e }));

/** What each colour means, shown behind the info button of the client's light. */
export function Explanations({ id }: { id: string }) {
	const { m } = useI18n();
	const texts = m.trafficLight;
	return (
		<div id={id} className="bt-light__info">
			<p className="bt-title">{texts.explanationsTitle}</p>
			<ul className="bt-legend">
				{LEVEL_VALUES.map((level) => {
					const colour = LEVEL_COLOURS[level];
					return (
						<li key={level}>
							<span className={`bt-lamp bt-lamp--${colour}`} aria-hidden />
							<span>
								<strong>{texts.levels[colour].colourName}:</strong> {texts.levels[colour].explanation}
							</span>
						</li>
					);
				})}
			</ul>
		</div>
	);
}

/**
 * The three fields of the light, top to bottom red, yellow, green; `renderItem` draws one activity.
 * With `onAdd` (the client) each colour's heading adds an activity of that colour and an info
 * button shows what the colours mean.
 */
export function TrafficLight({
	items,
	renderItem,
	onAdd
}: {
	items: Item[];
	renderItem: (item: Item) => ReactNode;
	onAdd?: (level: Level) => void;
}) {
	const i18n = useI18n();
	const texts = i18n.m.trafficLight;
	const idPrefix = useId();
	const [info, setInfo] = useState(false);
	const infoId = `${idPrefix}-info`;
	return (
		<div className="bt-light" role="group" aria-label={texts.lightLabel}>
			{onAdd && (
				<div className="bt-light__top">
					<IconButton
						icon="info"
						label={texts.explanationsButton}
						className="bt-iconbtn--on-dark"
						aria-expanded={info}
						aria-controls={infoId}
						onClick={() => setInfo(!info)}
					/>
				</div>
			)}
			{onAdd && info && <Explanations id={infoId} />}
			{LEVEL_VALUES.map((level: Level) => {
				const list = items.filter((item) => item.level === level);
				const colour = LEVEL_COLOURS[level];
				const headingId = `${idPrefix}-${colour}`;
				const head = (
					<>
						<span className={`bt-lamp bt-lamp--${colour}`} aria-hidden />
						<span className="bt-light__label">{levelLabel(i18n, level)}</span>
						<span className="bt-light__count">{i18n.t(texts.activityCount, { count: list.length })}</span>
					</>
				);
				return (
					<section
						key={level}
						className={`bt-light__field bt-light__field--${colour}`}
						aria-labelledby={headingId}
					>
						<h3 id={headingId} className="bt-light__head">
							{onAdd ? (
								<button
									type="button"
									id={`traffic-light-add-${colour}`}
									className="bt-light__add"
									aria-label={i18n.t(texts.addToLevel, { level: levelLabel(i18n, level) })}
									onClick={() => onAdd(level)}
								>
									{head}
									<span className="bt-light__plus" aria-hidden>
										<Icon name="add" />
									</span>
								</button>
							) : (
								head
							)}
						</h3>
						{list.length === 0 ? (
							<p className="bt-muted bt-small">{texts.noActivities}</p>
						) : (
							<ul className="bt-light__list">
								{list.map((item) => (
									<li key={item.id}>{renderItem(item)}</li>
								))}
							</ul>
						)}
					</section>
				);
			})}
		</div>
	);
}
