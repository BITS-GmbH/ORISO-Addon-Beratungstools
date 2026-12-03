import {
	activitiesOf,
	isSeries,
	lastPastDate,
	reviewOf,
	type Activity,
	type ActivityDate
} from '../../../../shared/activities.ts';
import { formatDayLong, localTime, localToday } from '../../../../shared/days.ts';
import {
	continuesBeyondList,
	dateDescription,
	dateStatus,
	dateStatusText,
	listedDates,
	nextLabel,
	ruleText
} from '../../../../shared/tools/active.ts';
import { useI18n } from '../../host.ts';
import { Pill } from '../../ui.tsx';
import type { CounsellorViewProps } from '../types.ts';

/**
 * Read only: the planned activities with their next date, repetition, companion, level of
 * challenge and whether past dates took place.
 */
export function ActiveCounsellor({ entries, isNew }: CounsellorViewProps) {
	const i18n = useI18n();
	const { t } = i18n;
	const texts = i18n.m.active;
	const labels = texts.counsellor;
	const activities = activitiesOf(entries);
	const today = localToday();
	const now = localTime();
	if (activities.length === 0) {
		return <p className="bt-muted">{texts.empty}</p>;
	}
	return (
		<ul className="bt-list" aria-label={texts.listTitle}>
			{activities.map((entry) => {
				const { data } = entry;
				const fresh = isNew(entry);
				return (
					<li key={entry.id} className={`bt-entry${fresh ? ' bt-entry--new' : ''}`}>
						<div className="bt-row bt-row--between" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
							<strong className="bt-item__text">{data.title}</strong>
							{fresh && <Pill tone="new">{labels.new}</Pill>}
						</div>
						<dl className="bt-details">
							<dt>{labels.next}</dt>
							<dd>{nextLabel(data, today, i18n)}</dd>
							<dt>{labels.repeat}</dt>
							<dd>{ruleText(data, i18n)}</dd>
							<dt>{labels.companion}</dt>
							<dd>{data.companion ?? '–'}</dd>
							<dt>{labels.level}</dt>
							<dd>{data.level ? t(labels.levelValue, { level: data.level }) : labels.noLevel}</dd>
							{isSeries(data) ? (
								<SeriesDates activity={data} today={today} now={now} />
							) : (
								<Reviews activity={data} past={lastPastDate(data, today, now)} />
							)}
							<dt>{labels.lastChanged}</dt>
							<dd>{i18n.date(entry.updatedAt, { withTime: true })}</dd>
						</dl>
					</li>
				);
			})}
		</ul>
	);
}

/** The answered dates, newest first, and the latest past date as "offen" while unanswered. */
function Reviews({ activity, past }: { activity: Activity; past: ActivityDate | null }) {
	const { lang, m, t } = useI18n();
	const texts = m.active;
	const reviews = [
		...(past && !reviewOf(activity, past.key) ? [{ day: past.day, outcome: 'open' as const }] : []),
		...(activity.reviews ?? [])
	];
	if (reviews.length === 0) {
		return null;
	}
	return (
		<>
			<dt>{texts.counsellor.reviews}</dt>
			<dd>
				<ul className="bt-plainlist">
					{reviews.map((review) => (
						<li key={review.day}>
							{t(texts.counsellor.reviewDay, {
								day: formatDayLong(review.day, lang),
								outcome: texts.outcomes[review.outcome]
							})}
							{'note' in review && review.note && (
								<span className="bt-pre bt-muted">{t(texts.reviewNoteLine, { note: review.note })}</span>
							)}
						</li>
					))}
				</ul>
			</dd>
		</>
	);
}

/** Every date of a series with its state and the client's reflection. */
function SeriesDates({ activity, today, now }: { activity: Activity; today: string; now: string }) {
	const i18n = useI18n();
	const { m, t } = i18n;
	const texts = m.active;
	return (
		<>
			<dt>{texts.counsellor.dates}</dt>
			<dd>
				<ul className="bt-plainlist">
					{listedDates(activity, today).map((date) => {
						const note = date.skipped ? undefined : reviewOf(activity, date.key)?.note;
						return (
							<li key={date.key}>
								{t(texts.counsellor.reviewDay, {
									day: dateDescription(date, activity, i18n),
									outcome: dateStatusText(dateStatus(activity, date, today, now), i18n)
								})}
								{note && <span className="bt-pre bt-muted">{t(texts.reviewNoteLine, { note })}</span>}
							</li>
						);
					})}
				</ul>
				{continuesBeyondList(activity) && <p className="bt-small bt-muted">{texts.datesMore}</p>}
			</dd>
		</>
	);
}
