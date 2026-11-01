'use client';

import React, { useCallback, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { PerceptronNetwork, RUSSIAN_LETTERS, type RunResult } from './network';
import { fileToBinaryVector, IMAGE_SIZE } from './image';

interface Sample {
    id: number;
    name: string;
    letterIndex: number;
    dataUrl: string;
    vector: number[];
}

interface SampleResult {
    sampleId: number;
    activeIndices: number[];
}

let nextSampleId = 1;

const MAX_EPOCHS = 1000;

export default function PerceptronPage() {
    const [samples, setSamples] = useState<Sample[]>([]);
    const [results, setResults] = useState<SampleResult[] | null>(null);
    const [eta, setEta] = useState(0.1);
    const [epochs, setEpochs] = useState(0);
    const [isTraining, setIsTraining] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);

    const [recog, setRecog] = useState<{ name: string; dataUrl: string; vector: number[] } | null>(null);
    const [recogResult, setRecogResult] = useState<RunResult | null>(null);

    const [network, setNetwork] = useState<PerceptronNetwork>(
        () => new PerceptronNetwork(RUSSIAN_LETTERS.length, IMAGE_SIZE * IMAGE_SIZE)
    );

    const addFiles = useCallback(async (files: Iterable<File>) => {
        setNotice(null);
        const added: Sample[] = [];
        for (const file of files) {
            if (!file.type.startsWith('image/')) continue;
            try {
                const { vector, dataUrl } = await fileToBinaryVector(file);
                added.push({
                    id: nextSampleId++,
                    name: file.name,
                    letterIndex: 0,
                    dataUrl,
                    vector,
                });
            } catch {
                setNotice(`Не удалось прочитать файл ${file.name}`);
            }
        }
        if (added.length > 0) {
            setSamples((prev) => [...prev, ...added]);
            setResults(null);
        }
    }, []);

    const onFilesPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) addFiles(e.target.files);
        e.target.value = '';
    };

    const onDrop = (e: React.DragEvent) => {
        e.preventDefault();
        if (e.dataTransfer.files.length > 0) addFiles(e.dataTransfer.files);
    };

    const setSampleLetter = (id: number, letterIndex: number) => {
        setSamples((prev) => prev.map((s) => (s.id === id ? { ...s, letterIndex } : s)));
    };

    const removeSample = (id: number) => {
        setSamples((prev) => prev.filter((s) => s.id !== id));
        setResults(null);
    };

    const clearSamples = () => {
        setSamples([]);
        setResults(null);
        setNotice(null);
    };

    const resetWeights = () => {
        setNetwork(new PerceptronNetwork(RUSSIAN_LETTERS.length, IMAGE_SIZE * IMAGE_SIZE));
        setEpochs(0);
        setResults(null);
        setRecogResult(null);
        setNotice('Веса обнулены: пороговая сумма равна нулю, поэтому все 33 нейрона выдают 1.');
    };

    const runOnSamples = (list: Sample[]): SampleResult[] =>
        list.map((s) => ({ sampleId: s.id, ...network.run(s.vector) }));

    const applyNetwork = () => {
        setResults(runOnSamples(samples));
    };

    const hasConflicts = () => {
        for (let i = 0; i < samples.length; i++) {
            for (let j = i + 1; j < samples.length; j++) {
                const a = samples[i];
                const b = samples[j];
                if (a.letterIndex === b.letterIndex) continue;
                if (a.vector.every((v, k) => v === b.vector[k])) return `${a.name} и ${b.name}`;
            }
        }
        return null;
    };

    const trainOneEpoch = () => {
        if (samples.length === 0 || isTraining) return;
        const conflict = hasConflicts();
        if (conflict) {
            setNotice(`Образцы ${conflict} дают одинаковый вектор при разных эталонах — сеть не сможет обучиться на них одновременно.`);
            return;
        }
        network.trainEpoch(
            samples.map((s) => ({ inputs: s.vector, targetLetterIndex: s.letterIndex })),
            eta
        );
        setEpochs((e) => e + 1);
        applyNetwork();
        setNotice(null);
    };

    const trainToConvergence = async () => {
        if (samples.length === 0 || isTraining) return;
        const conflict = hasConflicts();
        if (conflict) {
            setNotice(`Образцы ${conflict} дают одинаковый вектор при разных эталонах — сеть не сможет обучиться на них одновременно.`);
            return;
        }
        setIsTraining(true);
        setNotice(null);
        // Снимок выборки на момент старта: изменения списка во время обучения
        // подхватятся при следующем запуске
        const capturedSamples = samples;
        const set = capturedSamples.map((s) => ({ inputs: s.vector, targetLetterIndex: s.letterIndex }));
        let done = network.isLearned(set);
        let e = epochs;
        while (!done && e < MAX_EPOCHS) {
            network.trainEpoch(set, eta);
            e++;
            setEpochs(e);
            if (e % 5 === 0) {
                setResults(runOnSamples(capturedSamples));
                await new Promise((r) => setTimeout(r, 0));
            }
            done = network.isLearned(set);
        }
        setResults(runOnSamples(capturedSamples));
        setIsTraining(false);
        setNotice(
            done
                ? `Обучение завершено: каждая картинка даёт ровно одну букву — свою. Всего эпох: ${e}.`
                : `За ${MAX_EPOCHS} эпох сеть не сошлась. Попробуйте изменить η или проверить картинки.`
        );
    };

    const recognize = () => {
        if (!recog) return;
        const { activeIndices, outputs } = network.run(recog.vector);
        setRecogResult({ outputs, activeIndices });
    };

    const learnedCount = results
        ? results.filter((r) => {
            const sample = samples.find((s) => s.id === r.sampleId);
            return sample && r.activeIndices.length === 1 && r.activeIndices[0] === sample.letterIndex;
        }).length
        : 0;

    const inputId = 'sample-file-input';

    return (
        <main className="flex-1 w-full max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="space-y-6">
                <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
                    <div>
                        <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-sky-400 to-emerald-400 bg-clip-text text-transparent">
                            Распознавание букв: однослойный перцептрон
                        </h1>
                        <p className="text-sm text-slate-400 mt-1">
                            <strong className="text-slate-200">33 нейрона</strong> (по одному на букву русского алфавита) × <strong className="text-slate-200">900 входов</strong> (пиксели картинки {IMAGE_SIZE}×{IMAGE_SIZE}, 1 — чёрный, 0 — белый) · обучение: w<sub>ij</sub>(t+1) = w<sub>ij</sub>(t) + η·E<sub>i</sub>·x<sub>j</sub>
                        </p>
                        <p className="text-xs mt-2">
                            <Link href="/" className="text-indigo-400 hover:text-indigo-300 transition-colors">← Все лабораторные</Link>
                        </p>
                    </div>
                    <div className="flex items-center gap-3 bg-slate-900/80 border border-slate-800 px-4 py-2 rounded-xl text-xs text-slate-300 shrink-0">
                        <span>Эпох обучено: <strong className="text-slate-100">{epochs}</strong></span>
                        <span className="text-slate-600">|</span>
                        <span>
                            {results && learnedCount === samples.length && samples.length > 0
                                ? <span className="text-emerald-400 font-medium">обучена ✓</span>
                                : <span className="text-amber-400 font-medium">в процессе обучения</span>}
                        </span>
                    </div>
                </header>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                    {/* Обучающая выборка */}
                    <section className="xl:col-span-5 bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl overflow-hidden">
                        <div className="px-5 pt-4 pb-3 border-b border-slate-800/60">
                            <h2 className="text-lg font-semibold text-slate-200 flex items-center gap-2">
                                <span>🖼️</span> Обучающая выборка ({samples.length})
                            </h2>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                                Подгрузите 5–7 картинок {IMAGE_SIZE}×{IMAGE_SIZE} с буквами имени и укажите букву каждой
                            </p>
                        </div>

                        <div className="p-4 space-y-3">
                            <label
                                htmlFor={inputId}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={onDrop}
                                className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-700 hover:border-indigo-500/60 rounded-xl p-6 cursor-pointer text-slate-400 hover:text-slate-200 transition-colors text-sm"
                            >
                                <span className="text-2xl">＋</span>
                                <span>Выбрать картинки или перетащить их сюда</span>
                                <span className="text-[11px] text-slate-600">PNG / BMP / JPG · чёрная буква на белом фоне</span>
                                <input id={inputId} type="file" accept="image/*" multiple className="hidden" onChange={onFilesPicked} />
                            </label>

                            {samples.length > 0 && (
                                <div className="space-y-2 max-h-[46vh] overflow-y-auto pr-1">
                                    {samples.map((sample) => {
                                        const result = results?.find((r) => r.sampleId === sample.id);
                                        const exact = result && result.activeIndices.length === 1 && result.activeIndices[0] === sample.letterIndex;
                                        return (
                                            <div
                                                key={sample.id}
                                                className={`flex items-center gap-3 bg-slate-950/60 border rounded-xl p-2.5 transition-colors ${
                                                    exact ? 'border-emerald-500/40' : 'border-slate-800/80'
                                                }`}
                                            >
                                                <Image
                                                    src={sample.dataUrl}
                                                    alt={sample.name}
                                                    title={sample.name}
                                                    width={30}
                                                    height={30}
                                                    className="w-12 h-12 rounded-md border border-slate-700 bg-white shrink-0 [image-rendering:pixelated]"
                                                />
                                                <div className="min-w-0 flex-1">
                                                    <div className="text-xs font-medium text-slate-300 truncate">{sample.name}</div>
                                                    <div className="text-[11px] text-slate-500">
                                                        чёрных пикселей: {sample.vector.reduce((a, b) => a + b, 0)}
                                                    </div>
                                                </div>
                                                <select
                                                    value={sample.letterIndex}
                                                    onChange={(e) => setSampleLetter(sample.id, Number(e.target.value))}
                                                    className="bg-slate-900 border border-slate-700 text-slate-200 text-sm rounded-lg px-2 py-1.5 focus:outline-none focus:border-indigo-500 shrink-0"
                                                >
                                                    {RUSSIAN_LETTERS.map((letter, i) => (
                                                        <option key={letter} value={i}>{letter}</option>
                                                    ))}
                                                </select>
                                                <button
                                                    onClick={() => removeSample(sample.id)}
                                                    title="Удалить образец"
                                                    className="text-slate-500 hover:text-red-400 transition-colors px-1 shrink-0"
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {samples.length > 0 && (
                                <button
                                    onClick={clearSamples}
                                    className="text-xs text-slate-500 hover:text-red-400 transition-colors"
                                >
                                    Очистить выборку
                                </button>
                            )}
                        </div>
                    </section>

                    {/* ИНС */}
                    <div className="xl:col-span-7 space-y-6">
                        <section className="bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl p-5 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <h2 className="text-lg font-semibold text-slate-200 flex items-center gap-2">
                                    <span>🧠</span> ИНС: обучение и применение
                                </h2>
                                <div className="flex items-center gap-3 text-xs text-slate-300">
                                    <label htmlFor="eta" className="flex items-center gap-2">
                                        η (скорость обучения)
                                        <input
                                            id="eta"
                                            type="range"
                                            min={0.05}
                                            max={0.2}
                                            step={0.01}
                                            value={eta}
                                            onChange={(e) => setEta(Number(e.target.value))}
                                            className="accent-indigo-500 w-28"
                                        />
                                        <span className="font-mono text-sky-300 w-8">{eta.toFixed(2)}</span>
                                    </label>
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-2">
                                <button
                                    onClick={applyNetwork}
                                    disabled={samples.length === 0 || isTraining}
                                    className="text-xs font-medium bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 px-3 py-2 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    ▶ Применить ИНС к выборке
                                </button>
                                <button
                                    onClick={trainOneEpoch}
                                    disabled={samples.length === 0 || isTraining}
                                    className="text-xs font-medium bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 px-3 py-2 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    +1 эпоха обучения
                                </button>
                                <button
                                    onClick={trainToConvergence}
                                    disabled={samples.length === 0 || isTraining}
                                    className="text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-2 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    {isTraining ? 'Обучение идёт…' : '⏩ Обучить до сходимости'}
                                </button>
                                <button
                                    onClick={resetWeights}
                                    disabled={isTraining}
                                    className="text-xs font-medium bg-slate-900 border border-slate-700 hover:border-red-500/50 hover:text-red-300 text-slate-400 px-3 py-2 rounded-lg transition-colors disabled:opacity-40"
                                >
                                    Сбросить веса
                                </button>
                            </div>

                            {notice && (
                                <p className="text-xs bg-slate-950/60 border border-slate-800 rounded-lg p-3 text-slate-300 leading-relaxed">{notice}</p>
                            )}
                        </section>

                        {/* Результаты — аналог ListBox из задания */}
                        <section className="bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl overflow-hidden">
                            <div className="px-5 pt-4 pb-3 border-b border-slate-800/60 flex items-center justify-between gap-3">
                                <div>
                                    <h2 className="text-lg font-semibold text-slate-200 flex items-center gap-2">
                                        <span>📋</span> Результаты применения ИНС
                                    </h2>
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                        Все буквы, нейроны которых выдали 1. По мере обучения список каждой картинки сокращается до одной буквы
                                    </p>
                                </div>
                                {results && (
                                    <span className={`text-xs font-medium shrink-0 ${learnedCount === samples.length ? 'text-emerald-400' : 'text-amber-400'}`}>
                                        {learnedCount}/{samples.length} однозначно
                                    </span>
                                )}
                            </div>

                            <div className="p-4">
                                {!results ? (
                                    <p className="text-xs text-slate-500 italic">
                                        {samples.length === 0
                                            ? 'Сначала подгрузите картинки в обучающую выборку.'
                                            : 'Нажмите «Применить ИНС к выборке» — пока веса нулевые, в списке каждой картинки будут все 33 буквы.'}
                                    </p>
                                ) : (
                                    <div className="space-y-2 max-h-[40vh] overflow-y-auto pr-1">
                                        {samples.map((sample) => {
                                            const result = results.find((r) => r.sampleId === sample.id);
                                            if (!result) return null;
                                            const exact = result.activeIndices.length === 1 && result.activeIndices[0] === sample.letterIndex;
                                            return (
                                                <div
                                                    key={sample.id}
                                                    className={`flex items-center gap-3 rounded-xl border p-2.5 ${
                                                        exact ? 'bg-emerald-950/20 border-emerald-500/30' : 'bg-slate-950/60 border-slate-800/80'
                                                    }`}
                                                >
                                                    <Image src={sample.dataUrl} alt="" width={30} height={30} className="w-9 h-9 rounded border border-slate-700 bg-white shrink-0 [image-rendering:pixelated]" />
                                                    <div className="flex-1 min-w-0">
                                                        <div className="text-[11px] text-slate-500 mb-1">
                                                            эталон: <strong className="text-slate-300">{RUSSIAN_LETTERS[sample.letterIndex]}</strong>
                                                            {!exact && result.activeIndices.length !== 1 && <span> · активно нейронов: {result.activeIndices.length}</span>}
                                                            {!exact && result.activeIndices.length === 1 && <span> · ответ неверный</span>}
                                                        </div>
                                                        <div className="flex flex-wrap gap-1">
                                                            {result.activeIndices.length === 0 && (
                                                                <span className="text-[11px] text-slate-600 italic">нет активных нейронов</span>
                                                            )}
                                                            {result.activeIndices.map((idx) => (
                                                                <span
                                                                    key={idx}
                                                                    className={`px-1.5 py-0.5 rounded text-[11px] font-mono border ${
                                                                        idx === sample.letterIndex
                                                                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                                                                            : 'bg-red-500/10 text-red-300 border-red-500/30'
                                                                    }`}
                                                                >
                                                                    {RUSSIAN_LETTERS[idx]}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </section>

                        {/* Распознавание */}
                        <section className="bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl overflow-hidden">
                            <div className="px-5 pt-4 pb-3 border-b border-slate-800/60">
                                <h2 className="text-lg font-semibold text-slate-200 flex items-center gap-2">
                                    <span>🔍</span> Распознавание произвольной картинки
                                </h2>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                    Подгрузите картинку, чтобы проверить сеть вне обучающей выборки
                                </p>
                            </div>
                            <div className="p-4 space-y-3">
                                <div className="flex flex-wrap items-center gap-3">
                                    <label
                                        onDragOver={(e) => e.preventDefault()}
                                        onDrop={(e) => {
                                            e.preventDefault();
                                            const file = e.dataTransfer.files[0];
                                            if (file && file.type.startsWith('image/')) {
                                                fileToBinaryVector(file).then(({ vector, dataUrl }) => {
                                                    setRecog({ name: file.name, dataUrl, vector });
                                                    setRecogResult(null);
                                                });
                                            }
                                        }}
                                        className="cursor-pointer text-xs font-medium bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-200 px-3 py-2 rounded-lg transition-colors"
                                    >
                                        Выбрать картинку…
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={(e) => {
                                                const file = e.target.files?.[0];
                                                if (file) {
                                                    fileToBinaryVector(file).then(({ vector, dataUrl }) => {
                                                        setRecog({ name: file.name, dataUrl, vector });
                                                        setRecogResult(null);
                                                    });
                                                }
                                                e.target.value = '';
                                            }}
                                        />
                                    </label>
                                    <button
                                        onClick={recognize}
                                        disabled={!recog || isTraining}
                                        className="text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-2 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                    >
                                        Распознать
                                    </button>
                                </div>

                                {recog && (
                                    <div className="flex items-start gap-3 bg-slate-950/60 border border-slate-800/80 rounded-xl p-3">
                                        <Image src={recog.dataUrl} alt={recog.name} title={recog.name} width={30} height={30} className="w-20 h-20 rounded-lg border border-slate-700 bg-white shrink-0 [image-rendering:pixelated]" />
                                        <div className="min-w-0">
                                            <div className="text-xs font-medium text-slate-300 truncate mb-1">{recog.name}</div>
                                            {!recogResult ? (
                                                <p className="text-[11px] text-slate-500 italic">Нажмите «Распознать»</p>
                                            ) : recogResult.activeIndices.length === 0 ? (
                                                <p className="text-[11px] text-red-300 italic">Все нейроны выдали 0 — буква не распознана</p>
                                            ) : (
                                                <>
                                                    <div className="flex flex-wrap gap-1 mb-2">
                                                        {recogResult.activeIndices.map((idx) => (
                                                            <span key={idx} className="px-1.5 py-0.5 rounded text-[11px] font-mono border bg-indigo-500/15 text-indigo-300 border-indigo-500/40">
                                                                {RUSSIAN_LETTERS[idx]}
                                                            </span>
                                                        ))}
                                                    </div>
                                                    {recogResult.activeIndices.length === 1 ? (
                                                        <p className="text-sm text-emerald-300 font-semibold">
                                                            Ответ: буква {RUSSIAN_LETTERS[recogResult.activeIndices[0]]}
                                                        </p>
                                                    ) : (
                                                        <p className="text-[11px] text-amber-300">
                                                            Сеть ещё не обучена — в списке {recogResult.activeIndices.length} букв вместо одной. Продолжайте обучение.
                                                        </p>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>
                </div>
            </div>
        </main>
    );
}
