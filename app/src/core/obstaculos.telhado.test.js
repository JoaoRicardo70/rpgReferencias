import { describe, it, expect } from 'vitest';
import { calcularArremesso, chaveCasa } from './obstaculos';

const predio = { classe: 'duro', nome: 'Prédio', altura: 14.4 };
const mapa = (...casas) => new Map(casas.map(([x, y, o]) => [chaveCasa(x, y), o || predio]));

describe('calcularArremesso: telhado e limites', () => {
    it('jogado de cima do predio sai do telhado e cai no chao', () => {
        const r = calcularArremesso({ de: { x: 5, y: 5, z: 15 }, para: { x: 12, y: 5, z: 0 }, obstaculos: mapa([5, 5], [6, 5]), escala: 1.5 });
        expect(r.impacto.tipo).toBe('chao');
        expect(r.destino).toMatchObject({ x: 12, y: 5, z: 0 });
    });
    it('jogado reto para baixo em cima do predio bate no telhado e fica por cima', () => {
        const r = calcularArremesso({ de: { x: 5, y: 5, z: 30 }, para: { x: 5, y: 5, z: 0 }, obstaculos: mapa([5, 5]) });
        expect(r.impacto.tipo).toBe('obstaculo');
        expect(r.destino.z).toBe(15);
    });
    it('altura absurda nao trava', () => {
        const antes = Date.now();
        calcularArremesso({ de: { x: 1, y: 1, z: 0 }, para: { x: 5, y: 1, z: 999999999 }, obstaculos: new Map() });
        expect(Date.now() - antes).toBeLessThan(1000);
    });
});
