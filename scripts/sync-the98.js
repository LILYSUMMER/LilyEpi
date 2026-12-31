#!/usr/bin/env node
// The 98 매거진을 epispace.kr/the98/ 에서 열기 위해, 원본 저장소의 index.html 을 the98/ 로 복사합니다.
// 원본(LILYSUMMER/the98)은 건드리지 않습니다. 사용: node scripts/sync-the98.js <원본 폴더>
const fs = require('fs');
const path = require('path');

const source = path.join(process.argv[2] || '', 'index.html');
const target = path.join(__dirname, '..', 'the98', 'index.html');
const CANONICAL = '<link rel="canonical" href="https://epispace.kr/the98/">';

let html = fs.readFileSync(source, 'utf8');
if (!/<title>[^<]*The 98/i.test(html)) throw new Error('source does not look like The 98');
// 두 주소가 검색에서 겹치지 않게, 이 사본은 epispace.kr/the98/ 를 대표 주소로 밝힙니다.
if (/<link rel="canonical"[^>]*>/i.test(html)) html = html.replace(/<link rel="canonical"[^>]*>/i, CANONICAL);
else html = html.replace(/<\/title>/i, '</title>\n' + CANONICAL);
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, html);
console.log('wrote the98/index.html (' + html.length + ' chars)');
