import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaAtalhoAtaques } from './MapaCombate';

// Livro de Combate: clicar numa carta (ou apertar 1-9) abre a janelinha de opções do golpe; Shift+clique rola direto.

let ctx;
vi.mock('../combate/AtaqueFormContext', () => ({ useAtaqueForm: () => ctx }));
vi.mock('../../stores/useStore');
vi.mock('../poderes/PoderesFormContext', () => ({ usePoderesForm: () => null }));
vi.mock('../arsenal/ArsenalFormContext', () => ({ useArsenalForm: () => null }));
vi.mock('../arsenal/ElementosFormContext', () => ({ useElementosForm: () => null, emogis: {}, cores: {} }));
vi.mock('./MapaFormContext', () => ({ useMapaForm: () => null, urlSeguraParaCss: (u) => u, calcularCA: () => 10 }));

const habilidade = { id: 'p1', nome: 'Golpe', custoPercentual: 10, custoPercentualMax: 30 };
const salvo = { id: 1, nome: 'Combo', config: { poderesIds: ['p1'], magiasIds: [], skillConfigs: { p1: { energiaCombustao: 'mana' } } } };
const formula = { id: 7, nome: 'Soco', formula: '2d6', letalidade: 1, energiaTipo: 'chakra', energiaCusto: 8, versao: 2 };

const montar = ({ conjura = false, formulasSalvas = [] } = {}) => {
    ctx = {
        minhaFicha: { poderes: [habilidade], ataquesElementais: [], combate: conjura ? { conjuraComoPoder: true } : {}, ataqueConfig: { ataquesSalvos: [salvo], formulasSalvas } },
        podeRolarDano: true, ignorarTravaAcerto: false, alvoAtaque: null,
        poderesAtivos: [habilidade], magiasOfensivas: [], armaEquipada: null,
        rolarAtaqueSalvo: vi.fn(), rolarDanoCustomizado: vi.fn(),
    };
    return render(<MapaAtalhoAtaques />);
};
const abrir = () => fireEvent.click(screen.getByTitle('Atalho dos Ataques Salvos'));
const fundo = () => document.querySelector('.livro-entidade-fundo');
const janelinha = () => document.querySelector('.golpe-opcoes');

afterEach(() => cleanup());
beforeEach(() => vi.clearAllMocks());

describe('Livro de Combate - janelinha de opções do golpe', () => {
    it('clicar na carta abre a janelinha e ainda não rola', () => {
        montar(); abrir();
        fireEvent.click(document.querySelector('.atalho-livro-carta'));
        expect(janelinha()).not.toBeNull();
        expect(ctx.rolarAtaqueSalvo).not.toHaveBeenCalled();
    });

    it('a tecla 1 também abre a janelinha', () => {
        montar(); abrir();
        fireEvent.keyDown(document, { key: '1' });
        expect(janelinha()).not.toBeNull();
        expect(ctx.rolarAtaqueSalvo).not.toHaveBeenCalled();
    });

    it('energia e débito escolhidos chegam ao rolarAtaqueSalvo e o Livro fecha', () => {
        montar(); abrir();
        fireEvent.click(document.querySelector('.atalho-livro-carta'));
        fireEvent.change(screen.getByLabelText(/Energia/), { target: { value: 'aura' } });
        fireEvent.click(screen.getByLabelText(/Debitar a energia/));
        fireEvent.click(screen.getByText('▶ ROLAR'));
        expect(ctx.rolarAtaqueSalvo).toHaveBeenCalledWith(salvo, expect.objectContaining({ energia: 'aura', debitar: false }));
        expect(fundo()).toBeNull();
    });

    it('"como Poder" só aparece com a capacidade liberada', () => {
        montar(); abrir();
        fireEvent.click(document.querySelector('.atalho-livro-carta'));
        expect(screen.queryByText(/Conjurar como Poder/)).toBeNull();
        cleanup();
        montar({ conjura: true }); abrir();
        fireEvent.click(document.querySelector('.atalho-livro-carta'));
        expect(screen.getByText(/Conjurar como Poder/)).toBeTruthy();
    });

    it('Cancelar fecha a janelinha sem rolar e mantém o Livro aberto', () => {
        montar(); abrir();
        fireEvent.click(document.querySelector('.atalho-livro-carta'));
        fireEvent.click(screen.getByText('Cancelar'));
        expect(janelinha()).toBeNull();
        expect(ctx.rolarAtaqueSalvo).not.toHaveBeenCalled();
        expect(fundo()).not.toBeNull();
    });

    it('Shift+clique rola direto, sem janelinha e sem opções', () => {
        montar(); abrir();
        fireEvent.click(document.querySelector('.atalho-livro-carta'), { shiftKey: true });
        expect(janelinha()).toBeNull();
        expect(ctx.rolarAtaqueSalvo).toHaveBeenCalledWith(salvo, null);
    });

    it('fórmula: vem com a energia e o custo salvos, e sem débito vira energia "nenhum"', () => {
        montar({ formulasSalvas: [formula] }); abrir();
        fireEvent.click(screen.getByText('Soco').closest('button'));
        fireEvent.click(screen.getByText('▶ ROLAR'));
        expect(ctx.rolarDanoCustomizado).toHaveBeenCalledWith('2d6', 1, 'chakra', 8);
        cleanup();
        montar({ formulasSalvas: [formula] }); abrir();
        fireEvent.click(screen.getByText('Soco').closest('button'));
        fireEvent.click(screen.getByLabelText(/Debitar a energia/));
        fireEvent.click(screen.getByText('▶ ROLAR'));
        expect(ctx.rolarDanoCustomizado).toHaveBeenCalledWith('2d6', 1, 'nenhum', 8);
    });

    it('fechar o Livro descarta a janelinha aberta', () => {
        montar(); abrir();
        fireEvent.click(document.querySelector('.atalho-livro-carta'));
        fireEvent.click(screen.getByText(/FECHAR LIVRO/));
        abrir();
        expect(janelinha()).toBeNull();
    });
});
