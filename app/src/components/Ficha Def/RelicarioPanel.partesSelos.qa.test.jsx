import React from 'react';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(), enviarParaFeed: vi.fn(), salvarFirebaseImediato: vi.fn() }));

import useStore from '../../stores/useStore';
import RelicarioPanel from './RelicarioPanel';
import { irParaCapitulo, partesVisiveis } from './testeNavegacaoFicha';

const ficha = () => useStore.getState().minhaFicha;
function preparar({ isMestre = true, ae = {}, fn } = {}) {
    useStore.setState({
        isMestre, meuNome: 'Heroi',
        minhaFicha: { inventario: [], notas: [], poderes: [], armaEspiritual: { acessoArma: true, ...ae }, ...(fn ? { fantasmaNobre: fn } : {}) },
    });
}
const montar = () => render(<RelicarioPanel />);
const barra = () => screen.queryByRole('group', { name: 'Selos do Relicário (só Mestre e Co-Mestre)' });
const parte = (c, id) => c.querySelector(`[data-parte="${id}"]`);
const botaoEquipar = () => screen.getByRole('button', { name: /EQUIPADA|GUARDADA|SELADA/ });
const PH_FN = 'Nome do Fantasma Nobre (Ex: EA - Scathach Tilith)';

beforeEach(() => { localStorage.removeItem('rpgRelicarioParte'); vi.spyOn(window, 'confirm').mockReturnValue(true); vi.spyOn(window, 'alert').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.removeItem('rpgRelicarioParte'); useStore.setState({ isMestre: false }); });

describe('Relicário: partes', () => {
    it('jogador só com Fantasma vê Fantasma + Arsenal e cai no Fantasma, sem selos', () => {
        preparar({ isMestre: false, ae: { acessoArma: false }, fn: { acesso: true } });
        const { container } = montar();
        expect(screen.getByRole('group', { name: 'Partes do Relicário' })).toBeTruthy();
        expect(partesVisiveis(container)).toEqual(['fantasma', 'arsenal']);
        expect(screen.getByPlaceholderText(PH_FN).disabled).toBe(true);
        expect(barra()).toBeNull();
        expect(container.querySelector('.relicario-mover-botao')).toBeNull();
    });
    it('parte escolhida persiste e é recuperada; parte indisponível cai na primeira', () => {
        preparar({ fn: { acesso: true } });
        let r = montar();
        fireEvent.click(parte(r.container, 'fantasma'));
        expect(localStorage.getItem('rpgRelicarioParte')).toBe('fantasma');
        cleanup();
        r = montar();
        expect(parte(r.container, 'fantasma').getAttribute('aria-pressed')).toBe('true');
        cleanup();
        preparar({ isMestre: false });
        r = montar();
        expect(parte(r.container, 'arma').getAttribute('aria-pressed')).toBe('true');
    });
    it('cada parte lembra o seu capítulo', () => {
        preparar({ fn: { acesso: true } });
        const { container } = montar();
        irParaCapitulo('formas', container);
        irParaCapitulo('fn-passivas', container);
        fireEvent.click(parte(container, 'arma'));
        expect(screen.getByText('🌌 Formas Base da Lâmina')).toBeTruthy();
        fireEvent.click(parte(container, 'fantasma'));
        expect(screen.getByRole('group', { name: 'Estágio do Fantasma Nobre' })).toBeTruthy();
    });
    it('páginas do Fantasma editam ficha.fantasmaNobre, não a Arma', () => {
        preparar({ ae: { acessoArma: true, nome: 'A', passivas: [] } });
        const { container } = montar();
        irParaCapitulo('fn-altar', container);
        fireEvent.change(screen.getByPlaceholderText(PH_FN), { target: { value: 'EA' } });
        expect(ficha().fantasmaNobre.nome).toBe('EA');
        irParaCapitulo('fn-passivas', container);
        fireEvent.click(screen.getAllByRole('button', { name: '+ Inscrever' })[0]);
        expect(ficha().fantasmaNobre.passivas).toHaveLength(1);
        expect(ficha().armaEspiritual).toMatchObject({ nome: 'A', passivas: [] });
    });
    it.each([
        ['passivas', {}, 'Estágio da Arma Espiritual', 2],
        ['passivas', { passivasFantasma: [{ id: 1, texto: 'x' }] }, 'Estágio da Arma Espiritual', 3],
        ['fn-passivas', {}, 'Estágio do Fantasma Nobre', 3],
    ])('estágios em %s %j', (cap, ae, rotulo, n) => {
        preparar({ ae, fn: { acesso: true } });
        const { container } = montar();
        irParaCapitulo(cap, container);
        expect(within(screen.getByRole('group', { name: rotulo })).getAllByRole('button')).toHaveLength(n);
    });
});

describe('Relicário: barra de selos', () => {
    it('5 selos com rótulos próprios para os dependentes', () => {
        preparar();
        montar();
        expect(within(barra()).getAllByRole('checkbox')).toHaveLength(5);
        ['Forma Verdadeira da Arma Espiritual', 'Forma Verdadeira do Fantasma Nobre', '3º estágio do Fantasma Nobre']
            .forEach(n => expect(screen.getByRole('checkbox', { name: n })).toBeTruthy());
    });
    it('cada selo grava no lugar certo e a tela atualiza', () => {
        preparar({ ae: { acessoArma: false } });
        const { container } = montar();
        const cbs = within(barra()).getAllByRole('checkbox');
        cbs.forEach(c => fireEvent.click(c));
        expect(ficha().armaEspiritual).toMatchObject({ acessoArma: true, acessoVerdadeira: false });
        expect(ficha().fantasmaNobre).toMatchObject({ acesso: true, acessoVerdadeira: false, acessoFantasma: true });
        expect(container.querySelector('.relicario-parte--selada')).toBeNull();
    });
});

describe('Relicário: equipar', () => {
    it('relíquia selada: botão SELADA desabilitado, mesmo para o Mestre', () => {
        preparar();
        const { container } = montar();
        irParaCapitulo('fn-altar', container);
        expect(botaoEquipar().textContent).toContain('🔒 SELADA');
        expect(botaoEquipar().disabled).toBe(true);
    });
    it('GUARDADA mostra a outra em uso; equipar o Fantasma guarda a Arma', () => {
        preparar({ fn: { acesso: true } });
        const { container } = montar();
        irParaCapitulo('fn-altar', container);
        expect(botaoEquipar().textContent).toContain('GUARDADA (em uso: Arma Espiritual)');
        fireEvent.click(botaoEquipar());
        expect(botaoEquipar().textContent).toContain('EQUIPADA');
        expect(ficha().fantasmaNobre.equipada).toBe(true);
        expect(ficha().armaEspiritual.equipada).toBe(false);
        irParaCapitulo('altar', container);
        expect(botaoEquipar().textContent).toContain('GUARDADA (em uso: Fantasma Nobre)');
    });
    it('jogador com relíquia trancada não equipa', () => {
        preparar({ isMestre: false, ae: { acessoArma: true, trancadaParaJogador: true } });
        montar();
        expect(botaoEquipar().disabled).toBe(true);
    });
});

describe('Relicário: mover/trocar', () => {
    const botao = (c) => c.querySelector('.relicario-mover-botao');
    it('sem conteúdo não há botão', () => {
        preparar();
        expect(botao(montar().container)).toBeNull();
    });
    it('move para o Fantasma e vai para a parte de destino', () => {
        preparar({ ae: { acessoArma: true, nome: 'EA' } });
        const { container } = montar();
        expect(botao(container).textContent).toContain('Mover para o Fantasma Nobre');
        fireEvent.click(botao(container));
        expect(ficha().fantasmaNobre).toMatchObject({ nome: 'EA', acesso: true, equipada: true });
        expect(ficha().armaEspiritual.acessoArma).toBe(false);
        expect(parte(container, 'fantasma').getAttribute('aria-pressed')).toBe('true');
        expect(screen.getByPlaceholderText(PH_FN).value).toBe('EA');
    });
    it('troca quando os dois têm conteúdo', () => {
        preparar({ ae: { acessoArma: true, nome: 'A' }, fn: { acesso: true, nome: 'B' } });
        const { container } = montar();
        expect(botao(container).textContent).toContain('Trocar com o Fantasma Nobre');
        fireEvent.click(botao(container));
        expect([ficha().armaEspiritual.nome, ficha().fantasmaNobre.nome]).toEqual(['B', 'A']);
    });
    it('cancelar a confirmação não muda nada', () => {
        window.confirm.mockReturnValue(false);
        preparar({ ae: { acessoArma: true, nome: 'EA' } });
        const { container } = montar();
        fireEvent.click(botao(container));
        expect(ficha().armaEspiritual.nome).toBe('EA');
        expect(ficha().fantasmaNobre).toBeUndefined();
    });
});
