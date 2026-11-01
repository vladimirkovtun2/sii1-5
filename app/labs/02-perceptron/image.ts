// Преобразование картинки в вектор входных сигналов нейрона.
// Аналог связки Bitmap + GetPixel из задания: 1 — чёрный пиксель, 0 — белый.

export const IMAGE_SIZE = 30;

export interface BinarizedImage {
    vector: number[];
    dataUrl: string;
}

// Картинка приводится к 30×30 (аналог Image.FromFile + GetPixel по сетке пикселей)
export async function fileToBinaryVector(file: File): Promise<BinarizedImage> {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = IMAGE_SIZE;
    canvas.height = IMAGE_SIZE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas 2D недоступен');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, IMAGE_SIZE, IMAGE_SIZE);
    ctx.drawImage(bitmap, 0, 0, IMAGE_SIZE, IMAGE_SIZE);
    bitmap.close();

    const { data } = ctx.getImageData(0, 0, IMAGE_SIZE, IMAGE_SIZE);
    const vector = new Array<number>(IMAGE_SIZE * IMAGE_SIZE);
    for (let i = 0; i < vector.length; i++) {
        const r = data[i * 4];
        const g = data[i * 4 + 1];
        const b = data[i * 4 + 2];
        const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
        vector[i] = luminance < 128 ? 1 : 0;
    }

    // Превью показывает именно то, что «видит» нейрон: чисто чёрное на белом
    const preview = ctx.createImageData(IMAGE_SIZE, IMAGE_SIZE);
    for (let i = 0; i < vector.length; i++) {
        const shade = vector[i] === 1 ? 0 : 255;
        preview.data[i * 4] = shade;
        preview.data[i * 4 + 1] = shade;
        preview.data[i * 4 + 2] = shade;
        preview.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(preview, 0, 0);

    return { vector, dataUrl: canvas.toDataURL() };
}
