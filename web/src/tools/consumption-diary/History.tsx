import { Button, Select } from '@oriso/web-kit';
import { useEffect, useRef, useState } from 'react';
import { formatDay, formatDayMonth, formatDayShort, formatPeriod } from '../../../../shared/days.ts';
import {
	areaIn,
	areaTexts,
	axisTicks,
	countsOf,
	historyOf,
	isDurationArea,
	periodRange,
	scaled,
	scaleLabel,
	scaleOf,
	summaryOf,
	valueLabel,
	type Area,
	type AreaId,
	type DiaryData,
	type HistoryDay,
	type HistoryPeriod,
	type HistorySummary
} from '../../../../shared/tools/consumption-diary.ts';
import { DateRangePicker, type DayRange } from '../../core/DateRangePicker.tsx';
import { useI18n } from '../../host.ts';

const PERIODS: HistoryPeriod[] = ['week', 'month', 'custom'];

/**
 * "Verlauf": one area at a time over the last 7 or 30 days or a chosen period: the overview figures,
 * bars per day with a row that marks each day as with use, without use or without entry, and the
 * PDF of the same view.
 */
export function History({
	diary,
	today,
	download
}: {
	diary: DiaryData;
	today: string;
	download?: (format: string, params?: Record<string, string>) => Promise<void>;
}) {
	const i18n = useI18n();
	const { m, t, lang } = i18n;
	const texts = m.consumptionDiary.history;
	const areas = diary.topics.map((id) => areaIn(diary, id));
	const [areaId, setAreaId] = useState<AreaId | undefined>(diary.chosen[0] ?? diary.topics[0]);
	const [period, setPeriod] = useState<HistoryPeriod>('week');
	const [range, setRange] = useState<DayRange>({ from: '', to: '' });
	const [exporting, setExporting] = useState(false);
	const area = areas.find((candidate) => candidate.id === areaId) ?? areas[0];

	if (!area) {
		return <p className="bt-muted">{texts.noAreas}</p>;
	}

	const { from, to } = periodRange(period, today, range);
	const days = historyOf(diary, area.id, from, to);
	const scale = scaleOf(area, days);
	const unit = scaleLabel(scale, i18n);
	const counts = countsOf(days);
	const label = areaTexts(area, i18n).label;
	const periodLabel = formatPeriod(from, to, lang);

	const exportPdf = async () => {
		if (!download) {
			return;
		}
		setExporting(true);
		try {
			await download('history', { area: area.id, from, to });
		} finally {
			setExporting(false);
		}
	};

	return (
		<div className="bt-stack bt-history">
			<div className="bt-history__controls">
				<Select
					label={texts.area}
					value={area.id}
					options={areas.map((option) => ({ value: option.id, label: areaTexts(option, i18n).label }))}
					onChange={(value) => setAreaId(value as AreaId)}
				/>
				<div className="bt-stack bt-stack--tight">
					<span className="bt-field__label" id="bt-history-period">
						{texts.period}
					</span>
					<span className="bt-segmented" role="radiogroup" aria-labelledby="bt-history-period">
						{PERIODS.map((option) => (
							<button
								key={option}
								type="button"
								role="radio"
								aria-checked={period === option}
								onClick={() => setPeriod(option)}
							>
								{texts[option]}
							</button>
						))}
					</span>
				</div>
				{period === 'custom' && (
					<DateRangePicker label={texts.range} value={range} onChange={setRange} today={today} />
				)}
			</div>
			<Overview summary={summaryOf(diary, area.id, from, to)} duration={isDurationArea(area)} />
			<div>
				<h3 className="bt-title">{label}</h3>
				<p className="bt-muted bt-small">
					{periodLabel}, {t(texts.perDay, { unit })}
				</p>
			</div>
			<Chart
				days={days}
				area={area}
				scale={scale}
				label={t(texts.chartLabel, { area: label, unit, period: periodLabel })}
			/>
			<Legend unit={unit} />
			<div className="bt-stack bt-stack--tight">
				<h4 className="bt-title bt-title--small">{texts.frequency}</h4>
				<p>
					<strong>{t(texts.daysWith, { count: counts.consumed, total: counts.total })}</strong>
					{', '}
					{t(texts.daysNone, { count: counts.none })}, {t(texts.daysEmpty, { count: counts.empty })}
				</p>
			</div>
			<details className="bt-history__table">
				<summary>{texts.table}</summary>
				<table>
					<thead>
						<tr>
							<th scope="col">{texts.date}</th>
							<th scope="col">{texts.value}</th>
						</tr>
					</thead>
					<tbody>
						{days.map((day) => (
							<tr key={day.day}>
								<td>{formatDay(day.day, lang)}</td>
								<td>{valueLabel(day, area, i18n)}</td>
							</tr>
						))}
					</tbody>
				</table>
			</details>
			{download && (
				<div>
					<Button variant="secondary" disabled={exporting} onClick={() => void exportPdf()}>
						{exporting ? texts.exporting : texts.export}
					</Button>
				</div>
			)}
		</div>
	);
}

const useWidth = <T extends HTMLElement>() => {
	const ref = useRef<T>(null);
	const [width, setWidth] = useState(600);
	useEffect(() => {
		const element = ref.current;
		if (!element || typeof ResizeObserver === 'undefined') {
			return;
		}
		const observer = new ResizeObserver(([entry]) => {
			if (entry && entry.contentRect.width > 0) {
				setWidth(Math.round(entry.contentRect.width));
			}
		});
		observer.observe(element);
		return () => observer.disconnect();
	}, []);
	return { ref, width };
};

const HEIGHT = 250;
const AXIS = 34;
const BOTTOM = 54;
const ROW = 18;

function Chart({
	days,
	area,
	scale,
	label
}: {
	days: HistoryDay[];
	area: Area;
	scale: ReturnType<typeof scaleOf>;
	label: string;
}) {
	const i18n = useI18n();
	const { ref, width } = useWidth<HTMLDivElement>();
	const values = days.map((day) => (day.value === null ? null : scaled(day.value, scale)));
	const ticks = axisTicks(Math.max(0, ...values.map((value) => value ?? 0)));
	const top = ticks[ticks.length - 1] ?? 1;
	const plot = Math.max(width - AXIS - 4, 40);
	const y0 = HEIGHT - BOTTOM;
	const yOf = (value: number) => y0 - (value / top) * (y0 - 8);
	const slot = plot / Math.max(days.length, 1);
	const bar = Math.max(Math.min(slot - 2, 32), 2);
	const every = Math.ceil(days.length / Math.max(Math.floor(plot / 46), 1));

	return (
		<div ref={ref} className="bt-chart">
			<svg width={width} height={HEIGHT} role="img" aria-label={label}>
				{ticks.map((tick) => (
					<g key={tick}>
						<line className="bt-chart__grid" x1={AXIS} x2={width - 4} y1={yOf(tick)} y2={yOf(tick)} />
						<text className="bt-chart__tick" x={AXIS - 6} y={yOf(tick) + 4} textAnchor="end">
							{i18n.number(tick)}
						</text>
					</g>
				))}
				{days.map((day, index) => {
					const x = AXIS + index * slot + (slot - bar) / 2;
					const value = values[index] ?? null;
					const tip = `${formatDayShort(day.day, i18n.lang)}: ${valueLabel(day, area, i18n)}`;
					return (
						<g key={day.day}>
							<title>{tip}</title>
							<rect x={AXIS + index * slot} y={0} width={slot} height={HEIGHT} fill="transparent" />
							{day.state === 'consumed' && value !== null && (
								<path className="bt-chart__bar" d={barPath(x, yOf(value), bar, y0)} />
							)}
							{day.state === 'consumed' && value === null && (
								<circle className="bt-chart__unknown" cx={x + bar / 2} cy={y0 - 6} r={4} />
							)}
							<rect
								className={`bt-chart__day is-${day.state}`}
								x={x}
								y={y0 + 8}
								width={bar}
								height={ROW}
								rx={Math.min(3, bar / 2)}
							/>
							{index % every === 0 && (
								<text className="bt-chart__tick" x={x + bar / 2} y={HEIGHT - 6} textAnchor="middle">
									{formatDayMonth(day.day, i18n.lang)}
								</text>
							)}
						</g>
					);
				})}
				<line className="bt-chart__axis" x1={AXIS} x2={width - 4} y1={y0} y2={y0} />
			</svg>
		</div>
	);
}

/** A bar with rounded top corners standing on the baseline. */
const barPath = (x: number, top: number, width: number, base: number): string => {
	const height = Math.max(base - top, 1);
	const r = Math.min(4, width / 2, height);
	return `M${x},${base}V${base - height + r}Q${x},${base - height} ${x + r},${base - height}H${x + width - r}Q${x + width},${base - height} ${x + width},${base - height + r}V${base}Z`;
};

function Legend({ unit }: { unit: string }) {
	const { m, t } = useI18n();
	const texts = m.consumptionDiary.history;
	return (
		<ul className="bt-legend">
			<li>
				<span className="bt-legend__bar" aria-hidden="true" />
				{t(texts.perDay, { unit })}
			</li>
			<li>
				<span className="bt-legend__day is-consumed" aria-hidden="true" />
				{texts.legendConsumed}
			</li>
			<li>
				<span className="bt-legend__day is-none" aria-hidden="true" />
				{texts.legendNone}
			</li>
			<li>
				<span className="bt-legend__unknown" aria-hidden="true" />
				{texts.legendUnknown}
			</li>
			<li>
				<span className="bt-legend__day is-empty" aria-hidden="true" />
				{texts.legendEmpty}
			</li>
		</ul>
	);
}

function Overview({ summary, duration }: { summary: HistorySummary; duration: boolean }) {
	const { m, t, number } = useI18n();
	const texts = m.consumptionDiary.history;
	const change = summary.amountChange;
	const freeChange = summary.noneChange;
	return (
		<section className="bt-overview" aria-label={texts.overview}>
			<h3 className="bt-title bt-title--small">{texts.overview}</h3>
			<dl className="bt-overview__grid">
				<div>
					<dt>{duration ? texts.duration : texts.amount}</dt>
					<dd className={`bt-overview__value${change !== null && change < 0 ? ' is-better' : ''}`}>
						{change === null
							? '–'
							: `${change > 0 ? '+' : change < 0 ? '−' : '±'}${number(Math.abs(change))} %`}
					</dd>
					<dd className="bt-overview__note">{change === null ? texts.noComparison : texts.change}</dd>
				</div>
				<div>
					<dt>{texts.freeDays}</dt>
					<dd className="bt-overview__value">
						{t(texts.freeOf, { count: summary.noneDays, total: summary.total })}
					</dd>
					<dd className="bt-overview__note">
						{freeChange === null
							? texts.noComparison
							: freeChange > 0
								? t(texts.freeMore, { count: freeChange })
								: freeChange < 0
									? t(texts.freeFewer, { count: -freeChange })
									: texts.freeSame}
					</dd>
				</div>
				<div>
					<dt>{texts.current}</dt>
					<dd className="bt-overview__value">{t(texts.streak, { count: summary.currentStreak })}</dd>
				</div>
				<div>
					<dt>{texts.longest}</dt>
					<dd className="bt-overview__value">{t(texts.streak, { count: summary.longestStreak })}</dd>
				</div>
			</dl>
		</section>
	);
}
