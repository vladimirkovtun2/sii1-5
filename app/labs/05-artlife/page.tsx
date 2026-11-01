'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
    createWorld,
    stepWorld,
    WORLD_H,
    WORLD_W,
    MAX_HEALTH,
    type Agent,
    type World,
} from './world';

const DEFAULTS = { phagocytes: 6, bacteria: 25, glucose: 50 };

const ACTION_LABELS: Record<string, string> = {
    turnLeft: 'поворот влево',
    turnRight: 'поворот вправо',
    move: 'шаг вперёд',
    eat: 'поедание',
};

const NEURON_LABELS = ['поворот влево', 'поворот вправо', 'шаг вперёд', 'поедание'];

export default function ArtlifePage() {
    // Мир не создаётся на сервере: Math.random запрещён при пререндере
    const [world, setWorld] = useState<World | null>(null);
    const [params, setParams] = useState(DEFAULTS);
    const [running, setRunning] = useState(true);
    const [speed, setSpeed] = useState(50);
    const [selectedId, setSelectedId] = useState<number | null>(null);

    useEffect(() => {
        const timer = setTimeout(() => setWorld(createWorld(DEFAULTS)), 0);
        return () => clearTimeout(timer);
    }, []);

    const active = running && world !== null;

    // Автотакт мира
    useEffect(() => {
        if (!active) return;
        const timer = setTimeout(() => setWorld((prev) => (prev ? stepWorld(prev) : prev)), speed);
        return () => clearTimeout(timer);
    }, [active, world?.stats.tick, speed]);

    const recreate = () => {
        setWorld(createWorld(params));
        setSelectedId(null);
        setRunning(true);
    };

    const stepOnce = () => {
        if (!world) return;
        setRunning(false);
        setWorld((prev) => (prev ? stepWorld(prev) : prev));
    };

    const selected: Agent | null =
        world?.agents.find((a) => a.id === selectedId) ?? null;

    const toggleSelect = (id: number) => {
        setSelectedId((prev) => (prev === id ? null : id));
    };

    return (
        <main className="flex-1 w-full max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="space-y-6">
                <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
                    <div>
                        <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-sky-400 to-emerald-400 bg-clip-text text-transparent">
                            Искусственная жизнь (ЛР №5–8): агенты с нейроконтроллером
                        </h1>
                        <p className="text-sm text-slate-400 mt-1">
                            Фагоциты едят бактерий (глюкоза даёт в 4 раза меньше энергии), бактерии — только глюкозу · решения принимает однослойная ИНС без активации: <strong className="text-slate-200">4 нейрона × 12 входов, y = k·p, k = 1</strong> · у агента есть здоровье и координаты x, y
                        </p>
                        <p className="text-xs mt-2">
                            <Link href="/" className="text-indigo-400 hover:text-indigo-300 transition-colors">← Все лабораторные</Link>
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 bg-slate-900/80 border border-slate-800 px-4 py-2 rounded-xl text-xs text-slate-300 shrink-0">
                        <span>Такт: <strong className="text-slate-100">{world?.stats.tick ?? '—'}</strong></span>
                        <span className="text-slate-600">|</span>
                        <span className="text-sky-300">фагоциты: <strong>{world?.stats.phagocytesAlive ?? '—'}</strong></span>
                        <span className="text-amber-300">бактерии: <strong>{world?.stats.bacteriaAlive ?? '—'}</strong></span>
                        <span className="text-emerald-300">глюкоза: <strong>{world?.stats.glucoseCount ?? '—'}</strong></span>
                        <span className="text-slate-600">|</span>
                        <span>
                            {world === null ? (
                                <span className="text-slate-400">загрузка</span>
                            ) : active ? (
                                <span className="text-sky-400 font-medium">живёт ▶</span>
                            ) : (
                                <span className="text-amber-400 font-medium">на паузе</span>
                            )}
                        </span>
                    </div>
                </header>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                    {/* Мир */}
                    <section className="xl:col-span-8 bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-800/60">
                            <div>
                                <h2 className="text-lg font-semibold text-slate-200 flex items-center gap-2">
                                    <span>🦠</span> Виртуальный мир
                                </h2>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                    Кольцо вокруг агента — здоровье (зелёное → красное) · клик по агенту — инспектор с матрицей весов его контроллера
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <button
                                    onClick={() => setRunning((r) => !r)}
                                    disabled={!world}
                                    className="text-xs font-medium bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    {active ? '⏸ Пауза' : '▶ Авто'}
                                </button>
                                <button
                                    onClick={stepOnce}
                                    disabled={!world}
                                    className="text-xs font-medium bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    Шаг ▸
                                </button>
                                <button
                                    onClick={recreate}
                                    className="text-xs font-medium bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 px-3 py-1.5 rounded-lg transition-colors"
                                >
                                    ⟲ Пересоздать мир
                                </button>
                            </div>
                        </div>

                        <div
                            className="relative"
                            style={{
                                backgroundImage: 'radial-gradient(circle, rgba(148,163,184,0.1) 1px, transparent 1px)',
                                backgroundSize: '24px 24px',
                            }}
                        >
                            {!world ? (
                                <div className="flex items-center justify-center text-sm text-slate-500" style={{ height: WORLD_H / 2 }}>
                                    Создаю мир…
                                </div>
                            ) : (
                                <svg viewBox={`0 0 ${WORLD_W} ${WORLD_H}`} className="w-full h-auto block select-none" onClick={() => setSelectedId(null)}>
                                    {/* Глюкоза */}
                                    {world.glucose.map((g) => (
                                        <circle key={`g-${g.id}`} cx={g.x} cy={g.y} r={3} fill="#34d399" opacity={0.9} />
                                    ))}

                                    {/* Агенты */}
                                    {world.agents.map((a) => {
                                        const isSelected = a.id === selectedId;
                                        const frac = Math.max(0, Math.min(1, a.health / MAX_HEALTH));
                                        const circumference = 2 * Math.PI * 15;
                                        return (
                                            <g key={`a-${a.id}`} onClick={(e) => { e.stopPropagation(); toggleSelect(a.id); }} style={{ cursor: 'pointer' }}>
                                                {isSelected && (
                                                    <circle cx={a.x} cy={a.y} r={19} fill="none" stroke="#818cf8" strokeWidth={1.6} strokeDasharray="3 3" />
                                                )}
                                                <circle
                                                    cx={a.x}
                                                    cy={a.y}
                                                    r={15}
                                                    fill="none"
                                                    stroke={frac > 0.5 ? '#34d399' : frac > 0.25 ? '#fbbf24' : '#f87171'}
                                                    strokeWidth={2}
                                                    strokeDasharray={`${frac * circumference} ${circumference}`}
                                                    transform={`rotate(-90 ${a.x} ${a.y})`}
                                                    opacity={0.85}
                                                />
                                                <circle
                                                    cx={a.x}
                                                    cy={a.y}
                                                    r={a.kind === 'phagocyte' ? 10 : 6}
                                                    fill={a.kind === 'phagocyte' ? '#60a5fa' : '#fbbf24'}
                                                    stroke="#0f172a"
                                                    strokeWidth={1.8}
                                                />
                                                <line
                                                    x1={a.x}
                                                    y1={a.y}
                                                    x2={a.x + Math.cos(a.angle) * (a.kind === 'phagocyte' ? 13 : 9)}
                                                    y2={a.y + Math.sin(a.angle) * (a.kind === 'phagocyte' ? 13 : 9)}
                                                    stroke="#0f172a"
                                                    strokeWidth={1.6}
                                                />
                                            </g>
                                        );
                                    })}
                                </svg>
                            )}
                        </div>
                    </section>

                    {/* Панели */}
                    <div className="xl:col-span-4 space-y-6">
                        {/* Инспектор агента */}
                        <section className="bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl p-5 space-y-3">
                            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">Инспектор агента</h3>
                            {!selected ? (
                                <p className="text-xs text-slate-500 italic">
                                    Кликните по агенту на поле — здесь появятся его параметры и матрица весов нейроконтроллера (4 нейрона × 12 входов).
                                </p>
                            ) : (
                                <>
                                    <div className="text-xs text-slate-300 space-y-1">
                                        <div>Тип: <strong className={selected.kind === 'phagocyte' ? 'text-sky-300' : 'text-amber-300'}>
                                            {selected.kind === 'phagocyte' ? 'фагоцит' : 'бактерия'}
                                        </strong></div>
                                        <div>Здоровье: <strong className="text-slate-100">{selected.health.toFixed(1)}</strong> · Координаты: <strong className="text-slate-100">({selected.x.toFixed(0)}; {selected.y.toFixed(0)})</strong></div>
                                        <div>Действия: {Object.entries(selected.actionCounts).map(([k, v]) => `${ACTION_LABELS[k]}: ${v}`).join(' · ')}</div>
                                    </div>
                                    <div className="space-y-1.5">
                                        {selected.controller.weights.map((row, i) => (
                                            <div key={`w-${i}`} className="flex items-center gap-2">
                                                <span className="text-[10px] text-slate-500 w-24 shrink-0 text-right truncate" title={NEURON_LABELS[i]}>
                                                    {NEURON_LABELS[i]}
                                                </span>
                                                <div className="flex gap-0.5 flex-1">
                                                    {row.map((w, j) => (
                                                        <span
                                                            key={`c-${j}`}
                                                            title={`w[${i}][${j}] = ${w.toFixed(2)}`}
                                                            className="h-4 flex-1 rounded-sm"
                                                            style={{
                                                                backgroundColor:
                                                                    w >= 0
                                                                        ? `rgba(99, 102, 241, ${Math.min(1, 0.15 + Math.abs(w) / 2.5)})`
                                                                        : `rgba(244, 63, 94, ${Math.min(1, 0.15 + Math.abs(w) / 2.5)})`,
                                                            }}
                                                        />
                                                    ))}
                                                </div>
                                            </div>
                                        ))}
                                        <p className="text-[10px] text-slate-600 pt-1">Строка — нейрон (действие), столбцы — входы x1–x12 (см. схему ниже). Индиго — положительный вес, розовый — отрицательный.</p>
                                    </div>
                                </>
                            )}
                        </section>

                        {/* 12 входов контроллера */}
                        <section className="bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl p-5 space-y-3">
                            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">12 входов нейроконтроллера (рис. 15)</h3>
                            <p className="text-[11px] text-slate-500 leading-relaxed">
                                Пространство вокруг агента делится на три направления относительно его взгляда: перед и по 120° с каждого бока.
                                На все 4 нейрона подаются одни и те же 12 сигналов:
                            </p>
                            <div className="text-xs text-slate-300 space-y-2">
                                {[
                                    ['x1–x3', 'перед', 'бактерия, фагоцит, глюкоза'],
                                    ['x4–x6', 'слева', 'бактерия, фагоцит, глюкоза'],
                                    ['x7–x9', 'справа', 'бактерия, фагоцит, глюкоза'],
                                ].map(([range, dir, entities]) => (
                                    <div key={range} className="flex gap-2 items-start">
                                        <code className="text-[10px] font-mono bg-slate-950 border border-slate-800 px-1.5 py-0.5 rounded text-sky-300 shrink-0">{range}</code>
                                        <span className="text-slate-400 shrink-0 w-14">{dir}:</span>
                                        <span className="text-slate-300">{entities}</span>
                                    </div>
                                ))}
                                <div className="flex gap-2 items-start">
                                    <code className="text-[10px] font-mono bg-slate-950 border border-slate-800 px-1.5 py-0.5 rounded text-sky-300 shrink-0">x10–x12</code>
                                    <span className="text-slate-400 shrink-0 w-14">близость:</span>
                                    <span className="text-slate-300">ближайшей бактерии, ближайшего фагоцита, ближайшей глюкозы (0–1, зона 24 px)</span>
                                </div>
                            </div>
                            <ul className="text-[11px] text-slate-500 space-y-1.5 leading-relaxed border-t border-slate-800/60 pt-3">
                                <li>Каналы x1–x9 — яркость ближайшей сущности данного типа в секторе (0–1, дальность 180 px); у бактерий каналы фагоцита — сигнал опасности.</li>
                                <li><strong className="text-slate-400">Пища</strong>: фагоцита — бактерии и глюкоза (в 4 раза меньше энергии), бактерий — только глюкоза.</li>
                                <li><strong className="text-slate-400">Поедание</strong> срабатывает только при совпадении двух факторов: нейрон «поедание» выиграл спор нейронов и в зоне близости (18 px) находится еда.</li>
                            </ul>
                        </section>

                        {/* Параметры мира */}
                        <section className="bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl p-5 space-y-4">
                            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">Параметры мира</h3>

                            <label className="block text-xs text-slate-300 space-y-1.5">
                                <span className="flex justify-between">
                                    Фагоциты: <strong className="text-sky-300 font-mono">{params.phagocytes}</strong>
                                </span>
                                <input type="range" min={2} max={15} step={1} value={params.phagocytes}
                                    onChange={(e) => setParams((p) => ({ ...p, phagocytes: Number(e.target.value) }))}
                                    className="w-full accent-indigo-500" />
                            </label>
                            <label className="block text-xs text-slate-300 space-y-1.5">
                                <span className="flex justify-between">
                                    Бактерии: <strong className="text-sky-300 font-mono">{params.bacteria}</strong>
                                </span>
                                <input type="range" min={10} max={60} step={5} value={params.bacteria}
                                    onChange={(e) => setParams((p) => ({ ...p, bacteria: Number(e.target.value) }))}
                                    className="w-full accent-indigo-500" />
                            </label>
                            <label className="block text-xs text-slate-300 space-y-1.5">
                                <span className="flex justify-between">
                                    Глюкоза: <strong className="text-sky-300 font-mono">{params.glucose}</strong>
                                </span>
                                <input type="range" min={20} max={100} step={10} value={params.glucose}
                                    onChange={(e) => setParams((p) => ({ ...p, glucose: Number(e.target.value) }))}
                                    className="w-full accent-indigo-500" />
                            </label>
                            <label className="block text-xs text-slate-300 space-y-1.5">
                                <span className="flex justify-between">
                                    Скорость: <strong className="text-sky-300 font-mono">{speed} мс/такт</strong>
                                </span>
                                <input type="range" min={20} max={500} step={10} value={speed}
                                    onChange={(e) => setSpeed(Number(e.target.value))}
                                    className="w-full accent-indigo-500" />
                            </label>

                            <button onClick={recreate}
                                className="w-full text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-2 rounded-lg transition-colors">
                                ⟲ Пересоздать мир
                            </button>
                            {world && (
                                <p className="text-[11px] text-slate-500 leading-relaxed">
                                    Съедено бактерий: <strong className="text-slate-300">{world.stats.eatenBacteria}</strong> · глюкозы:{' '}
                                    <strong className="text-slate-300">{world.stats.eatenGlucose}</strong> · умерло от голода:{' '}
                                    <strong className="text-slate-300">{world.stats.starved}</strong> · рождено: фагоцитов{' '}
                                    <strong className="text-slate-300">{world.stats.birthsPhagocytes}</strong>, бактерий{' '}
                                    <strong className="text-slate-300">{world.stats.birthsBacteria}</strong>
                                </p>
                            )}
                        </section>

                        {/* Описание */}
                        <section className="bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl p-5 space-y-3">
                            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">Устройство агента</h3>
                            <ul className="text-xs text-slate-300 space-y-2 leading-relaxed list-disc list-inside">
                                <li>Действия: поворот влево, поворот вправо, шаг вперёд, поедание (шаг к цели + попытка съесть её в зоне близости).</li>
                                <li>Контроллер: 4 нейрона по 12 входов, линейная активация y = k·p, k = 1; выбирается нейрон с максимальным выходом.</li>
                                <li>Параметры агента: здоровье, координаты x, y, направление.</li>
                                <li>Поедание возможно только при совпадении двух факторов: ИНС выдала сигнал «поесть» и еда находится в зоне близости.</li>
                                <li>Размножение при здоровье выше порога: потомок получает мутированную копию ИНС родителя и половину его здоровья.</li>
                                <li>Фагоциты едят бактерий и глюкозу (в 4 раза меньше энергии), бактерии — только глюкозу; бактерии генерируются случайно и живут, пока их не съедят.</li>
                            </ul>
                        </section>
                    </div>
                </div>
            </div>
        </main>
    );
}
