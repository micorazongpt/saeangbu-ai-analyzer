// 전형 검색과 수능 최저 판정 (화면과 분리된 순수 함수)
// 최저 값: null = 없음, 문자열 = 안내 문구, 객체 = { count, sum, math, english2as1, note }

export function formatMinimum(min) {
    if (min === null) return '없음';
    if (typeof min === 'string') return min;
    const rule = `국·수·영·탐 중 ${min.math ? '수학 포함 ' : ''}${min.count}개 합 ${min.sum}`;
    return min.note ? `${rule} (${min.note})` : rule;
}

// scores: { korean, math, english, inquiry } 예상 등급.
// 'none' 최저 없음 / 'met' 충족 / 'unmet' 미충족 / null 판단 불가
export function checkMinimum(min, scores) {
    if (min === null) return 'none';
    if (typeof min === 'string') return null;
    const s = { ...scores };
    const values = [s.korean, s.math, s.english, s.inquiry];
    if (!values.every((v) => Number.isInteger(v) && v >= 1 && v <= 9)) return null;
    if (min.english2as1 && s.english === 2) s.english = 1;
    const others = [s.korean, s.english, s.inquiry];
    const pool = min.math ? others : [...others, s.math];
    const need = min.math ? min.count - 1 : min.count;
    const best = pool.sort((a, b) => a - b).slice(0, need).reduce((a, b) => a + b, min.math ? s.math : 0);
    return best <= min.sum ? 'met' : 'unmet';
}

const squash = (text) => text.toLowerCase().replace(/[\s·]/g, '');

export function filterEntries(entries, { query = '', region = '', type = '', minimum = '', year = 2027 } = {}) {
    const words = query.split(/\s+/).map(squash).filter(Boolean);
    return entries.filter((e) => {
        const text = squash([e.university, e.region, e.department, e.type, e.admission, e.note ?? ''].join(' '));
        const min = e[`min${year}`];
        return words.every((w) => text.includes(w))
            && (!region || e.region === region)
            && (!type || e.type === type)
            && (!minimum || (minimum === 'none' ? min === null : min !== null));
    });
}

// 합격선(70%컷)이 여유로운 순. 컷이 없으면 맨 뒤
export function sortByCut(entries) {
    return [...entries].sort((a, b) => (b.cut70 ?? -1) - (a.cut70 ?? -1));
}
