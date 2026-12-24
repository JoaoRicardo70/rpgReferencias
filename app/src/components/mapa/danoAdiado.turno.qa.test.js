import { describe, it, expect, beforeEach } from 'vitest';
import { aplicarDanoDeEstadosNoTurno } from './MapaFormContext';
import useStore from '../../stores/useStore';

const ficha = (o = {}) => ({ vida: { atual: 500000, base: 1000000 }, poderes: [], inventario: [], passivas: [], combate: {}, ...o });
beforeEach(() => useStore.setState({ personagens: {}, cenario: { ativa: 'c' } }));

describe('aplicarDanoDeEstadosNoTurno com dano adiado', () => {
    it('cobra, tira da Vida e nao cobra de novo', () => {
        const f = ficha({ combate: { danosAdiados: [{ valor: 40, origem: 'Raio' }] } });
        const t = aplicarDanoDeEstadosNoTurno(f, 'Heroi');
        expect(t).toContain('Raio'); expect(t).toContain('-40');
        expect(f.vida.atual).toBeLessThan(500000);
        expect(f.combate.danosAdiados).toBeNull();
        const depois = f.vida.atual;
        expect(aplicarDanoDeEstadosNoTurno(f, 'Heroi')).toBe('');
        expect(f.vida.atual).toBe(depois);
    });
    it('junto com estados: os dois textos', () => {
        const f = ficha({ condicoes: [{ id: 'queimado', stacks: 1 }], combate: { danosAdiados: [{ valor: 10 }] } });
        const t = aplicarDanoDeEstadosNoTurno(f, 'Heroi');
        expect(t).toContain('1x'); expect(t).toContain('golpe anterior');
    });
    it('escudo absorve o adiado', () => {
        const f = ficha({ escudos: [{ id: 'e', nome: 'D', valor: 100, tipo: 'escudo' }], combate: { danosAdiados: [{ valor: 40 }] } });
        aplicarDanoDeEstadosNoTurno(f, 'Heroi');
        expect(f.vida.atual).toBe(500000);
    });
    it('Imunidade total: nao sofre e o adiado e descartado', () => {
        const f = ficha({ combate: { imunidadeTotal: { turnosRestantes: 2 }, danosAdiados: [{ valor: 40 }] } });
        const t = aplicarDanoDeEstadosNoTurno(f, 'Heroi');
        expect(t).not.toContain('golpe anterior');
        expect(f.vida.atual).toBe(500000);
        expect(f.combate.danosAdiados).toBeNull();
    });
    it('sem nada / sem vida: texto vazio', () => {
        expect(aplicarDanoDeEstadosNoTurno(ficha(), 'Heroi')).toBe('');
        expect(aplicarDanoDeEstadosNoTurno({ combate: { danosAdiados: [{ valor: 4 }] } }, 'Heroi')).toBe('');
        expect(aplicarDanoDeEstadosNoTurno({}, 'Heroi')).toBe('');
    });
});
