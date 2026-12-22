// 학과에서 배우는 것 (화면과 분리된 순수 함수)

export const MAX_PICKS = 3;

const squash = (text) => text.toLowerCase().replace(/[\s·]/g, '');

// 검색어가 있으면 전체에서, 없으면 고른 분야에서 찾는다
export function findFields(fields, query, group) {
    const words = query.split(/\s+/).map(squash).filter(Boolean);
    if (words.length === 0) return fields.filter((f) => f.group === group);
    return fields.filter((f) => {
        const text = squash([f.name, f.line, ...f.courses].join(' '));
        return words.every((w) => text.includes(w));
    });
}

// 이미 고른 학과면 빼고, 자리가 없으면 받은 배열을 그대로 돌려준다
export function toggleField(picks, field) {
    if (picks.includes(field)) return picks.filter((f) => f !== field);
    return picks.length >= MAX_PICKS ? picks : [...picks, field];
}

export function picksText(picks) {
    return ['관심 학과', ...picks.map((f) => [
        f.name, f.line,
        `대학 과목: ${f.courses.join(', ')}`,
        `진로 선택: ${f.career.join(', ')}`,
        `일반 선택: ${f.general.join(', ')}`,
    ].join('\n')), '자료: 커리어넷 학과정보'].join('\n\n');
}

// 대학 과목표를 확인하지 못한 학과는 커리어넷의 일반 과목으로 대신하고 general에 학과 이름을 남긴다
export function majorOf(majors, fields, { university, department }) {
    const major = majors[`${university} ${department}`];
    if (major.courses) return major;
    const field = fields.find((f) => f.id === major.field);
    return { line: field.line, courses: field.courses, url: field.id, general: field.name };
}
