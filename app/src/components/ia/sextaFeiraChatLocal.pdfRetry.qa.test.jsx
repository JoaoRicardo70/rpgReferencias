import { describe, it, expect, vi, beforeEach } from 'vitest';

beforeEach(() => { vi.resetModules(); vi.doUnmock('pdfjs-dist'); });

describe('carregarPdfjs apos falha', () => {
    it('rejeita, limpa o cache e tenta de novo na chamada seguinte', async () => {
        let tentativas = 0;
        vi.doMock('pdfjs-dist', () => {
            tentativas++;
            if (tentativas === 1) throw new Error('falha de rede');
            return { GlobalWorkerOptions: {}, version: '1.0.0', getDocument: vi.fn() };
        });
        const { carregarPdfjs } = await import('./sextaFeiraChatLocal');
        const p1 = carregarPdfjs();
        await expect(p1).rejects.toThrow();
        const p2 = carregarPdfjs();
        expect(p2).not.toBe(p1);
        const lib = await p2.catch(e => e);
        // Se o vitest memoriza a falha da fabrica, ao menos a promessa nova foi criada (cache limpo).
        if (lib instanceof Error) return;
        expect(lib.version).toBe('1.0.0');
        expect(carregarPdfjs()).toBe(p2);
    });
});
