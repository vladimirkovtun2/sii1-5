// Ядро экспертной системы СППР IT-отдела (курсовая работа).
// Чистые функции без привязки к DOM — проверяется вне браузера.
//
// Модель по пояснительной записке:
//  - продукционные правила «ЕСЛИ–ТО» (rules.json: id, name, if[], then, weight, explanation);
//  - прямой логический вывод (forward chaining): от фактов задачи правила выводят
//    новые факты до фиксированной точки, срабатывания фиксируются для объяснений;
//  - взвешенная оценка кандидата: навыки (макс. 50) + загрузка (макс. 30)
//    + производительность (макс. 20) + бонус за проект (15) = % от 115;
//  - пороговая фильтрация: активен, загрузка < 90%, совпадение навыков ≥ порога;
//  - эвристика сложности (база 5 + часы + приоритет + зависимости, потолок 10)
//    и 5 категорий срочности дедлайна (просрочено / ≤3 / 4–7 / 8–14 / >14 дней).

import {
    Employee,
    Priority,
    Project,
    Rule,
    SKILL_CATEGORIES,
    Task,
    KnowledgeBase,
} from './data';

// Дата оценки фиксированная: набор срочности датасета стабилен,
// дедлайны сгруппированы вокруг неё. UI показывает её рядом с результатами.
export const REFERENCE_DATE = '2026-12-01';

export interface SelectionParams {
    minSkillMatch: number;        // мин. % совпадения навыков (порог фильтрации)
    maxRecommendations: number;   // максимум рекомендаций в выдаче
    prioritizeLowWorkload: boolean;
    considerCurrentProject: boolean;
    preferHigherPerformance: boolean;
    balanceWorkload: boolean;
}

export const DEFAULT_PARAMS: SelectionParams = {
    minSkillMatch: 50,
    maxRecommendations: 3,
    prioritizeLowWorkload: true,
    considerCurrentProject: true,
    preferHigherPerformance: true,
    balanceWorkload: true,
};

export type UrgencyLevel = 'overdue' | 'critical' | 'high' | 'medium' | 'low';

export interface UrgencyInfo {
    level: UrgencyLevel;
    label: string;
    days: number; // целые дни до дедлайна (отрицательные = просрочка)
}

export interface ComplexityInfo {
    score: number; // 1–10
    parts: { base: number; hours: number; priority: number; dependencies: number };
}

export interface CandidateScore {
    employee: Employee;
    skillMatch: number;      // % совпадения навыков
    skillPoints: number;     // вклад ≤ 50
    workloadPoints: number;  // вклад ≤ 30
    performancePoints: number; // вклад ≤ 20
    projectBonus: number;    // 0 или 15
    total: number;           // сумма баллов
    percentage: number;      // total / 115 × 100
    notes: string[];
}

export type AnalysisKind = 'task' | 'project' | 'urgent' | 'team' | 'projectBalance';

export interface AnalysisResult {
    kind: AnalysisKind;
    title: string;
    task?: Task;
    project?: Project;
    candidates: CandidateScore[];
    baseFacts: string[];
    derivedFacts: string[];
    firedRules: Rule[];
    explanation: string[];
    recommendations: string[];
    stats?: TeamBalanceStats | ProjectBalanceStats;
}

export interface TeamBalanceStats {
    bands: Array<{ label: string; from: number; to: number; employees: Employee[] }>;
    averageWorkload: number;
    averagePerformance: number;
    openHours: number;
    skillGaps: string[];
}

export interface ProjectBalanceStats {
    coverage: Array<{ skill: string; covered: boolean; by: string[] }>;
    missingSkills: string[];
    openHours: number;
    openTasks: number;
    suggestedHeadcount: number;
    team: Employee[];
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function daysUntil(deadline: string, now: string): number {
    return Math.round((Date.parse(deadline) - Date.parse(now)) / MS_PER_DAY);
}

export function urgencyOf(deadline: string, now: string): UrgencyInfo {
    const days = daysUntil(deadline, now);
    if (days < 0) return { level: 'overdue', label: 'просрочена', days };
    if (days <= 3) return { level: 'critical', label: 'критично (≤ 3 дней)', days };
    if (days <= 7) return { level: 'high', label: 'высокая (4–7 дней)', days };
    if (days <= 14) return { level: 'medium', label: 'средняя (8–14 дней)', days };
    return { level: 'low', label: 'низкая (> 14 дней)', days };
}

// Эвристическая оценка сложности по 10-балльной шкале
export function estimateComplexity(task: Task): ComplexityInfo {
    const base = 5;
    let hours = 0;
    if (task.estimatedHours >= 100) hours = 3;
    else if (task.estimatedHours >= 50) hours = 2;
    else if (task.estimatedHours >= 20) hours = 1;
    const priorityMap: Record<Priority, number> = { critical: 2.5, high: 1.5, medium: 0.5, low: 0 };
    const priority = priorityMap[task.priority];
    const dependencies = task.dependencies.length * 0.5;
    const score = Math.min(10, Math.max(1, base + hours + priority + dependencies));
    return { score: Math.round(score * 2) / 2, parts: { base, hours, priority, dependencies } };
}

export function skillMatchPercent(employeeSkills: string[], required: string[]): number {
    if (required.length === 0) return 100;
    const matched = required.filter((s) => employeeSkills.includes(s)).length;
    return Math.round((matched / required.length) * 100);
}

// Базовые факты о задаче — вход для прямого вывода
export function baseFactsForTask(task: Task, kb: KnowledgeBase, now: string): string[] {
    const facts: string[] = [];
    facts.push(`приоритет_${task.priority === 'medium' ? 'средний' : task.priority === 'high' ? 'высокий' : task.priority === 'critical' ? 'критический' : 'низкий'}`);
    const urgency = urgencyOf(task.deadline, now);
    const urgencyFact: Record<UrgencyLevel, string> = {
        overdue: 'дедлайн_просрочен', critical: 'дедлайн_критический',
        high: 'дедлайн_высокий', medium: 'дедлайн_средний', low: 'дедлайн_низкий',
    };
    facts.push(urgencyFact[urgency.level]);

    const categories = Object.entries(SKILL_CATEGORIES)
        .filter(([, skills]) => task.requiredSkills.some((s) => skills.includes(s)))
        .map(([cat]) => `задача_${cat}`);
    facts.push(...categories);

    const complexity = estimateComplexity(task);
    if (complexity.score >= 7) facts.push('задача_сложная');
    if (task.dependencies.length >= 2) facts.push('много_зависимостей');
    if (task.projectId !== null) {
        const project = kb.projects.find((p) => p.id === task.projectId);
        facts.push('задача_в_проекте');
        if (project && project.teamIds.length > 0) facts.push('есть_команда_проекта');
    }
    return facts;
}

// Прямой логический вывод: применяем правила к фактам до фиксированной точки
export function forwardChain(facts: string[], rules: Rule[]): { facts: string[]; fired: Rule[] } {
    const known = new Set(facts);
    const fired: Rule[] = [];
    let changed = true;
    let guard = 0;
    while (changed && guard < 50) {
        changed = false;
        guard++;
        for (const rule of rules) {
            if (known.has(rule.then)) continue;
            if (rule.if.every((f) => known.has(f))) {
                known.add(rule.then);
                fired.push(rule);
                changed = true;
            }
        }
    }
    return { facts: [...known], fired };
}

function scoreEmployee(
    employee: Employee,
    requiredSkills: string[],
    taskProjectId: number | null,
    facts: Set<string>,
    params: SelectionParams
): CandidateScore {
    const skillMatch = skillMatchPercent(employee.skills, requiredSkills);
    const skillPoints = skillMatch * 0.5;

    let workloadPoints = Math.max(0, 30 - employee.workload * 0.3);
    if (facts.has('назначить_на_наименее_загруженного') && params.prioritizeLowWorkload) {
        workloadPoints = Math.min(30, workloadPoints * 1.5);
    }

    let performancePoints = (employee.performance - 3.0) * 10;
    if (facts.has('требуется_опытный_исполнитель') && params.preferHigherPerformance) {
        performancePoints *= 1.5;
    }
    performancePoints = Math.max(-20, Math.min(20, performancePoints));

    let projectBonus = 0;
    if (
        taskProjectId !== null &&
        employee.currentProjectId === taskProjectId &&
        (facts.has('предпочесть_команду_проекта') || params.considerCurrentProject)
    ) {
        projectBonus = 15;
    }

    const total = skillPoints + workloadPoints + performancePoints + projectBonus;
    const percentage = Math.round((total / 115) * 1000) / 10;

    const notes: string[] = [];
    if (facts.has('назначить_на_наименее_загруженного') && employee.workload < 50) {
        notes.push('низкая загрузка — быстрый старт по правилу критического дедлайна');
    }
    if (facts.has('требуется_опытный_исполнитель') && employee.performance >= 4.2) {
        notes.push('высокая производительность учтена с повышающим коэффициентом');
    }
    if (projectBonus > 0) notes.push('член команды проекта: бонус +15');
    if (facts.has('подходит_кандидат_на_обучение') && skillMatch < params.minSkillMatch) {
        notes.push('порог снижен до 25% — задача на обучение');
    }

    return {
        employee, skillMatch, skillPoints, workloadPoints, performancePoints,
        projectBonus, total: Math.round(total * 10) / 10, percentage, notes,
    };
}

function filterAndRank(
    kb: KnowledgeBase,
    requiredSkills: string[],
    taskProjectId: number | null,
    facts: Set<string>,
    params: SelectionParams,
    explanation: string[],
    skipSkillThreshold = false
): CandidateScore[] {
    const effectiveThreshold = facts.has('подходит_кандидат_на_обучение') ? 25 : params.minSkillMatch;

    const scored = kb.employees
        .filter((e) => e.isActive)
        .map((e) => scoreEmployee(e, requiredSkills, taskProjectId, facts, params));

    const rejectedInactive = kb.employees.filter((e) => !e.isActive).length;
    const rejectedWorkload = scored.filter((c) => c.employee.workload >= 90).length;
    const afterWorkload = scored.filter((c) => c.employee.workload < 90);
    const rejectedSkills = skipSkillThreshold ? 0 : afterWorkload.filter((c) => c.skillMatch < effectiveThreshold).length;
    const candidates = skipSkillThreshold
        ? afterWorkload
        : afterWorkload.filter((c) => c.skillMatch >= effectiveThreshold);

    explanation.push(
        `Пороговая фильтрация: активные сотрудники — ${scored.length} (исключено неактивных: ${rejectedInactive}), ` +
        `загрузка < 90% — прошло ${afterWorkload.length} (исключено перегруженных: ${rejectedWorkload})` +
        (skipSkillThreshold
            ? '; порог по навыкам не применяется (режим укомплектования проекта).'
            : `, совпадение навыков ≥ ${effectiveThreshold}% — кандидатов: ${candidates.length} (отсеяно по навыкам: ${rejectedSkills}).`)
    );

    candidates.sort((a, b) => {
        if (b.percentage !== a.percentage) return b.percentage - a.percentage;
        if (params.balanceWorkload) return a.employee.workload - b.employee.workload;
        return 0;
    });
    const cap = facts.has('ограничить_кандидатур_тремя') ? Math.min(3, params.maxRecommendations) : params.maxRecommendations;
    return candidates.slice(0, cap);
}

function buildRecommendations(
    result: Omit<AnalysisResult, 'recommendations'>,
    facts: Set<string>
): string[] {
    const recs: string[] = [];
    if (result.candidates.length > 0) {
        const best = result.candidates[0];
        recs.push(
            `Назначить «${result.task?.title ?? result.project?.name}» на ${best.employee.name} ` +
            `(${best.employee.role}) — оценка совпадения ${best.percentage}%.`
        );
        if (result.candidates.length > 1) {
            recs.push(`Альтернативы: ${result.candidates.slice(1).map((c) => `${c.employee.name} (${c.percentage}%)`).join(', ')}.`);
        }
    }
    if (facts.has('эскалировать_руководителю')) {
        recs.push('Эскалация руководителю: дедлайн просрочен — требуется немедленный пересмотр приоритетов.');
    }
    if (facts.has('требуется_координация')) {
        recs.push('Назначить руководителя проекта координатором: у задачи несколько внешних зависимостей.');
    }
    if (facts.has('пересмотреть_требования')) {
        recs.push('Кандидатов выше порога не найдено: пересмотреть требования, снизить порог или привлечь внешних специалистов.');
    }
    return recs;
}

// --- Режимы анализа ---

export function analyzeTask(
    kb: KnowledgeBase, taskId: number, params: SelectionParams, now: string = REFERENCE_DATE
): AnalysisResult {
    const task = kb.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error(`Задача ${taskId} не найдена`);

    const explanation: string[] = [];
    const urgency = urgencyOf(task.deadline, now);
    const complexity = estimateComplexity(task);

    explanation.push(`Анализ задачи «${task.title}».`);
    explanation.push(`Приоритет: ${task.priority}; дедлайн ${task.deadline} — срочность: ${urgency.label} (${urgency.days} дн.).`);
    explanation.push(
        `Оценка сложности: ${complexity.score}/10 (база ${complexity.parts.base} + часы +${complexity.parts.hours} ` +
        `+ приоритет +${complexity.parts.priority} + зависимости +${complexity.parts.dependencies}).`
    );
    explanation.push(`Требуемые навыки: ${task.requiredSkills.join(', ')}.`);

    const baseFacts = baseFactsForTask(task, kb, now);
    explanation.push(`Базовые факты: ${baseFacts.join(', ')}.`);

    const { facts, fired } = forwardChain(baseFacts, kb.rules);
    const derivedFacts = facts.filter((f) => !baseFacts.includes(f));
    explanation.push(`Прямой вывод добавил факты: ${derivedFacts.join(', ') || 'нет'}.`);
    for (const rule of fired) {
        explanation.push(`Сработало правило №${rule.id} «${rule.name}» (вес ${rule.weight}): ${rule.explanation}`);
    }

    const candidates = filterAndRank(kb, task.requiredSkills, task.projectId, new Set(facts), params, explanation);
    if (candidates.length === 0) {
        explanation.push('Кандидаты выше порога не найдены — добавлен факт «кандидаты_не_найдены», повторный вывод.');
        const second = forwardChain([...facts, 'кандидаты_не_найдены'], kb.rules);
        fired.push(...second.fired.filter((r) => !fired.includes(r)));
        facts.push(...second.facts.filter((f) => !facts.includes(f)));
    }
    for (const c of candidates) {
        explanation.push(
            `Кандидат ${c.employee.name}: навыки ${c.skillMatch}% (+${c.skillPoints.toFixed(1)}), ` +
            `загрузка ${c.employee.workload}% (+${c.workloadPoints.toFixed(1)}), производительность ${c.employee.performance} ` +
            `(+${c.performancePoints.toFixed(1)}), бонус проекта +${c.projectBonus} → ${c.total}/115 = ${c.percentage}%.`
        );
    }

    const partial: Omit<AnalysisResult, 'recommendations'> = {
        kind: 'task', title: `Анализ задачи «${task.title}»`, task,
        candidates, baseFacts, derivedFacts, firedRules: fired, explanation,
    };
    return { ...partial, recommendations: buildRecommendations(partial, new Set(facts)) };
}

export function analyzeProject(
    kb: KnowledgeBase, projectId: number, params: SelectionParams
): AnalysisResult {
    const project = kb.projects.find((p) => p.id === projectId);
    if (!project) throw new Error(`Проект ${projectId} не найден`);
    const explanation: string[] = [];

    const openTasks = kb.tasks.filter((t) => t.projectId === projectId && t.status !== 'done');
    const requiredSkills = [...new Set(openTasks.flatMap((t) => t.requiredSkills))];
    explanation.push(`Анализ проекта «${project.name}»: открыто задач ${openTasks.length}, суммарно ${openTasks.reduce((s, t) => s + t.estimatedHours, 0)} ч.`);
    explanation.push(`Требуемые навыки по открытым задачам: ${requiredSkills.join(', ') || 'нет'}.`);
    explanation.push(`Команда проекта: ${project.teamIds.map((id) => kb.employees.find((e) => e.id === id)?.name).filter(Boolean).join(', ') || 'команда не укомплектована'}.`);

    const facts = new Set<string>(['задача_в_проекте']);
    if (project.teamIds.length > 0) facts.add('есть_команда_проекта');
    const { fired } = forwardChain([...facts], kb.rules);
    for (const rule of fired) {
        explanation.push(`Сработало правило №${rule.id} «${rule.name}»: ${rule.explanation}`);
    }

    const candidates = filterAndRank(kb, requiredSkills, projectId, new Set(facts), params, explanation, true);

    const partial: Omit<AnalysisResult, 'recommendations'> = {
        kind: 'project', title: `Анализ проекта «${project.name}»`, project,
        candidates, baseFacts: [...facts], derivedFacts: fired.map((r) => r.then),
        firedRules: fired, explanation,
    };
    return { ...partial, recommendations: buildRecommendations(partial, new Set(facts)) };
}

export interface UrgentItem {
    task: Task;
    urgency: UrgencyInfo;
    bestCandidate: CandidateScore | null;
}

export function analyzeUrgentTasks(
    kb: KnowledgeBase, params: SelectionParams, now: string = REFERENCE_DATE
): { items: UrgentItem[]; explanation: string[] } {
    const explanation: string[] = ['Анализ срочных задач: отбираем открытые задачи с просроченным или горящим дедлайном.'];
    const urgent = kb.tasks
        .filter((t) => t.status !== 'done')
        .map((t) => ({ task: t, urgency: urgencyOf(t.deadline, now) }))
        .filter((x) => x.urgency.level === 'overdue' || x.urgency.level === 'critical' || x.urgency.level === 'high')
        .sort((a, b) => {
            const order: UrgencyLevel[] = ['overdue', 'critical', 'high'];
            const byUrgency = order.indexOf(a.urgency.level) - order.indexOf(b.urgency.level);
            if (byUrgency !== 0) return byUrgency;
            const prio: Record<Priority, number> = { critical: 0, high: 1, medium: 2, low: 3 };
            if (prio[a.task.priority] !== prio[b.task.priority]) return prio[a.task.priority] - prio[b.task.priority];
            return a.urgency.days - b.urgency.days;
        });

    explanation.push(`Найдено срочных задач: ${urgent.length}.`);
    const items: UrgentItem[] = urgent.slice(0, 5).map(({ task, urgency }) => {
        // полный прямой вывод, как в анализе задачи, чтобы скоринг был согласован
        const { facts } = forwardChain(baseFactsForTask(task, kb, now), kb.rules);
        const best = filterAndRank(kb, task.requiredSkills, task.projectId, new Set(facts), { ...params, maxRecommendations: 1 }, explanation)[0] ?? null;
        return { task, urgency, bestCandidate: best };
    });
    return { items, explanation };
}

export function teamBalance(kb: KnowledgeBase): AnalysisResult {
    const explanation: string[] = ['Баланс команды: распределение загрузки, производительности и покрытие навыков.'];
    const active = kb.employees.filter((e) => e.isActive);
    const bands = [
        { label: 'низкая (< 40%)', from: 0, to: 40, employees: active.filter((e) => e.workload < 40) },
        { label: 'норма (40–70%)', from: 40, to: 70, employees: active.filter((e) => e.workload >= 40 && e.workload < 70) },
        { label: 'высокая (70–85%)', from: 70, to: 85, employees: active.filter((e) => e.workload >= 70 && e.workload <= 85) },
        { label: 'перегруз (> 85%)', from: 85, to: 101, employees: active.filter((e) => e.workload > 85) },
    ];
    const openTasks = kb.tasks.filter((t) => t.status !== 'done');
    const openHours = openTasks.reduce((s, t) => s + t.estimatedHours, 0);
    const needed = [...new Set(openTasks.flatMap((t) => t.requiredSkills))];
    const have = new Set(active.flatMap((e) => e.skills));
    const skillGaps = needed.filter((s) => !have.has(s));
    const averageWorkload = Math.round(active.reduce((s, e) => s + e.workload, 0) / active.length);
    const averagePerformance = Math.round((active.reduce((s, e) => s + e.performance, 0) / active.length) * 10) / 10;

    const stats: TeamBalanceStats = { bands, averageWorkload, averagePerformance, openHours, skillGaps };
    for (const band of bands) {
        explanation.push(`Загрузка ${band.label}: ${band.employees.length} чел. (${band.employees.map((e) => e.name).join(', ') || '—'}).`);
    }
    explanation.push(`Средняя загрузка ${averageWorkload}%, средняя производительность ${averagePerformance}. Открыто ${openHours} ч. работ.`);
    explanation.push(skillGaps.length > 0
        ? `Пробелы навыков: ${skillGaps.join(', ')} — стоит запланировать обучение или найм.`
        : 'Пробелов по навыкам открытых задач нет.');

    const recommendations: string[] = [];
    const overloaded = bands[3].employees;
    const underloaded = bands[0].employees;
    if (overloaded.length > 0) {
        recommendations.push(`Перераспределить часть задач от ${overloaded.map((e) => e.name).join(', ')} — загрузка выше 85%.`);
    }
    if (underloaded.length > 0) {
        recommendations.push(`Назначать новые задачи в первую очередь на ${underloaded.map((e) => e.name).join(', ')} — резерв загрузки.`);
    }
    if (skillGaps.length > 0) {
        recommendations.push(`Закрыть пробелы навыков (${skillGaps.join(', ')}): обучение или найм.`);
    }
    if (overloaded.length === 0 && underloaded.length === 0) {
        recommendations.push('Загрузка команды сбалансирована — резких перекосов нет.');
    }

    return {
        kind: 'team', title: 'Баланс команды', candidates: [],
        baseFacts: [], derivedFacts: [], firedRules: [], explanation, recommendations, stats,
    };
}

export function projectBalance(kb: KnowledgeBase, projectId: number): AnalysisResult {
    const project = kb.projects.find((p) => p.id === projectId);
    if (!project) throw new Error(`Проект ${projectId} не найден`);
    const explanation: string[] = [`Баланс проекта «${project.name}».`];

    const team = kb.employees.filter((e) => project.teamIds.includes(e.id) && e.isActive);
    const teamSkills = new Set(team.flatMap((e) => e.skills));
    const coverage = project.requiredSkills.map((skill) => ({
        skill,
        covered: teamSkills.has(skill),
        by: team.filter((e) => e.skills.includes(skill)).map((e) => e.name),
    }));
    const missingSkills = coverage.filter((c) => !c.covered).map((c) => c.skill);
    const openTasks = kb.tasks.filter((t) => t.projectId === projectId && t.status !== 'done');
    const openHours = openTasks.reduce((s, t) => s + t.estimatedHours, 0);
    // Оценка дефицита людей: 80 ч/мес на человека при текущей средней загрузке команды
    const avgWorkload = team.length > 0 ? team.reduce((s, e) => s + e.workload, 0) / team.length : 100;
    const capacity = Math.max(0, 1 - avgWorkload / 100);
    const suggestedHeadcount = team.length === 0
        ? Math.max(1, Math.ceil(openHours / 80))
        : Math.max(0, Math.ceil(openHours / 80 / Math.max(capacity, 0.2)) - 0);

    explanation.push(`Команда: ${team.length} чел. (${team.map((e) => e.name).join(', ') || '—'}).`);
    explanation.push(`Покрытие навыков проекта: ${coverage.filter((c) => c.covered).length}/${coverage.length}.`);
    explanation.push(`Открыто задач: ${openTasks.length} на ${openHours} ч. Рекомендуемая численность (оценка): ${suggestedHeadcount} чел.`);

    const stats: ProjectBalanceStats = { coverage, missingSkills, openHours, openTasks: openTasks.length, suggestedHeadcount, team };
    const recommendations: string[] = [];
    if (missingSkills.length > 0) {
        recommendations.push(`В команде не хватает навыков: ${missingSkills.join(', ')} — добавить специалиста или запланировать обучение.`);
    }
    if (suggestedHeadcount > team.length) {
        recommendations.push(`К проекту стоит добавить ${suggestedHeadcount - team.length} чел. (открыто ${openHours} ч. работ при текущей загрузке команды).`);
    } else if (team.length > 0) {
        recommendations.push('Текущей численности команды достаточно для открытого объёма работ.');
    }
    if (team.length === 0) {
        recommendations.push('Команда не укомплектована — запустить подбор по навыкам проекта (см. «Анализ проекта»).');
    }

    return {
        kind: 'projectBalance', title: `Баланс проекта «${project.name}»`, project,
        candidates: [], baseFacts: [], derivedFacts: [], firedRules: [], explanation, recommendations, stats,
    };
}
