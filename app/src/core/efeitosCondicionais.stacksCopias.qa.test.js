import { describe, it, expect, afterEach } from 'vitest';
import { coletarEfeitos, somarEfeitosBase } from './efeitosCondicionais.js';
import useStore from '../stores/useStore.js';

// QA — coletarEfeitos inclui Stacks aprovados, cópias da Matriz em efeito e Leis da Cena da mesa.

const marc = (extra = {}) => ({ id: 'm1', nome: 'Fúria', alvo: 'acerto', bonus: 2, stacks: 3, aprovado: true, porTurno: true, ...extra });
const copia = (extra = {}) => ({ id: 'c1', nome: 'Sharingan', alvo: 'acerto', valor: 4, estado: 'ativa', ...extra });

afterEach(() => { useStore.setState({ personagens: {}, cenario: null }); });

describe('Stacks por Turno em coletarEfeitos', () => {
    it('marcador aprovado de acerto sobe o acerto', () => {
        expect(somarEfeitosBase({ marcadores: [] }, 'acerto')).toBe(0);
        expect(somarEfeitosBase({ marcadores: [marc()] }, 'acerto')).toBe(6);
    });
    it('marcador pendente não sobe', () => {
        expect(somarEfeitosBase({ marcadores: [marc({ aprovado: false })] }, 'acerto')).toBe(0);
    });
    it('alvo diferente não mistura; antigo sem alvo não entra', () => {
        const f = { marcadores: [marc({ alvo: 'evasiva' }), { nome: 'Acerto', bonus: 5, stacks: 2 }] };
        expect(somarEfeitosBase(f, 'acerto')).toBe(0);
        expect(somarEfeitosBase(f, 'evasiva')).toBe(6);
    });
    it('aparece em coletarEfeitos com o nome do marcador', () => {
        expect(coletarEfeitos({ marcadores: [marc()] }).some(e => e.nome === 'Stacks: Fúria' && e.valor === 6)).toBe(true);
    });
});

describe('Matriz Utilitária em coletarEfeitos', () => {
    const util = { poder: true, poderVertente: 'Utilitario' };
    it('cópia ativa dentro da capacidade soma', () => {
        expect(somarEfeitosBase({ hierarquia: util, combate: { copias: [copia()] } }, 'acerto')).toBe(4);
    });
    it('pendente, sem Vertente ou fora da capacidade não soma', () => {
        expect(somarEfeitosBase({ hierarquia: util, combate: { copias: [copia({ estado: 'pendente' })] } }, 'acerto')).toBe(0);
        expect(somarEfeitosBase({ hierarquia: {}, combate: { copias: [copia()] } }, 'acerto')).toBe(0);
        const tres = [copia({ id: 'a' }), copia({ id: 'b' }), copia({ id: 'c' })];
        expect(somarEfeitosBase({ hierarquia: util, combate: { copias: tres } }, 'acerto')).toBe(8); // capacidade 2
    });
    it('Stacks e cópias somam juntos', () => {
        expect(somarEfeitosBase({ hierarquia: util, marcadores: [marc()], combate: { copias: [copia()] } }, 'acerto')).toBe(10);
    });
});

describe('Leis da Cena da mesa em coletarEfeitos', () => {
    it('Lei ativa de outro na cena ativa penaliza; sem mesa não', () => {
        const alvo = { posicoes: { c1: { x: 0, y: 0 } } };
        expect(somarEfeitosBase(alvo, 'evasiva')).toBe(0);
        const autor = { posicoes: { c1: { x: 2, y: 2 } }, hierarquia: { infinity: true, infinityVertente: 'Conceitual' }, combate: { leis: [{ id: 'l', texto: 'Peso', tipo: 'peso', estado: 'ativa', nivel: 2 }] } };
        useStore.setState({ personagens: { Autor: autor }, cenario: { ativa: 'c1' } });
        expect(somarEfeitosBase(alvo, 'evasiva')).toBe(-6);
    });
});
