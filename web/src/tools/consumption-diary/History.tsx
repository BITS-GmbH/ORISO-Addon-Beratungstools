import { Button, Select } from '@oriso/web-kit';
import {
	useEffect,
	useRef,
	useState,
	type CSSProperties,
	type KeyboardEvent,
	type PointerEvent
} from 'react';
import { formatDay, formatDayMonth, formatDayShort, formatPeriod } from '../../../../shared/days.ts';
import {
	ALL_AREAS,
	AREA_COLORS,
	areaColor,
	areaIn,
	areaTexts,
	axisTicks,
	compactTicks,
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
	type HistoryScale,
	type HistorySummary
} from '../../../../shared/tools/consumption-diary.ts';
import { DateRangePicker, type DayRange } from '../../core/DateRangePicker.tsx';
import { useI18n } from '../../host.ts';

const PERIODS: HistoryPeriod[] = ['week', 'month', 'custom'];

type Filter = typeof ALL_AREAS | AreaId;

interface Series {
	area: Area;
	label: string;
	days: HistoryDay[];
	scale: HistoryScale;
	unit: string;
	color: number;
}

const seriesStyle = (color: number) =>
	({ '--bt-series': `var(--bt-area-${color}, ${AREA_COLORS[color]})` }) as CSSProperties;

/**
 * "Verlauf": all areas as charts stacked over the same days, or one area larger, over the last 7 or
 * 30 days or a chosen period; with the overview figures, a row per chart that marks each day as with
 * use, without use or without entry, and the PDF of the same view.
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
	const [filter, setFilter] = useState<Filter>(ALL_AREAS);
	const [period, setPeriod] = useState<HistoryPeriod>('week');
	const [range, setRange] = useState<DayRange>({ from: '', to: '' });
	const [exporting, setExporting] = useState(false);

	if (areas.length === 0) {
		return <p className="bt-muted">{texts.noAreas}</p>;
	}

	const chosen = areas.filter((area) => area.id === filter);
	const visible = chosen.length > 0 ? chosen : areas;
	const { from, to } = periodRange(period, today, range);
	const periodLabel = formatPeriod(from, to, lang);
	const series: Series[] = visible.map((area) => {
		const days = historyOf(diary, area.id, from, to);
		const scale = scaleOf(area, days);
		return {
			area,
			label: areaTexts(area, i18n).label,
			days,
			scale,
			unit: scaleLabel(scale, i18n),
			color: areaColor(diary, area.id)
		};
	});
	const single = series.length === 1 ? series[0] : undefined;

	const exportPdf = async () => {
		if (!download) {
			return;
		}
		setExporting(true);
		try {
			await download('history', { area: single && chosen.length > 0 ? single.area.id : ALL_AREAS, from, to });
		} finally {
			setExporting(false);
		}
	};

	return (
		<div className="bt-stack bt-history">
			<div className="bt-history__controls">
				<Select
					label={texts.area}
					value={chosen.length > 0 ? filter : ALL_AREAS}
					options={[
						{ value: ALL_AREAS, label: texts.allAreas },
						...areas.map((option) => ({ value: option.id, label: areaTexts(option, i18n).label }))
					]}
					onChange={(value) => setFilter(value as Filter)}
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
			{single ? (
				<>
					<Overview
						summary={summaryOf(diary, single.area.id, from, to)}
						duration={isDurationArea(single.area)}
					/>
					<div>
						<h3 className="bt-title">{single.label}</h3>
						<p className="bt-muted bt-small">
							{periodLabel}, {t(texts.perDay, { unit: single.unit })}
						</p>
					</div>
					<Charts series={series} periodLabel={periodLabel} large />
					<Legend bars={t(texts.perDay, { unit: single.unit })} color={single.color} />
					<div className="bt-stack bt-stack--tight">
						<h4 className="bt-title bt-title--small">{texts.frequency}</h4>
						<Frequency days={single.days} />
					</div>
				</>
			) : (
				<>
					<OverviewTable diary={diary} series={series} from={from} to={to} />
					<p className="bt-muted bt-small">{periodLabel}</p>
					<Legend bars={texts.legendBars} />
					<Charts series={series} periodLabel={periodLabel} />
				</>
			)}
			<details className="bt-history__table">
				<summary>{texts.table}</summary>
				<div className="bt-history__scroll">
					<table>
						<thead>
							<tr>
								<th scope="col">{texts.date}</th>
								{series.map((item) => (
									<th scope="col" key={item.area.id}>
										{series.length > 1 ? item.label : texts.value}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{(series[0]?.days ?? []).map((day, index) => (
								<tr key={day.day}>
									<td>{formatDay(day.day, lang)}</td>
									{series.map((item) => (
										<td key={item.area.id}>{valueLabel(item.days[index] ?? day, item.area, i18n)}</td>
									))}
								</tr>
							))}
						</tbody>
					</table>
				</div>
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

function Frequency({ days }: { days: HistoryDay[] }) {
	const { m, t } = useI18n();
	const texts = m.consumptionDiary.history;
	const counts = countsOf(days);
	return (
		<p>
			<strong>{t(texts.daysWith, { count: counts.consumed, total: counts.total })}</strong>
			{', '}
			{t(texts.daysNone, { count: counts.none })}, {t(texts.daysEmpty, { count: counts.empty })}
		</p>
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

const AXIS = 38;
const RIGHT = 4;
const BOTTOM = 54;
const ROW = 18;

const plotOf = (width: number, days: number) => {
	const plot = Math.max(width - AXIS - RIGHT, 40);
	const slot = plot / Math.max(days, 1);
	return { plot, slot, bar: Math.max(Math.min(slot - 2, 32), 2) };
};

interface Cursor {
	index: number;
	/** Where the values show: at the top of the chart pointed at, from the top of all charts. */
	top: number;
}

/**
 * The charts of the shown areas one below the other, all as wide and with the same days, so a day is
 * at the same place in each. Pointing at a day or moving with the arrow keys marks it in every chart
 * and shows the values of all areas for it.
 */
function Charts({
	series,
	periodLabel,
	large = false
}: {
	series: Series[];
	periodLabel: string;
	large?: boolean;
}) {
	const i18n = useI18n();
	const { m, t, lang } = i18n;
	const texts = m.consumptionDiary.history;
	const { ref, width } = useWidth<HTMLDivElement>();
	const [cursor, setCursor] = useState<Cursor | null>(null);
	const length = series[0]?.days.length ?? 0;
	const { slot } = plotOf(width, length);

	const move = (event: KeyboardEvent<HTMLDivElement>) => {
		const current = cursor?.index ?? -1;
		const next =
			event.key === 'ArrowRight'
				? Math.min(current + 1, length - 1)
				: event.key === 'ArrowLeft'
					? current < 0
						? length - 1
						: Math.max(current - 1, 0)
					: event.key === 'Home'
						? 0
						: event.key === 'End'
							? length - 1
							: null;
		if (event.key === 'Escape') {
			setCursor(null);
			return;
		}
		if (next === null || length === 0) {
			return;
		}
		event.preventDefault();
		setCursor({ index: next, top: cursor?.top ?? 0 });
	};

	const day = cursor ? series[0]?.days[cursor.index]?.day : undefined;
	const values = cursor
		? series.map((item) => ({
				item,
				text: valueLabel(item.days[cursor.index] ?? { day: '', state: 'empty', value: null }, item.area, i18n)
			}))
		: [];
	const x = cursor ? AXIS + (cursor.index + 0.5) * slot : 0;
	const top = (cursor?.top ?? 0) + 8;

	return (
		<div
			ref={ref}
			className={`bt-charts${large ? ' bt-charts--large' : ''}`}
			tabIndex={0}
			role="group"
			aria-label={`${texts.chartsHint} ${periodLabel}`}
			onKeyDown={move}
			onBlur={() => setCursor(null)}
		>
			{series.map((item) => (
				<figure key={item.area.id} className="bt-chartcard" style={seriesStyle(item.color)}>
					{!large && (
						<figcaption className="bt-chartcard__head">
							<span className="bt-chartcard__swatch" aria-hidden="true" />
							<span className="bt-chartcard__title">
								<h3 className="bt-title bt-title--small">{item.label}</h3>
								<span className="bt-muted bt-small">{t(texts.perDay, { unit: item.unit })}</span>
							</span>
							<span className="bt-small bt-chartcard__freq">
								<Frequency days={item.days} />
							</span>
						</figcaption>
					)}
					<Chart
						series={item}
						width={width}
						height={large ? 250 : 150}
						active={cursor?.index ?? null}
						label={t(texts.chartLabel, { area: item.label, unit: item.unit, period: periodLabel })}
						onPoint={(day, top) => setCursor(day === null ? null : { index: day, top })}
					/>
				</figure>
			))}
			{cursor && day && (
				<div
					className="bt-charttip"
					aria-hidden="true"
					style={
						x < width / 2
							? { left: Math.min(x + 12, width - 40), top }
							: { right: Math.min(width - x + 12, width - 40), top }
					}
				>
					<strong>{formatDayShort(day, lang)}</strong>
					{values.map(({ item, text }) => (
						<span key={item.area.id} className="bt-charttip__row" style={seriesStyle(item.color)}>
							<span className="bt-chartcard__swatch" aria-hidden="true" />
							{series.length > 1 && `${item.label}: `}
							{text}
						</span>
					))}
				</div>
			)}
			<p className="bt-visually-hidden" aria-live="polite">
				{day
					? `${formatDay(day, lang)}: ${values.map(({ item, text }) => `${item.label} ${text}`).join(', ')}`
					: ''}
			</p>
		</div>
	);
}

function Chart({
	series,
	width,
	height,
	active,
	label,
	onPoint
}: {
	series: Series;
	width: number;
	height: number;
	active: number | null;
	label: string;
	onPoint: (index: number | null, top: number) => void;
}) {
	const i18n = useI18n();
	const { days, scale } = series;
	const values = days.map((day) => (day.value === null ? null : scaled(day.value, scale)));
	const ticks = axisTicks(Math.max(0, ...values.map((value) => value ?? 0)));
	const top = ticks[ticks.length - 1] ?? 1;
	const { plot, slot, bar } = plotOf(width, days.length);
	const y0 = height - BOTTOM;
	const yOf = (value: number) => y0 - (value / top) * (y0 - 8);
	const every = Math.ceil(days.length / Math.max(Math.floor(plot / 46), 1));
	const shownTicks = height < 200 ? compactTicks(ticks) : ticks;

	const point = (event: PointerEvent<SVGSVGElement>) => {
		const box = event.currentTarget.getBoundingClientRect();
		const charts = event.currentTarget.closest('.bt-charts')?.getBoundingClientRect() ?? box;
		const offset = event.clientX - box.left - AXIS;
		onPoint(
			offset < 0 || offset > plot ? null : Math.min(Math.floor(offset / slot), days.length - 1),
			box.top - charts.top
		);
	};

	return (
		<svg
			className="bt-chart"
			width={width}
			height={height}
			role="img"
			aria-label={label}
			onPointerMove={point}
			onPointerDown={point}
			onPointerLeave={(event) => event.pointerType === 'mouse' && onPoint(null, 0)}
		>
			{shownTicks.map((tick) => (
				<g key={tick}>
					<line className="bt-chart__grid" x1={AXIS} x2={width - RIGHT} y1={yOf(tick)} y2={yOf(tick)} />
					<text className="bt-chart__tick" x={AXIS - 6} y={yOf(tick) + 4} textAnchor="end">
						{i18n.number(tick)}
					</text>
				</g>
			))}
			{active !== null && active < days.length && (
				<rect
					className="bt-chart__cursor"
					x={AXIS + active * slot}
					y={0}
					width={slot}
					height={y0 + 8 + ROW + 2}
				/>
			)}
			{days.map((day, index) => {
				const x = AXIS + index * slot + (slot - bar) / 2;
				const value = values[index] ?? null;
				return (
					<g key={day.day}>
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
							<text className="bt-chart__tick" x={x + bar / 2} y={height - 6} textAnchor="middle">
								{formatDayMonth(day.day, i18n.lang)}
							</text>
						)}
					</g>
				);
			})}
			<line className="bt-chart__axis" x1={AXIS} x2={width - RIGHT} y1={y0} y2={y0} />
		</svg>
	);
}

/** A bar with rounded top corners standing on the baseline. */
const barPath = (x: number, top: number, width: number, base: number): string => {
	const height = Math.max(base - top, 1);
	const r = Math.min(4, width / 2, height);
	return `M${x},${base}V${base - height + r}Q${x},${base - height} ${x + r},${base - height}H${x + width - r}Q${x + width},${base - height} ${x + width},${base - height + r}V${base}Z`;
};

function Legend({ bars, color }: { bars: string; color?: number }) {
	const { m } = useI18n();
	const texts = m.consumptionDiary.history;
	return (
		<ul className="bt-legend" style={color === undefined ? undefined : seriesStyle(color)}>
			<li>
				<span className="bt-legend__bar" aria-hidden="true" />
				{bars}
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

const changeText = (change: number, number: (value: number) => string) =>
	`${change > 0 ? '+' : change < 0 ? '−' : '±'}${number(Math.abs(change))} %`;

function FreeChange({ change }: { change: number | null }) {
	const { m, t } = useI18n();
	const texts = m.consumptionDiary.history;
	return (
		<>
			{change === null
				? texts.noComparison
				: change > 0
					? t(texts.freeMore, { count: change })
					: change < 0
						? t(texts.freeFewer, { count: -change })
						: texts.freeSame}
		</>
	);
}

function Overview({ summary, duration }: { summary: HistorySummary; duration: boolean }) {
	const { m, t, number } = useI18n();
	const texts = m.consumptionDiary.history;
	const change = summary.amountChange;
	return (
		<section className="bt-overview" aria-label={texts.overview}>
			<h3 className="bt-title bt-title--small">{texts.overview}</h3>
			<dl className="bt-overview__grid">
				<div>
					<dt>{duration ? texts.duration : texts.amount}</dt>
					<dd className={`bt-overview__value${change !== null && change < 0 ? ' is-better' : ''}`}>
						{change === null ? '–' : changeText(change, number)}
					</dd>
					<dd className="bt-overview__note">{change === null ? texts.noComparison : texts.change}</dd>
				</div>
				<div>
					<dt>{texts.freeDays}</dt>
					<dd className="bt-overview__value">
						{t(texts.freeOf, { count: summary.noneDays, total: summary.total })}
					</dd>
					<dd className="bt-overview__note">
						<FreeChange change={summary.noneChange} />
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

/** The overview figures of all shown areas, one row each; on narrow screens one block per area. */
function OverviewTable({
	diary,
	series,
	from,
	to
}: {
	diary: DiaryData;
	series: Series[];
	from: string;
	to: string;
}) {
	const { m, t, number } = useI18n();
	const texts = m.consumptionDiary.history;
	return (
		<section className="bt-overview" aria-label={texts.overview}>
			<h3 className="bt-title bt-title--small">{texts.overview}</h3>
			<table className="bt-overview__table">
				<thead>
					<tr>
						<th scope="col">{texts.area}</th>
						<th scope="col">{texts.changeColumn}</th>
						<th scope="col">{texts.freeDays}</th>
						<th scope="col">{texts.current}</th>
						<th scope="col">{texts.longest}</th>
					</tr>
				</thead>
				<tbody>
					{series.map((item) => {
						const summary = summaryOf(diary, item.area.id, from, to);
						const change = summary.amountChange;
						return (
							<tr key={item.area.id} style={seriesStyle(item.color)}>
								<th scope="row">
									<span className="bt-chartcard__swatch" aria-hidden="true" />
									{item.label}
								</th>
								<td data-label={texts.changeColumn}>
									{change === null ? (
										<span className="bt-muted">{texts.noComparison}</span>
									) : (
										<>
											<strong className={change < 0 ? 'is-better' : undefined}>
												{changeText(change, number)}
											</strong>{' '}
											<span className="bt-muted">
												{isDurationArea(item.area) ? texts.duration : texts.amount}
											</span>
										</>
									)}
								</td>
								<td data-label={texts.freeDays}>
									<strong>{t(texts.freeOf, { count: summary.noneDays, total: summary.total })}</strong>
									{summary.noneChange !== null && (
										<span className="bt-overview__note">
											<FreeChange change={summary.noneChange} />
										</span>
									)}
								</td>
								<td data-label={texts.current}>{t(texts.streak, { count: summary.currentStreak })}</td>
								<td data-label={texts.longest}>{t(texts.streak, { count: summary.longestStreak })}</td>
							</tr>
						);
					})}
				</tbody>
			</table>
		</section>
	);
}
