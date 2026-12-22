import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { HttpError, type Core } from '../app.ts';
import { isAddon } from '../auth.ts';

const time = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const flag = z.enum(['true', 'false']).transform((value) => value === 'true');
const list = z.preprocess(
	(value) => (value === undefined || Array.isArray(value) ? value : [value]),
	z.array(z.string().max(40)).max(50).optional()
);

const paging = {
	tool: list,
	after: z.string().max(80).optional(),
	limit: z.coerce.number().int().min(1).max(1000).default(1000)
};

/** Strict: a criterion this version does not know is refused, never left out. */
const audienceQuery = z.discriminatedUnion('role', [
	z.strictObject({
		role: z.literal('asker'),
		released: flag.optional(),
		releasedFrom: time.optional(),
		releasedUntil: time.optional(),
		used: flag.optional(),
		firstUsedFrom: time.optional(),
		firstUsedUntil: time.optional(),
		lastUsedFrom: time.optional(),
		lastUsedUntil: time.optional(),
		...paging
	}),
	z.strictObject({ role: z.literal('consultant'), ...paging })
]);

export type AudienceQuery = z.output<typeof audienceQuery>;

export interface InternalAudience {
	userIds: string[];
	/** Where the next page starts (`after`); null on the last one. */
	next: string | null;
}

/**
 * Who released or used tools, for the target group of an evaluation: with the reader's own token
 * (role `addon`), for that token's Träger, user ids only. For clients one tool must fit all
 * criteria; for counsellors it is who released a tool.
 */
export const registerAudienceRoutes = (app: FastifyInstance, core: Core): void => {
	app.get('/internal/audience', async (request): Promise<InternalAudience> => {
		const { claims } = request;
		if (!isAddon(claims)) {
			throw new HttpError(403, 'only with the own token of an add-on');
		}
		const query = audienceQuery.parse(request.query);
		for (const id of query.tool ?? []) {
			core.tool(id);
		}
		const found = await core.store.audience(claims.tenantId, query);
		const userIds = found.slice(0, query.limit);
		return { userIds, next: found.length > query.limit ? (userIds.at(-1) ?? null) : null };
	});
};
