import { AVERAGE_SETS, weightedAverage, estimate9, projectAverage, compareToCut } from './grade-calc.mjs';
import { formatMinimum, shortMinimum, checkMinimum, filterEntries, sortByDistance } from './admission-search.mjs';
import { MAX_PICKS, findFields, toggleField, picksText, majorOf } from './major-guide.mjs';
import admissions from '../data/admissions.json';
import fieldData from '../data/fields.json';
import majors from '../data/majors.json';

const GROUPS = ['국어', '수학', '영어', '사회', '과학', '한국사', '기타'];
const VERDICT = { reach: '상향', match: '비슷', safe: '여유' };
const TYPE_LABEL = { 교과: '교과', 종합: '학종' };
const CSAT = ['korean', 'math', 'english', 'inquiry'];
const VIEWS = ['find', 'grade', 'univ', 'plan'];
const { fields, groups, meta: fieldMeta } = fieldData;

const $ = (id) => document.getElementById(id);
const num = (input) => (input.value.trim() === '' ? NaN : Number(input.value));

function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
}

function say(text) {
    $('toast').textContent = text;
    clearTimeout(say.timer);
    say.timer = setTimeout(() => { $('toast').textContent = ''; }, 2600);
}

// ---------- 등급 눈금자 ----------
const position = (grade) => `${(Math.min(9, Math.max(1, grade)) - 1) / 8 * 100}%`;

function ruler({ estimate, cut = null, before = null, numbers = false }) {
    const line = el('div', { className: numbers ? 'ruler numbered' : 'ruler' });
    if (estimate) {
        const band = el('span', { className: 'band' });
        band.style.left = position(estimate.low);
        band.style.width = `calc(${position(estimate.high)} - ${position(estimate.low)})`;
        line.append(band);
    }
    for (let g = 1; g <= 9; g += 1) {
        const tick = el('span', { className: 'tick', textContent: numbers ? g : '' });
        tick.style.left = position(g);
        line.append(tick);
    }
    const mark = (className, grade) => {
        const node = el('span', { className });
        node.style.left = position(grade);
        line.append(node);
    };
    if (before !== null) mark('before', before);
    if (numbers && estimate) mark('needle', estimate.mid);
    if (cut !== null) mark('cut', cut);
    line.ariaHidden = 'true';
    return line;
}

// ---------- 내신 ----------
const subjects = [];
let goalSet = false;

function addSubject(group = '국어') {
    const groupSel = el('select', { ariaLabel: '과목' }, ...GROUPS.map((g) => el('option', { value: g, textContent: g })));
    groupSel.value = group;
    const credits = el('input', { type: 'number', min: 1, step: 1, value: 4, ariaLabel: `${group} 학점` });
    const grade = el('select', { ariaLabel: `${group} 등급` }, el('option', { value: '', textContent: '-' }),
        ...[1, 2, 3, 4, 5].map((g) => el('option', { value: g, textContent: g })));
    const remove = el('button', { type: 'button', className: 'plain', textContent: '빼기', ariaLabel: `${group} 빼기` });
    const tr = el('tr', {}, ...[groupSel, credits, grade, remove].map((n) => el('td', {}, n)));
    const row = { groupSel, credits, grade };
    remove.addEventListener('click', () => {
        subjects.splice(subjects.indexOf(row), 1);
        tr.remove();
        render();
    });
    subjects.push(row);
    $('subjectRows').append(tr);
}

function readRecord() {
    const byRows = $('rowsFold').open;
    const rows = subjects.map((r) => ({ group: r.groupSel.value, credits: num(r.credits), grade: num(r.grade) }));
    let average = num($('average'));
    let credits = num($('credits'));
    if (byRows) ({ average, credits } = weightedAverage(rows));
    else if (!(average >= 1 && average <= 5)) average = null;
    const target = goalSet && average !== null ? projectAverage(average, credits, num($('goal')), num($('nextCredits'))) : null;
    const final = target ?? average;
    return { byRows, rows, average, final, hasGoal: target !== null, estimate: final === null ? null : estimate9(final) };
}

function renderGrade(r) {
    $('average').hidden = r.byRows;
    $('rowsAverage').hidden = !r.byRows;
    $('rowsAverage').textContent = r.average === null ? '과목 등급을 골라 주세요' : r.average.toFixed(2);
    $('credits').disabled = r.byRows;
    const e = r.estimate;
    for (const id of ['result', 'goalCard', 'toUniv']) $(id).hidden = !e;
    if (e) {
        $('grade9').textContent = `${e.mid.toFixed(1)}등급`;
        $('heroRuler').replaceChildren(ruler({ estimate: e, before: r.hasGoal ? estimate9(r.average).mid : null, numbers: true }));
        $('heroNote').textContent = `${e.low.toFixed(1)}~${e.high.toFixed(1)}등급 사이로 볼 수 있어요.`;
        if (!goalSet) $('goal').value = r.average;
        $('goalValue').textContent = Number($('goal').value).toFixed(1);
        $('goalNote').textContent = r.hasGoal
            ? `최종 평균이 ${r.average.toFixed(2)}에서 ${r.final.toFixed(2)}로 바뀌어요.` : '막대를 움직여 보세요.';
        $('goalReset').hidden = !goalSet;
    }

    $('setResults').replaceChildren(...(r.byRows ? AVERAGE_SETS : [])
        .map((s) => ({ label: s.label, average: weightedAverage(r.rows, s.groups).average }))
        .filter((s) => s.average !== null)
        .map((s) => el('p', {}, el('span', { textContent: s.label }),
            el('span', { textContent: `${s.average.toFixed(2)}, 9등급제 ${estimate9(s.average).mid.toFixed(1)}` }))));
}

// ---------- 지원표 상태 ----------
const plans = [
    { name: '1안', slots: { 교과: 4, 종합: 2 }, items: [] },
    { name: '2안', slots: { 교과: 3, 종합: 3 }, items: [] },
];
const ofType = (plan, type) => plan.items.filter((i) => i.type === type);

function addItem(plan, item) {
    if (ofType(plan, item.type).length >= plan.slots[item.type]) {
        say(`${plan.name}의 ${TYPE_LABEL[item.type]} ${plan.slots[item.type]}장이 다 찼어요.`);
        return false;
    }
    plan.items.push(item);
    return true;
}

function cutLine(estimate, cut) {
    const line = el('p', { className: 'cut-text', textContent: cut === null ? '합격선 미공개' : `합격선 ${cut.toFixed(2)}` });
    const v = compareToCut(estimate, cut ?? NaN);
    if (v) line.append(el('span', { className: `pill ${v}`, textContent: VERDICT[v] }));
    return line;
}

// ---------- 진로 탐색 ----------
const outLink = (href, textContent) => el('a', { className: 'out', href, target: '_blank', rel: 'noopener', textContent });
const fieldUrl = (field) => fieldMeta.url + field.id;
let picks = [];
let group = groups[0];

function courseList(title, courses) {
    return el('div', { className: 'courses' }, el('h3', { textContent: title }),
        el('ul', {}, ...courses.map((c) => el('li', { textContent: c }))));
}

function learnBlock({ line, courses, url, general }) {
    return el('div', { className: 'learn' }, el('p', { textContent: line }),
        courseList(general ? `${general}에서 보통 배우는 과목` : '배우는 과목', courses),
        outLink(general ? fieldMeta.url + url : url, general ? '커리어넷에서 보기' : '대학 자료 보기'));
}

function pickedCard(field) {
    const remove = el('button', { type: 'button', className: 'plain', textContent: '빼기', ariaLabel: `${field.name} 빼기` });
    remove.addEventListener('click', () => { pick(field); $('fieldQuery').focus({ preventScroll: true }); });
    const card = el('article', { className: 'card' },
        el('header', {}, el('h2', { textContent: field.name }), remove),
        el('p', { textContent: field.line }),
        courseList('대학에서 배우는 과목', field.courses),
        courseList('고등학교 진로 선택', field.career),
        courseList('고등학교 일반 선택', field.general),
        outLink(fieldUrl(field), '커리어넷에서 더 보기'));
    if (field.search && filterEntries(admissions.entries, { query: field.search }).length) {
        const go = el('a', { className: 'out', href: '#univ', textContent: '이 학과가 있는 대학 보기' });
        go.addEventListener('click', () => {
            for (const id of ['region', 'type']) $(id).value = '';
            $('noMinimum').checked = false;
            $('query').value = field.search;
            fit = '';
            shown = PAGE;
            render();
        });
        card.append(go);
    }
    return card;
}

function pick(field) {
    const next = toggleField(picks, field);
    if (next === picks) say(`${MAX_PICKS}개까지 고를 수 있어요. 하나를 빼 보세요.`);
    picks = next;
    renderFind();
}

function renderFind() {
    const query = $('fieldQuery').value;
    $('fieldGroups').hidden = query.trim() !== '';
    $('fieldGroups').replaceChildren(...groups.map((g) => {
        const button = el('button', { type: 'button', textContent: g, ariaPressed: String(g === group) });
        button.addEventListener('click', () => {
            const { scrollLeft } = $('fieldGroups');
            group = g;
            renderFind();
            $('fieldGroups').scrollLeft = scrollLeft;
            $('fieldGroups').children[groups.indexOf(g)].focus({ preventScroll: true });
        });
        return button;
    }));
    const found = findFields(fields, query, group);
    $('fieldList').replaceChildren(...found.map((field) => {
        const button = el('button', { type: 'button', textContent: field.name, ariaPressed: String(picks.includes(field)) });
        button.addEventListener('click', () => {
            pick(field);
            $('fieldList').children[found.indexOf(field)].focus({ preventScroll: true });
        });
        return button;
    }), ...(found.length ? [] : [el('p', { className: 'note', textContent: '찾는 학과가 없어요. 다른 말로 찾아보세요.' })]));
    $('pickCount').textContent = picks.length ? `${picks.length}개 골랐어요. 아래에서 비교해 보세요.` : '학과를 누르면 배우는 과목이 나와요.';
    $('picked').replaceChildren(...picks.map(pickedCard));
    $('copyPicks').hidden = picks.length === 0;
}

$('fieldQuery').addEventListener('input', renderFind);
$('copyPicks').addEventListener('click', async () => {
    try {
        await navigator.clipboard.writeText(picksText(picks));
        say('복사했어요. 메모나 메시지에 붙여 넣으세요.');
    } catch {
        say('복사하지 못했어요. 화면을 캡처해 주세요.');
    }
});

// ---------- 대학 ----------
const PAGE = 10;
const FITS = [['', '전체'], ['match', '비슷'], ['reach', '상향'], ['safe', '여유']];
const opened = new Set();
let fit = '';
let shown = PAGE;

function minimumCell(e, year, scores) {
    const min = e[`min${year}`];
    const result = checkMinimum(min, scores);
    const cell = el('p', { className: 'minimum' }, el('span', { textContent: min === null || typeof min === 'string' ? shortMinimum(min) : `최저 ${shortMinimum(min)}` }));
    if (result === 'met' || result === 'unmet') {
        cell.append(el('span', { className: `pill ${result === 'met' ? 'safe' : 'reach'}`, textContent: result === 'met' ? '충족' : '미충족' }));
    }
    const other = year === 2027 ? 2028 : 2027;
    const otherText = shortMinimum(e[`min${other}`]);
    if (otherText !== shortMinimum(min)) cell.append(el('span', { className: 'change', textContent: `${other}학년도에는 ${otherText}` }));
    return cell;
}

function resultRow(e, estimate, scores, year) {
    const open = opened.has(e);
    const name = el('button', { type: 'button', className: 'name', ariaExpanded: String(open) },
        el('span', { textContent: e.university }), el('strong', { textContent: e.department }),
        el('span', { textContent: `${TYPE_LABEL[e.type]} ${e.admission}` }));
    const detail = el('div', { className: 'detail', hidden: !open },
        learnBlock(majorOf(majors, fields, e)),
        el('p', { textContent: `2027 최저: ${formatMinimum(e.min2027)}` }),
        el('p', { textContent: `2028 최저: ${formatMinimum(e.min2028)}` }),
        el('p', { textContent: `2026학년도 모집 ${e.quota}명, 경쟁률 ${e.ratio}:1` }),
        ...(e.note ? [el('p', { textContent: e.note })] : []));
    name.addEventListener('click', () => {
        if (!opened.delete(e)) opened.add(e);
        detail.hidden = !opened.has(e);
        name.ariaExpanded = String(!detail.hidden);
    });
    const picks = el('div', { className: 'picks' }, ...plans.map((plan) => {
        const inPlan = () => plan.items.findIndex((i) => i.entry === e);
        const button = el('button', { type: 'button', textContent: `${plan.name}에 담기`, ariaPressed: String(inPlan() >= 0) });
        const paint = () => {
            button.ariaPressed = String(inPlan() >= 0);
            button.textContent = inPlan() >= 0 ? `${plan.name}에 담음` : `${plan.name}에 담기`;
        };
        paint();
        button.addEventListener('click', () => {
            const at = inPlan();
            if (at >= 0) {
                plan.items.splice(at, 1);
                say(`${plan.name}에서 뺐어요.`);
            } else if (addItem(plan, { entry: e, type: e.type, name: `${e.university} ${e.department}`, sub: e.admission, cut: e.cut70 })) {
                say(`${plan.name}에 담았어요.`);
            }
            paint();
            renderPlans(readRecord());
        });
        return button;
    }));
    return el('li', {}, name,
        el('div', { className: 'where' }, ruler({ estimate, cut: e.cut70 }),
            cutLine(estimate, e.cut70)),
        minimumCell(e, year, scores), picks, detail);
}

function renderUniv({ estimate }) {
    const year = Number($('year').value);
    const scores = Object.fromEntries(CSAT.map((k) => [k, num($(k))]));
    const matched = sortByDistance(filterEntries(admissions.entries, {
        query: $('query').value, region: $('region').value, type: $('type').value,
        minimum: $('noMinimum').checked ? 'none' : '', year, courses: (e) => majors[`${e.university} ${e.department}`]?.courses ?? [],
    }), estimate?.mid);
    const byFit = (key) => (key && estimate ? matched.filter((e) => compareToCut(estimate, e.cut70 ?? NaN) === key) : matched);
    $('fit').hidden = !estimate;
    $('fit').replaceChildren(...FITS.map(([key, label]) => {
        const button = el('button', { type: 'button', ariaPressed: String(fit === key) }, `${label} `, el('span', { textContent: byFit(key).length }));
        button.addEventListener('click', () => {
            fit = key;
            shown = PAGE;
            renderUniv(readRecord());
            $('fit').children[FITS.findIndex(([k]) => k === key)].focus();
        });
        return button;
    }));
    const found = byFit(fit);
    if (found.length === 0) $('count').textContent = '맞는 전형이 없어요. 조건을 줄여 보세요.';
    else $('count').textContent = estimate ? '내 성적과 가까운 순' : `${found.length}개 전형. 내 성적을 넣으면 가까운 순으로 보여요.`;
    $('results').replaceChildren(...found.slice(0, shown).map((e) => resultRow(e, estimate, scores, year)));
    $('more').hidden = found.length <= shown;
}

// ---------- 지원표 ----------
function planItem(plan, item, estimate) {
    const remove = el('button', { type: 'button', className: 'plain', textContent: '빼기', ariaLabel: `${item.name} 빼기` });
    remove.addEventListener('click', () => {
        plan.items.splice(plan.items.indexOf(item), 1);
        render();
    });
    return el('li', {},
        el('div', { className: 'item-name' }, el('strong', { textContent: item.name }), el('small', { textContent: item.sub }), remove),
        ruler({ estimate, cut: item.cut }),
        cutLine(estimate, item.cut));
}

function emptySlot(type) {
    const link = el('a', { href: '#univ', textContent: '+ 대학 고르기' });
    link.addEventListener('click', () => { $('type').value = type; render(); });
    return el('li', { className: 'empty' }, link);
}

const planViews = plans.map((plan) => {
    const mix = el('select', { ariaLabel: `${plan.name} 장수` }, ...[6, 5, 4, 3, 2, 1, 0]
        .map((n) => el('option', { value: n, textContent: `교과 ${n}, 학종 ${6 - n}` })));
    mix.value = plan.slots.교과;
    mix.addEventListener('change', () => {
        plan.slots = { 교과: Number(mix.value), 종합: 6 - Number(mix.value) };
        render();
    });
    const lists = { 교과: el('ul'), 종합: el('ul') };
    const heads = { 교과: el('h3'), 종합: el('h3') };

    const name = el('input', { type: 'text', placeholder: '대학, 학과', ariaLabel: '대학과 학과', required: true });
    const type = el('select', { ariaLabel: '전형' }, el('option', { value: '교과', textContent: '교과' }), el('option', { value: '종합', textContent: '학종' }));
    const cut = el('input', { type: 'number', min: 1, max: 9, step: 0.01, placeholder: '합격선', ariaLabel: '9등급제 합격선' });
    const form = el('form', {}, name, type, cut, el('button', { type: 'submit', textContent: '추가' }));
    form.addEventListener('submit', (event) => {
        event.preventDefault();
        const value = num(cut);
        const item = { entry: null, type: type.value, name: name.value.trim(), sub: '직접 입력', cut: Number.isFinite(value) ? value : null };
        if (!item.name || !addItem(plan, item)) return;
        name.value = '';
        cut.value = '';
        render();
    });
    $('plans').append(el('article', { className: 'card' },
        el('header', {}, el('h2', { textContent: plan.name }), mix),
        heads.교과, lists.교과, heads.종합, lists.종합,
        el('details', {}, el('summary', { textContent: '다른 대학 직접 넣기' }), form)));
    return { plan, lists, heads };
});

function renderPlans({ estimate }) {
    for (const { plan, lists, heads } of planViews) {
        for (const type of ['교과', '종합']) {
            const items = ofType(plan, type);
            const over = items.length - plan.slots[type];
            heads[type].textContent = over > 0 ? `${TYPE_LABEL[type]}, ${over}장 넘침` : TYPE_LABEL[type];
            heads[type].hidden = lists[type].hidden = items.length === 0 && plan.slots[type] === 0;
            lists[type].replaceChildren(...items.map((i) => planItem(plan, i, estimate)),
                ...Array.from({ length: Math.max(0, -over) }, () => emptySlot(type)));
        }
    }
}

// ---------- 시작 ----------
function render() {
    const record = readRecord();
    renderGrade(record);
    renderUniv(record);
    renderPlans(record);
}

function showView() {
    const view = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'grade';
    for (const v of VIEWS) $(`view-${v}`).hidden = v !== view;
    for (const a of document.querySelectorAll('nav a')) a.ariaCurrent = a.hash === `#${view}` ? 'page' : null;
    window.scrollTo(0, 0);
}

for (const key of CSAT) {
    $(key).append(el('option', { value: '', textContent: '-' }),
        ...Array.from({ length: 9 }, (_, i) => el('option', { value: i + 1, textContent: i + 1 })));
}
['국어', '수학', '영어', '사회', '과학'].forEach((g) => addSubject(g));
$('addRow').addEventListener('click', () => { addSubject(); render(); });
$('rowsFold').addEventListener('toggle', render);
$('goal').addEventListener('input', () => { goalSet = true; });
$('more').addEventListener('click', () => {
    const next = shown;
    shown += PAGE;
    renderUniv(readRecord());
    $('results').children[next].querySelector('button').focus({ preventScroll: true });
});
$('goalReset').addEventListener('click', () => { goalSet = false; render(); });
document.querySelector('main').addEventListener('input', (event) => {
    if (event.target.closest('#plans, #view-find')) return;
    shown = PAGE;
    render();
});
window.addEventListener('hashchange', showView);
render();
renderFind();
showView();
