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

// 평소 쓰는 말로도 찾도록 같은 뜻을 하나로 맞춘다
const squash = (text) => text.toLowerCase().replace(/[\s·]/g, '')
    .replace(/대학교/g, '대').replace(/에리카/g, 'erica').replace(/학종|학생부종합/g, '종합')
    .replace(/지방국립대|지방거점국립대/g, '지거국');

// courses(entry): 학과에서 배우는 과목. 과목 이름으로도 찾게 한다
export function filterEntries(entries, { query = '', region = '', type = '', minimum = '', year = 2027, courses = () => [] } = {}) {
    const words = query.split(/\s+/).map(squash).filter(Boolean);
    return entries.filter((e) => {
        const text = squash([e.university, e.region, e.department, e.type, e.admission, e.note ?? '', ...courses(e)].join(' '));
        const min = e[`min${year}`];
        return words.every((w) => text.includes(w))
            && (!region || e.region === region)
            && (!type || e.type === type)
            && (!minimum || (minimum === 'none' ? min === null : min !== null));
    });
}

// 목록에 쓰는 짧은 문구
export function shortMinimum(min) {
    if (min === null) return '최저 없음';
    if (typeof min === 'string') return min.includes('폐지') ? '전형 폐지' : '전형별로 다름';
    return `${min.math ? '수학 포함 ' : ''}${min.count}개 합 ${min.sum}`;
}

// 학생 추정 등급에 가까운 순. 추정값이 없으면 자료 순서, 컷이 없으면 맨 뒤
export function sortByDistance(entries, grade) {
    if (!Number.isFinite(grade)) return [...entries];
    const gap = (e) => (e.cut70 === null ? 99 : Math.abs(e.cut70 - grade));
    return [...entries].sort((a, b) => gap(a) - gap(b));
}
