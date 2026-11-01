// Генетический алгоритм поиска экстремума функции двух аргументов.
// Чистые функции без привязки к DOM.

export interface Individual {
    bits: string; // хромосома: bitsPerGene бит на x + bitsPerGene бит на y
    x: number;
    y: number;
}

export type SelectionType = 'roulette' | 'tournament';

export interface GaOptions {
    min: number;          // нижняя граница области поиска (общая для x и y)
    max: number;          // верхняя граница
    bitsPerGene: number;  // число бит на один аргумент (точность кодирования)
    popSize: number;
    crossoverProb: number;
    mutationProb: number; // вероятность инверсии каждого бита
    selection: SelectionType;
    elitism: boolean;
}

export interface GaState {
    population: Individual[];
    generation: number;
    bestF: number;
    bestX: number;
    bestY: number;
    avgF: number;
}

// Целевая функция Матьяса: f(x, y) = 0,26(x² + y²) − 0,48·x·y,
// глобальный минимум f(0, 0) = 0 на области [−10; 10]²
export function matyas(x: number, y: number): number {
    return 0.26 * (x * x + y * y) - 0.48 * x * y;
}

function randomBits(length: number): string {
    let bits = '';
    for (let i = 0; i < length; i++) bits += Math.random() < 0.5 ? '0' : '1';
    return bits;
}

// Декодирование гена: битовая строка → вещественное число на [min; max]
export function decodeGene(bits: string, min: number, max: number): number {
    const intValue = parseInt(bits, 2);
    const maxInt = 2 ** bits.length - 1;
    return min + (max - min) * (intValue / maxInt);
}

export function decode(bits: string, opts: GaOptions): { x: number; y: number } {
    const { bitsPerGene, min, max } = opts;
    return {
        x: decodeGene(bits.slice(0, bitsPerGene), min, max),
        y: decodeGene(bits.slice(bitsPerGene), min, max),
    };
}

function makeIndividual(bits: string, opts: GaOptions): Individual {
    const { x, y } = decode(bits, opts);
    return { bits, x, y };
}

export function randomIndividual(opts: GaOptions): Individual {
    return makeIndividual(randomBits(opts.bitsPerGene * 2), opts);
}

function evaluate(population: Individual[], generation: number): GaState {
    let bestF = Infinity;
    let bestX = 0;
    let bestY = 0;
    let sum = 0;
    for (const ind of population) {
        const f = matyas(ind.x, ind.y);
        sum += f;
        if (f < bestF) {
            bestF = f;
            bestX = ind.x;
            bestY = ind.y;
        }
    }
    return {
        population,
        generation,
        bestF,
        bestX,
        bestY,
        avgF: sum / population.length,
    };
}

export function initPopulation(opts: GaOptions): GaState {
    const population = Array.from({ length: opts.popSize }, () => randomIndividual(opts));
    return evaluate(population, 0);
}

// Приспособленность: задача минимизации — чем меньше f, тем выше fitness.
// Сдвиг (maxF − f) + ε делает значения неотрицательными для рулетки.
function fitnessList(population: Individual[]): number[] {
    const fs = population.map((p) => matyas(p.x, p.y));
    const maxF = Math.max(...fs);
    return fs.map((f) => maxF - f + 1e-6);
}

function selectRoulette(population: Individual[], fits: number[]): Individual {
    const total = fits.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < population.length; i++) {
        r -= fits[i];
        if (r <= 0) return population[i];
    }
    return population[population.length - 1];
}

function selectTournament(population: Individual[], fits: number[], k = 2): Individual {
    let best = Math.floor(Math.random() * population.length);
    for (let i = 1; i < k; i++) {
        const idx = Math.floor(Math.random() * population.length);
        if (fits[idx] > fits[best]) best = idx;
    }
    return population[best];
}

// Одноточечное скрещивание с вероятностью pc
function crossover(a: string, b: string, pc: number): [string, string] {
    if (Math.random() >= pc || a.length < 2) return [a, b];
    const point = 1 + Math.floor(Math.random() * (a.length - 1));
    return [a.slice(0, point) + b.slice(point), b.slice(0, point) + a.slice(point)];
}

// Мутация: инверсия каждого бита с вероятностью pm
function mutate(bits: string, pm: number): string {
    let out = '';
    for (const ch of bits) out += Math.random() < pm ? (ch === '0' ? '1' : '0') : ch;
    return out;
}

// Одно поколение: элитизм → отбор родителей → скрещивание → мутация → оценка
export function nextGeneration(state: GaState, opts: GaOptions): GaState {
    const population = state.population;
    const fits = fitnessList(population);
    const select =
        opts.selection === 'roulette'
            ? () => selectRoulette(population, fits)
            : () => selectTournament(population, fits);

    const next: Individual[] = [];
    if (opts.elitism) {
        next.push(population[fits.indexOf(Math.max(...fits))]);
    }
    while (next.length < opts.popSize) {
        const [c1, c2] = crossover(select().bits, select().bits, opts.crossoverProb);
        next.push(makeIndividual(mutate(c1, opts.mutationProb), opts));
        if (next.length < opts.popSize) {
            next.push(makeIndividual(mutate(c2, opts.mutationProb), opts));
        }
    }
    return evaluate(next, state.generation + 1);
}

// Сходимость: все хромосомы популяции одинаковы
export function isConverged(state: GaState): boolean {
    const first = state.population[0]?.bits;
    return state.population.every((ind) => ind.bits === first);
}
