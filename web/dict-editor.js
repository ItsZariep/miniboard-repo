'use strict';
const PAGE = 100, DRAFT = 'miniboard-dict';
let entries = [], extra = [], page = 0, editing = -1, timer;

function load(text, fileName) {
	const comments = [], list = [];
	let emoji = false, first = true;
	for (const raw of text.split('\n')) {
		const line = raw.trim().replace(/^﻿/, '');
		if (!line) continue;
		if (isComment(line)) { comments.push(line); continue; }
		if (line[0] === '#') {
			if (first && line.toLowerCase() === '#emoji') emoji = true; else comments.push(line);
		} else list.push(line);
		first = false;
	}
	const c = splitComments(comments);
	entries = list; extra = c.extra; page = 0; editing = -1;
	for (const k of META_KEYS) $('#m-' + k).value = c.meta[k] || '';
	$('#emoji').checked = emoji;
	$('#search').value = '';
	if (fileName != null) $('#file').value = fileName;
	changed();
}

function serialize() {
	const meta = Object.fromEntries(META_KEYS.map(k => [k, $('#m-' + k).value.trim()]));
	return [...metaLines(meta), ...($('#emoji').checked ? ['#emoji'] : []), ...extra, ...entries.filter(Boolean)].join('\n') + '\n';
}

let saved = true;
function autosave() {
	clearTimeout(timer);
	timer = setTimeout(() => {
		saved = store.set(DRAFT, JSON.stringify({ text: serialize(), file: $('#file').value }));
		count();
	}, 500);
}
function changed() { render(); autosave(); }

function count() {
	$('#count').textContent = `${entries.length} entries` + (saved ? '' : ' · too large to autosave, download to keep your work');
}

function invalid(v) {
	if (!v) return 'The entry is empty.';
	if (v.startsWith('#') || isComment(v)) return 'Entries cannot start with # or //.';
	if ($('#emoji').checked && !/\s/.test(v)) return 'Emoji entries need: keyword emoji';
	return '';
}

function row(i, canMove) {
	const div = el('div', { class: 'item' });
	div.dataset.i = i;
	if (i === editing) {
		const input = el('input', { type: 'text', class: 'grow', value: entries[i],
			placeholder: $('#emoji').checked ? 'keyword 😀' : 'word, or: word frequency' });
		const done = () => {
			const v = input.value.trim(), err = invalid(v);
			if (err) return alert(err);
			entries[i] = v; editing = -1; changed();
		};
		const cancel = () => { if (!entries[i]) entries.splice(i, 1); editing = -1; changed(); };
		input.onkeydown = e => { if (e.key === 'Enter') done(); if (e.key === 'Escape') cancel(); };
		div.append(input, el('button', { class: 'primary', onclick: done }, 'Save'), el('button', { onclick: cancel }, 'Cancel'));
		setTimeout(() => input.focus());
		return div;
	}
	const handle = el('span', { class: 'handle', title: canMove ? 'Drag to reorder' : 'Clear the search to reorder' }, '≡');
	if (canMove) handle.onpointerdown = e => drag(e, div); else handle.style.opacity = .3;
	div.append(el('span', { class: 'grow' }, entries[i]),
		el('button', { onclick: () => {
			let j = i;
			if (editing >= 0 && !entries[editing]) { entries.splice(editing, 1); if (editing < i) j--; }
			editing = j; render();
		} }, 'Edit'),
		el('button', { onclick: () => { entries.splice(i, 1); dropBlank(); changed(); } }, 'Remove'),
		handle);
	return div;
}

// Removes a new entry that was never saved
function dropBlank() {
	entries = entries.filter(Boolean); editing = -1;
}

function drag(e, div) {
	e.preventDefault();
	const list = $('#list');
	div.classList.add('drag');
	const move = ev => {
		// scroll when dragging near the top or bottom edge
		if (ev.clientY < 60) scrollBy(0, -20);
		else if (ev.clientY > innerHeight - 60) scrollBy(0, 20);
		const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.item');
		if (!over || over === div || over.parentNode !== list) return;
		const r = over.getBoundingClientRect();
		list.insertBefore(div, ev.clientY < r.top + r.height / 2 ? over : over.nextSibling);
	};
	const up = () => {
		removeEventListener('pointermove', move);
		removeEventListener('pointerup', up);
		removeEventListener('pointercancel', up);
		const order = [...list.children].map(n => entries[n.dataset.i]);
		entries.splice(page * PAGE, order.length, ...order);
		changed();
	};
	addEventListener('pointermove', move);
	addEventListener('pointerup', up);
	addEventListener('pointercancel', up);
}

function render() {
	const q = $('#search').value.trim().toLowerCase();
	const hits = [];
	entries.forEach((e, i) => { if (!q || i === editing || e.toLowerCase().includes(q)) hits.push(i); });
	const pages = Math.max(1, Math.ceil(hits.length / PAGE));
	page = Math.min(page, pages - 1);
	$('#list').replaceChildren(...hits.slice(page * PAGE, (page + 1) * PAGE).map(i => row(i, !q && editing < 0)));
	$('#pageno').textContent = `Page ${page + 1} of ${pages}` + (q ? ` · ${hits.length} matches` : '');
	$('#prev').disabled = page === 0;
	$('#next').disabled = page >= pages - 1;
	count();
}

// Hunspell //

function parseAff(text) {
	const aff = { type: 'char', aliases: [], pfx: new Map(), sfx: new Map() };
	let aliasHeader = false;
	for (const line of text.split(/\r?\n/)) {
		const p = line.trim().split(/\s+/);
		if (p[0] === 'FLAG') aff.type = p[1];
		else if (p[0] === 'AF') { if (aliasHeader) aff.aliases.push(p[1]); aliasHeader = true; }
		else if (['NEEDAFFIX', 'FORBIDDENWORD', 'ONLYINCOMPOUND', 'NOSUGGEST'].includes(p[0])) aff[p[0]] = p[1];
		else if (p[0] === 'PFX' || p[0] === 'SFX') {
			const map = p[0] === 'PFX' ? aff.pfx : aff.sfx;
			if (!map.has(p[1])) { map.set(p[1], { cross: p[2] === 'Y', rules: [] }); continue; } // header line
			const strip = p[2] === '0' ? '' : p[2];
			let add = (p[3] || '').split('/')[0];
			if (add === '0') add = '';
			const cond = (p[4] || '.').replace(/[$()*+?{}|\\]/g, '\\$&');
			map.get(p[1]).rules.push({ strip, add, re: new RegExp(p[0] === 'PFX' ? '^' + cond : cond + '$') });
		}
	}
	return aff;
}

function splitFlags(s, aff) {
	if (!s) return [];
	if (aff.aliases.length && /^\d+$/.test(s)) s = aff.aliases[s - 1] || '';
	if (aff.type === 'num') return s.split(',');
	if (aff.type === 'long') return s.match(/../g) || [];
	return [...s];
}

function hunspell(dic, aff, expand, max) {
	const out = new Set();
	let truncated = false;
	const emit = w => {
		if (!w || /\s/.test(w) || w.startsWith('#') || w.startsWith('//') || out.has(w)) return;
		if (out.size >= max) truncated = true; else out.add(w);
	};
	const lines = dic.replace(/^﻿/, '').split(/\r?\n/);
	if (/^\s*\d+\s*$/.test(lines[0])) lines.shift();
	for (const line of lines) {
		if (truncated) break;
		if (!line.trim() || /^[\t#]/.test(line)) continue;
		const entry = line.split(/\t| +(?=[a-z]{2}:)/)[0].trim(); // drop morphology fields
		const m = entry.match(/^((?:\\\/|[^/])+)(?:\/(\S*))?/);
		if (!m) continue;
		const word = m[1].replace(/\\\//g, '/');
		const flags = splitFlags(m[2], aff);
		const has = f => f !== undefined && flags.includes(f);
		if (has(aff.FORBIDDENWORD) || has(aff.ONLYINCOMPOUND) || has(aff.NOSUGGEST)) continue;
		if (!has(aff.NEEDAFFIX)) emit(word);
		if (!expand) continue;
		const apply = (map, base, isPrefix, onlyCross, cb) => {
			for (const f of flags) {
				const a = map.get(f);
				if (!a || (onlyCross && !a.cross)) continue;
				for (const r of a.rules) {
					if (!r.re.test(base)) continue;
					if (isPrefix ? !base.startsWith(r.strip) : !base.endsWith(r.strip)) continue;
					cb(isPrefix ? r.add + base.slice(r.strip.length) : base.slice(0, base.length - r.strip.length) + r.add, a.cross);
				}
			}
		};
		apply(aff.sfx, word, false, false, (w, cross) => {
			emit(w);
			if (cross) apply(aff.pfx, w, true, true, x => emit(x));
		});
		apply(aff.pfx, word, true, false, x => emit(x));
	}
	return { words: [...out], truncated };
}

$('#import').onclick = async () => {
	const files = [...$('#hun').files];
	const dicFile = files.find(f => /\.dic$/i.test(f.name)), affFile = files.find(f => /\.aff$/i.test(f.name));
	const msg = $('#hunmsg');

	if (!dicFile) {
		msg.textContent = 'Select a .dic file.';
		return;
	}
	const expand = $('#expand').checked;
	if (expand && !affFile) {
		msg.textContent = 'Expanding needs the .aff file too.';
		return;
	}

	if (entries.length && !confirm('Replace the current entries?')) return;
	msg.textContent = 'Importing…';

	try {
		const affBytes = affFile ? await affFile.arrayBuffer() : null;
		let enc = 'utf-8';
		if (affBytes) {
			const set = new TextDecoder('latin1').decode(affBytes).match(/^SET\s+(\S+)/m);

			if (set) {
				enc = set[1].replace(/^ISO8859-/i, 'iso-8859-').replace(/^microsoft-cp/i, 'windows-');
			}
		}
		const decoder = new TextDecoder(enc);
		const aff = parseAff(affBytes ? decoder.decode(affBytes) : '');
		const res = hunspell(decoder.decode(await dicFile.arrayBuffer()), aff, expand, +$('#max').value || 200000);
		$('#emoji').checked = false;
		load(res.words.join('\n'), dicFile.name.replace(/\.dic$/i, ''));
		msg.textContent = `Imported ${res.words.length} words` + (res.truncated ? ' (stopped at the maximum)' : '');
	} catch (e) { msg.textContent = 'Import failed: ' + e.message; }
};

$('#add').onclick = () => { dropBlank(); $('#search').value = ''; entries.unshift(''); editing = 0; page = 0; render(); };
$('#new').onclick = () => { if (!entries.length || confirm('Discard the current dictionary?')) load('', 'my_dictionary'); };
$('#open').onchange = async e => {
	const f = e.target.files[0];
	if (f) load(await f.text(), f.name.replace(/\.txt$/, ''));
	e.target.value = '';
};
$('#save').onclick = () => download(safeName($('#file').value) + '.txt', serialize());
$('#search').oninput = () => { dropBlank(); page = 0; render(); };
$('#prev').onclick = () => { dropBlank(); page--; render(); };
$('#next').onclick = () => { dropBlank(); page++; render(); };
$('#emoji').onchange = changed;

for (const id of ['#m-name', '#m-author', '#m-comment', '#file']) {
	$(id).oninput = autosave;
}

(async () => {
	let draft = null;
	try { draft = JSON.parse(store.get(DRAFT)); } catch {}
	if (draft) load(draft.text, draft.file);
	else load('', 'my_dictionary');

	try {
		const q = await loadFromQuery();
		if (q && (!entries.length || confirm('Replace your current draft with ' + q.name + '?'))) load(q.text, q.name);
	} catch (e) { alert('Could not load file: ' + e.message); }
})();
