import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { CaseEntries, CaseOverview, CaseTool, NotificationPrefs } from '../../../shared/api.ts';
import { toolTexts } from '../../../shared/catalog.ts';
import { formatPeriod } from '../../../shared/days.ts';
import { i18n, langOf, localized } from '../../../shared/i18n/index.ts';
import { HttpError, type Core } from '../app.ts';
import { isCounsellor, type Claims } from '../auth.ts';
import { isActive, isReadable } from '../core/access.ts';
import { counsellorNames, readLinked } from '../core/links.ts';
import { APP_ID, SLOTS } from '../core/manifest.ts';
import { renderPdf, type PdfWriter } from '../core/pdf.ts';
import { isOffered, optionsOf, type Settings } from '../core/settings.ts';
import type { Share } from '../store.ts';
import type { ServerTool } from '../tools/types.ts';

const prefsBody = z.object({ firstShare: z.boolean(), newEntry: z.boolean(), changedEntry: z.boolean() });
const seenBody = z.object({ until: z.iso.datetime().optional() });
const releaseBody = z.object({ tools: z.array(z.string().max(40)).min(1).max(20) });
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const exportQuery = z.object({
	from: DAY.optional(),
	to: DAY.optional(),
	lang: z.string().max(20).optional()
});
const formatQuery = z.record(z.string(), z.string().max(100));

/** Access to a case for the counsellor in the token; shared by the case routes and the internal reads. */
export const caseReader = (core: Core) => {
	const { store, host } = core;

	const counsellor = (claims: Claims) => {
		if (!isCounsellor(claims)) {
			throw new HttpError(403, 'not allowed');
		}
		return claims;
	};

	const inCase = (claims: Claims): CaseTarget => {
		counsellor(claims);
		if (!claims.askerId) {
			throw new HttpError(400, 'no client context');
		}
		return { tenantId: claims.tenantId, askerId: claims.askerId, counsellorId: claims.sub };
	};

	/** The tool and the client, after checking right now that the counsellor may read its entries. */
	const readableFor = async (target: CaseTarget, toolId: string, settings: Settings) => {
		const tool = core.tool(toolId);
		const [release, share] = await Promise.all([
			store.releaseOf(target.tenantId, target.askerId, tool.id),
			store.shareOf(target.tenantId, target.askerId, tool.id)
		]);
		if (!isReadable(settings, tool, release, share)) {
			throw new HttpError(403, 'not shared');
		}
		return { ...target, tool, settings, share };
	};

	const readable = async (claims: Claims, toolId: string) =>
		readableFor(inCase(claims), toolId, await core.settings(claims));

	/** The shared entries of a readable tool, with the counsellor's seen marker. */
	const entriesOf = async ({
		tenantId,
		askerId,
		counsellorId,
		tool,
		settings,
		share
	}: Readable): Promise<CaseEntries> => {
		const [entries, seenAt, linked] = await Promise.all([
			store.entries(tenantId, askerId, tool.id),
			store.seenAt(tenantId, counsellorId, askerId, tool.id),
			linkedOf(tenantId, askerId, tool, settings)
		]);
		return {
			id: tool.id,
			options: optionsOf(settings, tool),
			entries,
			seenAt: seenAt?.toISOString() ?? null,
			sharedSince: share?.sharedSince?.toISOString() ?? null,
			exportRange: Boolean(tool.exportRange),
			linked
		};
	};

	/** Marks a readable tool as seen up to the last entry the counsellor was shown (never in the future). */
	const markSeen = async ({ tenantId, askerId, counsellorId, tool }: Readable, body: unknown) => {
		const { until } = seenBody.parse(body ?? {});
		const now = core.now();
		const at = until && Date.parse(until) < now.getTime() ? new Date(until) : now;
		await store.markSeen(tenantId, counsellorId, askerId, tool.id, at);
		return { seenAt: at.toISOString() };
	};

	/** The tiles of a client's tools for a counsellor; content-related fields only with an effective share. */
	const toolsOf = async ({ tenantId, askerId, counsellorId }: CaseTarget, settings: Settings) => {
		const [releases, shares, summaries] = await Promise.all([
			store.releasesOf(tenantId, askerId),
			store.sharesOf(tenantId, askerId),
			store.entrySummaries(tenantId, askerId, counsellorId)
		]);
		return core.tools
			.filter((tool) => isOffered(settings, tool))
			.map((tool): CaseTool => {
				const release = releases.get(tool.id);
				const share = shares.get(tool.id);
				const summary = summaries.get(tool.id);
				const readableNow = isReadable(settings, tool, release, share);
				return {
					id: tool.id,
					released: isActive(release),
					releasedAt: isActive(release) ? release.releasedAt.toISOString() : null,
					hasEntries: (summary?.total ?? 0) > 0,
					shared: readableNow,
					sharedSince: readableNow ? (share?.sharedSince?.toISOString() ?? null) : null,
					lastChangedAt: readableNow ? (summary?.lastChangedAt?.toISOString() ?? null) : null,
					newCount: readableNow ? (summary?.unseen ?? 0) : 0,
					exportRange: Boolean(tool.exportRange)
				};
			});
	};

	/** Linked tools are shown to counsellors only while the client shares them as well. */
	const linkedOf = (tenantId: number, askerId: string, tool: ServerTool, settings: Settings) =>
		readLinked(
			core.tools,
			tool,
			settings,
			async (other) => {
				const [release, share] = await Promise.all([
					store.releaseOf(tenantId, askerId, other.id),
					store.shareOf(tenantId, askerId, other.id)
				]);
				return isReadable(settings, other, release, share);
			},
			(other) => store.entries(tenantId, askerId, other.id)
		);

	/** The counsellor export of a readable tool: its language, the period of the entries and the content. */
	const exportOf = async (claims: Claims, toolId: string, query: unknown) =>
		exportFor(claims, await readable(claims, toolId), query, claims.agencyId);

	/**
	 * The export of a tool already checked with `readableFor`. Counsellor names come from the host's
	 * context of the case, so outside a case (no `askerId` in the token) there are none.
	 */
	const exportFor = async (
		claims: Claims,
		{ tenantId, askerId, tool, settings }: Readable,
		query: unknown,
		agencyId: number | undefined
	) => {
		const { lang, ...dates } = exportQuery.parse(query);
		const range = tool.exportRange ? dates : {};
		const language = i18n(langOf(lang));
		const [entries, linked, context] = await Promise.all([
			store.entries(tenantId, askerId, tool.id, range),
			linkedOf(tenantId, askerId, tool, settings),
			tool.counsellorNames && claims.askerId ? host.context(claims, 'asker') : null
		]);
		const days = entries.map((entry) => entry.day ?? entry.updatedAt.slice(0, 10)).sort();
		const first = range.from ?? days[0];
		const last = range.to ?? days[days.length - 1];
		const input = {
			entries,
			options: optionsOf(settings, tool),
			linked,
			counsellors: counsellorNames(context, agencyId),
			i18n: language
		};
		return {
			tool,
			language,
			title: toolTexts(language.m, tool.id).title,
			period: !first || !last ? language.m.pdf.noEntries : formatPeriod(first, last, language.lang),
			write: (writer: PdfWriter) => tool.exportPdf(writer, input),
			writeDocumentation: (writer: PdfWriter) =>
				tool.exportDocumentation ? tool.exportDocumentation(writer, input) : tool.exportPdf(writer, input)
		};
	};

	return {
		counsellor,
		inCase,
		readable,
		readableFor,
		linkedOf,
		exportOf,
		exportFor,
		entriesOf,
		markSeen,
		toolsOf
	};
};

export interface CaseTarget {
	tenantId: number;
	askerId: string;
	counsellorId: string;
}

export type Readable = CaseTarget & {
	tool: ServerTool;
	settings: Settings;
	share: Share | null;
};

/**
 * The counsellor's side of a case. The client comes from the token's `askerId`, which the
 * AddonService only sets for a counsellor with access to the session.
 */
export const registerCaseRoutes = (app: FastifyInstance, core: Core): void => {
	const { store, host } = core;
	const reader = caseReader(core);
	const { counsellor, inCase, linkedOf, exportOf } = reader;
	const readable = (request: FastifyRequest) =>
		reader.readable(request.claims, (request.params as { tool: string }).tool);

	app.get('/api/case/tools', async (request): Promise<CaseOverview> => {
		const target = inCase(request.claims);
		const tools = await reader.toolsOf(target, await core.settings(request.claims));
		return { sessionId: request.claims.sessionId ?? null, tools };
	});

	/** Releases the tools; the client gets one notification for all tools that were not released yet. */
	const releaseTools = async (request: FastifyRequest, ids: string[]) => {
		const { tenantId, askerId, counsellorId } = inCase(request.claims);
		const settings = await core.settings(request.claims);
		const tools = [...new Set(ids)].map((id) => core.tool(id));
		if (tools.some((tool) => !isOffered(settings, tool))) {
			throw new HttpError(404, 'tool not offered');
		}
		const before = await store.releasesOf(tenantId, askerId);
		if (tools.some((tool) => !isActive(before.get(tool.id)))) {
			// A new release starts new counselling work and follows the Träger's DPA gate. When the
			// host cannot tell, the release goes ahead: enabling the add-on is the operator's control.
			const gates = await host.gates(request.claims);
			if (gates?.dpa?.newCounsellingAllowed === false) {
				throw new HttpError(409, 'dpa');
			}
		}
		const added: ServerTool[] = [];
		for (const tool of tools) {
			if (await store.release(tenantId, askerId, tool.id, counsellorId, core.now())) {
				added.push(tool);
			}
		}
		if (added.length > 0) {
			const single = added.length === 1 ? added[0] : undefined;
			await Promise.all([
				...added.map((tool) =>
					host.audit(request.claims, {
						action: 'tool.released',
						appId: APP_ID,
						summary: localized(({ m, t }) => t(m.audit.released, { tool: toolTexts(m, tool.id).title })),
						subject: 'asker'
					})
				),
				host.notify(request.claims, {
					recipient: 'asker',
					appId: APP_ID,
					important: true,
					title: localized(({ m }) =>
						single ? m.notifications.releasedTitle : m.notifications.releasedManyTitle
					),
					text: localized(({ m, t }) =>
						single
							? t(m.notifications.released, { tool: toolTexts(m, single.id).title })
							: t(m.notifications.releasedMany, {
									tools: added.map((tool) => toolTexts(m, tool.id).title).join(', ')
								})
					),
					target: { slot: SLOTS.askerNavigation }
				})
			]);
		}
		return store.releasesOf(tenantId, askerId);
	};

	app.post('/api/case/tools/:tool/release', async (request) => {
		const { tool } = request.params as { tool: string };
		const release = (await releaseTools(request, [tool])).get(tool);
		return { released: true, releasedAt: release?.releasedAt.toISOString() ?? null };
	});

	app.post('/api/case/tools/release', async (request) => {
		const { tools } = releaseBody.parse(request.body ?? {});
		await releaseTools(request, tools);
		return { released: tools };
	});

	app.delete('/api/case/tools/:tool/release', async (request) => {
		const { tenantId, askerId } = inCase(request.claims);
		const tool = core.tool((request.params as { tool: string }).tool);
		if (await store.withdraw(tenantId, askerId, tool.id, core.now())) {
			await host.audit(request.claims, {
				action: 'tool.withdrawn',
				appId: APP_ID,
				summary: localized(({ m, t }) => t(m.audit.withdrawn, { tool: toolTexts(m, tool.id).title })),
				subject: 'asker'
			});
		}
		return { released: false };
	});

	app.get('/api/case/tools/:tool/entries', async (request): Promise<CaseEntries> =>
		reader.entriesOf(await readable(request))
	);

	app.post('/api/case/tools/:tool/seen', async (request) =>
		reader.markSeen(await readable(request), request.body)
	);

	app.get('/api/case/tools/:tool/export', async (request, reply) => {
		const { tool, language, title, period, write } = await exportOf(
			request.claims,
			(request.params as { tool: string }).tool,
			request.query
		);
		const { m, t } = language;
		const sessionId = request.claims.sessionId;
		const createdAt = core.now();
		const pdf = await renderPdf(
			{
				toolTitle: title,
				caseLabel: sessionId ? t(m.pdf.caseLabel, { id: String(sessionId) }) : m.pdf.caseWithoutId,
				createdAt,
				period
			},
			core.timeZone,
			language,
			write
		);
		await host.audit(request.claims, {
			action: 'tool.exported',
			appId: APP_ID,
			summary: localized(({ m: texts, t: format }) =>
				format(texts.audit.exported, { tool: toolTexts(texts, tool.id).title })
			),
			subject: 'asker'
		});
		const fileName = `${tool.id}${sessionId ? `-${m.pdf.fileCase}-${sessionId}` : ''}-${createdAt.toISOString().slice(0, 10)}.pdf`;
		return reply
			.header('Content-Type', 'application/pdf')
			.header('Content-Disposition', `attachment; filename="${fileName}"`)
			.send(pdf);
	});

	app.get('/api/case/tools/:tool/export/:format', async (request, reply) => {
		const { tenantId, askerId, tool, settings } = await readable(request);
		const name = (request.params as { format: string }).format;
		const format = Object.hasOwn(tool.clientExports ?? {}, name) ? tool.clientExports?.[name] : undefined;
		if (!format?.counsellors) {
			throw new HttpError(404, 'unknown export');
		}
		const { lang, ...params } = formatQuery.parse(request.query ?? {});
		const language = i18n(langOf(lang));
		const [entries, linked, context] = await Promise.all([
			store.entries(tenantId, askerId, tool.id),
			linkedOf(tenantId, askerId, tool, settings),
			tool.counsellorNames ? host.context(request.claims, 'asker') : null
		]);
		const { m, t } = language;
		const sessionId = request.claims.sessionId;
		const createdAt = core.now();
		const pdf = await renderPdf(
			{
				toolTitle: format.title(language),
				caseLabel: sessionId ? t(m.pdf.caseLabel, { id: String(sessionId) }) : m.pdf.caseWithoutId,
				createdAt
			},
			core.timeZone,
			language,
			(writer) =>
				format.write(writer, {
					entries,
					options: optionsOf(settings, tool),
					linked,
					counsellors: counsellorNames(context, request.claims.agencyId),
					params,
					i18n: language
				})
		);
		await host.audit(request.claims, {
			action: 'tool.exported',
			appId: APP_ID,
			summary: localized(({ m: texts, t: format }) =>
				format(texts.audit.exported, { tool: toolTexts(texts, tool.id).title })
			),
			subject: 'asker'
		});
		const fileName = `${tool.id}-${name}${sessionId ? `-${m.pdf.fileCase}-${sessionId}` : ''}-${createdAt.toISOString().slice(0, 10)}.pdf`;
		return reply
			.header('Content-Type', 'application/pdf')
			.header('Content-Disposition', `attachment; filename="${fileName}"`)
			.send(pdf);
	});

	app.get('/api/counsellor/notification-prefs', async (request): Promise<NotificationPrefs> =>
		store.prefs(counsellor(request.claims).sub)
	);

	app.put('/api/counsellor/notification-prefs', async (request): Promise<NotificationPrefs> => {
		const { sub } = counsellor(request.claims);
		const prefs = prefsBody.parse(request.body);
		await store.setPrefs(sub, prefs, core.now());
		return prefs;
	});
};
