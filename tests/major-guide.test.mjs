import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAX_PICKS, findFields, toggleField, picksText, majorOf } from '../src/js/major-guide.mjs';
import { filterEntries } from '../src/js/admission-search.mjs';

const read = (name) => JSON.parse(readFileSync(new URL(`../src/data/${name}.json`, import.meta.url), 'utf8'));
const { entries } = read('admissions');
const { fields, groups } = read('fields');
const majors = read('majors');

test('학과 찾기', () => {
    assert.ok(findFields(fields, '', '교육').every((f) => f.group === '교육'));
    assert.ok(findFields(fields, '심리', '교육').some((f) => f.name === '심리학과'));
    assert.equal(findFields(fields, '없는말', '교육').length, 0);
});

test('세 개까지만 고른다', () => {
    const full = fields.slice(0, MAX_PICKS).reduce(toggleField, []);
    assert.equal(full.length, MAX_PICKS);
    assert.equal(toggleField(full, fields[MAX_PICKS]), full);
    assert.deepEqual(toggleField(full, fields[0]), full.slice(1));
});

test('복사할 내용', () => {
    const text = picksText([fields[0]]);
    assert.ok(text.includes(fields[0].name) && text.includes(fields[0].career[0]));
});

test('학과 자료 형식', () => {
    assert.equal(new Set(fields.map((f) => f.id)).size, fields.length);
    for (const f of fields) {
        assert.ok(groups.includes(f.group) && f.line, f.name);
        for (const key of ['courses', 'career', 'general']) assert.ok(f[key].length > 0, `${f.name} ${key}`);
        if (f.search) assert.ok(filterEntries(entries, { query: f.search }).length > 0, f.name);
    }
});

test('모든 모집단위에 배우는 과목이 있다', () => {
    const names = new Set(entries.map((e) => `${e.university} ${e.department}`));
    assert.deepEqual(new Set(Object.keys(majors)), names);
    for (const e of entries) {
        const m = majorOf(majors, fields, e);
        assert.ok(m.line && m.courses.length >= 5, e.department);
        assert.ok(m.general || m.url.startsWith('https://'), e.department);
    }
});

test('배우는 과목으로 대학 검색', () => {
    const courses = (e) => majors[`${e.university} ${e.department}`].courses ?? [];
    const found = filterEntries(entries, { query: '화장품', courses }).map((e) => e.university);
    for (const u of ['충북대', '강원대(춘천)', '제주대']) assert.ok(found.includes(u), u);
});
