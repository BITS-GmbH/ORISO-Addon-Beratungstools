import { Card } from '@oriso/web-kit';
import { useMemo, type ReactNode } from 'react';
import type { Entry } from '../../../../shared/api.ts';
import {
	ARGUMENT_KIND,
	calculate,
	CATEGORIES,
	CONCLUSION_KIND,
	formatValue,
	polesOf,
	ratingLabel,
	tendency,
	type Argument,
	type CategoryId
} from '../../../../shared/tools/balance.ts';
import { useI18n } from '../../host.ts';
import { Scale } from './Scale.tsx';

export type Item = Argument & { id: string; entry: Entry };

export const argumentsOf = (entries: Entry[]): Item[] =>
	entries
		.filter((e) => e.kind === ARGUMENT_KIND)
		.map((e) => ({ ...(e.data as Argument), id: e.id, entry: e }));

export const conclusionOf = (entries: Entry[]): Entry | undefined =>
	entries.find((e) => e.kind === CONCLUSION_KIND);

export function Stars({ rating, zero }: { rating: number; zero?: string }) {
	const { m } = useI18n();
	const label = ratingLabel(rating, m);
	if (rating === 0) {
		return (
			<span className="bt-stars bt-stars--zero" title={label}>
				{zero ?? m.balance.notImportant}
			</span>
		);
	}
	return (
		<span className="bt-stars" role="img" aria-label={label} title={label}>
			{[1, 2, 3].map((n) => (
				<svg key={n} viewBox="0 0 24 24" className={n <= rating ? undefined : 'is-off'} aria-hidden>
					<path d="M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
				</svg>
			))}
		</span>
	);
}

export function SideBadge({ category }: { category: CategoryId }) {
	const { m } = useI18n();
	const side = CATEGORIES[category].side;
	return <span className={`bt-side bt-side--${side}`}>{m.balance.sides[side]}</span>;
}

export const SIDES_LEFT_TO_RIGHT = ['contra', 'pro'] as const;

/**
 * The result: the scale with its value, and below it the arguments grouped by what they mean,
 * CONTRA on the left and PRO on the right. `renderItems` draws the list of one side.
 */
export function ResultCard({
	items,
	poles,
	hint,
	renderItems
}: {
	items: Item[];
	poles: unknown;
	hint: string;
	renderItems: (items: Item[]) => ReactNode;
}) {
	const i18n = useI18n();
	const { m, t } = i18n;
	const texts = m.balance;
	const result = useMemo(() => calculate(items), [items]);
	const active = result.value !== null;
	const tone =
		!active || Math.abs(result.value ?? 0) < 0.05
			? ''
			: (result.value ?? 0) > 0
				? 'bt-value--pro'
				: 'bt-value--contra';
	return (
		<Card>
			<section className="bt-stack" aria-label={texts.resultLabel}>
				<div className="bt-stack bt-stack--tight">
					<div className={`bt-scale${active ? '' : ' bt-scale--inactive'}`}>
						<Scale
							result={result}
							poles={polesOf(poles, m)}
							title={
								active
									? t(texts.scaleTitle, {
											value: formatValue(result.value, i18n),
											tendency: tendency(result.value, i18n)
										})
									: texts.scaleInactiveTitle
							}
						/>
					</div>
					<div className="bt-row" style={{ justifyContent: 'center' }}>
						{active ? (
							<>
								<span className={`bt-value ${tone}`}>{formatValue(result.value, i18n)}</span>
								<span className="bt-title">{tendency(result.value, i18n)}</span>
							</>
						) : (
							<span className="bt-muted">{items.length > 0 ? texts.allRatedZero : hint}</span>
						)}
					</div>
				</div>
				{items.length > 0 && (
					<div className="bt-sides">
						{SIDES_LEFT_TO_RIGHT.map((side) => (
							<div key={side} className={`bt-sidegroup bt-sidegroup--${side}`}>
								<span className={`bt-side bt-side--${side}`}>
									{t(texts.sidePoints, { side: texts.sides[side], count: result[side] })}
								</span>
								<h4 className="bt-title">{texts.groups[side]}</h4>
								{renderItems(items.filter((item) => CATEGORIES[item.category].side === side))}
							</div>
						))}
					</div>
				)}
			</section>
		</Card>
	);
}

/** What an argument stands for, such as "Vorteil einer Veränderung". */
export const AreaCaption = ({ category }: { category: CategoryId }) => {
	const { m } = useI18n();
	return <span className="bt-small bt-muted">{m.balance.categories[category].long}</span>;
};

/** The value on a fixed scale from CONTRA (−10) to PRO (+10); the marker is not a control. */
export function MiniResult({ items }: { items: Item[] }) {
	const i18n = useI18n();
	const texts = i18n.m.balance;
	const result = calculate(items);
	return (
		<div className="bt-mini" aria-live="polite">
			<span className="bt-small bt-mini__pole bt-mini__pole--contra">{texts.sides.contra}</span>
			<div className="bt-mini__scale" aria-hidden>
				<div className="bt-mini__bar">
					{[0, 25, 50, 75, 100].map((at) => (
						<span key={at} className="bt-mini__tick" style={{ left: `${at}%` }} />
					))}
					{result.value !== null && (
						<span className="bt-mini__marker" style={{ left: `${((result.value + 10) / 20) * 100}%` }} />
					)}
				</div>
				<div className="bt-mini__numbers bt-small bt-muted">
					<span>−10</span>
					<span>0</span>
					<span>+10</span>
				</div>
			</div>
			<span className="bt-small bt-mini__pole bt-mini__pole--pro">{texts.sides.pro}</span>
			<span className="bt-small" style={{ fontWeight: 600, minWidth: '11em' }}>
				{result.value !== null
					? i18n.t(texts.valueWithTendency, {
							value: formatValue(result.value, i18n),
							tendency: tendency(result.value, i18n)
						})
					: texts.miniInactive}
			</span>
		</div>
	);
}
