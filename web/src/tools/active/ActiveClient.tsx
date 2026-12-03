import { Button, Card, DatePicker, Headline, RadioGroup, Select } from '@oriso/web-kit';
import { useRef, useState } from 'react';
import {
	ACTIVITY_KIND,
	activitiesOf,
	changeDate,
	continueFrom,
	endBefore,
	isSeries,
	lastPastDate,
	LEVELS,
	nextDate,
	OUTCOMES,
	REPEATS,
	reviewOf,
	seriesKeys,
	skipDate,
	withReview,
	type Activity,
	type ActivityDate,
	type Level,
	type Outcome,
	type Repeat
} from '../../../../shared/activities.ts';
import type { Entry } from '../../../../shared/api.ts';
import { formatDayLong, formatDayShort, localTime, localToday } from '../../../../shared/days.ts';
import {
	continuesBeyondList,
	dateStatus,
	dateStatusText,
	listedDates,
	MAX_COMPANION_LENGTH,
	MAX_REVIEW_NOTE_LENGTH,
	MAX_REVIEWS,
	MAX_TITLE_LENGTH,
	nextLabel,
	ruleText,
	SUGGESTION_CATEGORIES,
	toIcs,
	type SuggestionCategory
} from '../../../../shared/tools/active.ts';
import { ToolIntro } from '../../core/ToolIntro.tsx';
import { useI18n } from '../../host.ts';
import {
	DangerButton,
	Disclosure,
	downloadBlob,
	IconButton,
	LabelledTextarea,
	LabelledTextField,
	Pill,
	TimeField
} from '../../ui.tsx';
import type { ClientViewProps } from '../types.ts';
import { activityOf, draftOf, EMPTY, problemOf, type Draft } from './draft.ts';
import { Repetition } from './Repetition.tsx';

/** What the form or a confirmation is about: an activity, or one date of a series by its key. */
interface Target {
	id: string;
	date?: ActivityDate;
}

type Scope = 'one' | 'following';

const download = (text: string, fileName: string) =>
	downloadBlob(new Blob([text], { type: 'text/calendar;charset=utf-8' }), fileName);

const firstKey = (activity: Activity) => seriesKeys(activity, activity.date ?? '')[0];

/**
 * "Aktiv sein" (section 2.6): plan activities with a level of challenge, once or repeating, see
 * them listed, say afterwards whether they took place, export them for a calendar. A date of a
 * series is changed or deleted on its own or with all following dates.
 */
export function ActiveClient({ entries, store }: ClientViewProps) {
	const i18n = useI18n();
	const { lang, m, t } = i18n;
	const texts = m.active;
	const [draft, setDraft] = useState<Draft>(EMPTY);
	const [editing, setEditing] = useState<Target | null>(null);
	const [scope, setScope] = useState<Scope>('following');
	const [suggesting, setSuggesting] = useState(false);
	const [problem, setProblem] = useState<string | null>(null);
	const [confirming, setConfirming] = useState<Target | null>(null);
	const formRef = useRef<HTMLDivElement>(null);
	const activities = activitiesOf(entries);
	const today = localToday();
	const now = localTime();
	const edited = activities.find((activity) => activity.id === editing?.id);
	const editingDate = edited && editing?.date ? editing.date : undefined;
	const onlyThisDate = Boolean(editingDate) && scope === 'one';

	const reset = () => {
		setDraft(EMPTY);
		setEditing(null);
		setProblem(null);
	};

	const startEditing = (target: Target, activity: Activity, initialScope: Scope) => {
		setDraft(draftOf(activity, target.date));
		setEditing(target);
		setScope(initialScope);
		setProblem(null);
		formRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
	};

	const save = (data: Activity) => {
		if (!edited) {
			void store.create(ACTIVITY_KIND, data);
			return;
		}
		const original = edited.data;
		if (!editingDate) {
			void store.update(edited.id, {
				...data,
				...(original.reviews?.length ? { reviews: original.reviews } : {})
			});
			return;
		}
		const { key } = editingDate;
		if (scope === 'one') {
			void store.update(
				edited.id,
				changeDate(original, {
					day: key,
					date: data.date ?? key,
					time: data.time,
					title: data.title,
					companion: data.companion,
					level: data.level
				})
			);
			return;
		}
		const ended = endBefore(original, key);
		const next = continueFrom(original, key, data);
		if (ended) {
			void store.update(edited.id, ended);
			void store.create(ACTIVITY_KIND, next);
		} else {
			void store.update(edited.id, next);
		}
	};

	const submit = () => {
		const found = problemOf(onlyThisDate ? { ...draft, repeat: 'none' } : draft, i18n);
		if (found) {
			setProblem(found);
			return;
		}
		save(activityOf(onlyThisDate ? { ...draft, repeat: 'none' } : draft));
		reset();
	};

	const remove = (target: Target, choice: Scope | 'all') => {
		setConfirming(null);
		if (editing?.id === target.id) {
			reset();
		}
		const activity = activities.find((a) => a.id === target.id)?.data;
		if (!activity || !target.date || choice === 'all') {
			void store.remove(target.id);
			return;
		}
		if (choice === 'one') {
			void store.update(target.id, skipDate(activity, target.date.key));
			return;
		}
		const ended = endBefore(activity, target.date.key);
		void (ended ? store.update(target.id, ended) : store.remove(target.id));
	};

	const dated = activities.filter((a) => a.data.date);

	return (
		<div className="bt-stack">
			<ToolIntro />
			<Card>
				<div className="bt-stack" ref={formRef}>
					<div className="bt-row bt-row--between">
						<Headline level={3}>{editing ? texts.editTitle : texts.newTitle}</Headline>
						<Button
							variant="secondary"
							aria-expanded={suggesting}
							aria-controls="active-suggestions"
							onClick={() => setSuggesting(!suggesting)}
						>
							{suggesting ? texts.suggestionsClose : texts.suggestionsButton}
						</Button>
					</div>
					{editingDate && (
						<div className="bt-panel">
							<RadioGroup
								label={texts.scopeLabel}
								value={scope}
								options={[
									{
										value: 'one',
										label: t(texts.scopeOne, { day: formatDayLong(editingDate.day, lang) })
									},
									{ value: 'following', label: texts.scopeFollowing }
								]}
								helperText={scope === 'one' ? texts.scopeOneHint : undefined}
								onChange={(value) => setScope(value as Scope)}
							/>
						</div>
					)}
					{suggesting && (
						<Suggestions
							onPick={(title) => {
								setDraft((current) => ({ ...current, title }));
								setSuggesting(false);
								document.getElementById('active-title')?.focus();
							}}
						/>
					)}
					<LabelledTextField
						id="active-title"
						label={texts.titleLabel}
						hint={texts.titlePlaceholder}
						value={draft.title}
						maxLength={MAX_TITLE_LENGTH}
						error={Boolean(problem) && !draft.title.trim()}
						onChange={(title) => setDraft({ ...draft, title })}
					/>
					<div className="bt-fields">
						<DatePicker
							label={texts.dateLabel}
							value={draft.date}
							onChange={(date) => setDraft({ ...draft, date })}
						/>
						<TimeField
							label={texts.timeLabel}
							value={draft.time}
							onChange={(time) => setDraft({ ...draft, time })}
						/>
						{!onlyThisDate && (
							<Select
								label={texts.repeatLabel}
								value={draft.repeat}
								options={REPEATS.map((value) => ({ value, label: texts.repeatOptions[value] }))}
								onChange={(repeat) => setDraft({ ...draft, repeat: repeat as Repeat })}
							/>
						)}
					</div>
					{!onlyThisDate && draft.repeat !== 'none' && <Repetition draft={draft} onChange={setDraft} />}
					<LabelledTextField
						id="active-companion"
						label={texts.companionLabel}
						hint={texts.companionPlaceholder}
						value={draft.companion}
						maxLength={MAX_COMPANION_LENGTH}
						onChange={(companion) => setDraft({ ...draft, companion })}
					/>
					<LevelPicker
						value={draft.level}
						error={Boolean(problem) && !draft.level}
						onChange={(level) => setDraft({ ...draft, level })}
					/>
					{problem && (
						<p role="alert" style={{ color: 'var(--bt-error)' }}>
							{problem}
						</p>
					)}
					<div className="bt-row">
						<Button onClick={submit}>{editing ? texts.saveChange : texts.add}</Button>
						{editing && (
							<Button variant="secondary" onClick={reset}>
								{m.common.cancel}
							</Button>
						)}
					</div>
				</div>
			</Card>
			<Card>
				<div className="bt-stack bt-stack--tight">
					<div className="bt-row bt-row--between">
						<h3 className="bt-title">{texts.listTitle}</h3>
						{dated.length > 0 && (
							<Button
								variant="secondary"
								onClick={() =>
									download(
										toIcs(
											dated.map((a) => ({ id: a.id, data: a.data })),
											new Date(),
											i18n
										),
										texts.calendarFileName
									)
								}
							>
								{texts.addToCalendar}
							</Button>
						)}
					</div>
					{activities.length === 0 ? (
						<p className="bt-muted">{texts.empty}</p>
					) : (
						<ul className="bt-list">
							{activities.map((entry) => (
								<ActivityItem
									key={entry.id}
									entry={entry}
									today={today}
									now={now}
									editing={editing?.id === entry.id ? editing : null}
									confirming={confirming?.id === entry.id ? confirming : null}
									onEdit={(date, initialScope) =>
										startEditing({ id: entry.id, date }, entry.data, initialScope)
									}
									onDelete={(date) => setConfirming({ id: entry.id, date })}
									onConfirm={(choice) => confirming && remove(confirming, choice)}
									onCancel={() => setConfirming(null)}
									onReview={(review) =>
										void store.update(entry.id, {
											...entry.data,
											reviews: withReview(entry.data, review, MAX_REVIEWS)
										})
									}
								/>
							))}
						</ul>
					)}
				</div>
			</Card>
		</div>
	);
}

function ActivityItem({
	entry,
	today,
	now,
	editing,
	confirming,
	onEdit,
	onDelete,
	onConfirm,
	onCancel,
	onReview
}: {
	entry: Entry<Activity>;
	today: string;
	now: string;
	editing: Target | null;
	confirming: Target | null;
	onEdit: (date: ActivityDate | undefined, scope: Scope) => void;
	onDelete: (date: ActivityDate | undefined) => void;
	onConfirm: (choice: Scope | 'all') => void;
	onCancel: () => void;
	onReview: (review: { day: string; outcome: Outcome; note?: string }) => void;
}) {
	const i18n = useI18n();
	const { lang, m, t } = i18n;
	const texts = m.active;
	const { data } = entry;
	const [showDates, setShowDates] = useState(false);
	const series = isSeries(data);
	const past = lastPastDate(data, today, now);
	const dates = series ? listedDates(data, today) : [];
	const seriesDate = series ? (nextDate(data, today) ?? dates.find((date) => !date.skipped)) : undefined;
	if (confirming) {
		return (
			<li className="bt-item bt-item--wrap">
				<DeleteChoice activity={data} date={confirming.date} onConfirm={onConfirm} onCancel={onCancel} />
			</li>
		);
	}
	return (
		<li className="bt-item bt-item--wrap" style={editing ? { borderColor: 'var(--bt-primary)' } : undefined}>
			<div className="bt-plan">
				<strong className="bt-item__text">{data.title}</strong>
				<span className="bt-small bt-muted">{t(texts.nextLine, { next: nextLabel(data, today, i18n) })}</span>
				{series && (
					<span className="bt-small bt-muted">{t(texts.repeatLine, { repeat: ruleText(data, i18n) })}</span>
				)}
				<span className="bt-small bt-muted">
					{t(texts.companionLine, { companion: data.companion ?? '–' })}
				</span>
				{data.level && <span className="bt-small bt-muted">{t(texts.levelLine, { level: data.level })}</span>}
			</div>
			<IconButton
				icon="edit"
				label={t(texts.editLabel, { title: data.title })}
				onClick={() => onEdit(seriesDate, 'following')}
			/>
			<IconButton
				icon="delete"
				label={t(texts.deleteLabel, { title: data.title })}
				tooltip={texts.deleteTitle}
				onClick={() => onDelete(seriesDate)}
			/>
			{series && dates.length > 0 && (
				<div className="bt-series-dates">
					<Disclosure
						open={showDates}
						onToggle={() => setShowDates(!showDates)}
						summary={<span className="bt-small">{t(texts.datesToggle, { count: dates.length })}</span>}
					>
						<ul className="bt-plainlist bt-series-list">
							{dates.map((date) => {
								const label =
									formatDayShort(date.day, lang) +
									(date.time ? `, ${t(m.days.time, { time: date.time })}` : '');
								const status = dateStatus(data, date, today, now);
								return (
									<li
										key={date.key}
										className={`bt-series-date${date.skipped ? ' bt-series-date--skipped' : ''}${editing?.date?.key === date.key ? ' bt-series-date--editing' : ''}`}
									>
										<span className="bt-series-date__when">
											{label}
											{(date.title !== data.title || date.day !== date.key) && (
												<span className="bt-small bt-muted">
													{[
														...(date.title !== data.title ? [date.title] : []),
														...(date.day !== date.key
															? [t(texts.movedFrom, { day: formatDayShort(date.key, lang) })]
															: [])
													].join(', ')}
												</span>
											)}
										</span>
										<Pill
											tone={
												status === 'planned' || status === 'skipped'
													? 'neutral'
													: status === 'open'
														? 'off'
														: 'on'
											}
										>
											{dateStatusText(status, i18n)}
										</Pill>
										{!date.skipped && (
											<span className="bt-series-date__actions">
												<IconButton
													icon="edit"
													label={t(texts.editDateLabel, { day: formatDayLong(date.day, lang) })}
													onClick={() => onEdit(date, 'one')}
												/>
												<IconButton
													icon="delete"
													label={t(texts.deleteDateLabel, { day: formatDayLong(date.day, lang) })}
													onClick={() => onDelete(date)}
												/>
											</span>
										)}
									</li>
								);
							})}
						</ul>
						{continuesBeyondList(data) && <p className="bt-small bt-muted">{texts.datesMore}</p>}
					</Disclosure>
				</div>
			)}
			{past && <Review key={past.key} activity={data} date={past} onSave={onReview} />}
		</li>
	);
}

/** "Diese Aktivität löschen?", for a series with the choice of dates. */
function DeleteChoice({
	activity,
	date,
	onConfirm,
	onCancel
}: {
	activity: Activity;
	date: ActivityDate | undefined;
	onConfirm: (choice: Scope | 'all') => void;
	onCancel: () => void;
}) {
	const { lang, m, t } = useI18n();
	const texts = m.active;
	if (!date) {
		return (
			<div className="bt-row" style={{ flex: 1 }}>
				<span style={{ flex: 1 }}>{texts.confirmDelete}</span>
				<DangerButton onClick={() => onConfirm('all')}>{texts.delete}</DangerButton>
				<Button variant="secondary" onClick={onCancel}>
					{m.common.cancel}
				</Button>
			</div>
		);
	}
	const first = date.key === firstKey(activity);
	return (
		<div className="bt-stack bt-stack--tight" style={{ flex: 1 }}>
			<span>{texts.confirmDeleteSeries}</span>
			<div className="bt-row">
				<DangerButton onClick={() => onConfirm('one')}>
					{t(texts.deleteOne, { day: formatDayLong(date.day, lang) })}
				</DangerButton>
				<DangerButton onClick={() => onConfirm(first ? 'all' : 'following')}>
					{first ? texts.deleteAll : texts.deleteFollowing}
				</DangerButton>
				{!first && <DangerButton onClick={() => onConfirm('all')}>{texts.deleteAll}</DangerButton>}
				<Button variant="secondary" onClick={onCancel}>
					{m.common.cancel}
				</Button>
			</div>
		</div>
	);
}

/** The suggestions inside the planning form, so that the form and the list stay in view. */
function Suggestions({ onPick }: { onPick: (title: string) => void }) {
	const texts = useI18n().m.active;
	const [category, setCategory] = useState<SuggestionCategory>('sport');
	const current = texts.suggestions[category];
	return (
		<section id="active-suggestions" className="bt-panel" aria-label={texts.suggestionsTitle}>
			<div className="bt-stack bt-stack--tight">
				<p className="bt-small">{texts.suggestionsHint}</p>
				<div className="bt-navtabs" role="tablist">
					{SUGGESTION_CATEGORIES.map((candidate) => (
						<button
							key={candidate}
							type="button"
							role="tab"
							className="bt-navtab"
							aria-selected={candidate === category}
							onClick={() => setCategory(candidate)}
						>
							{texts.suggestions[candidate].title}
						</button>
					))}
				</div>
				<div className="bt-chips" role="tabpanel" aria-label={current.title}>
					{current.items.map((item) => (
						<button key={item} type="button" className="bt-chip" onClick={() => onPick(item)}>
							{item}
						</button>
					))}
				</div>
			</div>
		</section>
	);
}

function LevelPicker({
	value,
	error,
	onChange
}: {
	value: Level | null;
	error: boolean;
	onChange: (level: Level) => void;
}) {
	const { m, t } = useI18n();
	const texts = m.active;
	return (
		<fieldset className={`bt-fieldset${error ? ' bt-fieldset--error' : ''}`}>
			<legend className="bt-label">{texts.levelLabel}</legend>
			<p className="bt-small bt-muted" id="active-level-hint">
				{texts.levelHint}
			</p>
			<div className="bt-levels">
				<span className="bt-small" aria-hidden>
					{texts.levelLow}
				</span>
				<span
					className="bt-yesno"
					role="radiogroup"
					aria-label={texts.levelLabel}
					aria-describedby="active-level-hint"
				>
					{LEVELS.map((level) => (
						<button
							key={level}
							type="button"
							role="radio"
							aria-checked={value === level}
							aria-label={
								level === 1
									? `${t(texts.levelOption, { level })}, ${texts.levelLow}`
									: level === 5
										? `${t(texts.levelOption, { level })}, ${texts.levelHigh}`
										: t(texts.levelOption, { level })
							}
							onClick={() => onChange(level)}
						>
							{level}
						</button>
					))}
				</span>
				<span className="bt-small" aria-hidden>
					{texts.levelHigh}
				</span>
			</div>
		</fieldset>
	);
}

/** "Did it take place?" for the latest past date; "offen" until answered, then changeable. */
function Review({
	activity,
	date,
	onSave
}: {
	activity: Activity;
	date: ActivityDate;
	onSave: (review: { day: string; outcome: Outcome; note?: string }) => void;
}) {
	const { lang, m, t } = useI18n();
	const texts = m.active;
	const day = date.key;
	const saved = reviewOf(activity, day);
	const [editing, setEditing] = useState(!saved);
	const [outcome, setOutcome] = useState<Outcome | null>(saved?.outcome ?? null);
	const [note, setNote] = useState(saved?.note ?? '');
	const dayLabel = formatDayLong(date.day, lang);
	const [before = '', after = ''] = texts.reviewLine.split('{outcome}');
	const status = (
		<p className="bt-small">
			{t(before, { day: dayLabel })}
			<Pill tone={saved ? 'on' : 'off'}>{texts.outcomes[saved?.outcome ?? 'open']}</Pill>
			{t(after, { day: dayLabel })}
		</p>
	);
	if (!editing && saved) {
		return (
			<div className="bt-review">
				{status}
				{saved.note && <p className="bt-small bt-pre">{t(texts.reviewNoteLine, { note: saved.note })}</p>}
				<button type="button" className="bt-linkbtn bt-small" onClick={() => setEditing(true)}>
					{texts.reviewChange}
				</button>
			</div>
		);
	}
	return (
		<div className="bt-review">
			{status}
			<p className="bt-small" id={`review-${day}`}>
				{t(texts.reviewQuestion, { day: dayLabel })}
			</p>
			<span className="bt-choices" role="radiogroup" aria-labelledby={`review-${day}`}>
				{OUTCOMES.map((option) => (
					<button
						key={option}
						type="button"
						role="radio"
						aria-checked={outcome === option}
						onClick={() => setOutcome(option)}
					>
						{texts.outcomes[option]}
					</button>
				))}
			</span>
			{outcome && (
				<>
					<LabelledTextarea
						id={`review-note-${day}`}
						label={texts.reviewNoteLabel}
						hint={texts.reviewNotePlaceholder}
						value={note}
						maxLength={MAX_REVIEW_NOTE_LENGTH}
						minRows={2}
						onChange={setNote}
					/>
					<div className="bt-row">
						<Button
							onClick={() => {
								onSave({ day, outcome, ...(note.trim() ? { note: note.trim() } : {}) });
								setEditing(false);
							}}
						>
							{texts.reviewSave}
						</Button>
						{saved && (
							<Button variant="secondary" onClick={() => setEditing(false)}>
								{m.common.cancel}
							</Button>
						)}
					</div>
				</>
			)}
		</div>
	);
}
