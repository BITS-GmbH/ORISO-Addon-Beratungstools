import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { toolTexts } from '../../../shared/catalog.ts';
import { i18n, langOf } from '../../../shared/i18n/index.ts';
import { HttpError, type Core } from '../app.ts';
import { isAsker } from '../auth.ts';
import { isReadable } from '../core/access.ts';
import { createHtmlWriter, escapeHtml } from '../core/html.ts';
import { createTextWriter } from '../core/text.ts';
import { caseReader, type CaseTarget } from './case.ts';

const langQuery = z.object({ lang: z.string().max(20).optional() });
const sessionQuery = z.object({ sessionId: z.coerce.number().int().positive() });

export interface InternalCaseTools {
	tools: Array<{ id: string; title: string; lastChangedAt: string | null }>;
}

/**
 * The tools a client was given, also withdrawn ones: ids, titles and dates only, never entries,
 * and independent of the share (a follow-up survey asks which tools a client had).
 */
export interface InternalReleasedTools {
	tools: Array<{
		id: string;
		title: string;
		releasedAt: string;
		withdrawnAt: string | null;
		openedAt: string | null;
	}>;
}

/**
 * The tools of the client the token is for (a client's own token, e.g. for the criteria of an
 * evaluation): released ones with their dates and the number of the client's entries, also
 * without a release. Never the entries themselves.
 */
export interface InternalOwnTools {
	tools: Array<{
		id: string;
		releasedAt: string | null;
		withdrawnAt: string | null;
		entries: number;
		lastChangedAt: string | null;
	}>;
}

export interface InternalCaseText {
	id: string;
	title: string;
	/** Plain text with `#` before headings, as in earlier versions. */
	text: string;
	/** The same content formatted: escaped HTML of `p`, `br`, `strong`, `em`, `h4`, `ul`, `li` and tables. */
	html: string;
}

/**
 * Reads for trusted add-ons inside the cluster (`TRUSTED_READERS`), with the add-on token the
 * AddonService issued to them for a counsellor. In a case the client comes from the token. Outside
 * a case (a navigation token) the caller names a `sessionId`, and the reads follow exactly the rules
 * of "Meine Ratsuchenden": one of the counsellor's own sessions per host context, its client from
 * the recorded session mapping, never from the request. They neither mark entries as seen nor
 * notify nor audit; settings come from the snapshot (see `Core.settings`).
 */
export const registerInternalRoutes = (app: FastifyInstance, core: Core): void => {
	const { store, directory } = core;
	const reader = caseReader(core);

	const targetOf = async (
		request: FastifyRequest
	): Promise<{ target: CaseTarget; agencyId: number | undefined }> => {
		const { claims } = request;
		if (claims.askerId) {
			return { target: reader.inCase(claims), agencyId: claims.agencyId };
		}
		reader.counsellor(claims);
		const query = sessionQuery.safeParse(request.query);
		if (!query.success) {
			throw new HttpError(400, 'no client context');
		}
		const cases = await directory.casesOf(claims);
		if (!cases) {
			throw new HttpError(503, 'cases not available');
		}
		const ref = cases.find((candidate) => candidate.sessionId === query.data.sessionId);
		if (!ref?.askerId) {
			throw new HttpError(404, 'unknown case');
		}
		return {
			target: { tenantId: claims.tenantId, askerId: ref.askerId, counsellorId: claims.sub },
			agencyId: ref.agencyId
		};
	};

	app.get('/internal/case/tools', async (request): Promise<InternalCaseTools> => {
		const { target, agencyId } = await targetOf(request);
		const { tenantId, askerId } = target;
		const { m } = i18n(langOf(langQuery.parse(request.query).lang));
		const [settings, releases, shares, summaries] = await Promise.all([
			core.settingsFor(request.claims, agencyId),
			store.releasesOf(tenantId, askerId),
			store.sharesOf(tenantId, askerId),
			store.entrySummaries(tenantId, askerId)
		]);
		return {
			tools: core.tools
				.filter((tool) => isReadable(settings, tool, releases.get(tool.id), shares.get(tool.id)))
				.map((tool) => ({
					id: tool.id,
					title: toolTexts(m, tool.id).title,
					lastChangedAt: summaries.get(tool.id)?.lastChangedAt?.toISOString() ?? null
				}))
		};
	});

	app.get('/internal/case/released-tools', async (request): Promise<InternalReleasedTools> => {
		const { target } = await targetOf(request);
		const { m } = i18n(langOf(langQuery.parse(request.query).lang));
		const releases = await store.releasesOf(target.tenantId, target.askerId);
		return {
			tools: core.tools.flatMap((tool) => {
				const release = releases.get(tool.id);
				return release
					? [
							{
								id: tool.id,
								title: toolTexts(m, tool.id).title,
								releasedAt: release.releasedAt.toISOString(),
								withdrawnAt: release.withdrawnAt?.toISOString() ?? null,
								openedAt: release.openedAt?.toISOString() ?? null
							}
						]
					: [];
			})
		};
	});

	app.get('/internal/me/tools', async (request): Promise<InternalOwnTools> => {
		const { claims } = request;
		if (!isAsker(claims)) {
			throw new HttpError(403, 'not allowed');
		}
		const [releases, summaries] = await Promise.all([
			store.releasesOf(claims.tenantId, claims.sub),
			store.entrySummaries(claims.tenantId, claims.sub)
		]);
		return {
			tools: core.tools.flatMap((tool) => {
				const release = releases.get(tool.id);
				const summary = summaries.get(tool.id);
				return release || summary?.total
					? [
							{
								id: tool.id,
								releasedAt: release?.releasedAt.toISOString() ?? null,
								withdrawnAt: release?.withdrawnAt?.toISOString() ?? null,
								entries: summary?.total ?? 0,
								lastChangedAt: summary?.lastChangedAt?.toISOString() ?? null
							}
						]
					: [];
			})
		};
	});

	app.get('/internal/case/tools/:tool/text', async (request): Promise<InternalCaseText> => {
		const { target, agencyId } = await targetOf(request);
		const readable = await reader.readableFor(
			target,
			(request.params as { tool: string }).tool,
			await core.settingsFor(request.claims, agencyId)
		);
		const { tool, language, title, period, write, writeDocumentation } = await reader.exportFor(
			request.claims,
			readable,
			request.query,
			agencyId
		);
		const periodLine = `${language.m.pdf.period}: ${period}`;
		const plain = createTextWriter();
		write(plain.writer);
		const formatted = createHtmlWriter();
		writeDocumentation(formatted.writer);
		return {
			id: tool.id,
			title,
			text: `${periodLine}\n\n${plain.text()}`,
			html: `<p><em>${escapeHtml(periodLine)}</em></p>${formatted.html()}`
		};
	});
};
