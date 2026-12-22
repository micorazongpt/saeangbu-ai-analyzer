// 내신 환산 계산 (화면과 분리된 순수 함수)

// 등급별 누적 비율(%)
export const CUM5 = [10, 34, 66, 90, 100];
export const CUM9 = [4, 11, 23, 40, 60, 77, 89, 96, 100];

const bounds = (cum) => cum.map((end, i) => [i === 0 ? 0 : cum[i - 1], end]);
const MID9 = bounds(CUM9).map(([a, b]) => (a + b) / 2);

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

// 과목군별 평균 구성
export const AVERAGE_SETS = [
    { key: 'all', label: '전체', groups: null },
    { key: 'kems', label: '국·영·수·과', groups: ['국어', '영어', '수학', '과학'] },
    { key: 'keso', label: '국·영·수·사', groups: ['국어', '영어', '수학', '사회'] },
    { key: 'ms', label: '수학·과학', groups: ['수학', '과학'] },
];

export function isValidRow(row) {
    return Number.isInteger(row.grade) && row.grade >= 1 && row.grade <= 5
        && Number.isFinite(row.credits) && row.credits > 0;
}

// 학점 가중 평균. 유효한 과목이 없으면 average는 null
export function weightedAverage(rows, groups = null) {
    const used = rows.filter((r) => isValidRow(r) && (!groups || groups.includes(r.group)));
    const credits = used.reduce((sum, r) => sum + r.credits, 0);
    if (credits === 0) return { average: null, credits: 0, count: 0 };
    const total = used.reduce((sum, r) => sum + r.grade * r.credits, 0);
    return { average: total / credits, credits, count: used.length };
}

// 5등급 평균 → 석차 백분율(상위 %). position은 등급 구간 안의 위치(0=맨 앞, 1=맨 뒤)
export function percentileFrom5(average, position = 0.5) {
    const points = bounds(CUM5).map(([a, b]) => a + (b - a) * position);
    const g = clamp(average, 1, 5);
    const i = Math.min(Math.floor(g) - 1, 3);
    return points[i] + (points[i + 1] - points[i]) * (g - 1 - i);
}

// 석차 백분율 → 9등급제 환산 등급(소수). 각 등급 구간의 중간값 사이를 직선으로 잇는다
export function grade9FromPercentile(percentile) {
    if (percentile <= MID9[0]) return 1;
    for (let i = 1; i < MID9.length; i++) {
        if (percentile <= MID9[i]) {
            return i + (percentile - MID9[i - 1]) / (MID9[i] - MID9[i - 1]);
        }
    }
    return 9;
}

// 가운데 추정치와 범위(등급 구간 안의 25%~75% 위치)
export function estimate9(average) {
    if (!Number.isFinite(average) || average < 1 || average > 5) return null;
    const at = (position) => grade9FromPercentile(percentileFrom5(average, position));
    return { percentile: percentileFrom5(average), mid: at(0.5), low: at(0.25), high: at(0.75) };
}

// 남은 학기 성적을 더한 최종 평균
export function projectAverage(average, credits, nextAverage, nextCredits) {
    if (![average, credits, nextAverage, nextCredits].every(Number.isFinite)) return null;
    if (credits <= 0 || nextCredits < 0) return null;
    if (nextAverage < 1 || nextAverage > 5) return null;
    return (average * credits + nextAverage * nextCredits) / (credits + nextCredits);
}

// 9등급제 합격선과 비교. 컷 숫자가 작을수록 더 좋은 성적이 필요하다
export function compareToCut(estimate, cut) {
    if (!estimate || !Number.isFinite(cut) || cut < 1 || cut > 9) return null;
    if (cut < estimate.low) return 'reach';
    if (cut > estimate.high) return 'safe';
    return 'match';
}
