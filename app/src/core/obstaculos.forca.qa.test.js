import { describe, it, expect } from 'vitest';
import { calcularArremesso, obstaculosDaCena } from './obstaculos';

const mapa = (marcas) => obstaculosDaCena({}, marcas);
const voar = (marcas, extra = {}) => calcularArremesso({ de: { x: 0, y: 0, z: 0 }, para: { x: 10, y: 0, z: 0 }, obstaculos: mapa(marcas), quebrar: true, ...extra });
const leve = { t: 'leve', h: 6 }; const medio = { t: 'medio', h: 8 }; const duro = { t: 'duro', h: 20 };

describe('calcularArremesso com forca', () => {
    it.each([
        ['leve', leve, 3], ['medio', medio, 6], ['duro', duro, 10],
    ])('%s: quebra com a força exata, não com uma a menos', (_, m, f) => {
        const passa = voar({ '3_0': m }, { forca: f });
        expect(passa.destruidas).toEqual([{ x: 3, y: 0 }]);
        expect(passa.impacto).toBeNull();
        const bate = voar({ '3_0': m }, { forca: f - 1 });
        expect(bate.destruidas).toEqual([]);
        expect(bate.impacto.casa).toEqual({ x: 3, y: 0 });
        expect(bate.destino.x).toBe(2);
    });
    it('quebrar não encurta o voo (força separada da distância)', () => {
        expect(voar({ '3_0': leve }, { forca: 3 }).destino).toEqual({ x: 10, y: 0, z: 0 });
        // sem forca, a distância é consumida
        expect(voar({ '3_0': leve }).destino.x).toBeLessThan(10);
    });
    it('a força é gasta a cada estrutura', () => {
        const r = voar({ '2_0': leve, '5_0': medio }, { forca: 8 });
        expect(r.atravessou).toHaveLength(1);
        expect(r.impacto.casa).toEqual({ x: 5, y: 0 });
        expect(voar({ '2_0': leve, '5_0': medio }, { forca: 9 }).atravessou).toHaveLength(2);
    });
    it('forca 0 não quebra mesmo com muito voo sobrando', () => {
        const r = voar({ '1_0': leve }, { forca: 0 });
        expect(r.destruidas).toEqual([]);
        expect(r.impacto.casa).toEqual({ x: 1, y: 0 });
    });
    it('força grande com voo curto quebra o que a distância sozinha não quebraria', () => {
        const curto = { de: { x: 0, y: 0, z: 0 }, para: { x: 3, y: 0, z: 0 }, obstaculos: mapa({ '2_0': duro }), quebrar: true };
        expect(calcularArremesso(curto).impacto).not.toBeNull();
        expect(calcularArremesso({ ...curto, forca: 11 }).destruidas).toEqual([{ x: 2, y: 0 }]);
    });
    it('quebrar=false ignora a força', () => {
        expect(voar({ '3_0': leve }, { forca: 100, quebrar: false }).destruidas).toEqual([]);
    });
    it('forca negativa ou inválida vale 0', () => {
        expect(voar({ '3_0': leve }, { forca: -5 }).destruidas).toEqual([]);
        expect(voar({ '3_0': leve }, { forca: 'abc' }).destruidas).toEqual([]);
    });
});
