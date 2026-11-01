import Link from 'next/link';
import { LABS } from './labs';

export default function HomePage() {
    const readyCount = LABS.filter((lab) => lab.ready).length;

    return (
        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-10">
            <header className="text-center space-y-3 mb-10">
                <h1 className="text-4xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-sky-400 to-emerald-400 bg-clip-text text-transparent">
                    СИИ: лабораторные работы
                </h1>
                <p className="text-sm text-slate-400 max-w-2xl mx-auto">
                    Пять лабораторных по искусственному интеллекту (ЛР №5–8 — одна работа) плюс место под курсовую.
                    Каждая работа — отдельная страница со своим кодом в папке{' '}
                    <code className="text-xs bg-slate-900 border border-slate-800 px-1.5 py-0.5 rounded text-sky-300">app/labs/</code>:
                    готовые лабораторные больше не меняются, новые добавляются по регламенту из{' '}
                    <code className="text-xs bg-slate-900 border border-slate-800 px-1.5 py-0.5 rounded text-sky-300">handoff.md</code>.
                </p>
                <p className="text-xs text-slate-500">
                    Готово {readyCount} из {LABS.length}
                </p>
            </header>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {LABS.map((lab) =>
                    lab.ready ? (
                        <Link
                            key={lab.slug}
                            href={`/labs/${lab.slug}`}
                            className="group flex flex-col gap-3 bg-slate-900/50 backdrop-blur-sm rounded-2xl border border-slate-800/80 shadow-xl p-5 transition-all hover:border-indigo-500/60 hover:bg-slate-900/80 hover:shadow-indigo-500/10 hover:-translate-y-0.5"
                        >
                            <div className="flex items-center justify-between">
                                <span className="text-3xl font-black text-slate-700 group-hover:text-indigo-500 transition-colors">
                                    {lab.numberTo ? `${lab.number}–${lab.numberTo}` : String(lab.number).padStart(2, '0')}
                                </span>
                                <span className="px-2 py-0.5 rounded text-[10px] font-medium border bg-emerald-500/10 text-emerald-300 border-emerald-500/30">
                                    готова
                                </span>
                            </div>
                            <h2 className="text-base font-semibold text-slate-100 leading-snug">
                                {lab.title}
                            </h2>
                            <p className="text-xs text-slate-400 leading-relaxed flex-1">
                                {lab.description}
                            </p>
                            <span className="text-xs font-medium text-indigo-400 group-hover:text-indigo-300 transition-colors">
                                Открыть →
                            </span>
                        </Link>
                    ) : (
                        <div
                            key={lab.slug}
                            className="flex flex-col gap-3 bg-slate-900/30 rounded-2xl border border-slate-800/50 border-dashed p-5 opacity-60"
                        >
                            <div className="flex items-center justify-between">
                                <span className="text-3xl font-black text-slate-800">
                                    {String(lab.number).padStart(2, '0')}
                                </span>
                                <span className="px-2 py-0.5 rounded text-[10px] font-medium border bg-slate-800/40 text-slate-500 border-slate-800">
                                    в планах
                                </span>
                            </div>
                            <h2 className="text-base font-semibold text-slate-500 leading-snug">
                                {lab.title}
                            </h2>
                            <p className="text-xs text-slate-600 leading-relaxed flex-1">
                                {lab.description}
                            </p>
                            <span className="text-xs font-medium text-slate-600">
                                Ожидается
                            </span>
                        </div>
                    )
                )}
            </div>
        </main>
    );
}
