import React from 'react';
import { render, screen, cleanup, fireEvent, within, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(), enviarParaFeed: vi.fn() }));

import useStore from '../../stores/useStore';
import RelicarioPanel from './RelicarioPanel';
import { irParaCapitulo, partesVisiveis, capitulosVisiveis } from './testeNavegacaoFicha';

const inicial = useStore.getState();
function montar({ isMestre = false, ...arma } = {}) {
    useStore.setState({
        isMestre, meuNome: 'Heroi',
        minhaFicha: {
            ...inicial.minhaFicha, inventario: [], notas: [],
            armaEspiritual: {
                nome: '', passivas: [], runas: [], formas: [], formasVerdadeiras: [], passivasVerdadeira: [], runasVerdadeira: [],
                passivasFantasma: [], runasFantasma: [], estadoAtivo: 'base', acessoArma: true, acessoVerdadeira: true, acessoFantasma: false, ...arma,
            },
        },
    });
    return render(<RelicarioPanel />);
}
const arma = () => useStore.getState().minhaFicha.armaEspiritual;
const barra = () => screen.queryByRole('group', { name: 'Selos do Relicário (só Mestre e Co-Mestre)' });
const selo = (re) => within(barra()).getByRole('checkbox', { name: re });
const parte = (id) => document.querySelector(`[data-parte="${id}"]`);
const seletorBotao = (re) => screen.queryByRole('button', { name: re });
const status = () => screen.getByRole('status').textContent;

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); localStorage.removeItem('rpgRelicarioParte'); useStore.setState({ isMestre: false, minhaFicha: inicial.minhaFicha }); });

describe('partes do Relicário', () => {
    it('jogador só com Arma: 2 partes, aria-pressed, sem barra de selos', () => {
        montar();
        expect(partesVisiveis()).toEqual(['arma', 'arsenal']);
        expect(screen.getByRole('group', { name: 'Partes do Relicário' })).toBeTruthy();
        expect(parte('arma').getAttribute('aria-pressed')).toBe('true');
        expect(screen.getByRole('group', { name: 'Capítulos: Arma Espiritual' })).toBeTruthy();
        expect(barra()).toBeNull();
    });
    it('jogador sem Arma: sem seletor de partes, mesmo com Fantasma e parte salva', () => {
        localStorage.setItem('rpgRelicarioParte', 'fantasma');
        montar({ acessoArma: false, acessoFantasma: true });
        expect(screen.queryByRole('group', { name: 'Partes do Relicário' })).toBeNull();
        expect(screen.getByRole('group', { name: 'Capítulos: Arsenal & Suprimentos' })).toBeTruthy();
        expect(screen.queryByRole('status')).toBeNull();
    });
    it('parte escolhida persiste no localStorage e volta ao remontar', () => {
        montar();
        fireEvent.click(parte('arsenal'));
        expect(localStorage.getItem('rpgRelicarioParte')).toBe('arsenal');
        cleanup();
        render(<RelicarioPanel />);
        expect(parte('arsenal').getAttribute('aria-pressed')).toBe('true');
    });
    it('parte Fantasma: sem abas de capítulo; lembra o capítulo da Arma ao voltar', () => {
        montar({ acessoFantasma: true });
        irParaCapitulo('formas');
        fireEvent.click(parte('fantasma'));
        expect(capitulosVisiveis()).toEqual([]);
        expect(screen.getByText(/Dano do Fantasma Nobre/)).toBeTruthy();
        fireEvent.click(parte('arma'));
        expect(screen.getByText(/Formas Base da Lâmina/)).toBeTruthy();
    });
    it('selo do Fantasma retirado com a parte aberta cai na primeira visível', () => {
        montar({ acessoFantasma: true });
        fireEvent.click(parte('fantasma'));
        act(() => { useStore.getState().updateFicha(f => { f.armaEspiritual.acessoFantasma = false; }); });
        expect(partesVisiveis()).toEqual(['arma', 'arsenal']);
        expect(parte('arma').getAttribute('aria-pressed')).toBe('true');
        expect(screen.queryByText(/Dano do Fantasma Nobre/)).toBeNull();
    });
});

describe('selos (Mestre)', () => {
    it('3 checkboxes alternam os campos e a classe selada acompanha', () => {
        montar({ isMestre: true, acessoArma: false });
        expect(within(barra()).getAllByRole('checkbox')).toHaveLength(3);
        expect(parte('arma').className).toContain('relicario-parte--selada');
        expect(parte('fantasma').className).toContain('relicario-parte--selada');
        expect(parte('arsenal').className).not.toContain('selada');
        fireEvent.click(selo(/Arma Espiritual/));
        expect(arma().acessoArma).toBe(true);
        expect(parte('arma').className).not.toContain('selada');
        expect(parte('fantasma').className).toContain('selada');
        fireEvent.click(selo(/Fantasma Nobre/));
        expect(arma().acessoFantasma).toBe(true);
        expect(parte('fantasma').className).not.toContain('selada');
        fireEvent.click(selo(/Forma Verdadeira/));
        expect(arma().acessoVerdadeira).toBe(false);
        fireEvent.click(selo(/Forma Verdadeira/));
        expect(arma().acessoVerdadeira).toBe(true);
        fireEvent.click(selo(/Arma Espiritual/));
        expect(arma().acessoArma).toBe(false);
    });
});

describe('Fantasma Nobre: status, dano, estado', () => {
    const abrir = (opts) => { const r = montar(opts); fireEvent.click(parte('fantasma')); return r; };
    it('em vigor só com tudo liberado', () => {
        abrir({ acessoFantasma: true, estadoAtivo: 'fantasma' });
        expect(status()).toContain('em vigor:');
    });
    it.each([
        ['estado base', { isMestre: true, acessoFantasma: true }, 'não está em vigor'],
        ['sem selo do Fantasma', { isMestre: true, estadoAtivo: 'fantasma' }, 'sem o selo liberado'],
        ['sem selo da Arma', { isMestre: true, acessoArma: false, acessoFantasma: true, estadoAtivo: 'fantasma' }, 'sem o selo liberado'],
        ['desequipada', { acessoFantasma: true, estadoAtivo: 'fantasma', equipada: false }, 'desequipada'],
    ])('%s', (_n, opts, texto) => {
        abrir(opts);
        expect(status()).toContain(texto);
        expect(status()).not.toContain('Fantasma Nobre em vigor:');
    });
    it('clicar no estado Fantasma Nobre coloca em vigor', () => {
        abrir({ acessoFantasma: true });
        fireEvent.click(seletorBotao(/^⚜️ Fantasma Nobre$/));
        expect(arma().estadoAtivo).toBe('fantasma');
        expect(status()).toContain('em vigor:');
    });
    it('tem dano, Passivas, Runas e Buffs; Mestre edita danoBaseFantasma', () => {
        abrir({ isMestre: true });
        const input = screen.getByPlaceholderText('vazio = usa o da Base');
        fireEvent.change(input, { target: { value: '99d10' } });
        expect(arma().danoBaseFantasma).toBe('99d10');
        expect(screen.getByText(/Passivas \(Fantasma Nobre\)/)).toBeTruthy();
        expect(screen.getByText(/Runas & Multiplicadores \(Fantasma Nobre\)/)).toBeTruthy();
        expect(screen.getByText(/Buffs e Debuffs reais \(Fantasma Nobre\)/)).toBeTruthy();
    });
    it('jogador tem o dano desabilitado', () => {
        abrir({ acessoFantasma: true });
        expect(screen.getByPlaceholderText('vazio = usa o da Base').disabled).toBe(true);
    });
    it('Altar mantém dano Verdadeira, sem dano do Fantasma', () => {
        montar({ isMestre: true, acessoFantasma: true });
        expect(screen.getByText(/Dano da Forma Verdadeira/)).toBeTruthy();
        expect(screen.queryByText(/Dano d[ao] Fantasma/)).toBeNull();
    });
    it('Estigmas & Runas só tem Base e Forma Verdadeira', () => {
        montar({ isMestre: true });
        irParaCapitulo('passivas');
        const g = screen.getByRole('group', { name: 'Estado da Arma' });
        const botoes = within(g).getAllByRole('button').map(b => b.textContent);
        expect(botoes).toHaveLength(2);
        expect(botoes.join('|')).not.toContain('Fantasma');
    });
    it('jogador sem selo não vê o botão Fantasma no seletor; Mestre sempre vê', () => {
        montar();
        expect(seletorBotao(/^(🔒|⚜️) Fantasma Nobre/)).toBeNull();
        expect(seletorBotao(/Forma Verdadeira/)).toBeTruthy();
        cleanup();
        montar({ isMestre: true });
        expect(screen.getAllByRole('button', { name: /^⚜️ Fantasma Nobre$/ }).some(b => !b.dataset.parte)).toBe(true);
    });
});
