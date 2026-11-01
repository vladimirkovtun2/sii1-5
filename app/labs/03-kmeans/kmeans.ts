// Кластеризация методом k-средних — чистые функции без привязки к DOM.

export interface Point {
    x: number;
    y: number;
}

export type FieldMode = 'uniform' | 'blobs';

export interface KMeansStepResult {
    assignments: number[];
    centroids: Point[];
    displacement: number;
    sse: number;
}

// Гауссово случайное число (по Боксу–Маллеру)
function gaussian(): number {
    let u = 0;
    let v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value));

// Поле случайно сгенерированных точек:
// uniform — равномерно по всему полю; blobs — гауссовы облака вокруг случайных центров
export function generateField(
    count: number,
    width: number,
    height: number,
    mode: FieldMode,
    blobs: number,
    margin = 30
): Point[] {
    const points: Point[] = [];
    if (mode === 'blobs') {
        const centers = Array.from({ length: blobs }, () => ({
            x: margin + Math.random() * (width - 2 * margin),
            y: margin + Math.random() * (height - 2 * margin),
        }));
        const spread = Math.min(width, height) / (blobs + 2);
        for (let i = 0; i < count; i++) {
            const c = centers[Math.floor(Math.random() * centers.length)];
            points.push({
                x: clamp(c.x + gaussian() * spread, margin, width - margin),
                y: clamp(c.y + gaussian() * spread, margin, height - margin),
            });
        }
    } else {
        for (let i = 0; i < count; i++) {
            points.push({
                x: margin + Math.random() * (width - 2 * margin),
                y: margin + Math.random() * (height - 2 * margin),
            });
        }
    }
    return points;
}

// Начальные центроиды — k случайных точек поля
export function initCentroids(points: Point[], k: number): Point[] {
    const pool = points.slice();
    const centroids: Point[] = [];
    while (centroids.length < Math.min(k, pool.length)) {
        const idx = Math.floor(Math.random() * pool.length);
        centroids.push(pool.splice(idx, 1)[0]);
    }
    return centroids;
}

export function distance2(a: Point, b: Point): number {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return dx * dx + dy * dy;
}

// Одна итерация k-средних: отнесение каждой точки к ближайшему центроиду,
// затем пересчёт центроидов как среднего по кластеру
export function kMeansStep(points: Point[], centroids: Point[]): KMeansStepResult {
    const k = centroids.length;

    const assignments = points.map((p) => {
        let best = 0;
        let bestD = Infinity;
        for (let c = 0; c < k; c++) {
            const d = distance2(p, centroids[c]);
            if (d < bestD) {
                bestD = d;
                best = c;
            }
        }
        return best;
    });

    const sumsX = new Array<number>(k).fill(0);
    const sumsY = new Array<number>(k).fill(0);
    const counts = new Array<number>(k).fill(0);
    points.forEach((p, i) => {
        sumsX[assignments[i]] += p.x;
        sumsY[assignments[i]] += p.y;
        counts[assignments[i]]++;
    });

    // Пустой кластер оставляет центроиду на месте
    const next = centroids.map((c, idx) =>
        counts[idx] > 0
            ? { x: sumsX[idx] / counts[idx], y: sumsY[idx] / counts[idx] }
            : { ...c }
    );

    let displacement = 0;
    for (let i = 0; i < k; i++) {
        displacement = Math.max(displacement, Math.sqrt(distance2(centroids[i], next[i])));
    }

    // Сумма квадратов расстояний до своего центроида — ошибка разбиения
    let sse = 0;
    points.forEach((p, i) => {
        sse += distance2(p, next[assignments[i]]);
    });

    return { assignments, centroids: next, displacement, sse };
}
