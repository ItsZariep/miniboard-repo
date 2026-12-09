'use strict';
const TEMPLATE = `// name: My QWERTY
q w e=èéêëẽēėę r=ŕř t=ťţþ y=ýÿŷ u=ûùúüũūůű i=íìîïĩīį o=òóôöõøœōő p
{pad:0.5} a=áàâäãåæāą s=ßśšşș d=ďđð f g h j k l=łľĺ {pad:0.5}
{shift:1.5} z=źżž x c=çćč v b n=ñńňņ m {del:1.5}
{sym:1.5} ,=;:- {emoji} {space:4} .=!?¿¡…:;'" {enter:1.5}
`;
const SPECIALS = ['shift', 'del', 'enter', 'sym', 'more', 'abc', 'emoji', 'space', 'pad'];
const DRAFT = 'miniboard-layout';

let rows = [], extra = [];

const token = k => k.special ? `{${k.special}${k.weight === 1 ? '' : ':' + k.weight}}`
	: k.alts.length ? `${k.text}=${k.alts.join('')}` : k.text;

function load(text, fileName) {
	const lines = text.replace(/^﻿/, '').split(/\r?\n/);
	const c = splitComments(lines.filter(isComment));
	extra = c.extra;
	rows = lines.filter(l => l.trim() && !isComment(l)).map(l => l.trim().split(/\s+/).map(parseKey));
	for (const k of META_KEYS) $('#m-' + k).value = c.meta[k] || '';
	if (fileName != null) $('#file').value = fileName;
	render();
}

function serialize() {
	const meta = Object.fromEntries(META_KEYS.map(k => [k, $('#m-' + k).value.trim()]));
	return [...metaLines(meta), ...extra, ...rows.filter(r => r.length).map(r => r.map(token).join(' '))].join('\n') + '\n';
}

function sync() {
	const text = serialize();
	$('#src').value = text;
	store.set(DRAFT, JSON.stringify({ text, file: $('#file').value }));
}

const swap = (a, i, j) => { if (j >= 0 && j < a.length) [a[i], a[j]] = [a[j], a[i]]; };
const tool = (label, title, onclick) => el('button', { title, onclick }, label);

function render() {
	const up = $('#shift').checked;
	$('#kb').style.setProperty('--units', Math.max(1, ...rows.map(r => r.reduce((n, k) => n + k.weight, 0))));
	$('#kb').replaceChildren(...rows.map((row, r) => {
		const keys = row.map((k, i) => {
			const label = k.special ? (LABELS[k.special] ?? k.special) : up ? k.text.toUpperCase() : k.text;
			const b = el('button', { class: 'key' + (k.special === 'pad' ? ' pad' : ''), title: token(k), onclick: () => edit(r, i) },
				label, k.alts[0] && el('sup', {}, up ? k.alts[0].toUpperCase() : k.alts[0]));
			b.style.flexGrow = k.weight;
			return b;
		});
		return el('div', { class: 'kbrow' },
			el('div', { class: 'keys' }, ...keys),
			el('div', { class: 'tools' },
				tool('+', 'Add key', () => { row.push(parseKey('a')); render(); edit(r, row.length - 1); }),
				tool('↑', 'Move row up', () => { swap(rows, r, r - 1); render(); }),
				tool('↓', 'Move row down', () => { swap(rows, r, r + 1); render(); }),
				tool('✕', 'Remove row', () => { if (!row.length || confirm('Remove this row?')) { rows.splice(r, 1); render(); } })));
	}));
	$('#warn').textContent = rows.some(r => r[0] && !r[0].special && r[0].text.startsWith('//'))
		? 'A row starting with // is read as a comment by the app.' : '';
	sync();
}

function edit(r, i) {
	const dlg = $('#dlg'), row = rows[r], key = row[i];
	const redraw = () => { render(); edit(r, i); };

	const type = el('select', { onchange: () => {
		key.special = type.value || null;
		if (key.special) { key.text = ''; key.alts = []; }
		else { key.text = 'a'; key.weight = 1; }
		redraw();
	} }, el('option', { value: '' }, 'Character'), ...SPECIALS.map(s => el('option', { value: s }, s)));
	if (key.special && !SPECIALS.includes(key.special)) type.append(el('option', { value: key.special }, key.special));
	type.value = key.special || '';

	const body = [el('label', { class: 'row' }, 'Type', type)];

	if (key.special) {
		body.push(el('label', { class: 'row' }, 'Width', el('input', { type: 'number', min: 0.25, step: 0.25, value: key.weight,
			onchange: e => { const v = parseFloat(e.target.value); if (v > 0) key.weight = v; redraw(); } })));
	} else {
		body.push(el('label', { class: 'row' }, 'Text', el('input', { type: 'text', class: 'grow', value: key.text,
			onchange: e => {
				const v = e.target.value.replace(/\s/g, '');
				if (!v) alert('The key needs some text.');
				else if (key.alts.length && v.length !== 1) alert('A key with alternatives must be a single basic character.');
				else key.text = v;
				redraw();
			} })));
		body.push(el('div', { class: 'dim' }, 'Character keys always have width 1: the app format only stores widths for special keys.'));

		const canAlt = key.text.length === 1;
		body.push(el('h4', {}, 'Alternatives (long press)'));
		key.alts.forEach((a, j) => body.push(el('div', { class: 'item' }, el('span', { class: 'grow' }, a),
			tool('↑', 'Move up', () => { swap(key.alts, j, j - 1); redraw(); }),
			tool('↓', 'Move down', () => { swap(key.alts, j, j + 1); redraw(); }),
			tool('✕', 'Remove', () => { key.alts.splice(j, 1); redraw(); }))));
		const input = el('input', { type: 'text', class: 'grow', disabled: !canAlt,
			placeholder: canAlt ? 'Characters to add' : 'Only for single-character keys' });
		const add = () => {
			const chars = [...input.value.replace(/\s/g, '')];
			if (!chars.length) return;
			key.alts.push(...chars);
			redraw();
			dlg.querySelector('[data-alt]').focus();
		};
		input.dataset.alt = '';
		input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); add(); } };
		body.push(el('div', { class: 'row' }, input, el('button', { onclick: add, disabled: !canAlt }, 'Add')));
	}

	const move = d => { const j = i + d; if (j < 0 || j >= row.length) return;
		swap(row, i, j);
		render();
		edit(r, j);
	};

	body.push(el('div', { class: 'row' },
		tool('← Move', 'Move left', () => move(-1)),
		tool('Move →', 'Move right', () => move(1)),
		tool('Insert after', 'Add a key to the right', () => { row.splice(i + 1, 0, parseKey('a')); render(); edit(r, i + 1); }),
		tool('Remove key', 'Remove', () => { row.splice(i, 1); dlg.close(); render(); }),
		el('button', { class: 'primary', onclick: () => dlg.close() }, 'Done')));

	dlg.replaceChildren(...body);
	if (!dlg.open) dlg.showModal();
}

$('#new').onclick = () => { if (confirm('Replace the current layout with the template?')) load(TEMPLATE, 'my_qwerty'); };
$('#open').onchange = async e => {
	const f = e.target.files[0];
	if (f) load(await f.text(), f.name.replace(/\.txt$/, ''));
	e.target.value = '';
};
$('#save').onclick = () => download(safeName($('#file').value) + '.txt', serialize());
$('#addrow').onclick = () => { rows.push([parseKey('a')]); render(); };
$('#shift').onchange = render;
$('#apply').onclick = () => load($('#src').value);
for (const id of ['#m-name', '#m-author', '#m-comment', '#file']) $(id).oninput = sync;

(async () => {
	let draft = null;
	try { draft = JSON.parse(store.get(DRAFT)); } catch {}
	if (draft) load(draft.text, draft.file);
	else load(TEMPLATE, 'my_qwerty');
	try {
		const q = await loadFromQuery();
		if (q && (!draft || confirm('Replace your current draft with ' + q.name + '?'))) load(q.text, q.name);
	} catch (e) { alert('Could not load file: ' + e.message); }
})();
