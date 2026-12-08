import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { CaseEntries, CaseTool, CounsellorClient, CounsellorClients } from '../../../shared/api.ts';
import { HttpError, type Core } from '../app.ts';
import type { CaseRef } from '../core/directory.ts';
import type { Settings } from '../core/settings.ts';
import type { ClientName } from '../store.ts';
import { caseReader } from './case.ts';

const sessionParam = z.coerce.number().int().positive();

const latest = (dates: Array<string | null>): string | null =>
	dates.reduce<string | null>((max, value) => (value && (!max || value > max) ? value : max), null);

const nameOf = (name: ClientName | undefined): string | null => name?.displayName ?? name?.username ?? null;

const byActivity = (a: CounsellorClient, b: CounsellorClient) =>
	Number(b.newCount > 0) - Number(a.newCount > 0) ||
	(b.lastActivityAt ?? '').localeCompare(a.lastActivityAt ?? '') ||
	b.sessionId - a.sessionId;

/**
 * "Meine Ratsuchenden": the clients of the counsellor's own sessions, outside a case. Which
 * sessions are the counsellor's comes from the host on every request (cached briefly); the client
 * of a session only from what verified tokens told (see `Directory`). Reads follow exactly the
 * rules of the case: only tools the client shares right now.
 */
export const registerClientsRoutes = (app: FastifyInstance, core: Core): void => {
	const { store, directory } = core;
	const reader = caseReader(core);

	const casesOf = async (request: FastifyRequest) => {
		const claims = reader.counsellor(request.claims);
		const cases = await directory.casesOf(claims);
		if (!cases) {
			throw new HttpError(503, 'cases not available');
		}
		return cases.filter((ref): ref is CaseRef & { askerId: string } => Boolean(ref.askerId));
	};

	const settingsCache = (request: FastifyRequest) => {
		const known = new Map<string, Promise<Settings>>();
		return (agencyId: number | undefined) => {
			const key = String(agencyId ?? '');
			let settings = known.get(key);
			if (!settings) {
				settings = core.settingsFor(request.claims, agencyId);
				known.set(key, settings);
			}
			return settings;
		};
	};

	app.get('/api/counsellor/clients', async (request): Promise<CounsellorClients> => {
		const cases = await casesOf(request);
		const { tenantId, sub: counsellorId } = request.claims;
		const latestCase = new Map<string, CaseRef & { askerId: string }>();
		for (const ref of cases) {
			const known = latestCase.get(ref.askerId);
			if (!known || ref.sessionId > known.sessionId) {
				latestCase.set(ref.askerId, ref);
			}
		}
		const settingsOf = settingsCache(request);
		const [names, clients] = await Promise.all([
			store.clientNames(tenantId, [...latestCase.keys()]),
			Promise.all(
				[...latestCase.values()].map(async (ref) => ({
					ref,
					tools: (
						await reader.toolsOf(
							{ tenantId, askerId: ref.askerId, counsellorId },
							await settingsOf(ref.agencyId)
						)
					).filter((tool) => tool.released)
				}))
			)
		]);
		return {
			clients: clients
				.filter(({ tools }) => tools.length > 0)
				.map(({ ref, tools }): CounsellorClient => ({
					sessionId: ref.sessionId,
					name: nameOf(names.get(ref.askerId)),
					tools,
					newCount: tools.reduce((sum, tool) => sum + tool.newCount, 0),
					lastActivityAt: latest(
						tools.flatMap((tool: CaseTool) => [tool.releasedAt, tool.sharedSince, tool.lastChangedAt])
					)
				}))
				.sort(byActivity)
		};
	});

	/** A tool of one of the counsellor's clients, after the same check as in the case. */
	const readable = async (request: FastifyRequest) => {
		const { session, tool } = request.params as { session: string; tool: string };
		const sessionId = sessionParam.safeParse(session);
		const ref = sessionId.success
			? (await casesOf(request)).find((candidate) => candidate.sessionId === sessionId.data)
			: undefined;
		if (!ref) {
			throw new HttpError(404, 'unknown case');
		}
		return reader.readableFor(
			{ tenantId: request.claims.tenantId, askerId: ref.askerId, counsellorId: request.claims.sub },
			tool,
			await core.settingsFor(request.claims, ref.agencyId)
		);
	};

	app.get('/api/counsellor/clients/:session/tools/:tool/entries', async (request): Promise<CaseEntries> =>
		reader.entriesOf(await readable(request))
	);

	app.post('/api/counsellor/clients/:session/tools/:tool/seen', async (request) =>
		reader.markSeen(await readable(request), request.body)
	);
};
