// Styles for what the web kit does not cover (tiles, status pills, the share switch, the scale),
// scoped to `.bt`. Colours come from the host's Material 3 tokens (`--m3-*`, set per Träger).

export const CSS = `
.bt {
	--bt-primary: var(--m3-primary, #225e65);
	--bt-on-primary: var(--m3-on-primary, #fff);
	--bt-surface: var(--m3-surface-container-lowest, #fff);
	--bt-surface-low: var(--m3-surface-container-low, #f4f6f7);
	--bt-surface-high: var(--m3-surface-container-high, #e7eaec);
	--bt-text: var(--m3-on-surface, #1a1c1e);
	--bt-muted: var(--m3-on-surface-variant, #545f63);
	--bt-outline: var(--m3-outline, #8a9599);
	--bt-outline-soft: var(--m3-outline-variant, #d6dcde);
	--bt-error: var(--m3-error, #b3261e);
	--bt-primary-soft: color-mix(in srgb, var(--bt-primary) 12%, var(--bt-surface));
	--bt-contra: #c25e22;
	--bt-contra-soft: color-mix(in srgb, var(--bt-contra) 12%, var(--bt-surface));
	--bt-free: #7cb342;
	--bt-free-ink: #2e7d32;
	--bt-new: color-mix(in srgb, #f77d28 60%, var(--bt-text));
	--bt-new-soft: color-mix(in srgb, #f77d28 18%, var(--bt-surface));
	--bt-area-0: color-mix(in srgb, #2a78d6 85%, var(--bt-text));
	--bt-area-1: color-mix(in srgb, #eb6834 85%, var(--bt-text));
	--bt-area-2: color-mix(in srgb, #6250d6 80%, var(--bt-text));
	--bt-area-3: color-mix(in srgb, #c98500 85%, var(--bt-text));
	--bt-area-4: color-mix(in srgb, #d55181 85%, var(--bt-text));
	--bt-area-5: color-mix(in srgb, #e34948 85%, var(--bt-text));
	container-type: inline-size;
	color: var(--bt-text);
	font-size: 15px;
	line-height: 1.5;
	width: 100%;
	max-width: 1040px;
	box-sizing: border-box;
}
.bt *, .bt *::before, .bt *::after { box-sizing: border-box; }
.bt h2, .bt h3, .bt h4, .bt p, .bt ul { margin: 0; }
.bt-stack { display: flex; flex-direction: column; gap: 16px; }
.bt-stack--tight { gap: 8px; }
.bt-row { display: flex; gap: 8px 12px; flex-wrap: wrap; align-items: center; }
.bt .button__item { min-width: 120px; }
.bt-row--between { justify-content: space-between; }
.bt-headrow { display: flex; gap: 8px; align-items: flex-start; justify-content: space-between; }
.bt-headrow > :first-child { min-width: 0; }
.bt-muted { color: var(--bt-muted); }
.bt-small { font-size: 13px; }
.bt-overline { font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--bt-muted); }
.bt-title { font-size: 17px; font-weight: 700; line-height: 1.35; }
.bt-pre { white-space: pre-wrap; overflow-wrap: anywhere; }
.bt-clamp { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }

.bt-linkbtn { font: inherit; font-size: 14px; font-weight: 600; color: var(--bt-primary); background: none; border: 0; padding: 4px 0; cursor: pointer; display: inline-flex; gap: 4px; align-items: center; width: fit-content; max-width: 100%; text-align: left; }
.bt-linkbtn:hover { text-decoration: underline; }
.bt-tonalbtn { font: inherit; font-size: 14px; font-weight: 600; color: var(--bt-primary); background: var(--bt-surface); border: 1px solid var(--bt-outline-soft); border-radius: 999px; padding: 5px 14px 5px 10px; cursor: pointer; display: inline-flex; gap: 6px; align-items: center; }
.bt-tonalbtn:hover, .bt-tonalbtn[aria-expanded='true'] { background: var(--bt-primary-soft); border-color: var(--bt-primary); }
.bt-tonalbtn svg { width: 18px; height: 18px; fill: currentColor; flex: none; }
.bt-linkbtn svg, .bt-icon { width: 18px; height: 18px; fill: currentColor; flex: none; }
.bt :focus-visible:not(.MuiInputBase-input, .MuiInputBase-root *, .MuiPickersInputBase-root *) { outline: 3px solid color-mix(in srgb, var(--bt-primary) 45%, transparent); outline-offset: 2px; }
.bt .MuiFormControlLabel-root { align-self: flex-start; width: fit-content; max-width: 100%; }

.bt-grid { display: grid; gap: 12px; grid-template-columns: 1fr; }
@container (min-width: 560px) { .bt-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@container (min-width: 900px) { .bt-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.bt-toollist { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.bt-selectable { display: flex; align-items: center; gap: 10px; }
.bt-selectable > input { flex: none; width: 20px; height: 20px; margin: 0; accent-color: var(--bt-primary); cursor: pointer; }
.bt-selectable > .bt-toolrow { flex: 1; }
.bt-toollist--wide { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
@container (min-width: 760px) { .bt-toollist--wide { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.bt-toolrow { width: 100%; height: 100%; min-width: 0; box-sizing: border-box; display: flex; align-items: center; gap: 12px; padding: 10px 12px; text-align: left; font: inherit; color: inherit; background: var(--bt-surface, #fff); border: 1px solid var(--bt-outline, #d8dcdc); border-radius: 12px; cursor: pointer; }
.bt-toolrow:hover { border-color: var(--bt-primary); }
.bt-toolrow:focus-visible { outline: 2px solid var(--bt-primary); outline-offset: 2px; }
.bt-toolrow__text { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.bt-toolrow__text > .bt-small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bt-toolrow__title { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
@container (max-width: 480px) { .bt-toolrow__text > .bt-small { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; } }
.bt-toolrow__chevron { flex: none; font-size: 22px; line-height: 1; color: var(--bt-primary); }
.bt-tile { height: 100%; display: flex; flex-direction: column; gap: 10px; }
.bt-tile__head { display: flex; gap: 10px; align-items: flex-start; }
.bt-tile__icon { width: 36px; height: 36px; border-radius: 10px; display: grid; place-items: center; flex: none; background: var(--bt-primary-soft); color: var(--bt-primary); }
.bt-tile__icon svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.bt-tile__actions { margin-top: auto; display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }

.bt-pill { display: inline-flex; align-items: center; gap: 4px; border-radius: 6px; padding: 1px 8px; font-size: 12px; font-weight: 700; white-space: nowrap; }
.bt-pill--off { background: color-mix(in srgb, #c26a1a 16%, var(--bt-surface)); color: color-mix(in srgb, #c26a1a 70%, var(--bt-text)); }
.bt-pill--on { background: color-mix(in srgb, #2e7d32 16%, var(--bt-surface)); color: color-mix(in srgb, #2e7d32 70%, var(--bt-text)); }
.bt-pill--shared { background: var(--bt-primary-soft); color: var(--bt-primary); }
.bt-pill--neutral { background: var(--bt-surface-high); color: var(--bt-muted); }
.bt-pill--new { background: var(--bt-new-soft); color: var(--bt-new); }

.bt-danger { display: contents; }
.bt .bt-danger button { background: var(--bt-error); border-color: var(--bt-error); color: var(--m3-on-error, #fff); }
.bt .bt-danger button:hover { background: color-mix(in srgb, var(--bt-error) 88%, var(--m3-on-error, #000)); }
.bt-confirm { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding: 10px 12px; border-radius: 10px; background: var(--bt-surface-low); border: 1px solid var(--bt-outline-soft); font-size: 14px; }

.bt-switch { display: flex; gap: 16px; align-items: center; justify-content: space-between; cursor: pointer; }
.bt-switch input { position: absolute; opacity: 0; width: 1px; height: 1px; }
.bt-switch__track { position: relative; width: 52px; height: 32px; border-radius: 999px; flex: none; background: var(--bt-surface-high); border: 2px solid var(--bt-outline); transition: background .2s, border-color .2s; }
.bt-switch__track::after { content: ''; position: absolute; top: 50%; left: 6px; width: 16px; height: 16px; border-radius: 999px; background: var(--bt-outline); transform: translateY(-50%); transition: left .2s, width .2s, height .2s, background .2s; }
.bt-switch input:checked + .bt-switch__track { background: var(--bt-primary); border-color: var(--bt-primary); }
.bt-switch input:checked + .bt-switch__track::after { left: 24px; width: 24px; height: 24px; background: var(--bt-on-primary); }
.bt-switch input:focus-visible + .bt-switch__track { outline: 3px solid color-mix(in srgb, var(--bt-primary) 45%, transparent); outline-offset: 2px; }

.bt-saving { font-size: 13px; color: var(--bt-muted); display: inline-flex; gap: 4px; align-items: center; min-height: 20px; }
.bt-saving svg { width: 16px; height: 16px; fill: #2e7d32; }
.bt-saving--error { color: var(--bt-error); }

.bt-demo { border: 2px dashed #d9a400; border-radius: 12px; padding: 12px 16px; background: color-mix(in srgb, #d9a400 14%, var(--bt-surface)); color: var(--bt-text); }

.bt-entry { border: 1px solid var(--bt-outline-soft); border-radius: 10px; padding: 10px 12px; background: var(--bt-surface); }
.bt-disclosure { border: 1px solid var(--bt-outline-soft); border-radius: 10px; background: var(--bt-surface); }
.bt-disclosure__head { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; font: inherit; color: inherit; text-align: left; background: none; border: 0; border-radius: 10px; cursor: pointer; }
.bt-disclosure__head:hover { background: var(--bt-surface-low); }
.bt-disclosure__head > .bt-icon { width: 24px; height: 24px; color: var(--bt-primary); transition: transform .2s; }
.bt-disclosure__head[aria-expanded='true'] > .bt-icon { transform: rotate(180deg); }
.bt-disclosure__summary { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; min-width: 0; }
.bt-disclosure__body { padding: 0 12px 12px; }
.bt-entry--new { border-color: #f77d28; }
.bt-answer { display: flex; flex-direction: column; gap: 4px; padding: 12px 0; border-top: 1px solid var(--bt-outline-soft); }
.bt-answer:first-child { border-top: 0; padding-top: 0; }

.bt-steps { display: flex; gap: 6px; }
.bt-steps span { height: 6px; flex: 1; border-radius: 999px; background: var(--bt-surface-high); }
.bt-steps span.is-done { background: var(--bt-primary); }
.bt-summary { display: grid; gap: 0; }
.bt-summary > div { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; padding: 12px 0; border-top: 1px solid var(--bt-outline-soft); }

/* Motivationswaage */
.bt-scale { display: grid; gap: 8px; justify-items: center; text-align: center; }
.bt-scale svg { width: 100%; max-width: 520px; height: auto; display: block; overflow: visible; }
.bt-scale .bt-beam, .bt-scale .bt-pan, .bt-scale .bt-needle { transition: transform .9s cubic-bezier(.34, 1.36, .5, 1); }
.bt-scale--inactive svg { filter: grayscale(1); opacity: .55; }
.bt-value { font-size: 26px; font-weight: 700; font-variant-numeric: tabular-nums; }
.bt-value--pro { color: var(--bt-primary); }
.bt-value--contra { color: var(--bt-contra); }
.bt-sum { border-radius: 999px; padding: 2px 12px; font-size: 13px; font-weight: 600; }
.bt-sum--pro { background: var(--bt-primary-soft); color: var(--bt-primary); }
.bt-sum--contra { background: var(--bt-contra-soft); color: var(--bt-contra); }
.bt-columns { display: grid; gap: 12px; grid-template-columns: 1fr; }
@container (min-width: 620px) { .bt-columns { grid-template-columns: 1fr 1fr; } }
.bt-column { border-radius: 12px; padding: 12px 14px; background: var(--bt-surface-low); display: flex; flex-direction: column; gap: 8px; }
.bt-side { font-size: 11px; font-weight: 700; letter-spacing: .05em; border-radius: 6px; padding: 1px 6px; }
.bt-side--pro { background: var(--bt-primary-soft); color: var(--bt-primary); }
.bt-side--contra { background: var(--bt-contra-soft); color: var(--bt-contra); }
.bt-list { list-style: none; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.bt-item { display: flex; gap: 8px; align-items: flex-start; background: var(--bt-surface); border: 1px solid var(--bt-outline-soft); border-radius: 10px; padding: 8px 10px; }
.bt-item__text { flex: 1; min-width: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
.bt-iconbtn { position: relative; display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 999px; border: 0; background: transparent; color: var(--bt-muted); cursor: pointer; flex: none; }
.bt-iconbtn:hover { background: var(--bt-surface-high); color: var(--bt-text); }
.bt-iconbtn svg { width: 18px; height: 18px; fill: currentColor; }
.bt-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.bt-field__label { font-weight: 700; }
.bt-field__hint { color: var(--bt-text); }
.bt-tip { display: none; position: absolute; z-index: 30; top: calc(100% + 4px); right: 0; padding: 3px 8px; border-radius: 6px; background: var(--bt-text); color: var(--bt-surface); font-size: 12px; font-weight: 600; line-height: 1.4; white-space: nowrap; pointer-events: none; }
.bt-iconbtn:hover .bt-tip, .bt-iconbtn:focus-visible .bt-tip { display: block; }
.bt-iconbtn:disabled .bt-tip { display: none; }
.bt-stars { display: inline-flex; gap: 1px; align-items: center; color: #c48a00; white-space: nowrap; }
.bt-stars svg { width: 15px; height: 15px; fill: currentColor; }
.bt-stars .is-off { fill: var(--bt-outline-soft); }
.bt-stars--zero { color: var(--bt-muted); font-size: 12px; font-weight: 600; }
.bt-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.bt-chip { font: inherit; font-size: 13px; text-align: left; border: 1px solid var(--bt-outline-soft); background: var(--bt-surface); color: var(--bt-text); border-radius: 8px; padding: 5px 10px; cursor: pointer; }
.bt-chip:hover { border-color: var(--bt-primary); background: var(--bt-primary-soft); }
.bt-balance-area__title { font-size: 15px; font-weight: 700; }
.bt-balance-area .bt-item { align-items: center; flex-wrap: wrap; gap: 0 8px; padding: 4px 4px 4px 10px; }
.bt-balance-area .bt-item__text { flex: 1 1 12em; padding: 4px 0; }
.bt-balance-area .bt-item .bt-stars { margin-left: auto; }
.bt-item__actions { display: inline-flex; flex: none; }
.bt-item .bt-confirm { flex: 1; min-width: 0; }
.bt-argadd { display: flex; align-items: center; gap: 6px; width: 100%; min-height: 42px; padding: 4px 10px; border: 1px dashed var(--bt-outline-soft); border-radius: 10px; background: transparent; color: var(--bt-muted); font: inherit; font-size: 14px; font-weight: 600; text-align: left; cursor: pointer; }
.bt-argadd:hover { background: var(--bt-primary-soft); border-color: color-mix(in srgb, var(--bt-primary) 45%, var(--bt-outline-soft)); color: var(--bt-text); }
.bt-argadd .bt-icon { width: 18px; height: 18px; }
.bt-argedit { display: flex; flex-direction: column; gap: 4px; }
.bt-balance-area .bt-argedit__row { border-color: var(--bt-outline); min-height: 42px; }
.bt-balance-area .bt-argedit__row:focus-within { border-color: var(--bt-primary); box-shadow: 0 0 0 1px var(--bt-primary); }
.bt-balance-area .bt-argedit__row[data-invalid] { border-color: var(--bt-error); box-shadow: 0 0 0 1px var(--bt-error); }
.bt .bt-argedit__input { flex: 1 1 12em; min-width: 0; min-height: 32px; padding: 4px 0; border: 0; outline: none; background: transparent; color: var(--bt-text); font: inherit; }
.bt .bt-argedit__input:focus-visible { outline: none; }
.bt-argedit__input::placeholder { color: var(--bt-muted); opacity: 1; }
.bt-argedit__controls { display: flex; align-items: center; gap: 4px; flex: none; margin-left: auto; }
.bt-weight { position: relative; display: inline-flex; align-items: center; margin-right: 4px; }
.bt-weight label { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 32px; border-radius: 6px; cursor: pointer; color: color-mix(in srgb, var(--bt-outline) 70%, var(--bt-surface)); }
.bt-weight label svg { width: 19px; height: 19px; fill: currentColor; }
.bt-weight .bt-weight__none { width: 24px; }
.bt-weight .bt-weight__none svg { width: 16px; height: 16px; }
.bt-weight .bt-weight__star.is-on { color: #c48a00; }
.bt-weight .bt-weight__none.is-on { color: var(--bt-text); }
.bt-weight input:focus-visible + label { outline: 2px solid var(--bt-primary); outline-offset: -2px; }
.bt-iconbtn--primary { background: var(--bt-primary); color: var(--bt-on-primary); }
.bt-iconbtn--primary:hover { background: color-mix(in srgb, var(--bt-primary) 82%, var(--bt-text)); color: var(--bt-on-primary); }
.bt-argedit__cancel { font: inherit; font-size: 13px; font-weight: 600; color: var(--bt-muted); background: none; border: 0; border-radius: 6px; padding: 6px 8px; cursor: pointer; }
.bt-argedit__cancel:hover { background: var(--bt-surface-high); color: var(--bt-text); }
.bt-argedit__meta { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 2px 12px; min-height: 20px; }
.bt-argedit__meta .bt-alert { flex: 1 1 auto; }
.bt .bt-argedit__examples { margin-left: auto; padding: 0; font-size: 13px; color: var(--bt-muted); }
.bt .bt-argedit__examples:hover { color: var(--bt-text); }
.bt-balance-toggle { align-self: center; display: inline-flex; align-items: center; gap: 6px; min-height: 38px; padding: 6px 14px 6px 18px; border: 1px solid color-mix(in srgb, var(--bt-primary) 50%, var(--bt-outline-soft)); border-radius: 999px; background: var(--bt-primary-soft); color: var(--bt-primary); font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
.bt-balance-toggle:hover { background: color-mix(in srgb, var(--bt-primary) 20%, var(--bt-surface)); }
.bt-balance-toggle .bt-icon { transition: transform .2s; }
.bt-balance-toggle[aria-expanded='true'] .bt-icon { transform: rotate(180deg); }
.bt-sides { display: grid; gap: 12px; grid-template-columns: 1fr; }
@container (min-width: 560px) { .bt-sides { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } }
.bt-sidegroup { border-radius: 12px; border-top: 4px solid; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; align-content: start; }
.bt-sidegroup--contra { background: var(--bt-contra-soft); border-color: var(--bt-contra); }
.bt-sidegroup--pro { background: var(--bt-primary-soft); border-color: var(--bt-primary); }
.bt-sidegroup .bt-side { align-self: flex-start; color: #fff; font-size: 12px; padding: 2px 8px; }
.bt-sidegroup--contra .bt-side { background: #a94f1a; }
.bt-sidegroup--pro .bt-side { background: var(--bt-primary); }
.bt-item__body { display: flex; flex-direction: column; gap: 2px; }
.bt-title--large { font-size: 20px; }
.bt-details { display: grid; grid-template-columns: auto 1fr; gap: 2px 12px; margin: 4px 0 0; font-size: 13px; }
.bt-details dt { color: var(--bt-muted); }
.bt-details dd { margin: 0; }
/* Ampelmodell */
.bt-ol { margin: 0; padding-left: 22px; display: flex; flex-direction: column; gap: 4px; }
.bt-lamp { width: 16px; height: 16px; border-radius: 999px; flex: none; display: inline-block; box-shadow: inset 0 0 0 2px rgba(0, 0, 0, .18); }
.bt-lamp--red { background: #d32f2f; }
.bt-lamp--yellow { background: #f6c000; }
.bt-lamp--green { background: #2e7d32; }
.bt-legend { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 8px; font-size: 14px; }
.bt-legend li { display: flex; gap: 8px; align-items: flex-start; }
.bt-legend li .bt-lamp { margin-top: 3px; }
.bt-light { display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: 22px; background: #33393c; max-width: 560px; width: 100%; }
.bt-light__field { border-radius: 14px; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; border: 2px solid; }
.bt-light__field--red { background: color-mix(in srgb, #d32f2f 12%, var(--bt-surface)); border-color: #d32f2f; }
.bt-light__field--yellow { background: color-mix(in srgb, #e0ad00 14%, var(--bt-surface)); border-color: #e0ad00; }
.bt-light__field--green { background: color-mix(in srgb, #2e7d32 12%, var(--bt-surface)); border-color: #2e7d32; }
.bt-light__head { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: 15px; font-weight: 700; color: var(--bt-text); }
.bt-light__top { display: flex; justify-content: flex-end; margin: -4px -4px -6px 0; }
.bt-iconbtn--on-dark { color: #fff; }
.bt-iconbtn--on-dark:hover, .bt-iconbtn--on-dark[aria-expanded='true'] { background: rgba(255, 255, 255, .18); color: #fff; }
.bt-iconbtn--on-dark .bt-tip { background: #fff; color: #1a1c1e; }
.bt-light__info { border-radius: 14px; padding: 10px 12px; background: var(--bt-surface); color: var(--bt-text); display: flex; flex-direction: column; gap: 8px; }
.bt-light__add { display: flex; gap: 8px; align-items: center; width: calc(100% + 8px); margin: -4px; padding: 4px; border: 0; border-radius: 10px; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; }
.bt-light__add:hover { background: color-mix(in srgb, var(--bt-text) 8%, transparent); }
.bt-light__plus { display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 999px; background: var(--bt-surface); color: var(--bt-text); border: 1px solid var(--bt-outline); flex: none; }
.bt-light__plus svg { width: 18px; height: 18px; fill: currentColor; }
.bt-light__label { flex: 1; min-width: 0; }
.bt-light__count { margin-left: auto; font-size: 12px; font-weight: 600; color: var(--bt-muted); white-space: nowrap; }
.bt-light__field .bt-muted { color: var(--bt-muted); }
.bt-light__list { list-style: none; padding: 0 2px 0 0; margin: 0; display: flex; flex-direction: column; gap: 6px; max-height: 232px; overflow-y: auto; }
.bt-activity { display: flex; gap: 8px; align-items: flex-start; width: 100%; text-align: left; font: inherit; color: var(--bt-text); background: var(--bt-surface); border: 1px solid var(--bt-outline-soft); border-radius: 10px; padding: 8px 10px; }
.bt-activity--button { cursor: pointer; }
.bt-activity--button:hover { border-color: var(--bt-text); }
.bt-activity--new { border-color: #f77d28; }
/* Positives Wahrnehmen */
.bt-focus-target:focus { outline: none; }
.bt-points { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 6px; }
.bt-scheme { display: grid; gap: 16px; grid-template-columns: 1fr; align-items: start; }
@container (min-width: 620px) { .bt-scheme { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } }
.bt-remark { display: flex; gap: 8px; align-items: flex-start; width: 100%; text-align: left; font: inherit; color: var(--bt-text); background: var(--bt-surface); border: 1px solid var(--bt-outline-soft); border-radius: 10px; padding: 10px 12px; cursor: pointer; }
.bt-remark:hover { border-color: var(--bt-primary); }
.bt-remark[aria-pressed='true'] { border: 2px solid var(--bt-primary); background: var(--bt-primary-soft); padding: 9px 11px; }
.bt-remark__tone { font-size: 11px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; border-radius: 6px; padding: 1px 6px; flex: none; }
.bt-remark--negative .bt-remark__tone { background: var(--bt-contra-soft); color: color-mix(in srgb, var(--bt-contra) 70%, var(--bt-text)); }
.bt-remark--positive .bt-remark__tone { background: var(--bt-primary-soft); color: var(--bt-primary); }
.bt-reaction { border-radius: 12px; padding: 12px 14px; background: var(--bt-surface-low); min-height: 100%; }
.bt-reaction__list { margin: 0; display: flex; flex-direction: column; gap: 2px; }
.bt-reaction__list dt { font-size: 13px; color: var(--bt-muted); margin-top: 8px; }
.bt-reaction__list dt:first-child { margin-top: 0; }
.bt-reaction__list dd { margin: 0; font-weight: 700; }
.bt-hint { border-left: 3px solid var(--bt-primary); padding: 4px 0 4px 12px; display: flex; flex-direction: column; gap: 4px; align-items: flex-start; }

.bt-alert { color: var(--bt-error); }
.bt-lead { font-weight: 600; }
.bt-plain { margin: 0; padding-left: 18px; }
.bt-quote { display: flex; flex-direction: column; gap: 2px; border-left: 4px solid var(--bt-primary-soft); background: var(--bt-surface-low); border-radius: 0 10px 10px 0; padding: 8px 12px; }
.bt-steps-list { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 6px; }
.bt-details--stacked { grid-template-columns: 1fr; gap: 8px; }
.bt-details--stacked dt { font-weight: 600; }
.bt-tabs { display: flex; flex-wrap: wrap; gap: 6px; }
.bt-tab { font: inherit; font-size: 13px; font-weight: 600; border: 1px solid var(--bt-outline-soft); background: var(--bt-surface); color: var(--bt-muted); border-radius: 999px; padding: 3px 12px; cursor: pointer; }
.bt-tab { display: inline-flex; align-items: center; gap: 6px; }
.bt-tab__dot { width: 7px; height: 7px; border-radius: 999px; background: var(--bt-new, #c0392b); }
.bt-profile-entries { padding-top: 4px; border-top: 1px solid var(--bt-outline-soft); }
.bt-tab--large { font-size: 14px; padding: 6px 16px; }
.bt-tab[aria-selected='true'], .bt-tab[aria-pressed='true'] { background: var(--bt-primary); border-color: var(--bt-primary); color: var(--bt-on-primary); }

/* Meine Ratsuchenden */
.bt-filters { display: grid; gap: 8px 12px; grid-template-columns: minmax(0, 1fr); align-items: center; }
@container (min-width: 640px) { .bt-filters { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) auto; } }
.bt-clients { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.bt-client { border: 1px solid var(--bt-outline-soft); border-radius: 12px; background: var(--bt-surface); }
.bt-client__head { width: 100%; display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; font: inherit; color: inherit; text-align: left; background: none; border: 0; border-radius: 12px; cursor: pointer; }
.bt-client__head:hover { background: var(--bt-surface-low); }
.bt-client__head > .bt-icon { margin-top: 2px; color: var(--bt-primary); transition: transform .15s; }
.bt-client__head[aria-expanded='true'] > .bt-icon { transform: rotate(180deg); }
.bt-client__text { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.bt-client__tools { display: flex; flex-wrap: wrap; gap: 4px; }
.bt-client__tools .bt-pill { white-space: normal; }
.bt-pill .bt-icon { width: 14px; height: 14px; }
.bt-client__body { padding: 0 14px 14px; }

/* Notfallkoffer */
.bt-kit { display: grid; gap: 12px; grid-template-columns: 1fr; }
@container (min-width: 620px) { .bt-kit { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.bt-kit-tile { font: inherit; color: inherit; text-align: left; cursor: pointer; display: flex; flex-direction: column; gap: 8px; min-height: 96px; padding: 14px 16px; border-radius: 12px; border: 1px solid var(--bt-outline-soft); background: var(--bt-surface); transition: border-color .15s, box-shadow .15s; }
.bt-kit-tile:hover { border-color: var(--bt-primary); box-shadow: 0 1px 4px rgba(0, 0, 0, .08); }
.bt-kit-tile__title { display: flex; gap: 10px; align-items: flex-start; font-weight: 700; line-height: 1.35; }
.bt-kit-tile__number { flex: none; width: 26px; height: 26px; border-radius: 999px; display: grid; place-items: center; font-size: 13px; background: var(--bt-primary-soft); color: var(--bt-primary); }
.bt-kit-tile__lines { display: flex; flex-direction: column; gap: 2px; padding-left: 36px; font-size: 13px; }
.bt-kit-tile__line { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bt-kit-tile__line::before { content: '• '; color: var(--bt-muted); }
.bt-kit-tile__empty, .bt-kit-tile__more { padding-left: 36px; font-size: 13px; color: var(--bt-muted); }
.bt-kit-tile__more { padding-left: 0; }
.bt-kit-row { display: flex; gap: 8px; align-items: flex-start; padding: 10px 0; border-top: 1px solid var(--bt-outline-soft); }
.bt-kit-row:first-child { border-top: 0; padding-top: 0; }
.bt-kit-row__fields { flex: 1; min-width: 0; display: grid; gap: 8px; grid-template-columns: 1fr; }
@container (min-width: 620px) { .bt-kit-row__fields:has(> :nth-child(2)) { grid-template-columns: 1fr 200px; } }
.bt-kit-row .bt-iconbtn { margin-top: 26px; }
.bt-kit-row--plain { align-items: center; }
.bt-kit-row--plain .bt-kit-row__fields { align-items: end; }
.bt-kit-row--plain .bt-iconbtn { margin-top: 0; }
.bt-entryfield { width: 100%; box-sizing: border-box; min-height: 64px; padding: 10px 12px; border-radius: 4px; border: 1px solid var(--m3-outline, #8a939c); background: var(--bt-surface); color: inherit; font: inherit; resize: vertical; }
.bt-entryfield:hover { border-color: var(--bt-text); }
.bt-entryfield:focus { outline: 2px solid var(--bt-primary); outline-offset: -2px; border-color: var(--bt-primary); }
.bt-request svg { fill: var(--bt-outline); }
.bt-done { display: inline-flex; gap: 6px; align-items: center; color: #1e6b2b; font-weight: 600; }
.bt-done svg { width: 20px; height: 20px; fill: #2e7d32; flex: none; }

/* Risikosituationen */
.bt-risk { display: grid; gap: 8px 16px; grid-template-columns: 1fr; padding: 12px; border: 1px solid var(--bt-outline-soft); border-radius: 10px; background: var(--bt-surface); }
.bt-risk__cell { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.bt-risk__actions { display: flex; justify-content: flex-end; }
.bt-risk--kit .bt-risk__cell:empty { display: none; }
@container (min-width: 760px) {
	.bt-risk { grid-template-columns: minmax(0, 3fr) minmax(110px, 1fr) minmax(0, 3fr) minmax(150px, 1.4fr) auto; align-items: start; }
	.bt-risk--kit { grid-template-columns: minmax(0, 3fr) minmax(100px, 1fr) minmax(0, 3fr) minmax(150px, 1.4fr); }
	.bt-risk--kit .bt-risk__cell:empty { display: flex; }
}
.bt-level { display: inline-flex; gap: 6px; align-items: center; font-size: 13px; font-weight: 600; white-space: nowrap; }
.bt-level__gauge { width: 36px; height: 22px; flex: none; overflow: visible; }
.bt-level__segment { fill: none; stroke: var(--bt-outline-soft); stroke-width: 4; }
.bt-level__segment--1.is-on { stroke: #2e7d32; }
.bt-level__segment--2.is-on { stroke: #c48a00; }
.bt-level__segment--3.is-on { stroke: #c25e22; }
.bt-level__segment--4.is-on { stroke: var(--bt-error); }
.bt-level__needle { stroke: var(--bt-text); stroke-width: 2; stroke-linecap: round; }
.bt-level__hub { fill: var(--bt-text); }
/* Diaries and Aktiv sein */
.bt-timefield { position: relative; min-width: 0; }
.bt-timefield input { box-sizing: border-box; display: block; width: 100%; height: 56px; padding: 16px; border: 0; border-radius: 4px; background: var(--bt-surface); color: var(--bt-text); font: inherit; font-size: 16px; line-height: 24px; letter-spacing: .5px; }
.bt .bt-timefield input:focus-visible { outline: none; }
.bt-timefield label { position: absolute; top: -8px; left: 12px; max-width: calc(100% - 24px); padding: 0 4px; overflow: hidden; color: var(--bt-muted); font-size: 12px; line-height: 16px; letter-spacing: .4px; white-space: nowrap; text-overflow: ellipsis; pointer-events: none; }
.bt-timefield fieldset { position: absolute; inset: -5px 0 0; box-sizing: border-box; margin: 0; padding: 0 8px; min-width: 0; overflow: hidden; border: 1px solid var(--bt-outline); border-radius: 4px; pointer-events: none; text-align: left; }
.bt-timefield legend { display: block; float: unset; box-sizing: content-box; width: auto; max-width: 100%; height: 11px; margin: 0; padding: 0; line-height: 11px; overflow: hidden; visibility: hidden; font-size: 12px; letter-spacing: .4px; white-space: nowrap; }
.bt-timefield legend span { display: inline-block; padding: 0 5px; line-height: 11px; opacity: 0; visibility: visible; }
.bt-timefield:focus-within fieldset { border: 3px solid var(--bt-primary); padding: 0 6px; }
.bt-timefield:focus-within label { color: var(--bt-primary); }
.bt-fields { display: grid; gap: 12px; grid-template-columns: 1fr; align-items: end; }
@container (min-width: 560px) { .bt-fields { grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); } }
.bt-weeknav { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.bt-weeknav .bt-title { text-align: center; font-size: 15px; }
.bt-iconbtn:disabled { opacity: .35; cursor: default; background: transparent; }
.bt-navtabs { display: flex; gap: 4px; flex-wrap: wrap; border-bottom: 1px solid var(--bt-outline-soft); }
.bt-navtab { font: inherit; font-size: 14px; font-weight: 600; padding: 8px 12px; background: none; border: 0; border-bottom: 3px solid transparent; color: var(--bt-muted); cursor: pointer; }
.bt-navtab[aria-current='page'], .bt-navtab[aria-selected='true'] { color: var(--bt-primary); border-bottom-color: var(--bt-primary); }
.bt-relweek { display: flex; flex-direction: column; }
.bt-relweek__row { display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: 'day action' 'text text' 'mood mood'; gap: 0 12px; padding: 10px 0; border-top: 1px solid var(--bt-outline-soft); align-items: center; }
.bt-relweek__row--head { display: none; }
.bt-relweek__day { grid-area: day; font-weight: 700; }
.bt-relweek__day.is-today { color: var(--bt-primary); }
.bt-relweek__text { grid-area: text; min-width: 0; }
.bt-relweek__mood { grid-area: mood; min-width: 0; }
.bt-relweek__text:not(:empty), .bt-relweek__mood:not(:empty) { margin-top: 4px; }
.bt-relweek__action { grid-area: action; justify-self: end; }
@container (min-width: 600px) {
	.bt-relweek__row { grid-template-columns: 6.5em minmax(0, 1fr) 8.5em 8em; grid-template-areas: 'day text mood action'; gap: 12px; }
	.bt-relweek__row--head { display: grid; border-top: 0; font-weight: 700; color: var(--bt-muted); }
	.bt-relweek__row--head > span { font-size: 13px; }
	.bt-relweek__text:not(:empty), .bt-relweek__mood:not(:empty) { margin-top: 0; }
}
.bt-yesno { display: inline-flex; border: 1px solid var(--bt-outline); border-radius: 999px; overflow: hidden; flex: none; }
.bt-yesno button { font: inherit; font-size: 13px; font-weight: 600; padding: 4px 14px; border: 0; background: var(--bt-surface); color: var(--bt-text); cursor: pointer; }
.bt-yesno button + button { border-left: 1px solid var(--bt-outline); }
.bt-yesno button[aria-checked='true'] { background: var(--bt-primary); color: var(--bt-on-primary); }
.bt-yesno button:disabled { cursor: default; opacity: .45; }
.bt-choices { display: flex; flex-wrap: wrap; gap: 6px; }
.bt-choices button { font: inherit; font-size: 13px; font-weight: 600; padding: 4px 14px; border: 1px solid var(--bt-outline); border-radius: 999px; background: var(--bt-surface); color: var(--bt-text); cursor: pointer; }
.bt-choices button[aria-checked='true'] { background: var(--bt-primary); border-color: var(--bt-primary); color: var(--bt-on-primary); }
.bt-fieldset { border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.bt-fieldset legend { padding: 0; font-weight: 600; }
.bt-fieldset--error legend, .bt-fieldset--error .bt-yesno { color: var(--bt-error); border-color: var(--bt-error); }
.bt-levels { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; }
.bt-levels .bt-yesno button { min-width: 40px; padding: 6px 0; }
.bt-panel { border-radius: 12px; padding: 12px 14px; background: var(--bt-surface-low); }
.bt-item--wrap { flex-wrap: wrap; }
.bt-review { flex-basis: 100%; display: flex; flex-direction: column; gap: 6px; align-items: flex-start; border-top: 1px solid var(--bt-outline-soft); padding-top: 8px; margin-top: 2px; }
.bt-review .bt-pill { margin: 0 2px; }
.bt-plainlist { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.bt-plainlist li { display: flex; flex-direction: column; }
.bt-series-dates { flex-basis: 100%; }
.bt-series-list { gap: 2px; }
.bt-series-list li.bt-series-date { flex-direction: row; flex-wrap: wrap; align-items: center; gap: 4px 10px; padding: 2px 0; border-bottom: 1px solid var(--bt-outline-soft); }
.bt-series-list li.bt-series-date:last-child { border-bottom: 0; }
.bt-series-date__when { flex: 1; min-width: 150px; display: flex; flex-direction: column; }
.bt-series-date__actions { display: inline-flex; }
.bt-series-date--skipped .bt-series-date__when { text-decoration: line-through; color: var(--bt-muted); }
.bt-series-date--editing { background: var(--bt-primary-soft); }
.bt-series-every { max-width: 220px; }
.bt-figures { display: grid; gap: 12px; grid-template-columns: 1fr; }
@container (min-width: 620px) { .bt-figures { grid-template-columns: 1fr 1fr; } }
.bt-figure { margin: 0; display: flex; gap: 12px; align-items: flex-start; border: 1px solid var(--bt-outline-soft); border-radius: 12px; padding: 12px 14px; background: var(--bt-surface); }
.bt-figure img { width: 112px; height: auto; flex: none; }
.bt-illustration { box-sizing: border-box; padding: 6px; border-radius: 12px; background: #f6f8f8; }
.bt-withfigure { display: flex; gap: 16px; align-items: flex-start; }
.bt-withfigure > :first-child { flex: 1; min-width: 0; }
.bt-withfigure img { width: 120px; height: auto; flex: none; }
@container (max-width: 480px) { .bt-withfigure img { width: 80px; } .bt-figure { flex-direction: column; } .bt-figure img { width: 128px; } }
.bt-snippet { color: var(--bt-muted); font-size: 14px; overflow-wrap: anywhere; }
.bt-plan { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; text-align: left; font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
.bt-plan:hover strong { text-decoration: underline; }
.bt-planned__when { font-weight: 600; white-space: nowrap; min-width: 8.5em; }
.bt-daytiles { display: grid; gap: 8px; grid-template-columns: 1fr; }
@container (min-width: 560px) { .bt-daytiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@container (min-width: 900px) { .bt-daytiles { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.bt-daytile { display: flex; flex-direction: column; gap: 6px; text-align: left; font: inherit; color: inherit; border: 1px solid var(--bt-outline-soft); border-radius: 10px; padding: 10px 12px; background: var(--bt-surface); }
.bt-daytile--new { border-color: #f77d28; }
.bt-daytile--empty { background: var(--bt-surface-low); }
.bt-mood { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--bt-muted); }
.bt-mood svg { width: 24px; height: 24px; flex: none; }
.bt-visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.bt-moods { display: flex; flex-wrap: wrap; gap: 8px; border: 0; padding: 0; margin: 0; }
.bt-moods legend { font-weight: 600; margin-bottom: 6px; padding: 0; }
.bt-moods label { display: flex; flex-direction: column; align-items: center; gap: 4px; width: 84px; padding: 8px 4px; border: 1px solid var(--bt-outline-soft); border-radius: 10px; cursor: pointer; font-size: 12px; text-align: center; background: var(--bt-surface); }
.bt-moods label svg { width: 32px; height: 32px; }
.bt-moods input { position: absolute; opacity: 0; width: 1px; height: 1px; }
.bt-moods input:checked + label { border-color: var(--bt-primary); background: var(--bt-primary-soft); font-weight: 700; }
.bt-moods input:focus-visible + label { outline: 3px solid color-mix(in srgb, var(--bt-primary) 45%, transparent); outline-offset: 2px; }
/* Zeitraum */
.bt-range { position: relative; display: inline-block; max-width: 100%; }
.bt-range__field { font: inherit; color: var(--bt-text); background: var(--bt-surface); border: 1px solid var(--bt-outline); border-radius: 4px; min-height: 56px; min-width: 260px; max-width: 100%; padding: 6px 12px 6px 16px; display: flex; align-items: center; gap: 12px; text-align: left; cursor: pointer; }
.bt-range__field:hover { border-color: var(--bt-text); }
.bt-range__field[aria-expanded='true'] { border: 2px solid var(--bt-primary); padding: 5px 11px 5px 15px; }
.bt-range__text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.bt-range__label { font-size: 12px; line-height: 16px; color: var(--bt-muted); }
.bt-range__field[aria-expanded='true'] .bt-range__label { color: var(--bt-primary); }
.bt-range__value { font-size: 16px; line-height: 24px; }
.bt-range__field svg { width: 24px; height: 24px; fill: var(--bt-muted); flex: none; }
.bt-range__popover { position: absolute; z-index: 20; top: calc(100% + 4px); left: 0; width: 328px; max-width: calc(100vw - 32px); padding: 12px; border-radius: 16px; background: var(--bt-surface); border: 1px solid var(--bt-outline-soft); box-shadow: 0 4px 12px rgba(0, 0, 0, .16); display: flex; flex-direction: column; gap: 8px; }
.bt-range__quick { display: flex; flex-wrap: wrap; gap: 6px; padding-bottom: 8px; border-bottom: 1px solid var(--bt-outline-soft); }
.bt-range__month { display: flex; align-items: center; justify-content: space-between; }
.bt-range__monthlabel { font-weight: 700; }
.bt-range__grid { width: 100%; border-collapse: collapse; table-layout: fixed; }
.bt-range__grid th { font-size: 12px; font-weight: 600; color: var(--bt-muted); padding: 4px 0; }
.bt-range__day { padding: 2px 0; text-align: center; }
.bt-range__day.is-in-range { background: var(--bt-primary-soft); }
.bt-range__day.is-start { border-radius: 999px 0 0 999px; }
.bt-range__day.is-end { border-radius: 0 999px 999px 0; }
.bt-range__day.is-start.is-end { border-radius: 999px; }
.bt-range__day button { font: inherit; font-size: 14px; width: 36px; height: 36px; border-radius: 999px; border: 1px solid transparent; background: transparent; color: var(--bt-text); cursor: pointer; }
.bt-range__day button:hover { background: var(--bt-surface-high); }
.bt-range__day.is-today button { border-color: var(--bt-primary); color: var(--bt-primary); }
.bt-range__day.is-edge button { background: var(--bt-primary); color: var(--bt-on-primary); }
.bt-range__day button:disabled { color: var(--bt-outline); cursor: default; background: transparent; }
.bt-none { display: inline-flex; gap: 6px; align-items: center; font-size: 14px; font-weight: 600; color: var(--bt-text); }
.bt-none .bt-icon { color: var(--bt-free-ink); }
.bt-none--inline { font-size: 13px; font-weight: 400; }
.bt-none--inline::before { content: ''; width: 8px; height: 8px; border-radius: 999px; background: var(--bt-free); flex: none; }
.bt-daybtn { white-space: nowrap; font: inherit; font-weight: 700; color: inherit; background: none; border: 0; padding: 4px 6px; margin-left: -6px; border-radius: 8px; display: inline-flex; gap: 4px; align-items: center; cursor: pointer; width: fit-content; text-align: left; }
.bt-daybtn:hover:not(:disabled) { background: var(--bt-surface-high); }
.bt-daybtn:disabled { cursor: default; color: var(--bt-muted); }
.bt-daybtn .bt-icon { transition: transform .15s; }
.bt-daybtn[aria-expanded='true'] .bt-icon { transform: rotate(180deg); }
.bt-yesno.is-empty { border-style: dashed; }
/* Konsumtagebuch: Meine Woche */
.bt-weektable { width: 100%; border-collapse: separate; border-spacing: 0; table-layout: fixed; font-size: 14px; }
.bt-weektable th, .bt-weektable td { text-align: left; vertical-align: middle; padding: 6px 8px; border-top: 1px solid var(--bt-outline-soft); min-width: 0; }
.bt-weektable thead th { border-top: 0; font-size: 13px; font-weight: 700; color: var(--bt-muted); vertical-align: bottom; line-height: 1.3; }
.bt-weektable thead th:first-child { width: 9.5em; }
.bt-weektable__day th.is-today .bt-daybtn { color: var(--bt-primary); }
.bt-weektable tbody.is-open > tr > * { background: var(--bt-primary-soft); }
.bt-weektable tbody.is-open > tr:not(.bt-weektable__day) > * { border-top-color: transparent; }
.bt-weektable tbody.is-open > tr:first-child > :first-child { border-top-left-radius: 10px; }
.bt-weektable tbody.is-open > tr:first-child > :last-child { border-top-right-radius: 10px; }
.bt-weektable tbody.is-open > tr:last-child > :first-child { border-bottom-left-radius: 10px; }
.bt-weektable tbody.is-open > tr:last-child > :last-child { border-bottom-right-radius: 10px; }
.bt-weektable__slot th { font-size: 13px; font-weight: 600; color: var(--bt-muted); }
.bt-weektable__slot > *, .bt-weektable__add > * { padding-top: 2px; padding-bottom: 2px; vertical-align: top; }
.bt-weektable__slot th { padding-top: 5px; }
.bt-weektable tbody.is-open > tr.bt-weektable__summary > td { padding: 12px 8px; border-top: 1px solid var(--bt-outline-soft); }
.bt-weektable__panel > td { padding: 4px 8px 8px; }
.bt-cdentries { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.bt-cdentry { display: flex; align-items: center; gap: 2px; min-width: 0; }
.bt-cdentry__text { font: inherit; font-size: 14px; color: var(--bt-text); background: none; border: 0; padding: 3px 6px; margin-left: -6px; border-radius: 6px; text-align: left; min-width: 0; overflow-wrap: anywhere; }
button.bt-cdentry__text { cursor: pointer; }
button.bt-cdentry__text:hover { background: var(--bt-surface-high); }
.bt-cdentry__when { font-weight: 600; }
.bt-cdentry .bt-iconbtn { opacity: .7; }
.bt-cdentry:hover .bt-iconbtn, .bt-cdentry .bt-iconbtn:focus-visible { opacity: 1; }
.bt-iconbtn--small { width: 28px; height: 28px; }
.bt-iconbtn--small svg { width: 16px; height: 16px; }
.bt-addbtn { width: 28px; height: 28px; color: var(--bt-primary); border: 1px dashed var(--bt-outline); background: var(--bt-surface); }
.bt-addbtn:hover { color: var(--bt-primary); border-style: solid; }
.bt-addbtn[aria-expanded='true'] { background: var(--bt-primary); color: var(--bt-on-primary); border-style: solid; }
.bt-areaadd { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.bt-weektable__add .bt-areaadd.bt-muted { padding: 5px 0; }
.bt-daysummary { display: flex; flex-direction: column; gap: 6px; }
.bt-daysummary__write { font: inherit; font-size: 14px; font-weight: 600; width: 100%; box-sizing: border-box; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 9px 14px; color: var(--bt-primary); background: var(--bt-surface); border: 1px solid var(--bt-outline); border-radius: 999px; cursor: pointer; }
.bt-daysummary__write:hover { border-color: var(--bt-primary); background: var(--bt-surface-low); }
.bt-daysummary__written { display: flex; flex-direction: column; gap: 4px; padding: 8px 12px 10px; background: var(--bt-surface); border: 1px solid var(--bt-outline-soft); border-left: 4px solid var(--bt-primary); border-radius: 10px; }
.bt-daysummary__head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.bt-daysummary__text { margin: 0; font-size: 14px; white-space: pre-line; overflow-wrap: anywhere; }
.bt-daysummary__text--clamped { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.bt-daysummary__label { font-weight: 600; color: var(--bt-muted); }
.bt-phaseform, .bt-inlineform { border: 1px solid var(--bt-outline-soft); border-radius: 10px; padding: 10px 12px; background: var(--bt-surface); }
.bt-phaseform__head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.bt-phaseform__head .bt-title { font-size: 15px; margin: 0; }
.bt-weeklist { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.bt-weeklist__day { border-top: 1px solid var(--bt-outline-soft); padding: 8px 0; display: flex; flex-direction: column; gap: 6px; }
.bt-weeklist__day.is-open { background: var(--bt-primary-soft); border-radius: 10px; border-top-color: transparent; padding: 8px; }
.bt-weeklist__head.is-today .bt-daybtn { color: var(--bt-primary); }
.bt-weeklist__answers { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 6px; }
.bt-weeklist__answer { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 3px 3px 3px 12px; border: 1px solid var(--bt-outline-soft); border-radius: 999px; background: var(--bt-surface); font-size: 13px; min-width: 0; }
.bt-weeklist__answer > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bt-weeklist .bt-yesno button { padding: 7px 14px; }
.bt-weeklist__area { background: var(--bt-surface); border: 1px solid var(--bt-outline-soft); border-radius: 10px; padding: 8px 10px; display: flex; flex-direction: column; gap: 4px; }
.bt-weeklist__area .bt-phaseform { border: 0; padding: 4px 0 0; border-top: 1px solid var(--bt-outline-soft); border-radius: 0; }
.bt-weeklist__areahead { display: flex; align-items: center; justify-content: space-between; gap: 4px 8px; flex-wrap: wrap; min-height: 36px; }
.bt-weeklist .bt-addbtn { width: 36px; height: 36px; }
.bt-weeklist__summary { border-top: 1px solid var(--bt-outline-soft); margin-top: 4px; padding-top: 10px; }
.bt-title--small { font-size: 15px; }
.bt-history__controls { display: grid; gap: 12px; grid-template-columns: 1fr; align-items: end; }
@container (min-width: 600px) { .bt-history__controls { grid-template-columns: minmax(0, 1fr) auto; } .bt-history__controls > .bt-range { grid-column: 1 / -1; } }
.bt-segmented { display: inline-flex; flex-wrap: wrap; border: 1px solid var(--bt-outline); border-radius: 999px; overflow: hidden; width: fit-content; }
.bt-segmented button { font: inherit; font-size: 14px; font-weight: 600; padding: 7px 14px; border: 0; background: var(--bt-surface); color: var(--bt-text); cursor: pointer; }
.bt-segmented button + button { border-left: 1px solid var(--bt-outline); }
.bt-segmented button[aria-checked='true'] { background: var(--bt-primary); color: var(--bt-on-primary); }
.bt-charts { position: relative; display: flex; flex-direction: column; gap: 20px; border-radius: 8px; }
.bt-charts:focus-visible { outline-offset: 4px; }
.bt-chartcard { margin: 0; display: flex; flex-direction: column; gap: 4px; --bt-series-fill: var(--bt-series, var(--bt-primary)); }
.bt-chartcard + .bt-chartcard { border-top: 1px solid var(--bt-outline-soft); padding-top: 12px; }
.bt-chartcard__head { display: flex; flex-wrap: wrap; gap: 2px 10px; align-items: baseline; }
.bt-chartcard__title { display: inline-flex; flex-wrap: wrap; gap: 0 8px; align-items: baseline; flex: 1 1 auto; min-width: 0; }
.bt-chartcard__freq p { margin: 0; color: var(--bt-muted); }
.bt-chartcard__freq strong { color: var(--bt-text); }
.bt-chartcard__swatch { display: inline-block; flex: none; width: 12px; height: 12px; border-radius: 3px; background: var(--bt-series, var(--bt-primary)); margin-right: 6px; vertical-align: -1px; }
.bt-chart { display: block; touch-action: pan-y; }
.bt-chart__grid { stroke: var(--bt-outline-soft); stroke-width: 1; }
.bt-chart__axis { stroke: var(--bt-outline); stroke-width: 1; }
.bt-chart__tick { font-size: 11px; fill: var(--bt-muted); }
.bt-chart__cursor { fill: color-mix(in srgb, var(--bt-text) 12%, transparent); }
.bt-chart__bar { fill: var(--bt-series, var(--bt-primary)); }
.bt-chart__unknown { fill: var(--bt-surface); stroke: var(--bt-series, var(--bt-primary)); stroke-width: 2; }
.bt-charttip { position: absolute; z-index: 2; pointer-events: none; display: flex; flex-direction: column; gap: 2px; max-width: min(280px, 80%); padding: 8px 10px; font-size: 13px; line-height: 1.4; color: var(--bt-text); background: var(--bt-surface); border: 1px solid var(--bt-outline-soft); border-radius: 8px; box-shadow: 0 2px 8px rgba(0, 0, 0, .18); }
.bt-charttip__row { display: flex; align-items: center; }
.bt-history .bt-legend { list-style: none; padding: 0; display: flex; flex-direction: row; flex-wrap: wrap; gap: 6px 18px; font-size: 13px; color: var(--bt-text); }
.bt-history .bt-legend li { display: inline-flex; gap: 6px; align-items: center; }
.bt-legend__bar { width: 12px; height: 12px; border-radius: 3px 3px 0 0; background: var(--bt-series, var(--bt-muted)); }
.bt-legend__unknown { width: 10px; height: 10px; border-radius: 999px; border: 2px solid var(--bt-series, var(--bt-muted)); }
.bt-chart__day.is-consumed { fill: var(--bt-series, var(--bt-primary)); }
.bt-chart__day.is-none { fill: var(--bt-free); }
.bt-chart__day.is-empty { fill: none; stroke: var(--bt-outline); stroke-dasharray: 3 2; }
.bt-legend__day { width: 12px; height: 12px; border-radius: 3px; }
.bt-legend__day.is-consumed { background: var(--bt-series, var(--bt-muted)); }
.bt-legend__day.is-none { background: var(--bt-free); }
.bt-legend__day.is-empty { border: 1px dashed var(--bt-outline); }
.bt-overview { display: flex; flex-direction: column; gap: 8px; padding: 16px; border: 1px solid var(--bt-outline-soft); border-radius: 12px; }
.bt-overview__grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px 24px; margin: 0; }
.bt-overview__grid dt { font-size: 14px; color: var(--bt-muted); }
.bt-overview__grid dd { margin: 0; }
.bt-overview__value { font-size: 28px; font-weight: 600; line-height: 1.25; color: var(--bt-text); }
.bt-overview__value.is-better { color: var(--bt-free-ink); }
.bt-overview__text { font-size: 17px; font-weight: 600; line-height: 1.35; color: var(--bt-text); }
.bt-overview__note { font-size: 13px; color: var(--bt-muted); }
.bt-overview__table { width: 100%; border-collapse: collapse; font-size: 14px; }
.bt-overview__table th, .bt-overview__table td { text-align: left; vertical-align: top; padding: 6px 12px 6px 0; border-bottom: 1px solid var(--bt-outline-soft); }
.bt-overview__table thead th { font-size: 13px; font-weight: 600; color: var(--bt-muted); }
.bt-overview__table tbody th { font-weight: 700; white-space: nowrap; }
.bt-overview__table .bt-overview__note { display: block; }
.bt-overview__table .is-better { color: var(--bt-free-ink); }
@container (max-width: 599px) {
	.bt-overview__table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
	.bt-overview__table, .bt-overview__table tbody { display: block; }
	.bt-overview__table tr { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; padding: 10px 0; border-bottom: 1px solid var(--bt-outline-soft); }
	.bt-overview__table tbody th { grid-column: 1 / -1; }
	.bt-overview__table th, .bt-overview__table td { display: block; padding: 0; border: 0; }
	.bt-overview__table td::before { content: attr(data-label); display: block; font-size: 12px; color: var(--bt-muted); }
}
.bt-history__scroll { overflow-x: auto; }
.bt-history__table summary { cursor: pointer; font-size: 14px; font-weight: 600; color: var(--bt-primary); }
.bt-history__table table { margin-top: 8px; border-collapse: collapse; font-size: 14px; }
.bt-history__table th, .bt-history__table td { text-align: left; padding: 4px 16px 4px 0; border-bottom: 1px solid var(--bt-outline-soft); }
@media (prefers-reduced-motion: reduce) {
	.bt-scale .bt-beam, .bt-scale .bt-pan, .bt-scale .bt-needle, .bt-balance-toggle .bt-icon { transition: none; }
}
`;

const STYLE_ID = 'oriso-addon-beratungstools-styles';

export const installStyles = (doc: Document): void => {
	if (doc.getElementById(STYLE_ID)) {
		return;
	}
	const style = doc.createElement('style');
	style.id = STYLE_ID;
	style.textContent = CSS;
	doc.head.appendChild(style);
};
