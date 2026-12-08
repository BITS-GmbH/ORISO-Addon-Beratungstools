import type { PdfWriter } from './pdf.ts';

const ESCAPES: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;'
};

export const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);

const inline = (text: string) => escapeHtml(text.trim()).replace(/\r?\n/g, '<br>');

/**
 * A PdfWriter that renders a tool's export as HTML for the documentation of other add-ons. It only
 * uses `p`, `br`, `strong`, `em`, `h4`, `ul`, `li` and tables (`thead`, `tbody`, `tr`, `th`, `td`),
 * every text escaped. Headings are `h4`: the reader puts the tool's title above as `h3`.
 * Drawings have no text and are left out.
 */
export const createHtmlWriter = () => {
	const parts: string[] = [];
	let items: string[] = [];
	const flush = () => {
		if (items.length > 0) {
			parts.push(`<ul>${items.join('')}</ul>`);
			items = [];
		}
	};
	const block = (html: string) => {
		flush();
		parts.push(html);
	};
	const writer: PdfWriter = {
		heading: (text) => block(`<h4>${inline(text)}</h4>`),
		subheading: (text) => block(`<p><strong>${inline(text)}</strong></p>`),
		paragraph: (text, options) =>
			block(options?.muted ? `<p><em>${inline(text)}</em></p>` : `<p>${inline(text)}</p>`),
		field: (label, text) => block(`<p><strong>${inline(label)}</strong><br>${inline(text)}</p>`),
		item: (text, note) => items.push(`<li>${inline(note ? `${text} (${note})` : text)}</li>`),
		table: (columns, rows) =>
			block(
				`<table><thead><tr>${columns.map((column) => `<th>${inline(column.label)}</th>`).join('')}</tr></thead>` +
					`<tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${inline(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
			),
		spacer: flush,
		drawing: () => undefined
	};
	return {
		writer,
		html: () => {
			flush();
			return parts.join('');
		}
	};
};
