import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { MestreVisorJogadores } from './MestreSubComponents';
import * as MestreFormContext from './MestreFormContext';
import useStore from '../../stores/useStore';

vi.mock('./MestreFormContext', async (importOriginal) => ({ ...(await importOriginal()), useMestreForm: vi.fn() }));
vi.mock('./PainelMestreSandbox', () => ({ default: () => null, TODAS_CONDICOES_BASE: [] }));
vi.mock('../../stores/useStore', async (importOriginal) => {
    const actual = await importOriginal();
    const mockHook = vi.fn();
    mockHook.getState = vi.fn(() => ({ isMestre: false, minhaFicha: null, personagens: {} }));
    return { ...actual, default: mockHook };
});

afterEach(() => { cleanup(); vi.clearAllMocks(); });

// Prestígio base de cada vital = 30 -> P.VIT = 30.
function pontosVitais(extra) {
    const ficha = { bio: {}, vida: { base: 30000000 }, chakra: { base: 300000000 }, corpo: { base: 300000000 }, mana: { base: 0 }, aura: { base: 0 }, ...extra };
    MestreFormContext.useMestreForm.mockReturnValue({
        jogadoresComStats: [{ nome: 'Aria', ficha, classId: 'mago', percHp: 100 }], meuNome: 'x', userLogado: 'x',
        handleApagarJogador: vi.fn(), fmt: String, toggleCoMestre: vi.fn(), mesaCriador: 'x', mesaMestres: {},
    });
    const estado = { personagens: {}, minhaFicha: null, divisorPoderMesa: 1 };
    useStore.mockImplementation((s) => (typeof s === 'function' ? s(estado) : estado));
    render(<MestreVisorJogadores />);
    return screen.getByText('P.VIT').parentElement.textContent;
}
const mformas = [{ atributo: 'vida', propriedade: 'mformas', valor: 20 }];

describe('Mestre — Pontos Vitais não leem multiplicador de Poder', () => {
    it('sem efeitos: 30', () => expect(pontosVitais({})).toBe('P.VIT30 / 30'));
    it('mformas de um Poder ativo não muda', () => {
        expect(pontosVitais({ poderes: [{ id: 'p', ativa: true, efeitos: mformas }] })).toBe('P.VIT30 / 30');
    });
    it('o mesmo mformas num Item equipado continua valendo (vida 30 -> 60)', () => {
        expect(pontosVitais({ inventario: [{ id: 'i', equipado: true, efeitos: mformas }] })).toBe('P.VIT40 / 40');
    });
});
