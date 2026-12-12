import { describe, it, expect } from 'vitest';
import { canvasDosArredoresGerados, canvasDosArredoresDaImagem, ladoDosArredores } from './cenarioArredores';

describe('cenarioArredores (jsdom, sem canvas)', () => {
    it('ladoDosArredores(30) === 90', () => expect(ladoDosArredores(30)).toBe(90));
    it('sem getContext devolve null sem quebrar', () => {
        expect(canvasDosArredoresGerados({ bioma: 'floresta', semente: 1, detalhe: 'simples' }, 30, '#a9c4b8')).toBeNull();
        expect(canvasDosArredoresDaImagem({}, 30, '#000000')).toBeNull();
    });
    it('entradas invalidas -> null', () => {
        expect(canvasDosArredoresDaImagem(null, 30, '#000')).toBeNull();
        expect(canvasDosArredoresGerados(null, 30, '#000')).toBeNull();
        expect(canvasDosArredoresGerados({ bioma: 'x' }, 30, '#000')).toBeNull();
    });
});
