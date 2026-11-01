// Искусственная жизнь (ЛР №5–8): мир, агенты с нейроконтроллером, трофическая цепочка.
// Чистые функции и классы без привязки к DOM — можно проверять вне браузера.
//
// Модель по методичке:
//  - действия агента: поворот влево, поворот вправо, шаг вперёд, поедание;
//  - контроллер — однослойная ИНС без функции активации: 4 нейрона по 12 входов,
//    линейная активация y = k·p, k = 1 (p — взвешенная сумма входов);
//  - 12 входов (рис. 15 методички): три направления (перед / слева / справа)
//    × три типа сущностей (бактерия, фагоцит, глюкоза) + близость ближайшей
//    бактерии, ближайшего фагоцита и ближайшей глюкозы;
//  - у агента есть здоровье и пространственные координаты x, y;
//  - чётный вариант: фагоциты едят бактерий и (с энергией в 4 раза меньше)
//    глюкозу, бактерии — только глюкозу; бактерии генерируются случайно
//    и живут, пока их кто-нибудь не съест;
//  - поедание возможно только при совпадении двух факторов: ИНС выдала
//    сигнал «поесть» и в зоне близости находится еда;
//  - размножение: агенты с здоровьем выше порога создают потомка, ИНС которого
//    — мутированная копия ИНС родителя; здоровье родителя делится пополам.

export const WORLD_W = 800;
export const WORLD_H = 600;

export const NUM_SENSORS = 12;   // входов у каждого нейрона
export const NUM_NEURONS = 4;    // нейронов в контроллере
export const ACTIVATION_K = 1;   // коэффициент линейной активации y = k·p, k = 1

export const EAT_RADIUS = 18;    // зона близости: дистанция поедания
export const STEP_SIZE = 3;      // базовый шаг агента за такт
export const TURN_RATE = 0.5;    // радиан за поворот
export const EAT_GAIN = 20;      // прирост здоровья от бактерии
export const GLUCOSE_GAIN_FACTOR = 0.25; // фагоцитам глюкоза даёт в 4 раза меньше энергии
export const EAT_COST = 0.5;     // стоимость попытки поедания
export const STEP_COST = 0.1;    // стоимость хода
export const TURN_COST = 0.05;   // стоимость поворота
export const IDLE_COST = 0.015;  // базовый метаболизм
export const MAX_HEALTH = 100;
export const REPRO_HEALTH = 96;  // порог здоровья для размножения
export const REPRO_PROB = 0.025;  // вероятность размножения за такт
export const MUTATION_RATE = 0.15;  // доля весов, меняющихся у потомка
export const MUTATION_STEP = 0.3;   // разброс мутации одного веса

export const SENSOR_RANGE = 180; // дальность направленных сенсоров
export const PROX_RANGE = 24;    // зона близости: соседние клетки по рис. 16 (чуть больше дистанции поедания)

export type AgentKind = 'phagocyte' | 'bacterium';
export type Action = 'turnLeft' | 'turnRight' | 'move' | 'eat';

export interface ActionDecision {
    action: Action;
    outputs: number[];
}

// Однослойный нейроконтроллер без функции активации: y = k·p, k = 1.
// Веса инициализируются «врождённым шаблоном рефлексов» своего вида
// (поиск пищи, избегание хищника, поедание вблизи) плюс индивидуальный шум.
export class NeuralController {
    weights: number[][]; // [нейрон][вход]

    constructor(kind: AgentKind, weights?: number[][]) {
        if (weights) {
            this.weights = weights;
            return;
        }
        // Входы: три направления × три типа сущностей + три канала близости:
        //   x1..x3  — перед:  бактерия, фагоцит, глюкоза
        //   x4..x6  — слева:   бактерия, фагоцит, глюкоза
        //   x7..x9  — справа:  бактерия, фагоцит, глюкоза
        //   x10 — близость ближайшей бактерии, x11 — фагоцита, x12 — глюкозы
        const w = Array.from({ length: NUM_NEURONS }, () => new Array<number>(NUM_SENSORS).fill(0));
        const noise = () => (Math.random() - 0.5) * 0.3;
        if (kind === 'phagocyte') {
            // пища: бактерии (предпочтительно) и глюкоза
            w[2][0] += 2.2;  w[2][2] += 1.6;   // шаг к добыче спереди
            w[2][3] += 0.6;  w[2][5] += 0.5;   // и к боковой пище (движение с поворотом)
            w[2][6] += 0.6;  w[2][8] += 0.5;
            w[2][9] += 1.2;  w[2][11] += 0.8;  // градиент близости
            w[0][3] += 1.2;  w[0][5] += 0.8;   // поворот влево к пище слева
            w[1][6] += 1.2;  w[1][8] += 0.8;   // поворот вправо к пище справа
            w[3][9] += 10.0; w[3][11] += 8.0;  // поедание: только вплотную (зона близости)
            w[3][0] += 0.3;  w[3][2] += 0.2;
        } else {
            // пища — только глюкоза; хищник — фагоцит
            w[2][2] += 1.8;  w[2][11] += 1.0;  // шаг к глюкозе
            w[2][5] += 0.5;  w[2][8] += 0.5;   // и к боковой глюкозе
            w[2][1] -= 1.5;  w[2][10] -= 1.2;  // замедление у хищника
            w[0][5] += 1.2;  w[0][7] += 1.1;   // влево: к глюкозе слева, от фагоцита справа
            w[1][8] += 1.2;  w[1][4] += 1.1;   // вправо: к глюкозе справа, от фагоцита слева
            w[0][1] += 1.0;  w[1][1] += 1.0;   // хищник спереди — разворот
            w[3][11] += 10.0; w[3][2] += 0.3;  // поедание: только вплотную (зона близости)
        }
        this.weights = w.map((row) => row.map((v) => v + noise()));
    }

    // Потомок получает копию ИНС родителя с мутацией отдельных весов
    mutated(): NeuralController {
        const weights = this.weights.map((row) =>
            row.map((w) => (Math.random() < MUTATION_RATE ? w + (Math.random() - 0.5) * 2 * MUTATION_STEP : w))
        );
        return new NeuralController('phagocyte', weights);
    }

    // Потенциалы нейронов: p_i = Σ w_ij · x_j, выход y = k·p (k = 1)
    decide(inputs: number[]): ActionDecision {
        const outputs = this.weights.map((w) =>
            ACTIVATION_K * w.reduce((sum, wj, j) => sum + wj * inputs[j], 0)
        );
        const maxIndex = outputs.indexOf(Math.max(...outputs));
        const actions: Action[] = ['turnLeft', 'turnRight', 'move', 'eat'];
        return { action: actions[maxIndex], outputs };
    }
}

let nextAgentId = 1;

export class Agent {
    id: number;
    kind: AgentKind;
    x: number;
    y: number;
    angle: number; // радианы, 0 — вправо
    health: number;
    speed: number;
    controller: NeuralController;
    actionCounts: Record<Action, number>;

    constructor(kind: AgentKind, x: number, y: number, angle: number, controller?: NeuralController) {
        this.id = nextAgentId++;
        this.kind = kind;
        this.x = x;
        this.y = y;
        this.angle = angle;
        this.health = MAX_HEALTH * 0.75;
        // хищник чуть быстрее добычи — иначе погоня на равных скоростях бесконечна
        this.speed = kind === 'phagocyte' ? 4.2 : 2.8;
        this.controller = controller ?? new NeuralController(kind);
        this.actionCounts = { turnLeft: 0, turnRight: 0, move: 0, eat: 0 };
    }
}

export interface Glucose {
    id: number;
    x: number;
    y: number;
}

let nextGlucoseId = 1;

export function makeGlucose(x: number, y: number): Glucose {
    return { id: nextGlucoseId++, x, y };
}

export interface WorldParams {
    phagocytes: number;
    bacteria: number;
    glucose: number;
}

export interface WorldStats {
    tick: number;
    phagocytesAlive: number;
    bacteriaAlive: number;
    glucoseCount: number;
    birthsPhagocytes: number;
    birthsBacteria: number;
    eatenBacteria: number;
    eatenGlucose: number;
    starved: number;
}

export interface World {
    agents: Agent[];        // фагоциты и бактерии
    glucose: Glucose[];
    params: WorldParams;
    stats: WorldStats;
}

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const wrap = (v: number, max: number) => ((v % max) + max) % max;

export function createWorld(params: WorldParams): World {
    const agents: Agent[] = [];
    for (let i = 0; i < params.phagocytes; i++) {
        agents.push(new Agent('phagocyte', rand(0, WORLD_W), rand(0, WORLD_H), rand(0, Math.PI * 2)));
    }
    for (let i = 0; i < params.bacteria; i++) {
        agents.push(new Agent('bacterium', rand(0, WORLD_W), rand(0, WORLD_H), rand(0, Math.PI * 2)));
    }
    const glucose: Glucose[] = [];
    for (let i = 0; i < params.glucose; i++) {
        glucose.push(makeGlucose(rand(0, WORLD_W), rand(0, WORLD_H)));
    }
    return {
        agents,
        glucose,
        params,
        stats: {
            tick: 0,
            phagocytesAlive: params.phagocytes,
            bacteriaAlive: params.bacteria,
            glucoseCount: params.glucose,
            birthsPhagocytes: params.phagocytes,
            birthsBacteria: params.bacteria,
            eatenBacteria: 0,
            eatenGlucose: 0,
            starved: 0,
        },
    };
}

// Евклидово расстояние с учётом замкнутости мира (тор)
function torusDist2(ax: number, ay: number, bx: number, by: number): number {
    let dx = Math.abs(ax - bx);
    let dy = Math.abs(ay - by);
    if (dx > WORLD_W / 2) dx = WORLD_W - dx;
    if (dy > WORLD_H / 2) dy = WORLD_H - dy;
    return dx * dx + dy * dy;
}

// Направленный канал: яркость ближайшей цели в секторе (0…1), 0 если сектор пуст
function sectorPresence(agent: Agent, targets: Array<{ x: number; y: number }>, sectorStart: number, sectorEnd: number): number {
    let best = 0;
    const range2 = SENSOR_RANGE * SENSOR_RANGE;
    for (const t of targets) {
        const d2 = torusDist2(agent.x, agent.y, t.x, t.y);
        if (d2 > range2) continue;
        const angleTo = Math.atan2(t.y - agent.y, t.x - agent.x);
        let rel = angleTo - agent.angle;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        if (rel >= sectorStart && rel < sectorEnd) {
            best = Math.max(best, 1 - Math.sqrt(d2) / SENSOR_RANGE);
        }
    }
    return best;
}

// Канал близости: 1 − d/PROX_RANGE для ближайшей цели, 0 за пределами дальности
function proximity(agent: Agent, targets: Array<{ x: number; y: number }>): number {
    let closest = Infinity;
    for (const t of targets) {
        closest = Math.min(closest, torusDist2(agent.x, agent.y, t.x, t.y));
    }
    if (closest === Infinity) return 0;
    return Math.max(0, 1 - Math.sqrt(closest) / PROX_RANGE);
}

// 12 входов нейроконтроллера (x1..x12), три направления относительно взгляда агента:
//   x1..x3  — перед:   бактерия, фагоцит, глюкоза (яркость ближайшей в секторе, 0–1)
//   x4..x6  — слева:    бактерия, фагоцит, глюкоза
//   x7..x9  — справа:   бактерия, фагоцит, глюкоза
//   x10 — близость ближайшей бактерии, x11 — ближайшего фагоцита, x12 — ближайшей глюкозы
export function sense(world: World, agent: Agent): number[] {
    const bacteria = world.agents.filter((a) => a.kind === 'bacterium');
    const phagocytes = world.agents.filter((a) => a.kind === 'phagocyte' && a.id !== agent.id); // себя не учитываем

    // три сектора по 120°: перед [−60°, 60°), слева [60°, 180°), справа [−180°, −60°)
    const SECTOR = Math.PI / 3;
    const sectors: Array<[number, number]> = [
        [-SECTOR, SECTOR],
        [SECTOR, Math.PI],
        [-Math.PI, -SECTOR],
    ];

    const inputs: number[] = [];
    for (const [start, end] of sectors) {
        inputs.push(
            sectorPresence(agent, bacteria, start, end),
            sectorPresence(agent, phagocytes, start, end),
            sectorPresence(agent, world.glucose, start, end)
        );
    }
    inputs.push(
        proximity(agent, bacteria),
        proximity(agent, phagocytes),
        proximity(agent, world.glucose)
    );
    return inputs;
}

function killAgent(world: World, agent: Agent): void {
    world.agents = world.agents.filter((a) => a.id !== agent.id);
}

// Поедание: только если еда в зоне близости (два фактора по методичке:
// сигнал ИНС «поесть» проверяется в цикле действий, здесь — зона близости)
function tryEat(world: World, agent: Agent, cost: number): void {
    agent.health = Math.max(0, agent.health - cost);
    let target: Agent | Glucose | undefined;
    if (agent.kind === 'phagocyte') {
        // пища фагоцита: бактерия (предпочтительно) или глюкоза (в 4 раза меньше энергии)
        target =
            world.agents.find(
                (a) => a.kind === 'bacterium' && torusDist2(a.x, a.y, agent.x, agent.y) <= EAT_RADIUS * EAT_RADIUS
            ) ??
            world.glucose.find((g) => torusDist2(g.x, g.y, agent.x, agent.y) <= EAT_RADIUS * EAT_RADIUS);
    } else {
        target = world.glucose.find((g) => torusDist2(g.x, g.y, agent.x, agent.y) <= EAT_RADIUS * EAT_RADIUS);
    }

    if (!target) return;

    const bacterium = target as Agent;
    if (bacterium.kind === 'bacterium') {
        agent.health = Math.min(MAX_HEALTH, agent.health + EAT_GAIN);
        killAgent(world, bacterium);
        world.stats.eatenBacteria++;
    } else {
        const gain = agent.kind === 'phagocyte' ? EAT_GAIN * GLUCOSE_GAIN_FACTOR : EAT_GAIN;
        agent.health = Math.min(MAX_HEALTH, agent.health + gain);
        const glucose = target as Glucose;
        world.glucose = world.glucose.filter((g) => g.id !== glucose.id);
        world.stats.eatenGlucose++;
    }
}

function spawnRandomBacterium(world: World): void {
    const b = new Agent('bacterium', rand(0, WORLD_W), rand(0, WORLD_H), rand(0, Math.PI * 2));
    b.health = rand(20, MAX_HEALTH / 2);
    world.agents.push(b);
    world.stats.birthsBacteria++;
}

// Один такт мира (рис. 17 методички): восприятие → нейроконтроллер → действие
// → обновление здоровья → размножение → генерация глюкозы/бактерий
export function stepWorld(world: World): World {
    const next: World = {
        agents: world.agents.map((a) => {
            const copy = new Agent(a.kind, a.x, a.y, a.angle, a.controller);
            copy.id = a.id;
            copy.health = a.health;
            copy.actionCounts = { ...a.actionCounts };
            return copy;
        }),
        glucose: world.glucose.map((g) => ({ ...g })),
        params: world.params,
        stats: { ...world.stats, tick: world.stats.tick + 1 },
    };

    for (const agent of next.agents) {
        const inputs = sense(next, agent);
        const { action } = agent.controller.decide(inputs);
        agent.actionCounts[action]++;

        switch (action) {
            case 'turnLeft':
                agent.angle -= TURN_RATE;
                agent.health -= TURN_COST;
                break;
            case 'turnRight':
                agent.angle += TURN_RATE;
                agent.health -= TURN_COST;
                break;
            case 'move':
                agent.x = wrap(agent.x + Math.cos(agent.angle) * agent.speed, WORLD_W);
                agent.y = wrap(agent.y + Math.sin(agent.angle) * agent.speed, WORLD_H);
                agent.health -= STEP_COST;
                break;
            case 'eat':
                // агент движется к цели и пытается съесть её в зоне близости:
                // оба фактора по методичке (сигнал ИНС + еда рядом), без «замерзания»
                agent.x = wrap(agent.x + Math.cos(agent.angle) * agent.speed, WORLD_W);
                agent.y = wrap(agent.y + Math.sin(agent.angle) * agent.speed, WORLD_H);
                agent.health -= STEP_COST;
                tryEat(next, agent, EAT_COST);
                break;
        }
        agent.angle = wrap(agent.angle, Math.PI * 2);
        agent.health -= IDLE_COST;
    }

    // Случайная генерация бактерий: ~1 новая в такт, пока их меньше стартового числа
    const bacteriaCount = next.agents.filter((a) => a.kind === 'bacterium').length;
    if (bacteriaCount < next.params.bacteria && Math.random() < 0.9) {
        spawnRandomBacterium(next);
    }

    // Глюкоза понемногу подрастает, чтобы мир не обеднял
    if (next.glucose.length < next.params.glucose && Math.random() < 0.3) {
        next.glucose.push(makeGlucose(rand(0, WORLD_W), rand(0, WORLD_H)));
    }

    // Гибель от голода и уничтожение умерших
    for (const agent of [...next.agents]) {
        if (agent.health <= 0) {
            killAgent(next, agent);
            next.stats.starved++;
        }
    }

    // Размножение: потомок получает мутированную ИНС родителя и половину его здоровья
    for (const agent of [...next.agents]) {
        if (agent.kind === 'phagocyte' && agent.health >= REPRO_HEALTH && Math.random() < REPRO_PROB) {
            const child = new Agent('phagocyte', agent.x, agent.y, agent.angle + rand(-0.5, 0.5), agent.controller.mutated());
            child.health = agent.health / 2;
            agent.health = agent.health / 2;
            next.agents.push(child);
            next.stats.birthsPhagocytes++;
        }
    }

    next.stats.phagocytesAlive = next.agents.filter((a) => a.kind === 'phagocyte').length;
    next.stats.bacteriaAlive = next.agents.filter((a) => a.kind === 'bacterium').length;
    next.stats.glucoseCount = next.glucose.length;
    return next;
}
