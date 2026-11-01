// Однослойный перцептрон для распознавания букв.
// Чистая математика без привязки к DOM — можно проверять вне браузера.

// Русский алфавит, 33 буквы (с Ё) — по одному нейрону на букву.
export const RUSSIAN_LETTERS: string[] = [
    'А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ё', 'Ж', 'З', 'И', 'Й',
    'К', 'Л', 'М', 'Н', 'О', 'П', 'Р', 'С', 'Т', 'У', 'Ф',
    'Х', 'Ц', 'Ч', 'Ш', 'Щ', 'Ъ', 'Ы', 'Ь', 'Э', 'Ю', 'Я',
];

// Искусственный нейрон: инкапсулирует веса каналов, входные сигналы,
// функцию активации и выходной сигнал.
export class Neuron {
    weights: number[];
    inputs: number[];
    output = 0;

    constructor(inputCount: number) {
        this.weights = new Array<number>(inputCount).fill(0);
        this.inputs = new Array<number>(inputCount).fill(0);
    }

    setInputs(inputs: number[]): void {
        this.inputs = inputs;
    }

    // Пороговая (ступенчатая) функция активации: 1 если взвешенная сумма >= 0, иначе 0
    activate(): number {
        let sum = 0;
        for (let j = 0; j < this.weights.length; j++) {
            sum += this.weights[j] * this.inputs[j];
        }
        this.output = sum >= 0 ? 1 : 0;
        return this.output;
    }

    // Перевычисление весов: w(t+1) = w(t) + η · E · x
    train(error: number, learningRate: number): void {
        for (let j = 0; j < this.weights.length; j++) {
            this.weights[j] += learningRate * error * this.inputs[j];
        }
    }
}

export interface TrainingSample {
    inputs: number[];
    targetLetterIndex: number;
}

export interface RunResult {
    outputs: number[];
    activeIndices: number[];
}

// Слой нейронов хранится как коллекция объектов Neuron.
export class PerceptronNetwork {
    neurons: Neuron[];

    constructor(letterCount: number, inputCount: number) {
        this.neurons = Array.from({ length: letterCount }, () => new Neuron(inputCount));
    }

    // Подача входных сигналов и съём выходных
    run(inputs: number[]): RunResult {
        this.neurons.forEach((neuron) => neuron.setInputs(inputs));
        const outputs = this.neurons.map((neuron) => neuron.activate());
        return {
            outputs,
            activeIndices: outputs.flatMap((value, index) => (value === 1 ? [index] : [])),
        };
    }

    // Один шаг обучения на образце: E = D − Y, затем коррекция весов
    trainSample(inputs: number[], targetLetterIndex: number, learningRate: number): void {
        const { outputs } = this.run(inputs);
        this.neurons.forEach((neuron, index) => {
            const expected = index === targetLetterIndex ? 1 : 0;
            const error = expected - outputs[index];
            neuron.train(error, learningRate);
        });
    }

    // Одна эпоха — прогон всех образцов по порядку
    trainEpoch(samples: TrainingSample[], learningRate: number): void {
        for (const sample of samples) {
            this.trainSample(sample.inputs, sample.targetLetterIndex, learningRate);
        }
    }

    // Обучение завершено, когда каждая картинка даёт ровно одну активную букву — свою
    isLearned(samples: TrainingSample[]): boolean {
        return samples.every((sample) => {
            const { outputs, activeIndices } = this.run(sample.inputs);
            return activeIndices.length === 1 && outputs[sample.targetLetterIndex] === 1;
        });
    }
}
