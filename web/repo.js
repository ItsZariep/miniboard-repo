'use strict';
const REPO = 'ItsZariep/miniboard-repo';
const TREE = `https://api.github.com/repos/${REPO}/git/trees/HEAD?recursive=1`;
const raw = path => `https://raw.githubusercontent.com/${REPO}/HEAD/` + path.split('/').map(encodeURIComponent).join('/');

// case and accent insensitive
const norm = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

let files = [];
let tab = location.hash === '#layouts' ? 'layouts' : 'dicts';
const opened = new Set(); // folders the user expanded
const openFiles = new Set(); // entries showing details
const metaCache = new Map(); // mitigate GitHub rate limit

async function loadTree() {
	const KEY = 'miniboard-tree';
	let cached = null;
	try { cached = JSON.parse(store.get(KEY)); } catch {}
	if (cached && Date.now() - cached.time < 5 * 60e3) return cached.files;
	try {
		const r = await fetch(TREE);
		if (r.status === 403 || r.status === 429) throw new Error('GitHub rate limit reached, try again later');
		if (!r.ok) throw new Error('GitHub returned HTTP ' + r.status);
		const list = (await r.json()).tree
			.filter(e => e.type === 'blob' && /^(dicts\/.+\.mdf|layouts\/.+\.mlf)$/.test(e.path)).map(e => e.path);
		store.set(KEY, JSON.stringify({ time: Date.now(), files: list }));
		return list;
	} catch (e) {
		if (cached) return cached.files;
		throw e;
	}
}

// Reads only until the first entry line, then stops the download
async function fetchMeta(path) {
	const r = await fetch(raw(path));
	if (!r.ok) throw new Error('HTTP ' + r.status);
	const reader = r.body.getReader(), dec = new TextDecoder();
	const meta = {};
	let buf = '', count = 0;
	for (;;) {
		const { value, done } = await reader.read();
		buf += done ? dec.decode() + '\n' : dec.decode(value, { stream: true });
		const lines = buf.split('\n');
		buf = lines.pop();
		for (const l of lines) {
			const line = l.trim().replace(/^﻿/, '');
			const header = !line || isComment(line) || (path.startsWith('dicts/') && line.startsWith('#'));
			if (!header || ++count > 30) { reader.cancel(); return meta; }
			const m = isComment(line) && metaOf(line);
			if (m) meta[m[0]] = m[1];
		}
		if (done) return meta;
	}
}

const textCache = new Map();

// Draws a layout the way the app does: each row fills the width, split by key weight
function drawLayout(canvas, text) {
	const rows = text.replace(/^\uFEFF/, '').split(/\r?\n/)
		.filter(l => l.trim() && !isComment(l)).map(l => l.trim().split(/\s+/).map(parseKey));
	const width = canvas.clientWidth, rowH = 46, height = rows.length * rowH + 8;
	if (!width) return;
	const ratio = devicePixelRatio || 1;
	canvas.width = width * ratio;
	canvas.height = height * ratio;
	canvas.style.height = height + 'px';
	const css = getComputedStyle(document.documentElement);
	const color = name => css.getPropertyValue(name).trim();
	const c = canvas.getContext('2d');
	c.scale(ratio, ratio);
	c.fillStyle = color('--bg');
	c.fillRect(0, 0, width, height);
	rows.forEach((row, r) => {
		const total = row.reduce((n, k) => n + k.weight, 0);
		let x = 0;
		for (const k of row) {
			const w = width * k.weight / total, y = 4 + r * rowH;
			if (k.special !== 'pad') {
				const enter = k.special === 'enter';
				c.fillStyle = color(enter ? '--accent' : '--card');
				c.beginPath();
				if (c.roundRect) c.roundRect(x + 2, y + 2, w - 4, rowH - 4, 6);
				else c.rect(x + 2, y + 2, w - 4, rowH - 4);
				c.fill();
				c.fillStyle = enter ? '#fff' : color('--text');
				c.textAlign = 'center';
				c.textBaseline = 'middle';
				c.font = (k.special ? 13 : 17) + 'px system-ui, sans-serif';
				c.fillText(k.special ? (LABELS[k.special] ?? k.special) : k.text, x + w / 2, y + rowH / 2 + 2, w - 6);
				if (k.alts[0]) {
					c.fillStyle = color('--dim');
					c.textAlign = 'right';
					c.font = '10px system-ui, sans-serif';
					c.fillText(k.alts[0], x + w - 5, y + 11);
				}
			}
			x += w;
		}
	});
}

function preview(path) {
	const canvas = el('canvas', { class: 'preview', role: 'img', 'aria-label': 'Keyboard preview' });
	if (!textCache.has(path)) textCache.set(path, fetch(raw(path)).then(r => {
		if (!r.ok) throw new Error('HTTP ' + r.status);
		return r.text();
	}));
	textCache.get(path).then(text => {
		// redraws on resize, rotation and when a folder is reopened
		new ResizeObserver(() => drawLayout(canvas, text)).observe(canvas);
		matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => drawLayout(canvas, text));
	}).catch(e => { textCache.delete(path); canvas.replaceWith('Preview not available: ' + e.message); });
	return canvas;
}

function details(path) {
	const box = el('div', { class: 'meta' }, 'Loading…');
	if (!metaCache.has(path)) metaCache.set(path, fetchMeta(path));
	metaCache.get(path).then(m => {
		const editor = path.startsWith('dicts/') ? 'dict-editor.html' : 'layout-editor.html';
		const link = el('button', { onclick: async () => {
			try { await navigator.clipboard.writeText(raw(path)); link.textContent = 'Copied'; }
			catch { prompt('Copy this link', raw(path)); }
		} }, 'Copy link');
		const get = el('button', { class: 'primary', onclick: async () => {
			const r = await fetch(raw(path));
			if (r.ok) download(path.split('/').pop(), await r.text());
			else alert('Download failed: HTTP ' + r.status);
		} }, 'Download');
		box.replaceChildren(
			...META_KEYS.filter(k => m[k]).map(k => el('div', {}, el('b', {}, k + ': '), m[k])),
			...(META_KEYS.some(k => m[k]) ? [] : [el('div', { class: 'dim' }, 'No metadata')]),
			...(path.startsWith('layouts/') ? [preview(path)] : []),
			el('div', { class: 'row' }, get, link, el('a', { class: 'btn', href: `web/${editor}?load=${encodeURIComponent(raw(path))}` }, 'Open in editor'))
		);
	}).catch(e => { metaCache.delete(path); box.textContent = 'Could not load: ' + e.message; });
	return box;
}

function render() {
	document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
	const q = norm($('#search').value.trim());
	const folders = new Map();
	for (const path of files) {
		const parts = path.split('/');
		if (parts[0] !== tab) continue;
		const file = parts.pop(), folder = parts.slice(1).join('/') || '(root)';
		if (q && !norm(folder + '/' + file).includes(q)) continue;
		if (!folders.has(folder)) folders.set(folder, []);
		folders.get(folder).push({ path, file });
	}
	$('#status').textContent = folders.size ? '' : q ? 'No matches' : `No ${tab} in the repository yet`;
	$('#list').replaceChildren(...[...folders].sort((a, b) => a[0].localeCompare(b[0])).map(([folder, items]) => {
		const key = tab + '/' + folder;
		const d = el('details', { class: 'card', open: !!q || opened.has(key) },
			el('summary', { onclick: () => { if (!q) d.open ? opened.delete(key) : opened.add(key); } }, `${folder} (${items.length})`));
		for (const { path, file } of items) {
			const wrap = el('div');
			const btn = el('button', { class: 'file', onclick: () => {
				if (openFiles.delete(path)) wrap.lastChild.remove();
				else { openFiles.add(path); wrap.append(details(path)); }
			} }, file);
			wrap.append(btn);
			if (openFiles.has(path)) wrap.append(details(path));
			d.append(wrap);
		}
		return d;
	}));
}

document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; history.replaceState(null, '', '#' + tab); render(); });
$('#search').oninput = render;
loadTree().then(f => { files = f; render(); }).catch(e => { $('#status').textContent = 'Could not load the repository: ' + e.message; });
