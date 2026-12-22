import test from 'node:test';
import assert from 'node:assert/strict';
import {
    weightedAverage, percentileFrom5, grade9FromPercentile, estimate9, projectAverage, compareToCut,
} from '../src/js/grade-calc.mjs';

const near = (a, b, tol = 0.005) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);

test('학점 가중 평균과 과목군 필터', () => {
    const rows = [
        { group: '수학', credits: 4, grade: 3 },
        { group: '과학', credits: 2, grade: 1 },
        { group: '국어', credits: 4, grade: 2 },
        { group: '영어', credits: 4, grade: NaN },
        { group: '영어', credits: 0, grade: 1 },
    ];
    near(weightedAverage(rows).average, 22 / 10);
    near(weightedAverage(rows, ['수학', '과학']).average, 14 / 6);
    assert.equal(weightedAverage(rows, ['사회']).average, null);
});

test('등급 구간의 중간값', () => {
    [5, 22, 50, 78, 95].forEach((p, i) => near(percentileFrom5(i + 1), p));
    near(grade9FromPercentile(2), 1);
    near(grade9FromPercentile(50), 5);
    near(grade9FromPercentile(98), 9);
    near(grade9FromPercentile(100), 9);
});

test('5등급 2.2 → 상위 27.6%, 9등급 약 3.7 (3.3~4.1)', () => {
    const e = estimate9(2.2);
    near(e.percentile, 27.6);
    near(e.mid, 3.73);
    near(e.low, 3.29);
    near(e.high, 4.14);
});

test('환산은 단조 증가하고 범위 순서가 유지된다', () => {
    let prev = 0;
    for (let g = 100; g <= 500; g++) {
        const e = estimate9(g / 100);
        assert.ok(e.mid >= prev && e.low <= e.mid && e.mid <= e.high);
        prev = e.mid;
    }
    assert.equal(estimate9(0.9), null);
    assert.equal(estimate9(5.1), null);
    assert.equal(estimate9(NaN), null);
});

test('남은 학기 반영', () => {
    near(projectAverage(2.2, 80, 1.7, 20), 2.1);
    near(projectAverage(2.2, 80, 1.7, 0), 2.2);
    assert.equal(projectAverage(2.2, 0, 1.7, 20), null);
    assert.equal(projectAverage(2.2, 80, 6, 20), null);
});

test('합격선 비교', () => {
    const e = estimate9(2.2);
    assert.equal(compareToCut(e, 2.43), 'reach');
    assert.equal(compareToCut(e, 3.52), 'match');
    assert.equal(compareToCut(e, 4.5), 'safe');
    assert.equal(compareToCut(e, NaN), null);
});
