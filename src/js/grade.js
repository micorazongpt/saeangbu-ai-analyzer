import {
    AVERAGE_SETS, weightedAverage, estimate9, projectAverage, compareToCut,
} from './grade-calc.mjs';
import { formatMinimum, checkMinimum, filterEntries, sortByCut } from './admission-search.mjs';
import admissions from '../data/admissions.json';

const GROUPS = ['국어', '수학', '영어', '사회', '과학', '한국사', '기타'];
const VERDICT = { reach: '상향', match: '비슷한 선', safe: '여유' };
const MAX_CARDS = 6;

const $ = (id) => document.getElementById(id);
const num = (input) => (input.value.trim() === '' ? NaN : Number(input.value));

function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
}

// ---------- 과목별 입력 ----------
const subjectRows = [];

function addSubject(group = '국어') {
    const groupSel = el('select', { ariaLabel: '과목군' }, ...GROUPS.map((g) => el('option', { value: g, textContent: g })));
    groupSel.value = group;
    const name = el('input', { type: 'text', ariaLabel: '과목명' });
    const credits = el('input', { type: 'number', min: 1, step: 1, value: 4, ariaLabel: '학점' });
    const grade = el('select', { ariaLabel: '등급' },
        el('option', { value: '', textContent: '-' }),
        ...[1, 2, 3, 4, 5].map((g) => el('option', { value: g, textContent: g })));
    const remove = el('button', { type: 'button', className: 'remove-btn', textContent: '×', ariaLabel: '과목 삭제' });
    const tr = el('tr', {}, ...[groupSel, name, credits, grade, remove].map((n) => el('td', {}, n)));
    const row = { groupSel, credits, grade };
    remove.addEventListener('click', () => {
        subjectRows.splice(subjectRows.indexOf(row), 1);
        tr.remove();
        render();
        renderSearch();
    });
    subjectRows.push(row);
    $('subjectRows').append(tr);
}

const readRows = () => subjectRows.map((r) => ({
    group: r.groupSel.value, credits: num(r.credits), grade: num(r.grade),
}));

function currentRecord() {
    if (document.querySelector('input[name="mode"]:checked').value === 'rows') {
        const rows = readRows();
        const { average, credits } = weightedAverage(rows);
        return { average, credits, rows };
    }
    const average = num($('quickAverage'));
    const valid = average >= 1 && average <= 5;
    return { average: valid ? average : null, credits: num($('quickCredits')), rows: null };
}

// ---------- 추정 결과 ----------
function renderEstimate({ average, rows }) {
    const box = $('estimateResult');
    if (average === null) {
        box.replaceChildren(el('p', { className: 'empty', textContent: rows ? '과목의 학점과 등급을 입력하세요.' : '1~5 사이의 평균 등급을 입력하세요.' }));
        return;
    }
    const sets = rows
        ? AVERAGE_SETS.map((s) => ({ label: s.label, average: weightedAverage(rows, s.groups).average }))
        : [{ label: '전체', average }];
    const body = sets.filter((s) => s.average !== null).map((s) => {
        const e = estimate9(s.average);
        return el('tr', {},
            el('th', { scope: 'row', textContent: s.label }),
            el('td', { textContent: s.average.toFixed(2) }),
            el('td', { textContent: `약 ${Math.round(e.percentile)}%` }),
            el('td', {}, el('strong', { textContent: `약 ${e.mid.toFixed(1)}` })),
            el('td', { textContent: `${e.low.toFixed(1)} ~ ${e.high.toFixed(1)}` }));
    });
    box.replaceChildren(el('div', { className: 'table-wrap' }, el('table', { className: 'result-table' },
        el('thead', {}, el('tr', {}, ...['구분', '5등급 평균', '상위', '9등급 추정', '범위'].map((t) => el('th', { scope: 'col', textContent: t })))),
        el('tbody', {}, ...body))));
}

// ---------- 시나리오 ----------
function createScenario(title, gyogwa, jonghap) {
    const count = (value) => el('input', { type: 'number', min: 0, max: MAX_CARDS, step: 1, value });
    const s = {
        gyogwa: count(gyogwa),
        jonghap: count(jonghap),
        nextAverage: el('input', { type: 'number', min: 1, max: 5, step: 0.01, placeholder: '예: 1.8' }),
        nextCredits: el('input', { type: 'number', min: 0, step: 1, value: 25 }),
        summary: el('div', { className: 'scenario-summary' }),
        warning: el('p', { className: 'warning' }),
        list: el('div', { className: 'card-list' }),
        cards: { 교과: [], 학종: [] },
    };
    const field = (text, input) => el('label', {}, text, input);
    s.root = el('article', { className: 'scenario' },
        el('h3', { textContent: title }),
        el('div', { className: 'field-row' }, field('교과 (장)', s.gyogwa), field('학종 (장)', s.jonghap)),
        el('div', { className: 'field-row' }, field('남은 학기 예상 평균', s.nextAverage), field('남은 학기 학점', s.nextCredits)),
        s.summary, s.warning, s.list);
    return s;
}

function createCard(type) {
    const name = el('input', { type: 'text', placeholder: '대학 / 학과', ariaLabel: `${type} 대학과 학과` });
    const cut = el('input', { type: 'number', min: 1, max: 9, step: 0.01, placeholder: '9등급 컷', ariaLabel: `${type} 합격선(9등급)` });
    const verdict = el('span', { className: 'verdict' });
    return { name, cut, verdict, root: el('div', { className: 'apply-card' }, el('span', { className: 'type-tag', textContent: type }), name, cut, verdict) };
}

// 장수를 줄였다 늘려도 입력한 내용이 남도록 카드는 지우지 않고 숨긴다
function syncCards(s) {
    for (const [type, input] of [['교과', s.gyogwa], ['학종', s.jonghap]]) {
        const raw = num(input);
        const want = Number.isFinite(raw) ? Math.min(MAX_CARDS, Math.max(0, Math.floor(raw))) : 0;
        const cards = s.cards[type];
        while (cards.length < want) cards.push(createCard(type));
        cards.forEach((c, i) => { c.root.hidden = i >= want; });
        s[type] = want;
    }
    const all = [...s.cards.교과, ...s.cards.학종].map((c) => c.root);
    if (all.some((n, i) => s.list.children[i] !== n)) s.list.replaceChildren(...all);
}

function renderScenario(s, { average, credits }) {
    syncCards(s);
    const total = s.교과 + s.학종;
    s.warning.textContent = total > MAX_CARDS ? `수시는 최대 6장입니다. 지금 ${total}장입니다.` : '';

    let finalAverage = average;
    let note = '남은 학기 예상 평균을 넣지 않아 현재 평균을 그대로 썼습니다.';
    if (average !== null && s.nextAverage.value.trim() !== '') {
        finalAverage = projectAverage(average, credits, num(s.nextAverage), num(s.nextCredits));
        if (finalAverage === null) note = '이수 학점, 예상 평균(1~5), 남은 학점을 확인하세요.';
        else {
            const diff = finalAverage - average;
            note = `현재 ${average.toFixed(2)} → 최종 ${finalAverage.toFixed(2)} (${diff <= 0 ? '' : '+'}${diff.toFixed(2)})`;
        }
    }
    const estimate = finalAverage === null ? null : estimate9(finalAverage);
    s.summary.replaceChildren(...(average === null
        ? [el('p', { className: 'empty', textContent: '내신을 먼저 입력하세요.' })]
        : [
            el('p', { className: 'scenario-main', textContent: estimate
                ? `9등급 추정 약 ${estimate.mid.toFixed(1)} (${estimate.low.toFixed(1)} ~ ${estimate.high.toFixed(1)})` : '계산할 수 없습니다' }),
            el('p', { className: 'hint', textContent: note }),
        ]));
    for (const c of [...s.cards.교과, ...s.cards.학종]) {
        const v = compareToCut(estimate, num(c.cut));
        c.verdict.textContent = v ? VERDICT[v] : '';
        c.verdict.dataset.verdict = v ?? '';
    }
}

// 검색 결과를 시나리오의 빈 칸에 담는다. 빈 칸이 없으면 장수를 늘린다
function addToScenario(s, entry) {
    const type = entry.type === '종합' ? '학종' : '교과';
    const visible = s.cards[type].filter((c) => !c.root.hidden);
    let card = visible.find((c) => c.name.value.trim() === '' && c.cut.value.trim() === '');
    if (!card) {
        if (s[type] >= MAX_CARDS) return false;
        s[type === '교과' ? 'gyogwa' : 'jonghap'].value = s[type] + 1;
        syncCards(s);
        card = s.cards[type][s[type] - 1];
    }
    card.name.value = `${entry.university} ${entry.department} (${entry.admission})`;
    card.cut.value = entry.cut70 ?? '';
    return true;
}

// ---------- 전형 검색 ----------
const CSAT = ['Korean', 'Math', 'English', 'Inquiry'];
const MINIMUM_LABEL = { met: '충족', unmet: '미충족' };

function resultCard(e, estimate, scores) {
    const verdict = compareToCut(estimate, e.cut70 ?? NaN);
    const minimumLine = (year) => {
        const result = checkMinimum(e[`min${year}`], scores);
        const line = el('p', {}, el('b', { textContent: `최저 ${year} ` }), formatMinimum(e[`min${year}`]));
        if (MINIMUM_LABEL[result]) {
            const mark = el('span', { className: 'verdict', textContent: ` ${MINIMUM_LABEL[result]}` });
            mark.dataset.verdict = result === 'met' ? 'safe' : 'reach';
            line.append(mark);
        }
        return line;
    };
    const cuts = e.cut70 === null ? '미공개' : `50%컷 ${e.cut50.toFixed(2)} / 70%컷 ${e.cut70.toFixed(2)}`;
    const cutLine = el('p', {}, el('b', { textContent: '합격선 ' }), cuts);
    if (verdict) {
        const mark = el('span', { className: 'verdict', textContent: ` ${VERDICT[verdict]}` });
        mark.dataset.verdict = verdict;
        cutLine.append(mark);
    }
    const buttons = scenarios.map((s, i) => {
        const button = el('button', { type: 'button', className: 'add-btn', textContent: `시나리오 ${i + 1}에 담기` });
        button.addEventListener('click', () => {
            const added = addToScenario(s, e);
            render();
            button.textContent = added ? '담았습니다' : '자리가 없습니다';
        });
        return button;
    });
    return el('article', { className: 'result-item' },
        el('h3', { textContent: `${e.university} ${e.department}` }),
        el('p', { className: 'hint', textContent: `${e.type} · ${e.admission} · 2026 모집 ${e.quota}명, 경쟁률 ${e.ratio}:1` }),
        cutLine, minimumLine(2027), minimumLine(2028),
        ...(e.note ? [el('p', { className: 'hint', textContent: e.note })] : []),
        el('div', { className: 'add-buttons' }, ...buttons));
}

function renderSearch() {
    const { average } = currentRecord();
    const estimate = average === null ? null : estimate9(average);
    const scores = Object.fromEntries(CSAT.map((k) => [k.toLowerCase(), num($(`csat${k}`))]));
    const found = sortByCut(filterEntries(admissions.entries, {
        query: $('searchQuery').value,
        region: $('searchRegion').value,
        type: $('searchType').value,
        minimum: $('searchMinimum').value,
        year: Number($('searchYear').value),
    }));
    $('searchCount').textContent = `${found.length}개 전형 · 합격선이 여유로운 순`;
    $('searchResults').replaceChildren(...found.map((e) => resultCard(e, estimate, scores)));
}

// ---------- 시작 ----------
const scenarios = [createScenario('시나리오 1', 4, 2), createScenario('시나리오 2', 3, 3)];

function render() {
    const mode = document.querySelector('input[name="mode"]:checked').value;
    $('quickInput').hidden = mode !== 'quick';
    $('rowsInput').hidden = mode !== 'rows';
    const record = currentRecord();
    renderEstimate(record);
    scenarios.forEach((s) => renderScenario(s, record));
}

$('scenarioGrid').append(...scenarios.map((s) => s.root));
['국어', '수학', '영어', '사회', '과학'].forEach(addSubject);
$('addRowBtn').addEventListener('click', () => { addSubject(); render(); });
for (const key of CSAT) {
    $(`csat${key}`).append(el('option', { value: '', textContent: '-' }),
        ...Array.from({ length: 9 }, (_, i) => el('option', { value: i + 1, textContent: i + 1 })));
}
document.addEventListener('input', (event) => {
    render();
    if (!event.target.closest('#scenarioGrid')) renderSearch();
});
render();
renderSearch();
