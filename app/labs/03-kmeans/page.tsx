'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { generateField, initCentroids, kMeansStep, type FieldMode, type Point } from './kmeans';

const FIELD_W = 800;
const FIELD_H = 560;
const MAX_ITERS = 100;
const TRAIL_LENGTH = 18;

const DEFAULTS = { count: 350, k: 4, mode: 'blobs' as FieldMode };

const PALETTE = [
    '#60a5fa', '#fbbf24', '#34d399', '#f472b6', '#a78bfa',
    '#f87171', '#22d3ee', '#a3e635', '#fb923c', '#e879f9',
];

interface ClusterState {
    points: Point[];
    centroids: Point[];
    trail: Point[][];
    assignments: number[] | null;
    iteration: number;
    sse: number | null;
    converged: boolean;
}

function makeCluster(count: number, k: number, mode: FieldMode): ClusterState {
    const points = generateField(count, FIELD_W, FIELD_H, mode, k);
    return {
        points,
        centroids: initCentroids(points, k),
        trail: Array.from({ length: k }, () => []),
        assignments: null,
        iteration: 0,
        sse: null,
        converged: false,
    };
}

// Одна итерация: E-step + M-step, проверка сходимости
function advance(prev: ClusterState): ClusterState {
    if (prev.converged) return prev;
    const res = kMeansStep(prev.points, prev.centroids);
    const changed =
        prev.assignments === null ||
        res.assignments.some((a, i) => a !== prev.assignments![i]);
    const converged = !changed || res.displacement < 0.5;
    return {
        ...prev,
        assignments: res.assignments,
        centroids: res.centroids,
        trail: prev.centroids.map((c, i) => [...prev.trail[i].slice(-TRAIL_LENGTH), c]),
        iteration: prev.iteration + 1,
        sse: res.sse,
        converged,
    };
}

export default function KMeansPage() {
    const [params, setParams] = useState(DEFAULTS);
    // Поле не генерируется на сервере: Math.random запрещён при пререндере,
    // поэтому первая генерация — в эффекте на клиенте
    const [cluster, setCluster] = useState<ClusterState | null>(null);
    const [running, setRunning] = useState(true);
    const [speed, setSpeed] = useState(500);
    const [showTrails, setShowTrails] = useState(true);

    useEffect(() => {
        const timer = setTimeout(() => setCluster(makeCluster(DEFAULTS.count, DEFAULTS.k, DEFAULTS.mode)), 0);
        return () => clearTimeout(timer);
    }, []);

    const active = running && cluster !== null && !cluster.converged;

    // Автопроигрывание процесса: следующая итерация по таймеру
    useEffect(() => {
        if (!active) return;
        const timer = setTimeout(() => setCluster((prev) => (prev ? advance(prev) : prev)), speed);
        return () => clearTimeout(timer);
    }, [active, cluster?.iteration, speed]);

    const regenerate = () => {
        setCluster(makeCluster(params.count, params.k, params.mode));
        setRunning(true);
    };

    const resetCentroids = () => {
        setCluster((prev) => {
            if (!prev) return prev;
            return {
                points: prev.points,
                centroids: initCentroids(prev.points, prev.centroids.length),
                trail: Array.from({ length: prev.centroids.length }, () => []),
                assignments: null,
                iteration: 0,
                sse: null,
                converged: false,
            };
        });
        setRunning(true);
    };

    const stepOnce = () => {
        if (!cluster) return;
        setRunning(false);
        setCluster((prev) => (prev ? advance(prev) : prev));
    };

    const runToEnd = () => {
        if (!cluster) return;
        setRunning(false);
        setCluster((prev) => {
            if (!prev) return prev;
            let s = prev;
            let guard = 0;
            while (!s.converged && guard < MAX_ITERS) {
                s = advance(s);
                guard++;
            }
            return s;
        });
    };

    const statusText = !cluster
        ? 'Генерирую поле…'
        : cluster.converged
            ? `Сошёлся за ${cluster.iteration} итераций`
            : cluster.iteration === 0
                ? 'Начальные центроиды выбраны случайно'
                : `Итерация ${cluster.iteration}`;

    return (
        <main className="flex-1 w-full max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="space-y-6">
                <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
                    <div>
                        <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-sky-400 to-emerald-400 bg-clip-text text-transparent">
                            Кластеризация методом k-средних
                        </h1>
                        <p className="text-sm text-slate-400 mt-1">
                            Поле из <strong className="text-slate-200">{cluster ? cluster.points.length : params.count} случайных точек</strong> · итерации минимизируют сумму квадратов расстояний Σ‖x − μ‖²: точки относятся к ближайшему центроиду, центроид пересчитывается как среднее кластера
                        </p>
                        <p className="text-xs mt-2">
                            <Link href="/" className="text-indigo-400 hover:text-indigo-300 transition-colors">← Все лабораторные</Link>
                        </p>
                    </div>
                    <div className="flex items-center gap-3 bg-slate-900/80 border border-slate-800 px-4 py-2 rounded-xl text-xs text-slate-300 shrink-0">
                        <span>{statusText}</span>
                        <span className="text-slate-600">|</span>
                        <span>SSE: <strong className="text-slate-100">{cluster?.sse != null ? Math.round(cluster.sse).toLocaleString('ru-RU') : '—'}</strong></span>
                        <span className="text-slate-600">|</span>
                        <span>
                            {!cluster ? (
                                <span className="text-slate-400">загрузка</span>
                            ) : cluster.converged ? (
                                <span className="text-emerald-400 font-medium">стабильно ✓</span>
                            ) : active ? (
                                <span className="text-sky-400 font-medium">проигрывается ▶</span>
                            ) : (
                                <span className="text-amber-400 font-medium">на паузе</span>
                            )}
                        </span>
                    </div>
                </header>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                    {/* Поле */}
                    <section className="xl:col-span-8 bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-800/60">
                            <div>
                                <h2 className="text-lg font-semibold text-slate-200 flex items-center gap-2">
                                    <span>🎯</span> Поле точек
                                </h2>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                    Цветные точки — текущее разбиение · большие маркеры — центроиды · линии — траектория их движения
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <button
                                    onClick={() => setRunning((r) => !r)}
                                    disabled={!cluster || cluster.converged}
                                    className="text-xs font-medium bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    {active ? '⏸ Пауза' : '▶ Авто'}
                                </button>
                                <button
                                    onClick={stepOnce}
                                    disabled={!cluster || cluster.converged}
                                    className="text-xs font-medium bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    Шаг ▸
                                </button>
                                <button
                                    onClick={runToEnd}
                                    disabled={!cluster || cluster.converged}
                                    className="text-xs font-medium bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    ⏭ К концу
                                </button>
                                <button
                                    onClick={resetCentroids}
                                    disabled={!cluster}
                                    className="text-xs font-medium bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    ⟲ Новые центроиды
                                </button>
                            </div>
                        </div>

                        <div
                            className="relative w-full"
                            style={{
                                backgroundImage: 'radial-gradient(circle, rgba(148,163,184,0.12) 1px, transparent 1px)',
                                backgroundSize: '26px 26px',
                            }}
                        >
                            {!cluster ? (
                                <div className="flex items-center justify-center text-sm text-slate-500" style={{ height: FIELD_H / 2 }}>
                                    Генерирую поле…
                                </div>
                            ) : (
                                <svg viewBox={`0 0 ${FIELD_W} ${FIELD_H}`} className="w-full h-auto block select-none">
                                    {/* Траектории центроидов */}
                                    {showTrails && cluster.trail.map((trail, i) => {
                                        if (trail.length < 2) return null;
                                        return (
                                            <polyline
                                                key={`trail-${i}`}
                                                points={trail.map((p) => `${p.x},${p.y}`).join(' ')}
                                                fill="none"
                                                stroke={PALETTE[i % PALETTE.length]}
                                                strokeWidth={1.5}
                                                opacity={0.3}
                                            />
                                        );
                                    })}

                                    {/* Точки поля */}
                                    {cluster.points.map((p, i) => {
                                        const a = cluster.assignments?.[i];
                                        const colored = a !== undefined && a !== null;
                                        return (
                                            <circle
                                                key={`p-${i}`}
                                                cx={p.x}
                                                cy={p.y}
                                                r={4}
                                                fill={colored ? PALETTE[a % PALETTE.length] : '#64748b'}
                                                opacity={colored ? 0.9 : 0.55}
                                            />
                                        );
                                    })}

                                    {/* Центроиды */}
                                    {cluster.centroids.map((c, i) => (
                                        <g key={`c-${i}`}>
                                            <circle cx={c.x} cy={c.y} r={11} fill="none" stroke={PALETTE[i % PALETTE.length]} strokeWidth={1.4} opacity={0.55} />
                                            <circle cx={c.x} cy={c.y} r={7} fill={PALETTE[i % PALETTE.length]} stroke="#0f172a" strokeWidth={2} />
                                            <text x={c.x} y={c.y - 15} textAnchor="middle" fontSize={11} fill={PALETTE[i % PALETTE.length]} fontWeight={600} style={{ paintOrder: 'stroke', stroke: '#020617', strokeWidth: 3 }}>
                                                μ{i + 1}
                                            </text>
                                        </g>
                                    ))}
                                </svg>
                            )}
                        </div>
                    </section>

                    {/* Параметры и описание */}
                    <div className="xl:col-span-4 space-y-6">
                        <section className="bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl p-5 space-y-4">
                            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">Параметры поля</h3>

                            <label className="block text-xs text-slate-300 space-y-1.5">
                                <span className="flex justify-between">
                                    Число точек: <strong className="text-sky-300 font-mono">{params.count}</strong>
                                </span>
                                <input
                                    type="range" min={100} max={800} step={50}
                                    value={params.count}
                                    onChange={(e) => setParams((p) => ({ ...p, count: Number(e.target.value) }))}
                                    className="w-full accent-indigo-500"
                                />
                            </label>

                            <label className="block text-xs text-slate-300 space-y-1.5">
                                <span className="flex justify-between">
                                    Число кластеров k: <strong className="text-sky-300 font-mono">{params.k}</strong>
                                </span>
                                <input
                                    type="range" min={2} max={10} step={1}
                                    value={params.k}
                                    onChange={(e) => setParams((p) => ({ ...p, k: Number(e.target.value) }))}
                                    className="w-full accent-indigo-500"
                                />
                            </label>

                            <label className="block text-xs text-slate-300 space-y-1.5">
                                <span>Распределение точек</span>
                                <select
                                    value={params.mode}
                                    onChange={(e) => setParams((p) => ({ ...p, mode: e.target.value as FieldMode }))}
                                    className="w-full bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-2 py-2 focus:outline-none focus:border-indigo-500"
                                >
                                    <option value="blobs">Облака (гауссовы скопления)</option>
                                    <option value="uniform">Равномерное по полю</option>
                                </select>
                            </label>

                            <label className="block text-xs text-slate-300 space-y-1.5">
                                <span className="flex justify-between">
                                    Скорость анимации: <strong className="text-sky-300 font-mono">{speed} мс/ит.</strong>
                                </span>
                                <input
                                    type="range" min={100} max={2000} step={100}
                                    value={speed}
                                    onChange={(e) => setSpeed(Number(e.target.value))}
                                    className="w-full accent-indigo-500"
                                />
                            </label>

                            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={showTrails}
                                    onChange={(e) => setShowTrails(e.target.checked)}
                                    className="accent-indigo-500"
                                />
                                Показывать траектории центроидов
                            </label>

                            <button
                                onClick={regenerate}
                                className="w-full text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-2 rounded-lg transition-colors"
                            >
                                ⟲ Сгенерировать поле заново
                            </button>
                            <p className="text-[11px] text-slate-600">
                                Поле пересоздаётся по кнопке; «Новые центроиды» запускает алгоритм заново на том же поле.
                            </p>
                        </section>

                        <section className="bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl p-5 space-y-3">
                            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">Как работает алгоритм</h3>
                            <ol className="text-xs text-slate-300 space-y-2 leading-relaxed list-decimal list-inside">
                                <li>Выбрать k случайных точек поля как начальные центроиды μ₁…μₖ.</li>
                                <li>Отнести каждую точку к кластеру ближайшего центроида: c(x) = argmin ‖x − μᵢ‖².</li>
                                <li>Пересчитать центроиды как среднее точек кластера: μᵢ = (1/|Cᵢ|)·Σx.</li>
                                <li>Повторять шаги 2–3, пока разбиение перестанет меняться (SSE перестаёт убывать).</li>
                            </ol>
                            <p className="text-[11px] text-slate-500 leading-relaxed border-t border-slate-800/60 pt-3">
                                SSE в шапке — сумма квадратов расстояний от точек до своих центроидов; она не возрастает от итерации к итерации, что видно при проигрывании процесса.
                            </p>
                        </section>
                    </div>
                </div>
            </div>
        </main>
    );
}
