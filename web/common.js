'use strict';
const $ = s => document.querySelector(s);

// Text is never parsed as HTML
function el(tag, props = {}, ...kids) {
	const n = document.createElement(tag);
	for (const [k, v] of Object.entries(props)) {
		if (k === 'class') n.className = v;
		else if (k in n) n[k] = v;
		else n.setAttribute(k, v);
	}
	n.append(...kids.filter(k => k != null && k !== false && k !== ''));
	return n;
}

const isComment = line => line.trimStart().startsWith('//');

// "// key: value" -> [key, value], or null
function metaOf(line) {
	const body = line.trim().replace(/^\/\//, '').trim();
	const i = body.indexOf(':');
	return i > 0 ? [body.slice(0, i).trim().toLowerCase(), body.slice(i + 1).trim()] : null;
}

const META_KEYS = ['name', 'author', 'comment'];

// Splits comment lines into the editable fields
function splitComments(lines) {
	const meta = {}, extra = [];
	for (const l of lines) {
		const m = metaOf(l);
		if (m && META_KEYS.includes(m[0])) {
			meta[m[0]] = m[1];
		}
		else extra.push(l);
	}
	return { meta, extra };
}

const metaLines = meta => META_KEYS.filter(k => meta[k]).map(k => `// ${k}: ${meta[k]}`);

function download(name, text) {
	const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' })), download: name });
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const safeName = n => n.replace(/[^A-Za-z0-9_-]/g, '_') || 'untitled';

const store = {
	get(k) { try { return localStorage.getItem(k); } catch { return null; } },
	set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }
};

// Fetch file from repo
async function loadFromQuery() {
	const stripExt = n => n.replace(/\.(mdf|mlf|txt)$/i, '');

	const url = new URLSearchParams(location.search).get('load');
	if (!url || !new URL(url).href.startsWith('https://raw.githubusercontent.com/ItsZariep/miniboard-repo/')) return null;
	const r = await fetch(url);
	if (!r.ok) throw new Error('HTTP ' + r.status);
	history.replaceState(null, '', location.pathname);
	return { name: stripExt(decodeURIComponent(url.split('/').pop())), text: await r.text() };
}

const LABELS = { shift: '⇧', del: '⌫', enter: '⏎', sym: '?123', more: '=\\<', abc: 'ABC', emoji: '☺', space: '␣', pad: '' };

// this tokenizer should match MiniBoard KbLayout.parse
function parseKey(tok) {
	if (tok.startsWith('{') && tok.endsWith('}')) {
		const [special, w] = tok.slice(1, -1).split(':');
		const weight = parseFloat(w);
		return { special, weight: weight > 0 ? weight : 1, text: '', alts: [] };
	}
	if (tok.length >= 3 && tok[1] === '=') return { special: null, weight: 1, text: tok[0], alts: [...tok.slice(2)] };
	return { special: null, weight: 1, text: tok, alts: [] };
}
