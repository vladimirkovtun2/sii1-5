'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
    KNOWLEDGE_BASE,
    Priority,
    TaskStatus,
    Project,
    Task,
} from './data';
import {
    AnalysisResult,
    CandidateScore,
    DEFAULT_PARAMS,
    REFERENCE_DATE,
    SelectionParams,
    UrgentItem,
    analyzeProject,
    analyzeTask,
    analyzeUrgentTasks,
    daysUntil,
    estimateComplexity,
    projectBalance,
    teamBalance,
    urgencyOf,
} from './engine';

type View =
    | { mode: 'single'; result: AnalysisResult }
    | { mode: 'urgent'; items: UrgentItem[]; explanation: string[] }
    | null;

type ResultTab = 'recs' | 'expl' | 'details';
type ListTab = 'tasks' | 'projects';

const PRIORITY_STYLE: Record<Priority, string> = {
    critical: 'bg-red-500/10 text-red-300 border-red-500/30',
    high: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
    medium: 'bg-sky-500/10 text-sky-300 border-sky-500/30',
    low: 'bg-slate-500/10 text-slate-400 border-slate-500/30',
};

const PRIORITY_LABEL: Record<Priority, string> = {
    critical: 'критический', high: 'высокий', medium: 'средний', low: 'низкий',
};

const STATUS_LABEL: Record<TaskStatus, string> = {
    todo: 'новая', in_progress: 'в работе', done: 'решена',
};

function urgencyStyle(level: string): string {
    switch (level) {
        case 'overdue': return 'bg-red-500/15 text-red-300 border-red-500/40';
        case 'critical': return 'bg-orange-500/10 text-orange-300 border-orange-500/30';
        case 'high': return 'bg-amber-500/10 text-amber-300 border-amber-500/30';
        case 'medium': return 'bg-sky-500/10 text-sky-300 border-sky-500/30';
        default: return 'bg-slate-500/10 text-slate-400 border-slate-500/30';
    }
}

function WorkloadBar({ workload }: { workload: number }) {
    const color = workload > 85 ? 'bg-red-400' : workload >= 70 ? 'bg-amber-400' : 'bg-emerald-400';
    return (
        <div className="flex items-center gap-2">
            <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div className={`h-full ${color}`} style={{ width: `${workload}%` }} />
            </div>
            <span className="text-[11px] text-slate-400 font-mono">{workload}%</span>
        </div>
    );
}

function CandidateCard({ c, rank }: { c: CandidateScore; rank: number }) {
    const criteria = [
        { label: `Навыки ${c.skillMatch}%`, value: c.skillPoints, max: 50, color: 'bg-indigo-400' },
        { label: `Загрузка ${c.employee.workload}%`, value: c.workloadPoints, max: 30, color: 'bg-sky-400' },
        { label: `Производительность ${c.employee.performance}`, value: c.performancePoints, max: 20, color: 'bg-emerald-400' },
        { label: 'Бонус проекта', value: c.projectBonus, max: 15, color: 'bg-amber-400' },
    ];
    return (
        <div className={`rounded-xl border p-4 space-y-3 ${rank === 0 ? 'bg-indigo-950/20 border-indigo-500/40' : 'bg-slate-950/60 border-slate-800/80'}`}>
            <div className="flex items-start justify-between gap-3">
                <div>
                    <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono text-slate-500">#{rank + 1}</span>
                        <span className="font-semibold text-sm text-slate-100">{c.employee.name}</span>
                        {rank === 0 && <span className="px-1.5 py-0.5 rounded text-[10px] font-medium border bg-emerald-500/10 text-emerald-300 border-emerald-500/30">лучший</span>}
                    </div>
                    <div className="text-[11px] text-slate-400">{c.employee.role}</div>
                </div>
                <div className="text-right shrink-0">
                    <div className={`text-xl font-black ${rank === 0 ? 'text-emerald-300' : 'text-slate-200'}`}>{c.percentage}%</div>
                    <div className="text-[10px] text-slate-500 font-mono">{c.total} / 115</div>
                </div>
            </div>
            <div className="space-y-1.5">
                {criteria.map((cr) => (
                    <div key={cr.label} className="flex items-center gap-2">
                        <span className="text-[10px] text-slate-500 w-44 shrink-0 truncate">{cr.label}</span>
                        <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                            <div className={`h-full ${cr.color}`} style={{ width: `${Math.max(0, (cr.value / cr.max) * 100)}%` }} />
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 w-8 text-right shrink-0">+{cr.value.toFixed(1)}</span>
                    </div>
                ))}
            </div>
            {c.notes.length > 0 && (
                <ul className="text-[11px] text-slate-400 space-y-0.5 list-disc list-inside">
                    {c.notes.map((n, i) => <li key={i}>{n}</li>)}
                </ul>
            )}
            <div className="text-[10px] text-slate-600 font-mono">{c.employee.email} · {c.employee.phone}</div>
        </div>
    );
}

export default function CourseworkPage() {
    const [listTab, setListTab] = useState<ListTab>('tasks');
    const [selectedTaskId, setSelectedTaskId] = useState<number>(KNOWLEDGE_BASE.tasks[0].id);
    const [selectedProjectId, setSelectedProjectId] = useState<number>(KNOWLEDGE_BASE.projects[0].id);
    const [params, setParams] = useState<SelectionParams>(DEFAULT_PARAMS);
    const [resultTab, setResultTab] = useState<ResultTab>('recs');

    // Первый анализ считается сразу — функции чистые, случайности нет
    const [view, setView] = useState<View>(() => ({
        mode: 'single',
        result: analyzeTask(KNOWLEDGE_BASE, KNOWLEDGE_BASE.tasks[0].id, DEFAULT_PARAMS),
    }));

    const selectedTask: Task | undefined = KNOWLEDGE_BASE.tasks.find((t) => t.id === selectedTaskId);
    const selectedProject: Project | undefined = KNOWLEDGE_BASE.projects.find((p) => p.id === selectedProjectId);

    const run = (mode: 'task' | 'project' | 'urgent' | 'team' | 'projectBalance') => {
        if (mode === 'task' && selectedTask) {
            setView({ mode: 'single', result: analyzeTask(KNOWLEDGE_BASE, selectedTask.id, params) });
        } else if (mode === 'project' && selectedProject) {
            setView({ mode: 'single', result: analyzeProject(KNOWLEDGE_BASE, selectedProject.id, params) });
        } else if (mode === 'urgent') {
            const { items, explanation } = analyzeUrgentTasks(KNOWLEDGE_BASE, params);
            setView({ mode: 'urgent', items, explanation });
        } else if (mode === 'team') {
            setView({ mode: 'single', result: teamBalance(KNOWLEDGE_BASE) });
        } else if (mode === 'projectBalance' && selectedProject) {
            setView({ mode: 'single', result: projectBalance(KNOWLEDGE_BASE, selectedProject.id) });
        }
        setResultTab('recs');
    };

    const single = view?.mode === 'single' ? view.result : null;
    const stats = single?.stats;

    const buttons = [
        { label: '🔍 Анализ задачи', action: () => run('task'), disabled: !selectedTask },
        { label: '📊 Анализ проекта', action: () => run('project'), disabled: !selectedProject },
        { label: '🚨 Срочные задачи', action: () => run('urgent'), disabled: false },
        { label: '⚖️ Баланс команды', action: () => run('team'), disabled: false },
        { label: '📦 Баланс проекта', action: () => run('projectBalance'), disabled: !selectedProject },
    ];

    return (
        <main className="flex-1 w-full max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="space-y-6">
                <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
                    <div>
                        <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-sky-400 to-emerald-400 bg-clip-text text-transparent">
                            СППР IT-отдела: экспертная система подбора исполнителей
                        </h1>
                        <p className="text-sm text-slate-400 mt-1">
                            Продукционные правила «ЕСЛИ–ТО» с <strong className="text-slate-200">прямым логическим выводом</strong> и взвешенной оценкой: навыки (≤50) + загрузка (≤30) + производительность (≤20) + бонус проекта (15) = <strong className="text-slate-200">% от 115</strong> · дата оценки {REFERENCE_DATE.split('-').reverse().join('.')}
                        </p>
                        <p className="text-xs mt-2">
                            <Link href="/" className="text-indigo-400 hover:text-indigo-300 transition-colors">← Все лабораторные</Link>
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 bg-slate-900/80 border border-slate-800 px-4 py-2 rounded-xl text-xs text-slate-300 shrink-0">
                        <span>Сотрудники: <strong className="text-slate-100">{KNOWLEDGE_BASE.employees.filter(e => e.isActive).length}</strong></span>
                        <span className="text-slate-600">|</span>
                        <span>Проекты: <strong className="text-slate-100">{KNOWLEDGE_BASE.projects.length}</strong></span>
                        <span className="text-slate-600">|</span>
                        <span>Задачи: <strong className="text-slate-100">{KNOWLEDGE_BASE.tasks.length}</strong></span>
                        <span className="text-slate-600">|</span>
                        <span>Правила: <strong className="text-slate-100">{KNOWLEDGE_BASE.rules.length}</strong></span>
                    </div>
                </header>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                    <div className="xl:col-span-8 space-y-6">
                        {/* Задачи и проекты */}
                        <section className="bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl overflow-hidden">
                            <div className="flex items-center gap-3 px-5 pt-4 pb-3 border-b border-slate-800/60">
                                <div className="flex gap-1 bg-slate-950/60 border border-slate-800 rounded-lg p-0.5">
                                    {(['tasks', 'projects'] as ListTab[]).map((tab) => (
                                        <button
                                            key={tab}
                                            onClick={() => setListTab(tab)}
                                            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                                                listTab === tab ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
                                            }`}
                                        >
                                            {tab === 'tasks' ? 'Задачи' : 'Проекты'}
                                        </button>
                                    ))}
                                </div>
                                <p className="text-[11px] text-slate-500">Выберите строку — объект анализа</p>
                            </div>
                            <div className="overflow-x-auto">
                                {listTab === 'tasks' ? (
                                    <table className="w-full text-xs">
                                        <thead>
                                            <tr className="text-left text-slate-500 border-b border-slate-800/60">
                                                <th className="px-4 py-2 font-medium">ID</th>
                                                <th className="px-4 py-2 font-medium">Название</th>
                                                <th className="px-4 py-2 font-medium">Приоритет</th>
                                                <th className="px-4 py-2 font-medium">Статус</th>
                                                <th className="px-4 py-2 font-medium">Дедлайн</th>
                                                <th className="px-4 py-2 font-medium">Проект</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {KNOWLEDGE_BASE.tasks.map((task) => {
                                                const urgency = urgencyOf(task.deadline, REFERENCE_DATE);
                                                const project = KNOWLEDGE_BASE.projects.find((p) => p.id === task.projectId);
                                                return (
                                                    <tr
                                                        key={task.id}
                                                        onClick={() => setSelectedTaskId(task.id)}
                                                        className={`cursor-pointer border-b border-slate-800/40 transition-colors ${
                                                            selectedTaskId === task.id ? 'bg-indigo-950/30' : 'hover:bg-slate-800/30'
                                                        }`}
                                                    >
                                                        <td className="px-4 py-2 font-mono text-slate-500">{task.id}</td>
                                                        <td className="px-4 py-2 text-slate-200">{task.title}</td>
                                                        <td className="px-4 py-2">
                                                            <span className={`px-1.5 py-0.5 rounded border text-[10px] ${PRIORITY_STYLE[task.priority]}`}>{PRIORITY_LABEL[task.priority]}</span>
                                                        </td>
                                                        <td className="px-4 py-2 text-slate-400">{STATUS_LABEL[task.status]}</td>
                                                        <td className="px-4 py-2">
                                                            <span className="text-slate-300">{task.deadline}</span>{' '}
                                                            <span className={`px-1.5 py-0.5 rounded border text-[10px] ${urgencyStyle(urgency.level)}`}>
                                                                {urgency.days < 0 ? `${urgency.days} дн.` : `−${urgency.days} дн.`}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-2 text-slate-400">{project?.name ?? '—'}</td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                ) : (
                                    <table className="w-full text-xs">
                                        <thead>
                                            <tr className="text-left text-slate-500 border-b border-slate-800/60">
                                                <th className="px-4 py-2 font-medium">ID</th>
                                                <th className="px-4 py-2 font-medium">Проект</th>
                                                <th className="px-4 py-2 font-medium">Требуемые навыки</th>
                                                <th className="px-4 py-2 font-medium">Команда</th>
                                                <th className="px-4 py-2 font-medium">Дедлайн</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {KNOWLEDGE_BASE.projects.map((project) => (
                                                <tr
                                                    key={project.id}
                                                    onClick={() => setSelectedProjectId(project.id)}
                                                    className={`cursor-pointer border-b border-slate-800/40 transition-colors ${
                                                        selectedProjectId === project.id ? 'bg-indigo-950/30' : 'hover:bg-slate-800/30'
                                                    }`}
                                                >
                                                    <td className="px-4 py-2 font-mono text-slate-500">{project.id}</td>
                                                    <td className="px-4 py-2 text-slate-200">{project.name}</td>
                                                    <td className="px-4 py-2 text-slate-400">{project.requiredSkills.join(', ')}</td>
                                                    <td className="px-4 py-2 text-slate-400">
                                                        {project.teamIds.length === 0
                                                            ? <span className="text-amber-400">не укомплектован</span>
                                                            : project.teamIds.map((id) => KNOWLEDGE_BASE.employees.find((e) => e.id === id)?.name.split(' ')[0]).join(', ')}
                                                    </td>
                                                    <td className="px-4 py-2 text-slate-400">{project.deadline}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                        </section>

                        {/* Виды анализа */}
                        <section className="bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl p-4">
                            <div className="flex flex-wrap gap-2">
                                {buttons.map((b) => (
                                    <button
                                        key={b.label}
                                        onClick={b.action}
                                        disabled={b.disabled}
                                        className="text-xs font-medium bg-slate-900 border border-slate-700 hover:border-indigo-500/60 hover:text-white text-slate-200 px-4 py-2.5 rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                    >
                                        {b.label}
                                    </button>
                                ))}
                            </div>
                        </section>

                        {/* Результаты */}
                        <section className="bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl overflow-hidden">
                            <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-800/60">
                                <div className="flex gap-1 bg-slate-950/60 border border-slate-800 rounded-lg p-0.5">
                                    {([['recs', '💡 Рекомендации'], ['expl', '🧠 Объяснение'], ['details', '📋 Детали']] as Array<[ResultTab, string]>).map(([tab, label]) => (
                                        <button
                                            key={tab}
                                            onClick={() => setResultTab(tab)}
                                            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                                                resultTab === tab ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
                                            }`}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                                {single && <span className="text-[11px] text-slate-500">{single.title}</span>}
                                {view?.mode === 'urgent' && <span className="text-[11px] text-slate-500">Срочные задачи</span>}
                            </div>
                            <div className="p-4 min-h-[220px]">
                                {!view && <p className="text-xs text-slate-500 italic">Выберите вид анализа.</p>}

                                {view?.mode === 'urgent' && resultTab === 'recs' && (
                                    <div className="space-y-3">
                                        {view.items.length === 0 && <p className="text-xs text-slate-500 italic">Срочных задач не найдено.</p>}
                                        {view.items.map(({ task, urgency, bestCandidate }) => (
                                            <div key={task.id} className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3 space-y-2">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className={`px-1.5 py-0.5 rounded border text-[10px] ${PRIORITY_STYLE[task.priority]}`}>{PRIORITY_LABEL[task.priority]}</span>
                                                    <span className={`px-1.5 py-0.5 rounded border text-[10px] ${urgencyStyle(urgency.level)}`}>{urgency.label}</span>
                                                    <span className="text-sm font-medium text-slate-200">{task.title}</span>
                                                    <span className="text-[11px] text-slate-500">до {task.deadline}</span>
                                                </div>
                                                <div className="text-xs text-slate-300">
                                                    {bestCandidate
                                                        ? <>Рекомендуется: <strong>{bestCandidate.employee.name}</strong> ({bestCandidate.percentage}%)</>
                                                        : <span className="text-amber-300">Кандидатов выше порога нет — требуется пересмотр требований.</span>}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {single && resultTab === 'recs' && (
                                    <>
                                        {single.recommendations.length > 0 && (
                                            <ul className="text-xs text-slate-200 space-y-1.5 mb-4 list-disc list-inside">
                                                {single.recommendations.map((r, i) => <li key={i}>{r}</li>)}
                                            </ul>
                                        )}
                                        {single.candidates.length > 0 && (
                                            <div className="space-y-2">
                                                {single.candidates.map((c, i) => <CandidateCard key={c.employee.id} c={c} rank={i} />)}
                                            </div>
                                        )}
                                        {single.candidates.length === 0 && stats === undefined && (
                                            <p className="text-xs text-amber-300 italic">Подходящих кандидатов не найдено — см. вкладку «Объяснение».</p>
                                        )}

                                        {stats && 'bands' in stats && (
                                            <div className="space-y-3">
                                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                                    {stats.bands.map((band) => (
                                                        <div key={band.label} className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 text-center">
                                                            <div className="text-lg font-black text-slate-100">{band.employees.length}</div>
                                                            <div className="text-[10px] text-slate-400 uppercase">{band.label}</div>
                                                            <div className="text-[10px] text-slate-500 mt-1">{band.employees.map((e) => e.name.split(' ')[0]).join(', ') || '—'}</div>
                                                        </div>
                                                    ))}
                                                </div>
                                                <div className="text-xs text-slate-400">
                                                    Средняя загрузка <strong className="text-slate-200">{stats.averageWorkload}%</strong>, средняя производительность{' '}
                                                    <strong className="text-slate-200">{stats.averagePerformance}</strong>, открыто{' '}
                                                    <strong className="text-slate-200">{stats.openHours} ч</strong> работ.
                                                    {stats.skillGaps.length > 0
                                                        ? <> Пробелы навыков: <strong className="text-amber-300">{stats.skillGaps.join(', ')}</strong>.</>
                                                        : <> Пробелов по навыкам нет.</>}
                                                </div>
                                            </div>
                                        )}

                                        {stats && 'coverage' in stats && (
                                            <div className="space-y-3">
                                                <div className="space-y-1.5">
                                                    {stats.coverage.map((c) => (
                                                        <div key={c.skill} className="flex items-center gap-2 text-xs">
                                                            <span className="w-28 shrink-0 text-slate-300">{c.skill}</span>
                                                            {c.covered
                                                                ? <span className="text-emerald-300 text-[11px]">✓ {c.by.join(', ')}</span>
                                                                : <span className="text-red-300 text-[11px]">✗ нет в команде</span>}
                                                        </div>
                                                    ))}
                                                </div>
                                                <div className="text-xs text-slate-400">
                                                    Открыто задач: <strong className="text-slate-200">{stats.openTasks}</strong> ({stats.openHours} ч), рекомендуемая численность:{' '}
                                                    <strong className="text-slate-200">{stats.suggestedHeadcount} чел.</strong>
                                                </div>
                                            </div>
                                        )}
                                    </>
                                )}

                                {resultTab === 'expl' && (
                                    <ol className="text-xs text-slate-300 space-y-1.5 list-decimal list-inside leading-relaxed">
                                        {(view?.mode === 'urgent' ? view.explanation : single?.explanation ?? []).map((line, i) => (
                                            <li key={i}>{line}</li>
                                        ))}
                                    </ol>
                                )}

                                {single && resultTab === 'details' && (
                                    <div className="space-y-4">
                                        {single.task && (
                                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                                                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                                                    <div className="text-lg font-black text-slate-100">{single.task.estimatedHours} ч</div>
                                                    <div className="text-[10px] text-slate-400 uppercase">оценка трудоёмкости</div>
                                                </div>
                                                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                                                    <div className="text-lg font-black text-slate-100">{single.task ? estimateComplexity(single.task).score.toFixed(1) : '—'}</div>
                                                    <div className="text-[10px] text-slate-400 uppercase">сложность / 10</div>
                                                </div>
                                                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                                                    <div className="text-lg font-black text-slate-100">{single.task ? daysUntil(single.task.deadline, REFERENCE_DATE) : '—'}</div>
                                                    <div className="text-[10px] text-slate-400 uppercase">дней до дедлайна</div>
                                                </div>
                                                <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3">
                                                    <div className="text-lg font-black text-slate-100">{single.task?.dependencies.length ?? 0}</div>
                                                    <div className="text-[10px] text-slate-400 uppercase">зависимостей</div>
                                                </div>
                                            </div>
                                        )}
                                        <div>
                                            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">Базовые факты</h4>
                                            <div className="flex flex-wrap gap-1">
                                                {single.baseFacts.map((f) => (
                                                    <span key={f} className="px-2 py-0.5 rounded bg-slate-800/60 text-slate-300 text-[10px] font-mono">{f}</span>
                                                ))}
                                            </div>
                                        </div>
                                        <div>
                                            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">Выведенные факты (прямой вывод)</h4>
                                            <div className="flex flex-wrap gap-1">
                                                {single.derivedFacts.length === 0 && <span className="text-[11px] text-slate-600 italic">нет</span>}
                                                {single.derivedFacts.map((f) => (
                                                    <span key={f} className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 text-[10px] font-mono">{f}</span>
                                                ))}
                                            </div>
                                        </div>
                                        <div>
                                            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">Сработавшие правила</h4>
                                            <div className="space-y-1.5">
                                                {single.firedRules.length === 0 && <span className="text-[11px] text-slate-600 italic">ни одного правила не сработало</span>}
                                                {single.firedRules.map((rule) => (
                                                    <div key={rule.id} className="bg-slate-950/60 border border-slate-800 rounded-lg p-2.5 text-xs">
                                                        <div className="flex items-center gap-2">
                                                            <span className="font-mono text-slate-500">№{rule.id}</span>
                                                            <span className="font-medium text-slate-200">{rule.name}</span>
                                                            <span className="px-1.5 py-0.5 rounded border text-[10px] bg-slate-800/60 text-slate-400 border-slate-700">вес {rule.weight}</span>
                                                        </div>
                                                        <div className="text-[11px] text-slate-400 mt-1">
                                                            ЕСЛИ {rule.if.join(' И ')} → ТО {rule.then}
                                                        </div>
                                                        <div className="text-[11px] text-slate-500 mt-0.5">{rule.explanation}</div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>

                    {/* Правая колонка */}
                    <div className="xl:col-span-4 space-y-6">
                        <section className="bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl p-5 space-y-4">
                            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">Параметры выбора</h3>
                            <label className="block text-xs text-slate-300 space-y-1.5">
                                <span className="flex justify-between">
                                    Мин. совпадение навыков: <strong className="text-sky-300 font-mono">{params.minSkillMatch}%</strong>
                                </span>
                                <input type="range" min={0} max={100} step={5} value={params.minSkillMatch}
                                    onChange={(e) => setParams((p) => ({ ...p, minSkillMatch: Number(e.target.value) }))}
                                    className="w-full accent-indigo-500" />
                            </label>
                            <label className="block text-xs text-slate-300 space-y-1.5">
                                <span className="flex justify-between">
                                    Максимум рекомендаций: <strong className="text-sky-300 font-mono">{params.maxRecommendations}</strong>
                                </span>
                                <input type="range" min={1} max={8} step={1} value={params.maxRecommendations}
                                    onChange={(e) => setParams((p) => ({ ...p, maxRecommendations: Number(e.target.value) }))}
                                    className="w-full accent-indigo-500" />
                            </label>
                            {([
                                ['prioritizeLowWorkload', 'Приоритет наименее загруженным'],
                                ['considerCurrentProject', 'Учитывать текущий проект'],
                                ['preferHigherPerformance', 'Предпочитать производительных'],
                                ['balanceWorkload', 'Балансировать загрузку (tie-break)'],
                            ] as Array<[keyof SelectionParams, string]>).map(([key, label]) => (
                                <label key={key} className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                                    <input type="checkbox"
                                        checked={Boolean(params[key])}
                                        onChange={(e) => setParams((p) => ({ ...p, [key]: e.target.checked }))}
                                        className="accent-indigo-500" />
                                    {label}
                                </label>
                            ))}
                            <p className="text-[11px] text-slate-600">Параметры применяются при следующем анализе.</p>
                        </section>

                        <section className="bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl p-5 space-y-2.5">
                            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">Состав отдела</h3>
                            {KNOWLEDGE_BASE.employees.filter((e) => e.isActive).map((e) => (
                                <div key={e.id} className="flex items-center justify-between gap-2 text-xs">
                                    <div className="min-w-0">
                                        <div className="text-slate-200 truncate">{e.name}</div>
                                        <div className="text-[10px] text-slate-500 truncate">{e.role}</div>
                                    </div>
                                    <WorkloadBar workload={e.workload} />
                                </div>
                            ))}
                        </section>

                        <section className="bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl p-5 space-y-3">
                            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">База знаний</h3>
                            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                                {KNOWLEDGE_BASE.rules.map((rule) => (
                                    <div key={rule.id} className="text-[11px] bg-slate-950/60 border border-slate-800/80 rounded-lg p-2">
                                        <span className="font-mono text-slate-500">№{rule.id}</span>{' '}
                                        <span className="text-slate-300">{rule.name}</span>
                                        <span className="text-slate-600"> (вес {rule.weight})</span>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </div>
                </div>
            </div>
        </main>
    );
}
