import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatMinimum, checkMinimum, filterEntries, shortMinimum, sortByDistance } from '../src/js/admission-search.mjs';

const { entries } = JSON.parse(readFileSync(new URL('../src/data/admissions.json', import.meta.url), 'utf8'));
const scores = { korean: 3, math: 5, english: 3, inquiry: 2 };

test('최저 판정', () => {
    assert.equal(checkMinimum(null, {}), 'none');
    assert.equal(checkMinimum('폐지 예정', scores), null);
    assert.equal(checkMinimum({ count: 2, sum: 5 }, scores), 'met');
    assert.equal(checkMinimum({ count: 2, sum: 6, math: true }, scores), 'unmet');
    assert.equal(checkMinimum({ count: 2, sum: 7, math: true }, scores), 'met');
    assert.equal(checkMinimum({ count: 3, sum: 8 }, scores), 'met');
    assert.equal(checkMinimum({ count: 2, sum: 5 }, { ...scores, math: NaN }), null);
    const four = { korean: 6, math: 6, english: 2, inquiry: 6 };
    assert.equal(checkMinimum({ count: 2, sum: 7 }, four), 'unmet');
    assert.equal(checkMinimum({ count: 2, sum: 7, english2as1: true }, four), 'met');
});

test('최저 문구', () => {
    assert.equal(formatMinimum(null), '없음');
    assert.equal(formatMinimum({ count: 2, sum: 8, math: true }), '국·수·영·탐 중 수학 포함 2개 합 8');
});

test('검색과 필터', () => {
    assert.ok(filterEntries(entries, { query: '코스메틱스' }).every((e) => e.university === '제주대'));
    assert.equal(filterEntries(entries, { query: '화장품 제주' }).length, 1);
    assert.ok(filterEntries(entries, { region: '지거국', type: '교과' }).length > 5);
    const erica = { query: 'ERICA', type: '종합' };
    assert.equal(filterEntries(entries, { ...erica, minimum: 'none', year: 2027 }).length, 1);
    assert.equal(filterEntries(entries, { ...erica, minimum: 'none', year: 2028 }).length, 0);
});

test('평소 쓰는 말로 검색', () => {
    const count = (query) => filterEntries(entries, { query }).length;
    assert.equal(count('에리카'), 2);
    assert.equal(count('한양대 에리카 학종'), 1);
    assert.equal(count('단국대학교'), count('단국대'));
    assert.ok(count('단국대') > 0);
});

test('가까운 순 정렬', () => {
    const sorted = sortByDistance(entries, 3.7);
    assert.ok(Math.abs(sorted[0].cut70 - 3.7) < 0.1);
    assert.equal(sorted.at(-1).cut70, null);
    assert.deepEqual(sortByDistance(entries, NaN), entries);
});

test('짧은 최저 문구', () => {
    assert.equal(shortMinimum(null), '최저 없음');
    assert.equal(shortMinimum({ count: 2, sum: 8, math: true }), '수학 포함 2개 합 8');
    const labels = entries.filter((e) => typeof e.min2028 === 'string').map((e) => `${e.university} ${shortMinimum(e.min2028)}`);
    assert.deepEqual([...new Set(labels)], ['인천대 전형 폐지', '부산대 전형별로 다름']);
});

test('자료 형식', () => {
    const ids = new Set();
    for (const e of entries) {
        const id = [e.university, e.department, e.type, e.admission].join('|');
        assert.ok(!ids.has(id), `중복: ${id}`);
        ids.add(id);
        assert.ok(['교과', '종합'].includes(e.type), id);
        for (const cut of [e.cut50, e.cut70]) assert.ok(cut === null || (cut >= 1 && cut <= 9), id);
        for (const min of [e.min2027, e.min2028]) {
            assert.ok(min === null || typeof min === 'string' || (min.count >= 1 && min.count <= 4 && min.sum >= min.count), id);
        }
    }
    for (const u of ['가천대', '경기대', '인하대', '인천대', '단국대(죽전)', '한양대(ERICA)']) {
        assert.ok(entries.some((e) => e.university === u), u);
    }
});
