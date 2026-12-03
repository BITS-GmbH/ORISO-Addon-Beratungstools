import { Button, DatePicker, NumberField, RadioGroup } from '@oriso/web-kit';
import { useState } from 'react';
import { CUSTOM_KINDS, defaultUntil, WEEKDAYS, type CustomKind } from '../../../../shared/activities.ts';
import { formatDay, formatDayLong, weekdayNames } from '../../../../shared/days.ts';
import { MAX_COUNT, MAX_EVERY, ruleText } from '../../../../shared/tools/active.ts';
import { useI18n } from '../../host.ts';
import { activityOf, draftWeekdays, hasRule, type Draft, type EndKind } from './draft.ts';

/** How an activity repeats, below "Aktivität wiederholen?": the rule of "individuell" and the end. */
export function Repetition({ draft, onChange }: { draft: Draft; onChange: (draft: Draft) => void }) {
	const i18n = useI18n();
	const { lang, m, t } = i18n;
	const texts = m.active;
	const names = weekdayNames(lang);
	const chosen = draftWeekdays(draft);
	const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch });
	return (
		<div className="bt-panel bt-stack bt-stack--tight">
			{draft.repeat === 'custom' && (
				<>
					<RadioGroup
						label={texts.customLabel}
						value={draft.custom}
						options={CUSTOM_KINDS.map((value) => ({ value, label: texts.customKinds[value] }))}
						onChange={(custom) => set({ custom: custom as CustomKind })}
					/>
					{draft.custom !== 'dates' && (
						<div className="bt-series-every">
							<NumberField
								label={draft.custom === 'days' ? texts.everyDaysLabel : texts.everyWeeksLabel}
								value={draft.every}
								min={1}
								max={MAX_EVERY}
								onChange={(every) => set({ every })}
							/>
						</div>
					)}
					{draft.custom === 'weeks' && (
						<fieldset className="bt-fieldset">
							<legend className="bt-label">{texts.weekdaysLabel}</legend>
							<span className="bt-choices">
								{WEEKDAYS.map((day) => (
									<button
										key={day}
										type="button"
										role="checkbox"
										aria-checked={chosen.includes(day)}
										aria-label={names[day - 1]?.[1]}
										onClick={() =>
											set({
												weekdays: chosen.includes(day)
													? chosen.filter((d) => d !== day)
													: [...chosen, day].sort()
											})
										}
									>
										{names[day - 1]?.[0]}
									</button>
								))}
							</span>
						</fieldset>
					)}
					{draft.custom === 'dates' && (
						<CustomDates dates={draft.dates} first={draft.date} onChange={(dates) => set({ dates })} />
					)}
				</>
			)}
			{hasRule(draft) && (
				<>
					<RadioGroup
						label={texts.endLabel}
						value={draft.end}
						options={(['until', 'count'] as const).map((value) => ({ value, label: texts.endKinds[value] }))}
						onChange={(end) => set({ end: end as EndKind })}
					/>
					<div className="bt-series-every">
						{draft.end === 'until' ? (
							<DatePicker
								label={texts.untilLabel}
								value={draft.until}
								min={draft.date || undefined}
								onChange={(until) => set({ until })}
							/>
						) : (
							<NumberField
								label={texts.countLabel}
								value={draft.count}
								min={1}
								max={MAX_COUNT}
								onChange={(count) => set({ count })}
							/>
						)}
					</div>
					{draft.end === 'until' && !draft.until && draft.date && (
						<p className="bt-small bt-muted">
							{t(texts.defaultEnd, { date: formatDay(defaultUntil(draft.date), lang) })}
						</p>
					)}
				</>
			)}
			{draft.date && (draft.repeat !== 'custom' || draft.custom !== 'weeks' || chosen.length > 0) && (
				<p className="bt-small" aria-live="polite">
					{t(texts.repeatLine, { repeat: ruleText(activityOf(draft), i18n) })}
				</p>
			)}
		</div>
	);
}

/** Single chosen dates besides the first one. */
function CustomDates({
	dates,
	first,
	onChange
}: {
	dates: string[];
	first: string;
	onChange: (dates: string[]) => void;
}) {
	const { lang, t, m } = useI18n();
	const texts = m.active;
	const [next, setNext] = useState('');
	const add = () => {
		if (next && next !== first && !dates.includes(next)) {
			onChange([...dates, next].sort());
		}
		setNext('');
	};
	return (
		<div className="bt-stack bt-stack--tight">
			<div className="bt-row" style={{ alignItems: 'flex-end' }}>
				<DatePicker label={texts.furtherDateLabel} value={next} onChange={setNext} />
				<Button variant="secondary" disabled={!next} onClick={add}>
					{texts.addDate}
				</Button>
			</div>
			{dates.length > 0 && (
				<ul className="bt-chips" aria-label={texts.furtherDatesLabel}>
					{dates.map((day) => (
						<li key={day} className="bt-chip" style={{ listStyle: 'none', display: 'inline-flex', gap: 4 }}>
							{formatDayLong(day, lang)}
							<button
								type="button"
								className="bt-linkbtn bt-small"
								aria-label={t(texts.removeDateLabel, { day: formatDayLong(day, lang) })}
								onClick={() => onChange(dates.filter((d) => d !== day))}
							>
								{texts.removeDate}
							</button>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
