import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaMestreGerenciadorCenas } from './MapaFerramentasMestre';

let ctx;
vi.mock('./MapaFormContext', async (importOriginal) => ({ ...(await importOriginal()), useMapaForm: () => ctx }));
vi.mock('../../stores/useStore', () => ({ default: vi.fn((sel) => (typeof sel === 'function' ? sel({}) : {})) }));

const montar = (extra = {}) => {
    ctx = {
        isMestre: true, souCriador: true, isModoRP: false, mestreVendoRP: false,
        cenario: { lista: { c1: { nome: 'Taverna', img: 'https://x/a.png' } } },
        cenaAtivaIdGlobal: 'c1', cenaRenderId: 'c1', setCenaVisualizadaId: vi.fn(), ativarCena: vi.fn(), deletarCena: vi.fn(), definirAcessoCena: null, jogadores: {},
        novaCenaNome: '', setNovaCenaNome: vi.fn(), novaCenaEscala: 1.5, setNovaCenaEscala: vi.fn(), novaCenaUnidade: 'm', setNovaCenaUnidade: vi.fn(),
        novaCenaTamanho: 30, setNovaCenaTamanho: vi.fn(),
        novaCenaApenasCriador: false, setNovaCenaApenasCriador: vi.fn(), uploadingMap: false, handleUploadNovaCena: vi.fn(),
        criarCenaComCenario: vi.fn(() => true), definirFundoDaCena: vi.fn(() => true), ...extra,
    };
    return render(<MapaMestreGerenciadorCenas />);
};
const seletor = (c) => c.querySelector('label.mapa-tamanho-cena select');

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('Gerenciador de Cenas - Tamanho da nova cena', () => {
    it('oferece 30/45/60 e marca o 30 como padrão', () => {
        const { container } = montar();
        const sel = seletor(container);
        expect(sel).toBeTruthy();
        const opcoes = [...sel.options];
        expect(opcoes.map(o => o.value)).toEqual(['30', '45', '60']);
        expect(opcoes[0].textContent).toBe('30×30 (padrão)');
        expect(opcoes[2].textContent).toBe('60×60');
        expect(sel.value).toBe('30');
    });

    it('trocar chama setNovaCenaTamanho com número', () => {
        const { container } = montar();
        fireEvent.change(seletor(container), { target: { value: '60' } });
        expect(ctx.setNovaCenaTamanho).toHaveBeenCalledWith(60);
        fireEvent.change(seletor(container), { target: { value: '45' } });
        expect(ctx.setNovaCenaTamanho).toHaveBeenLastCalledWith(45);
    });

    it('reflete o valor atual do contexto; sem valor cai em 30', () => {
        expect(seletor(montar({ novaCenaTamanho: 45 }).container).value).toBe('45');
        cleanup();
        expect(seletor(montar({ novaCenaTamanho: undefined }).container).value).toBe('30');
    });

    it('sem setNovaCenaTamanho no contexto o seletor não aparece (e não quebra)', () => {
        const { container } = montar({ setNovaCenaTamanho: undefined });
        expect(seletor(container)).toBeNull();
    });
});
