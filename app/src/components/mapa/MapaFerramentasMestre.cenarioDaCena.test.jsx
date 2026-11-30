import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaMestreGerenciadorCenas } from './MapaFerramentasMestre';

// Gerenciador de Cenas: o 🏞️ de cada cena troca o cenário pronto dela (ou volta à imagem enviada).

let ctx;
vi.mock('./MapaFormContext', async (importOriginal) => ({ ...(await importOriginal()), useMapaForm: () => ctx }));
vi.mock('../../stores/useStore', () => ({ default: vi.fn((sel) => (typeof sel === 'function' ? sel({}) : {})) }));

const montar = (extra = {}) => {
    ctx = {
        isMestre: true, souCriador: true, isModoRP: false, mestreVendoRP: false,
        cenario: { lista: { c1: { nome: 'Taverna', img: 'https://x/a.png' }, c2: { nome: 'Bosque', img: 'https://x/b.png', fundo: { bioma: 'floresta', semente: 5, detalhe: 'elaborado' } } } },
        cenaAtivaIdGlobal: 'c1', cenaRenderId: 'c1', setCenaVisualizadaId: vi.fn(), ativarCena: vi.fn(), deletarCena: vi.fn(), definirAcessoCena: null, jogadores: {},
        novaCenaNome: '', setNovaCenaNome: vi.fn(), novaCenaEscala: 1.5, setNovaCenaEscala: vi.fn(), novaCenaUnidade: 'm', setNovaCenaUnidade: vi.fn(),
        novaCenaApenasCriador: false, setNovaCenaApenasCriador: vi.fn(), uploadingMap: false, handleUploadNovaCena: vi.fn(),
        criarCenaComCenario: vi.fn(() => true), definirFundoDaCena: vi.fn(() => true), ...extra,
    };
    return render(<MapaMestreGerenciadorCenas />);
};
const botoesCenario = () => screen.getAllByTitle(/Trocar o cenário pronto desta cena/);

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('Gerenciador de Cenas - trocar o cenário de uma cena já criada', () => {
    it('cada cena tem o botão 🏞️', () => {
        montar();
        expect(botoesCenario()).toHaveLength(2);
    });

    it('cena só com imagem: abre o seletor, aplica o cenário escolhido e fecha', () => {
        montar();
        fireEvent.click(botoesCenario()[0]);
        fireEvent.change(screen.getByLabelText(/Bioma/), { target: { value: 'gelo' } });
        fireEvent.change(screen.getByLabelText(/Detalhe/), { target: { value: 'elaborado' } });
        fireEvent.click(screen.getByText('✅ Aplicar na cena'));
        expect(ctx.definirFundoDaCena).toHaveBeenCalledTimes(1);
        expect(ctx.definirFundoDaCena.mock.calls[0][0]).toBe('c1');
        expect(ctx.definirFundoDaCena.mock.calls[0][1]).toMatchObject({ bioma: 'gelo', detalhe: 'elaborado' });
        expect(screen.queryByLabelText(/Bioma/)).toBeNull();
    });

    it('cena que já tem cenário: abre com o que ela tem e oferece voltar à imagem', () => {
        montar();
        fireEvent.click(botoesCenario()[1]);
        expect(screen.getByLabelText(/Bioma/).value).toBe('floresta');
        expect(screen.getByLabelText(/Detalhe/).value).toBe('elaborado');
        fireEvent.click(screen.getByText(/Voltar à imagem/));
        expect(ctx.definirFundoDaCena).toHaveBeenCalledWith('c2', null);
    });

    it('cena sem cenário pronto não oferece "Voltar à imagem"', () => {
        montar();
        fireEvent.click(botoesCenario()[0]);
        expect(screen.queryByText(/Voltar à imagem/)).toBeNull();
    });

    it('clicar no 🏞️ de novo fecha o seletor; Fechar também', () => {
        montar();
        fireEvent.click(botoesCenario()[0]);
        expect(screen.getByLabelText(/Bioma/)).toBeTruthy();
        fireEvent.click(botoesCenario()[0]);
        expect(screen.queryByLabelText(/Bioma/)).toBeNull();
        fireEvent.click(botoesCenario()[0]);
        fireEvent.click(screen.getByText('Fechar'));
        expect(screen.queryByLabelText(/Bioma/)).toBeNull();
    });

    it('se aplicar falhar o seletor continua aberto', () => {
        montar({ definirFundoDaCena: vi.fn(() => false) });
        fireEvent.click(botoesCenario()[0]);
        fireEvent.click(screen.getByText('✅ Aplicar na cena'));
        expect(screen.getByLabelText(/Bioma/)).toBeTruthy();
    });
});
