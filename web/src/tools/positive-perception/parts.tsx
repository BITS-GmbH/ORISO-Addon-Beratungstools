import type { Entry } from '../../../../shared/api.ts';
import {
	BEHAVIOUR_KIND,
	PLAN_KIND,
	type Behaviour,
	type PraisePlan
} from '../../../../shared/tools/positive-perception.ts';

export type Item = Behaviour & { id: string; entry: Entry };

export const behavioursOf = (entries: Entry[]): Item[] =>
	entries
		.filter((e) => e.kind === BEHAVIOUR_KIND)
		.map((e) => ({ ...(e.data as Behaviour), id: e.id, entry: e }));

export const planOf = (entries: Entry[]): Entry<PraisePlan> | undefined =>
	entries.find((e): e is Entry<PraisePlan> => e.kind === PLAN_KIND);
