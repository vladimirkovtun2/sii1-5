'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
    initPopulation,
    isConverged,
    matyas,
    nextGeneration,
    type GaOptions,
    type GaState,
    type SelectionType,
} from './genetic';

const MAX_GEN = 200;
const GRID = 48;

const DOMAIN_MIN = -10;
const DOMAIN_MAX = 10;
const F_MAX = 100; // максимум Матьяса на области: f(10, −10) = 100

// Область построения (вид сверху, из оси Z): plotX0/plotY0 — левый верхний угол квадрата
const PLOT_X0 = 44;
const PLOT_Y0 = 14;
const PLOT_SIZE = 552;
const VIEW_W = 640;
const VIEW_H = 620;

const DEFAULTS = {
    popSize: 40,
    bitsPerGene: 14,
    crossoverProb: 0.9,
    mutationProb: 0.02,
    selection: 'roulette' as SelectionType,
    elitism: true,
};

const toPxX = (x: number) => PLOT_X0 + ((x - DOMAIN_MIN) / (DOMAIN_MAX - DOMAIN_MIN)) * PLOT_SIZE;
const toPxY = (y: number) => PLOT_Y0 + (1 - (y - DOMAIN_MIN) / (DOMAIN_MAX - DOMAIN_MIN)) * PLOT_SIZE;

// Палитра ландшафта: низины → изумруд, высоты → янтарь
const STOPS: Array<[number, [number, number, number]]> = [
    [0, [52, 211, 153]],
    [0.35, [14, 165, 233]],
    [0.7, [99, 102, 241]],
    [1, [245, 158, 11]],
];

function landscapeColor(t: number): string {
    const clamped = Math.min(1, Math.max(0, t));
    for (let i = 1; i < STOPS.length; i++) {
        if (clamped <= STOPS[i][0]) {
            const [t0, c0] = STOPS[i - 1];
            const [t1, c1] = STOPS[i];
            const k = (clamped - t0) / (t1 - t0);
            const mix = c0.map((v, j) => Math.round(v + (c1[j] - v) * k));
            return `rgb(${mix[0]},${mix[1]},${mix[2]})`;
        }
    }
    return 'rgb(245,158,11)';
}

interface Cell {
    x: number;
    y: number;
    fill: string;
}

export default function GeneticPage() {
    const [params, setParams] = useState(DEFAULTS);
    // Начальная популяция не генерируется на сервере: Math.random запрещён при пререндере
    const [ga, setGa] = useState<GaState | null>(null);
    const [running, setRunning] = useState(true);
    const [speed, setSpeed] = useState(400);
    const [showTarget, setShowTarget] = useState(true);

    const gaOptions: GaOptions = useMemo(
        () => ({
            min: DOMAIN_MIN,
            max: DOMAIN_MAX,
            bitsPerGene: params.bitsPerGene,
            popSize: params.popSize,
            crossoverProb: params.crossoverProb,
            mutationProb: params.mutationProb,
            selection: params.selection,
            elitism: params.elitism,
        }),
        [params]
    );

    useEffect(() => {
        const opts: GaOptions = {
            min: DOMAIN_MIN,
            max: DOMAIN_MAX,
            bitsPerGene: DEFAULTS.bitsPerGene,
            popSize: DEFAULTS.popSize,
            crossoverProb: DEFAULTS.crossoverProb,
            mutationProb: DEFAULTS.mutationProb,
            selection: DEFAULTS.selection,
            elitism: DEFAULTS.elitism,
        };
        const timer = setTimeout(() => setGa(initPopulation(opts)), 0);
        return () => clearTimeout(timer);
    }, []);

    const done = ga !== null && (isConverged(ga) || ga.generation >= MAX_GEN);
    const active = running && ga !== null && !done;

    // Автопроигрывание эволюции
    useEffect(() => {
        if (!active) return;
        const timer = setTimeout(() => setGa((prev) => (prev ? nextGeneration(prev, gaOptions) : prev)), speed);
        return () => clearTimeout(timer);
    }, [active, ga?.generation, speed, gaOptions]);

    // Тепловая карта функции — не меняется, считается один раз
    const heatmap = useMemo<Cell[]>(() => {
        const cells: Cell[] = [];
        const cellSize = PLOT_SIZE / GRID;
        for (let i = 0; i < GRID; i++) {
            for (let j = 0; j < GRID; j++) {
                const wx = DOMAIN_MIN + ((i + 0.5) / GRID) * (DOMAIN_MAX - DOMAIN_MIN);
                const wy = DOMAIN_MAX - ((j + 0.5) / GRID) * (DOMAIN_MAX - DOMAIN_MIN);
                const f = matyas(wx, wy);
                cells.push({
                    x: PLOT_X0 + i * cellSize,
                    y: PLOT_Y0 + j * cellSize,
                    fill: landscapeColor(f / F_MAX),
                });
            }
        }
        return cells;
    }, []);

    const newPopulation = () => {
        setGa(initPopulation(gaOptions));
        setRunning(true);
    };

    const stepOnce = () => {
        if (!ga) return;
        setRunning(false);
        setGa((prev) => (prev ? nextGeneration(prev, gaOptions) : prev));
    };

    const runToEnd = () => {
        if (!ga) return;
        setRunning(false);
        setGa((prev) => {
            if (!prev) return prev;
            let s = prev;
            let guard = 0;
            while (!isConverged(s) && s.generation < MAX_GEN && guard < MAX_GEN) {
                s = nextGeneration(s, gaOptions);
                guard++;
            }
            return s;
        });
    };

    const formatF = (f: number) => (f < 1e-4 ? f.toExponential(2) : f.toFixed(4));

    const statusText = !ga
        ? 'Генерирую популяцию…'
        : isConverged(ga)
            ? `Сошёлся на поколении ${ga.generation}`
            : ga.generation >= MAX_GEN
                ? `Лимит ${MAX_GEN} поколений`
                : `Поколение ${ga.generation}`;

    const bestIndividual = ga
        ? ga.population.find((ind) => matyas(ind.x, ind.y) === ga.bestF) ?? ga.population[0]
        : null;

    return (
        <main className="flex-1 w-full max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="space-y-6">
                <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
                    <div>
                        <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-sky-400 to-emerald-400 bg-clip-text text-transparent">
                            Генетический алгоритм: поиск экстремума
                        </h1>
                        <p className="text-sm text-slate-400 mt-1">
                            Целевая функция Матьяса: <strong className="text-slate-200">f(x, y) = 0,26(x² + y²) − 0,48·x·y</strong> на области [−10; 10]² · глобальный минимум <strong className="text-slate-200">f(0, 0) = 0</strong> · популяция <strong className="text-slate-200">{ga ? ga.population.length : params.popSize} особей</strong>, хромосома — {params.bitsPerGene * 2} бит
                        </p>
                        <p className="text-xs mt-2">
                            <Link href="/" className="text-indigo-400 hover:text-indigo-300 transition-colors">← Все лабораторные</Link>
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 bg-slate-900/80 border border-slate-800 px-4 py-2 rounded-xl text-xs text-slate-300 shrink-0">
                        <span>{statusText}</span>
                        <span className="text-slate-600">|</span>
                        <span>лучший f: <strong className="text-slate-100">{ga ? formatF(ga.bestF) : '—'}</strong></span>
                        <span className="text-slate-600">|</span>
                        <span>средний f: <strong className="text-slate-100">{ga ? formatF(ga.avgF) : '—'}</strong></span>
                        <span className="text-slate-600">|</span>
                        <span>
                            {!ga ? (
                                <span className="text-slate-400">загрузка</span>
                            ) : done ? (
                                <span className="text-emerald-400 font-medium">стабильно ✓</span>
                            ) : active ? (
                                <span className="text-sky-400 font-medium">эволюция ▶</span>
                            ) : (
                                <span className="text-amber-400 font-medium">на паузе</span>
                            )}
                        </span>
                    </div>
                </header>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                    {/* Ландшафт + особи, вид сверху */}
                    <section className="xl:col-span-8 bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-800/60">
                            <div>
                                <h2 className="text-lg font-semibold text-slate-200 flex items-center gap-2">
                                    <span>🗺️</span> Ландшафт функции и особи (вид сверху, из оси Z)
                                </h2>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                    Тепловая карта f(x, y) · янтарные точки — особи популяции · зелёное кольцо — лучшая особь · пунктир — точка минимума (0; 0)
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <button
                                    onClick={() => setRunning((r) => !r)}
                                    disabled={!ga || done}
                                    className="text-xs font-medium bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    {active ? '⏸ Пауза' : '▶ Авто'}
                                </button>
                                <button
                                    onClick={stepOnce}
                                    disabled={!ga || done}
                                    className="text-xs font-medium bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    Шаг ▸
                                </button>
                                <button
                                    onClick={runToEnd}
                                    disabled={!ga || done}
                                    className="text-xs font-medium bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    ⏭ К концу
                                </button>
                                <button
                                    onClick={newPopulation}
                                    disabled={!ga}
                                    className="text-xs font-medium bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    ⟲ Новая популяция
                                </button>
                            </div>
                        </div>

                        <div className="p-2">
                            {!ga ? (
                                <div className="flex items-center justify-center text-sm text-slate-500" style={{ height: VIEW_H / 2 }}>
                                    Генерирую популяцию…
                                </div>
                            ) : (
                                <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="w-full h-auto block select-none">
                                    {/* Тепловая карта */}
                                    {heatmap.map((cell, i) => {
                                        const cellSize = PLOT_SIZE / GRID;
                                        return <rect key={`cell-${i}`} x={cell.x} y={cell.y} width={cellSize + 0.5} height={cellSize + 0.5} fill={cell.fill} opacity={0.5} />;
                                    })}

                                    {/* Рамка и оси */}
                                    <rect x={PLOT_X0} y={PLOT_Y0} width={PLOT_SIZE} height={PLOT_SIZE} fill="none" stroke="#334155" strokeWidth={1.2} />
                                    {[-10, 0, 10].map((v) => (
                                        <g key={`tick-${v}`}>
                                            <line x1={toPxX(v)} y1={PLOT_Y0 + PLOT_SIZE} x2={toPxX(v)} y2={PLOT_Y0 + PLOT_SIZE + 5} stroke="#475569" strokeWidth={1} />
                                            <text x={toPxX(v)} y={PLOT_Y0 + PLOT_SIZE + 18} textAnchor="middle" fontSize={11} fill="#94a3b8">{v}</text>
                                            <line x1={PLOT_X0 - 5} y1={toPxY(v)} x2={PLOT_X0} y2={toPxY(v)} stroke="#475569" strokeWidth={1} />
                                            <text x={PLOT_X0 - 9} y={toPxY(v) + 4} textAnchor="end" fontSize={11} fill="#94a3b8">{v}</text>
                                        </g>
                                    ))}
                                    <text x={PLOT_X0 + PLOT_SIZE / 2} y={VIEW_H - 6} textAnchor="middle" fontSize={11} fill="#64748b">x</text>
                                    <text x={14} y={PLOT_Y0 + PLOT_SIZE / 2} textAnchor="middle" fontSize={11} fill="#64748b" transform={`rotate(-90 14 ${PLOT_Y0 + PLOT_SIZE / 2})`}>y</text>

                                    {/* Точка минимума (0; 0) */}
                                    {showTarget && (
                                        <g>
                                            <circle cx={toPxX(0)} cy={toPxY(0)} r={10} fill="none" stroke="#34d399" strokeWidth={1.4} strokeDasharray="3 3" opacity={0.8} />
                                            <text x={toPxX(0) + 14} y={toPxY(0) - 10} fontSize={10} fill="#34d399" style={{ paintOrder: 'stroke', stroke: '#020617', strokeWidth: 3 }}>
                                                min (0; 0)
                                            </text>
                                        </g>
                                    )}

                                    {/* Связь лучшей особи с минимумом */}
                                    {bestIndividual && (
                                        <line
                                            x1={toPxX(bestIndividual.x)}
                                            y1={toPxY(bestIndividual.y)}
                                            x2={toPxX(0)}
                                            y2={toPxY(0)}
                                            stroke="#34d399"
                                            strokeWidth={1}
                                            strokeDasharray="2 4"
                                            opacity={0.5}
                                        />
                                    )}

                                    {/* Особи популяции */}
                                    {ga.population.map((ind, i) => {
                                        const isBest = ind === bestIndividual;
                                        return (
                                            <circle
                                                key={`ind-${i}`}
                                                cx={toPxX(ind.x)}
                                                cy={toPxY(ind.y)}
                                                r={isBest ? 6 : 4.2}
                                                fill={isBest ? '#34d399' : '#fbbf24'}
                                                stroke="#0f172a"
                                                strokeWidth={1.6}
                                                opacity={isBest ? 1 : 0.85}
                                            />
                                        );
                                    })}
                                </svg>
                            )}
                        </div>
                    </section>

                    {/* Параметры и описание */}
                    <div className="xl:col-span-4 space-y-6">
                        <section className="bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl p-5 space-y-4">
                            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">Параметры ГА</h3>

                            <label className="block text-xs text-slate-300 space-y-1.5">
                                <span className="flex justify-between">
                                    Размер популяции: <strong className="text-sky-300 font-mono">{params.popSize}</strong>
                                </span>
                                <input type="range" min={10} max={100} step={5} value={params.popSize}
                                    onChange={(e) => setParams((p) => ({ ...p, popSize: Number(e.target.value) }))}
                                    className="w-full accent-indigo-500" />
                            </label>

                            <label className="block text-xs text-slate-300 space-y-1.5">
                                <span className="flex justify-between">
                                    Бит на аргумент: <strong className="text-sky-300 font-mono">{params.bitsPerGene}</strong>
                                </span>
                                <input type="range" min={10} max={18} step={1} value={params.bitsPerGene}
                                    onChange={(e) => setParams((p) => ({ ...p, bitsPerGene: Number(e.target.value) }))}
                                    className="w-full accent-indigo-500" />
                            </label>

                            <label className="block text-xs text-slate-300 space-y-1.5">
                                <span className="flex justify-between">
                                    Вероятность кроссовера p<sub>c</sub>: <strong className="text-sky-300 font-mono">{params.crossoverProb.toFixed(2)}</strong>
                                </span>
                                <input type="range" min={0.5} max={1} step={0.05} value={params.crossoverProb}
                                    onChange={(e) => setParams((p) => ({ ...p, crossoverProb: Number(e.target.value) }))}
                                    className="w-full accent-indigo-500" />
                            </label>

                            <label className="block text-xs text-slate-300 space-y-1.5">
                                <span className="flex justify-between">
                                    Вероятность мутации p<sub>m</sub>: <strong className="text-sky-300 font-mono">{params.mutationProb.toFixed(3)}</strong>
                                </span>
                                <input type="range" min={0} max={0.1} step={0.005} value={params.mutationProb}
                                    onChange={(e) => setParams((p) => ({ ...p, mutationProb: Number(e.target.value) }))}
                                    className="w-full accent-indigo-500" />
                            </label>

                            <label className="block text-xs text-slate-300 space-y-1.5">
                                <span>Тип отбора</span>
                                <select value={params.selection}
                                    onChange={(e) => setParams((p) => ({ ...p, selection: e.target.value as SelectionType }))}
                                    className="w-full bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-2 py-2 focus:outline-none focus:border-indigo-500">
                                    <option value="roulette">Рулетка (пропорциональный)</option>
                                    <option value="tournament">Турнир (k = 2)</option>
                                </select>
                            </label>

                            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                                <input type="checkbox" checked={params.elitism}
                                    onChange={(e) => setParams((p) => ({ ...p, elitism: e.target.checked }))}
                                    className="accent-indigo-500" />
                                Элитизм (лучшая особь переходит в новое поколение)
                            </label>

                            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                                <input type="checkbox" checked={showTarget}
                                    onChange={(e) => setShowTarget(e.target.checked)}
                                    className="accent-indigo-500" />
                                Показывать точку минимума (0; 0)
                            </label>

                            <label className="block text-xs text-slate-300 space-y-1.5">
                                <span className="flex justify-between">
                                    Скорость эволюции: <strong className="text-sky-300 font-mono">{speed} мс/пок.</strong>
                                </span>
                                <input type="range" min={100} max={2000} step={100} value={speed}
                                    onChange={(e) => setSpeed(Number(e.target.value))}
                                    className="w-full accent-indigo-500" />
                            </label>

                            <button onClick={newPopulation}
                                className="w-full text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-2 rounded-lg transition-colors">
                                ⟲ Новая популяция
                            </button>
                            <p className="text-[11px] text-slate-600">
                                Параметры применяются при создании новой популяции.
                            </p>
                        </section>

                        <section className="bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl p-5 space-y-3">
                            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">Как работает алгоритм</h3>
                            <ol className="text-xs text-slate-300 space-y-2 leading-relaxed list-decimal list-inside">
                                <li>Каждая особь — битовая хромосома: {params.bitsPerGene} бит на x и {params.bitsPerGene} на y, декодируются в вещественные числа на [−10; 10].</li>
                                <li>Приспособленность: fitness = f<sub>max</sub> − f + ε (задача — минимизация f).</li>
                                <li>Отбор родителей — рулеткой или турниром.</li>
                                <li>Одноточечное скрещивание с вероятностью p<sub>c</sub>, инверсия каждого бита с вероятностью p<sub>m</sub>.</li>
                                <li>Лучшая особь сохраняется (элитизм), остальные заменяются потомками — новое поколение.</li>
                                <li>Цикл повторяется, пока популяция не сойдётся к минимуму f(0, 0) = 0.</li>
                            </ol>
                            <p className="text-[11px] text-slate-500 leading-relaxed border-t border-slate-800/60 pt-3">
                                Попробуйте отключить элитизм: алгоритм часто «теряет» найденное решение и блуждает около минимума — наглядная иллюстрация роли элитизма.
                            </p>
                        </section>
                    </div>
                </div>
            </div>
        </main>
    );
}
