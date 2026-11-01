'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';

interface SemanticNode {
    id: string;
    label: string;
    type: 'concept' | 'property' | 'rule';
    description: string;
}

interface SemanticEdge {
    from: string;
    to: string;
    relation: string;
}

interface KnowledgeBase {
    nodes: SemanticNode[];
    edges: SemanticEdge[];
}

interface Point {
    x: number;
    y: number;
}

const TYPE_META: Record<SemanticNode['type'], { label: string; radius: number; color: string; soft: string }> = {
    concept: { label: 'Концепт', radius: 22, color: '#60a5fa', soft: 'rgba(96,165,250,0.15)' },
    property: { label: 'Свойство', radius: 15, color: '#fbbf24', soft: 'rgba(251,191,36,0.15)' },
    rule: { label: 'Правило', radius: 18, color: '#34d399', soft: 'rgba(52,211,153,0.15)' },
};

const REPULSION = 5200;
const SPRING_LENGTH = 130;
const LAYOUT_ITERATIONS = 420;

// Простая силовая раскладка: отталкивание всех пар, пружины по рёбрам, гравитация к центру
function runLayout(nodes: SemanticNode[], edges: SemanticEdge[], width: number, height: number): Record<string, Point> {
    const n = nodes.length;
    const cx = width / 2;
    const cy = height / 2;
    const startAngle = Math.random() * Math.PI * 2;
    const orbit = Math.min(width, height) * 0.3;

    const pos: Point[] = nodes.map((_, i) => {
        const a = startAngle + (2 * Math.PI * i) / n;
        return { x: cx + orbit * Math.cos(a), y: cy + orbit * Math.sin(a) };
    });
    const vel: Point[] = nodes.map(() => ({ x: 0, y: 0 }));
    const index = new Map(nodes.map((node, i) => [node.id, i]));

    for (let iter = 0; iter < LAYOUT_ITERATIONS; iter++) {
        for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
                let dx = pos[i].x - pos[j].x;
                let dy = pos[i].y - pos[j].y;
                let d2 = dx * dx + dy * dy;
                if (d2 < 0.01) {
                    dx = Math.random() - 0.5;
                    dy = Math.random() - 0.5;
                    d2 = 1;
                }
                const d = Math.sqrt(d2);
                const f = Math.min(REPULSION / d2, 26) / d;
                vel[i].x += dx * f;
                vel[i].y += dy * f;
                vel[j].x -= dx * f;
                vel[j].y -= dy * f;
            }
        }

        for (const e of edges) {
            const i = index.get(e.from);
            const j = index.get(e.to);
            if (i === undefined || j === undefined || i === j) continue;
            const dx = pos[j].x - pos[i].x;
            const dy = pos[j].y - pos[i].y;
            const d = Math.hypot(dx, dy) || 1;
            const f = ((d - SPRING_LENGTH) / d) * 0.06;
            vel[i].x += dx * f;
            vel[i].y += dy * f;
            vel[j].x -= dx * f;
            vel[j].y -= dy * f;
        }

        const damping = 0.72 - (iter / LAYOUT_ITERATIONS) * 0.22;
        for (let i = 0; i < n; i++) {
            vel[i].x = (vel[i].x + (cx - pos[i].x) * 0.02) * damping;
            vel[i].y = (vel[i].y + (cy - pos[i].y) * 0.02) * damping;
            pos[i].x += vel[i].x;
            pos[i].y += vel[i].y;
        }
    }

    const result: Record<string, Point> = {};
    nodes.forEach((node, i) => {
        result[node.id] = pos[i];
    });
    return result;
}

interface EdgeGeometry {
    start: Point;
    end: Point;
    control: Point;
    labelAt: Point;
}

function computeEdgeGeometry(from: Point, to: Point, r0: number, r1: number): EdgeGeometry {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;

    const start = { x: from.x + ux * (r0 + 3), y: from.y + uy * (r0 + 3) };
    const end = { x: to.x - ux * (r1 + 10), y: to.y - uy * (r1 + 10) };

    // Лёгкий изгиб, чтобы граф выглядел живее
    const mx = (start.x + end.x) / 2;
    const my = (start.y + end.y) / 2;
    const offset = Math.min(26, d * 0.12);
    const control = { x: mx - uy * offset, y: my + ux * offset };

    // Точка кривой Безье при t = 0.5 — там ставим подпись отношения
    const labelAt = {
        x: 0.25 * start.x + 0.5 * control.x + 0.25 * end.x,
        y: 0.25 * start.y + 0.5 * control.y + 0.25 * end.y,
    };

    return { start, end, control, labelAt };
}

export default function ExpertSystemPage() {
    const [kb, setKb] = useState<KnowledgeBase | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

    const [size, setSize] = useState({ w: 0, h: 0 });
    const [positions, setPositions] = useState<Record<string, Point> | null>(null);
    const [view, setView] = useState({ x: 0, y: 0, k: 1 });
    const [hoverId, setHoverId] = useState<string | null>(null);

    const wrapRef = useRef<HTMLDivElement | null>(null);
    const svgRef = useRef<SVGSVGElement | null>(null);
    const dragRef = useRef<{ mode: 'pan' | 'node'; id?: string; lastX: number; lastY: number } | null>(null);
    const suppressClickRef = useRef(false);

    // Загрузка данных из public/knowledge-base.json
    useEffect(() => {
        fetch('/knowledge-base.json')
            .then((res) => {
                if (!res.ok) throw new Error('Не удалось загрузить файл knowledge-base.json из папки public');
                return res.json();
            })
            .then((data: KnowledgeBase) => {
                setKb(data);
                if (data.nodes.length > 0) {
                    setSelectedNodeId(data.nodes[0].id);
                }
                setLoading(false);
            })
            .catch((err) => {
                setError(err.message);
                setLoading(false);
            });
    }, []);

    const kbRef = useRef<KnowledgeBase | null>(null);
    const positionsRef = useRef<Record<string, Point> | null>(null);

    useEffect(() => {
        kbRef.current = kb;
    }, [kb]);

    useEffect(() => {
        positionsRef.current = positions;
    }, [positions]);

    // Размер контейнера графа + первая раскладка, как только известны размеры.
    // setState вызывается из колбэка ResizeObserver (внешняя система), а не синхронно в эффекте.
    // Эффект с зависимостью [kb]: до загрузки данных секция графа не рендерится и ref пуст.
    useEffect(() => {
        if (!kb) return;
        const el = wrapRef.current;
        if (!el) return;
        const observer = new ResizeObserver(() => {
            setSize({ w: el.clientWidth, h: el.clientHeight });
            const data = kbRef.current;
            if (data && el.clientWidth > 0 && !positionsRef.current) {
                const layout = runLayout(data.nodes, data.edges, el.clientWidth, el.clientHeight);
                positionsRef.current = layout;
                setPositions(layout);
            }
        });
        observer.observe(el);
        return () => observer.disconnect();
    }, [kb]);

    // Масштабирование колесом (нужен непассивный listener, чтобы глушить скролл страницы)
    useEffect(() => {
        if (!kb) return;
        const svg = svgRef.current;
        if (!svg) return;
        const onWheel = (e: WheelEvent) => {
            e.preventDefault();
            const rect = svg.getBoundingClientRect();
            const mx = e.clientX - rect.left;
            const my = e.clientY - rect.top;
            setView((v) => {
                const k = Math.min(2.5, Math.max(0.35, v.k * Math.exp(-e.deltaY * 0.0012)));
                const scale = k / v.k;
                return { k, x: mx - (mx - v.x) * scale, y: my - (my - v.y) * scale };
            });
        };
        svg.addEventListener('wheel', onWheel, { passive: false });
        return () => svg.removeEventListener('wheel', onWheel);
    }, [kb]);

    const selectedNode = kb?.nodes.find((n) => n.id === selectedNodeId) ?? null;
    const outgoingEdges = useMemo(() => kb?.edges.filter((e) => e.from === selectedNodeId) ?? [], [kb, selectedNodeId]);
    const incomingEdges = useMemo(() => kb?.edges.filter((e) => e.to === selectedNodeId) ?? [], [kb, selectedNodeId]);

    // Узлы и рёбра, соседние с выбранным, — для подсветки
    const highlight = useMemo(() => {
        if (!kb || !selectedNodeId) return null;
        const nodes = new Set<string>([selectedNodeId]);
        const edges = new Set<number>();
        kb.edges.forEach((e, i) => {
            if (e.from === selectedNodeId || e.to === selectedNodeId) {
                nodes.add(e.from);
                nodes.add(e.to);
                edges.add(i);
            }
        });
        return { nodes, edges };
    }, [kb, selectedNodeId]);

    const svgPoint = (clientX: number, clientY: number): Point => {
        const rect = svgRef.current!.getBoundingClientRect();
        return { x: clientX - rect.left, y: clientY - rect.top };
    };

    const toGraph = (p: Point): Point => ({
        x: (p.x - view.x) / view.k,
        y: (p.y - view.y) / view.k,
    });

    const onSvgPointerDown = (e: React.PointerEvent) => {
        if (e.button !== 0) return;
        const p = svgPoint(e.clientX, e.clientY);
        dragRef.current = { mode: 'pan', lastX: p.x, lastY: p.y };
        svgRef.current?.setPointerCapture(e.pointerId);
    };

    const onNodePointerDown = (e: React.PointerEvent, id: string) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        const p = svgPoint(e.clientX, e.clientY);
        dragRef.current = { mode: 'node', id, lastX: p.x, lastY: p.y };
        suppressClickRef.current = false;
        svgRef.current?.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: React.PointerEvent) => {
        const drag = dragRef.current;
        if (!drag) return;
        const p = svgPoint(e.clientX, e.clientY);
        const dx = p.x - drag.lastX;
        const dy = p.y - drag.lastY;
        if (Math.abs(dx) + Math.abs(dy) > 3) suppressClickRef.current = true;
        drag.lastX = p.x;
        drag.lastY = p.y;

        if (drag.mode === 'pan') {
            setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
        } else if (drag.id) {
            const g = toGraph(p);
            setPositions((prev) => (prev ? { ...prev, [drag.id!]: { x: g.x, y: g.y } } : prev));
        }
    };

    const onPointerUp = (e: React.PointerEvent) => {
        const drag = dragRef.current;
        dragRef.current = null;
        if (svgRef.current?.hasPointerCapture(e.pointerId)) {
            svgRef.current.releasePointerCapture(e.pointerId);
        }
        // setPointerCapture перенаправляет click на svg, поэтому выбор делаем здесь:
        // узел выбирается, только если его не перетаскивали
        if (drag?.mode === 'node' && drag.id && !suppressClickRef.current) {
            setSelectedNodeId(drag.id);
        }
        suppressClickRef.current = false;
    };

    const rebuildLayout = () => {
        if (!kb || size.w === 0) return;
        setPositions(runLayout(kb.nodes, kb.edges, size.w, size.h));
        setView({ x: 0, y: 0, k: 1 });
    };

    if (loading) {
        return (
            <main className="flex-1 flex items-center justify-center p-8">
                <p className="text-slate-400 text-sm">Загрузка базы знаний семантической сети...</p>
            </main>
        );
    }

    if (error || !kb) {
        return (
            <main className="flex-1 flex items-center justify-center p-8">
                <div className="bg-slate-900/80 border border-red-500/30 rounded-2xl p-6 max-w-md text-center space-y-3">
                    <h1 className="text-lg font-bold text-red-400">Ошибка загрузки</h1>
                    <p className="text-sm text-slate-300">{error}</p>
                    <p className="text-xs text-slate-500">
                        Убедитесь, что файл knowledge-base.json находится в папке <code className="text-sky-300">public/</code>.
                    </p>
                </div>
            </main>
        );
    }

    return (
        <main className="flex-1 w-full max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="space-y-6">
                <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
                    <div>
                        <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-sky-400 to-emerald-400 bg-clip-text text-transparent">
                            Экспертная система: Семантическая Сеть
                        </h1>
                        <p className="text-sm text-slate-400 mt-1">
                            База знаний содержит <strong className="text-slate-200">{kb.nodes.length} объектов</strong> и <strong className="text-slate-200">{kb.edges.length} связей</strong>.
                        </p>
                        <p className="text-xs mt-2">
                            <Link href="/" className="text-indigo-400 hover:text-indigo-300 transition-colors">← Все лабораторные</Link>
                        </p>
                    </div>
                    <div className="flex items-center gap-3 bg-slate-900/80 border border-slate-800 px-4 py-2 rounded-xl text-xs text-slate-300 shrink-0">
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-400"></span> Концепты</span>
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span> Свойства</span>
                        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span> Правила</span>
                    </div>
                </header>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                    {/* Граф */}
                    <section className="xl:col-span-8 bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-800/60">
                            <div>
                                <h2 className="text-lg font-semibold text-slate-200 flex items-center gap-2">
                                    <span>🕸️</span> Граф семантической сети
                                </h2>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                    Клик по узлу — инспектор · перетаскивание узла — перемещение · перетаскивание фона — панорама · колесо — масштаб
                                </p>
                            </div>
                            <button
                                onClick={rebuildLayout}
                                className="text-xs font-medium text-slate-300 bg-slate-900 border border-slate-800 hover:border-slate-600 hover:text-white px-3 py-1.5 rounded-lg transition-colors"
                            >
                                ⟲ Перестроить граф
                            </button>
                        </div>
                        <div
                            ref={wrapRef}
                            className="relative h-[62vh] min-h-[440px] w-full"
                            style={{
                                backgroundImage: 'radial-gradient(circle, rgba(148,163,184,0.14) 1px, transparent 1px)',
                                backgroundSize: '26px 26px',
                            }}
                        >
                            <svg
                                ref={svgRef}
                                width={size.w || '100%'}
                                height={size.h || '100%'}
                                viewBox={`0 0 ${Math.max(size.w, 1)} ${Math.max(size.h, 1)}`}
                                className="cursor-grab active:cursor-grabbing select-none touch-none"
                                onPointerDown={onSvgPointerDown}
                                onPointerMove={onPointerMove}
                                onPointerUp={onPointerUp}
                            >
                                <defs>
                                    <marker
                                        id="arrowhead"
                                        viewBox="0 0 10 10"
                                        refX="8"
                                        refY="5"
                                        markerWidth="7"
                                        markerHeight="7"
                                        orient="auto-start-reverse"
                                    >
                                        <path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b" />
                                    </marker>
                                    <marker
                                        id="arrowhead-active"
                                        viewBox="0 0 10 10"
                                        refX="8"
                                        refY="5"
                                        markerWidth="7"
                                        markerHeight="7"
                                        orient="auto-start-reverse"
                                    >
                                        <path d="M 0 0 L 10 5 L 0 10 z" fill="#818cf8" />
                                    </marker>
                                </defs>

                                <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
                                    {/* Рёбра */}
                                    {positions && kb.edges.map((edge, idx) => {
                                        const p0 = positions[edge.from];
                                        const p1 = positions[edge.to];
                                        if (!p0 || !p1) return null;
                                        const r0 = TYPE_META[kb.nodes.find((n) => n.id === edge.from)?.type ?? 'concept'].radius;
                                        const r1 = TYPE_META[kb.nodes.find((n) => n.id === edge.to)?.type ?? 'concept'].radius;
                                        const geo = computeEdgeGeometry(p0, p1, r0, r1);
                                        const isActive = highlight?.edges.has(idx) ?? false;
                                        const dimmed = highlight !== null && !isActive;

                                        return (
                                            <g key={`edge-${idx}`} opacity={dimmed ? 0.15 : 1} style={{ transition: 'opacity 200ms' }}>
                                                <path
                                                    d={`M ${geo.start.x} ${geo.start.y} Q ${geo.control.x} ${geo.control.y} ${geo.end.x} ${geo.end.y}`}
                                                    fill="none"
                                                    stroke={isActive ? '#818cf8' : '#475569'}
                                                    strokeWidth={isActive ? 1.8 : 1.3}
                                                    markerEnd={`url(#${isActive ? 'arrowhead-active' : 'arrowhead'})`}
                                                />
                                                <text
                                                    x={geo.labelAt.x}
                                                    y={geo.labelAt.y}
                                                    textAnchor="middle"
                                                    fontSize={10}
                                                    fill={isActive ? '#a5b4fc' : '#94a3b8'}
                                                    fontFamily="var(--font-geist-mono), monospace"
                                                    style={{ paintOrder: 'stroke', stroke: '#020617', strokeWidth: 3 }}
                                                >
                                                    {edge.relation}
                                                </text>
                                            </g>
                                        );
                                    })}

                                    {/* Узлы */}
                                    {positions && kb.nodes.map((node) => {
                                        const p = positions[node.id];
                                        if (!p) return null;
                                        const meta = TYPE_META[node.type];
                                        const isSelected = node.id === selectedNodeId;
                                        const isHover = node.id === hoverId;
                                        const dimmed = highlight !== null && !highlight.nodes.has(node.id);

                                        return (
                                            <g
                                                key={node.id}
                                                transform={`translate(${p.x} ${p.y})`}
                                                opacity={dimmed ? 0.25 : 1}
                                                style={{ transition: 'opacity 200ms', cursor: 'pointer' }}
                                                onPointerDown={(e) => onNodePointerDown(e, node.id)}
                                                onPointerEnter={() => setHoverId(node.id)}
                                                onPointerLeave={() => setHoverId(null)}
                                            >
                                                {isSelected && (
                                                    <circle
                                                        r={meta.radius + 7}
                                                        fill="none"
                                                        stroke="#818cf8"
                                                        strokeWidth={1.6}
                                                        strokeDasharray="3 4"
                                                    />
                                                )}
                                                <circle r={meta.radius + 9} fill={meta.soft} />
                                                <circle
                                                    r={meta.radius}
                                                    fill="#0b1220"
                                                    stroke={meta.color}
                                                    strokeWidth={isSelected || isHover ? 2.6 : 1.8}
                                                />
                                                <circle r={Math.max(3, meta.radius * 0.28)} fill={meta.color} />
                                                <text
                                                    y={meta.radius + 16}
                                                    textAnchor="middle"
                                                    fontSize={11.5}
                                                    fill="#cbd5e1"
                                                    fontWeight={500}
                                                    style={{ paintOrder: 'stroke', stroke: '#020617', strokeWidth: 3 }}
                                                >
                                                    {node.label}
                                                </text>
                                            </g>
                                        );
                                    })}

                                    {(!positions || size.w === 0) && (
                                        <text x="50%" y="50%" textAnchor="middle" fontSize={13} fill="#64748b">
                                            Строю граф...
                                        </text>
                                    )}
                                </g>
                            </svg>
                        </div>
                    </section>

                    {/* Инспектор и статистика */}
                    <div className="xl:col-span-4 space-y-6">
                        {selectedNode && (
                            <section className="bg-slate-900/80 backdrop-blur-sm p-6 rounded-2xl border border-slate-800 shadow-xl space-y-6 relative overflow-hidden">
                                <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 rounded-full blur-2xl pointer-events-none"></div>

                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs uppercase tracking-wider text-slate-400 font-medium">Активный узел</span>
                                        <span
                                            className="px-2 py-0.5 rounded text-[10px] font-medium border"
                                            style={{
                                                color: TYPE_META[selectedNode.type].color,
                                                borderColor: TYPE_META[selectedNode.type].color,
                                                backgroundColor: TYPE_META[selectedNode.type].soft,
                                            }}
                                        >
                                            {TYPE_META[selectedNode.type].label}
                                        </span>
                                    </div>
                                    <h2 className="text-2xl font-bold text-white">{selectedNode.label}</h2>
                                    <p className="text-sm text-slate-300 bg-slate-950/50 p-3.5 rounded-xl border border-slate-800/80 leading-relaxed">
                                        {selectedNode.description}
                                    </p>
                                </div>

                                <div className="space-y-4 pt-2">
                                    <div className="space-y-2">
                                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                                            Исходящие связи ({outgoingEdges.length})
                                        </h3>
                                        {outgoingEdges.length === 0 ? (
                                            <p className="text-xs text-slate-500 italic bg-slate-950/30 p-2.5 rounded-lg border border-slate-800/40">Нет исходящих связей</p>
                                        ) : (
                                            <div className="space-y-2">
                                                {outgoingEdges.map((edge, idx) => {
                                                    const target = kb.nodes.find((n) => n.id === edge.to);
                                                    return (
                                                        <button
                                                            key={idx}
                                                            onClick={() => target && setSelectedNodeId(target.id)}
                                                            className="w-full cursor-pointer bg-slate-950/60 border border-slate-800/80 hover:border-indigo-500/50 p-2.5 rounded-xl flex items-center justify-between text-xs transition-colors group"
                                                        >
                                                            <span className="text-slate-300 font-medium group-hover:text-indigo-300 transition-colors">
                                                                {target?.label || edge.to}
                                                            </span>
                                                            <span className="bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 px-2 py-0.5 rounded text-[10px] font-mono">
                                                                --[{edge.relation}]-&gt;
                                                            </span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>

                                    <div className="space-y-2">
                                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                                            Входящие связи ({incomingEdges.length})
                                        </h3>
                                        {incomingEdges.length === 0 ? (
                                            <p className="text-xs text-slate-500 italic bg-slate-950/30 p-2.5 rounded-lg border border-slate-800/40">Нет входящих связей</p>
                                        ) : (
                                            <div className="space-y-2">
                                                {incomingEdges.map((edge, idx) => {
                                                    const source = kb.nodes.find((n) => n.id === edge.from);
                                                    return (
                                                        <button
                                                            key={idx}
                                                            onClick={() => source && setSelectedNodeId(source.id)}
                                                            className="w-full cursor-pointer bg-slate-950/60 border border-slate-800/80 hover:border-sky-500/50 p-2.5 rounded-xl flex items-center justify-between text-xs transition-colors group"
                                                        >
                                                            <span className="bg-sky-500/10 text-sky-300 border border-sky-500/20 px-2 py-0.5 rounded text-[10px] font-mono">
                                                                &lt;-[{edge.relation}]--
                                                            </span>
                                                            <span className="text-slate-300 font-medium group-hover:text-sky-300 transition-colors text-right">
                                                                {source?.label || edge.from}
                                                            </span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </section>
                        )}

                        <section className="bg-slate-900/50 backdrop-blur-sm p-6 rounded-2xl border border-slate-800/80 shadow-xl space-y-4">
                            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">Взаимосвязь графа знаний</h3>
                            <div className="grid grid-cols-3 gap-3 text-center">
                                <div className="bg-slate-950/60 border border-slate-800 p-3 rounded-xl">
                                    <div className="text-xl font-black text-blue-400">{kb.nodes.filter(n => n.type === 'concept').length}</div>
                                    <div className="text-[10px] text-slate-400 mt-0.5 uppercase">Концептов</div>
                                </div>
                                <div className="bg-slate-950/60 border border-slate-800 p-3 rounded-xl">
                                    <div className="text-xl font-black text-amber-400">{kb.nodes.filter(n => n.type === 'property').length}</div>
                                    <div className="text-[10px] text-slate-400 mt-0.5 uppercase">Свойств</div>
                                </div>
                                <div className="bg-slate-950/60 border border-slate-800 p-3 rounded-xl">
                                    <div className="text-xl font-black text-emerald-400">{kb.nodes.filter(n => n.type === 'rule').length}</div>
                                    <div className="text-[10px] text-slate-400 mt-0.5 uppercase">Правил</div>
                                </div>
                            </div>
                        </section>
                    </div>
                </div>
            </div>
        </main>
    );
}
