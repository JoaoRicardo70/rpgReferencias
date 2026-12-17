import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import useStore from '../../stores/useStore';
import ExpansoesPainel from './ExpansoesPainel';

vi.mock('../../services/expansaoAcoes', () => ({
    tentarAtravessar: vi.fn(() => ({ sucesso: false })),
    golpearABarreira: vi.fn(() => Promise.resolve(true)),
    liberarNaExpansao: vi.fn(() => Promise.resolve({ ok: true })),
    desfazerExpansao: vi.fn(() => Promise.resolve(true)),
    pedirTentativa: vi.fn(() => Promise.resolve(true)),
    resolverTentativa: vi.fn(() => Promise.resolve(null)),
    apagarTentativa: vi.fn(() => Promise.resolve(true)),
}));

const exp = (id, nome, em, extra = {}) => ({ id, nome, categoria: 'expansao', ativa: true, expansao: { tipo: 'aberta' }, expansaoAtiva: { cenaId: 'c1', x: 10, y: 10, z: 0, raio: 5, em, liberados: [], ...extra } });
const ficha = (poderes, extra = {}) => ({ bio: {}, poderes, posicoes: { c1: { x: 40, y: 40, z: 0 } }, ...extra });

function preparar(personagens) {
    useStore.setState({ meuNome: 'Aliado', minhaFicha: ficha([]), personagens, isMestre: false, atorCombate: null, cenario: { ativa: 'c1' } });
}
beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => cleanup());

describe('ExpansoesPainel: Disputa', () => {
    it('mostra a colisao com o nome da outra Expansao e do dono', () => {
        preparar({
            Chefe: ficha([exp('a', 'Cemiterio', 1, { colisao: ['b|2'] })], { isNPC: true }),
            Vilao: ficha([exp('b', 'Santuario', 2)], { isNPC: true }),
        });
        render(<ExpansoesPainel />);
        expect(screen.getByText(/Fronteiras em colisão com Santuario \(Vilao\)/)).toBeTruthy();
    });
    it('nao mostra a linha sem colisao', () => {
        preparar({ Chefe: ficha([exp('a', 'Cemiterio', 1)], { isNPC: true }) });
        render(<ExpansoesPainel />);
        expect(screen.queryByText(/Fronteiras em colisão/)).toBeNull();
    });
    it('colisao vazia nao mostra a linha', () => {
        preparar({ Chefe: ficha([exp('a', 'Cemiterio', 1, { colisao: [] })], { isNPC: true }) });
        render(<ExpansoesPainel />);
        expect(screen.queryByText(/Fronteiras em colisão/)).toBeNull();
    });
    it('chave que nao corresponde a nenhuma aberta cai no texto generico', () => {
        preparar({ Chefe: ficha([exp('a', 'Cemiterio', 1, { colisao: ['zzz|9'] })], { isNPC: true }) });
        render(<ExpansoesPainel />);
        expect(screen.getByText(/Fronteiras em colisão com outra Expansão/)).toBeTruthy();
    });
    it('os dois lados mostram o outro', () => {
        preparar({
            Chefe: ficha([exp('a', 'Cemiterio', 1, { colisao: ['b|2'] })], { isNPC: true }),
            Vilao: ficha([exp('b', 'Santuario', 2, { colisao: ['a|1'] })], { isNPC: true }),
        });
        render(<ExpansoesPainel />);
        expect(screen.getByText(/colisão com Santuario \(Vilao\)/)).toBeTruthy();
        expect(screen.getByText(/colisão com Cemiterio \(Chefe\)/)).toBeTruthy();
    });
});
