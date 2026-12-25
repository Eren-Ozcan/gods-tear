#!/usr/bin/env node
// Bundles www/ into single-file HTML builds:
//   dist/gods-tear.html  full standalone document (open directly, send to a phone, host anywhere)
//   dist/artifact.html   body-only fragment for hosts that wrap the page in their own skeleton
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const www = path.join(root, 'www');
const dist = path.join(root, 'dist');
const read = (p) => fs.readFileSync(path.join(www, p), 'utf8');

let html = read('index.html');
html = html.replace(/<!-- build:strip -->[\s\S]*?<!-- \/build:strip -->\r?\n?/, '');
html = html.replace(/<link rel="stylesheet" href="(css\/[^"]+)">/g, (_, p) => '<style>\n' + read(p) + '</style>');
html = html.replace(/<script src="(js\/[^"]+)"><\/script>/g, (_, p) => '<script>\n' + read(p).replace(/<\/script/gi, '<\\/script') + '</script>');
const favicon = 'data:image/svg+xml,' + encodeURIComponent(read('icons/icon.svg').trim());
html = html.replace('<title>', '<link rel="icon" href="' + favicon + '">\n<title>');

if (/<script src=|href="css\//.test(html)) throw new Error('unbundled asset reference left in output');

fs.mkdirSync(dist, { recursive: true });
fs.writeFileSync(path.join(dist, 'gods-tear.html'), html);

const head = html.match(/<head>([\s\S]*?)<\/head>/)[1];
const body = html.match(/<body>([\s\S]*?)<\/body>/)[1];
const title = head.match(/<title>[\s\S]*?<\/title>/)[0];
const fonts = head.split('\n').filter((l) => /fonts\.(googleapis|gstatic)\.com/.test(l)).join('\n');
const style = head.match(/<style>[\s\S]*?<\/style>/)[0];
const fragment = [title, fonts, style, body.trim()].join('\n') + '\n';
fs.writeFileSync(path.join(dist, 'artifact.html'), fragment);

const kb = (s) => (Buffer.byteLength(s) / 1024).toFixed(1) + ' KB';
console.log('dist/gods-tear.html ' + kb(html));
console.log('dist/artifact.html  ' + kb(fragment));
