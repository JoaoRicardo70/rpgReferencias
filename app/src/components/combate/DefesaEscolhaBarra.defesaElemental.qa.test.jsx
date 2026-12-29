import React from 'react';
import { render, cleanup, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import DefesaEscolhaBarra from './DefesaEscolhaBarra';
import useStore from '../../stores/useStore';
import { enviarParaFeed, salvarFichaSilencioso, salvarCamposPersonagem } from '../../services/firebase-sync';
import * as servico from '../../services/escolhaDefesa';

vi.mock('../../services/firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarCenarioCompleto: vi.fn() }));
vi.mock('../../services/gatilhosEventos', () => ({ dispararResultadoDoAcerto: vi.fn(() => []) }));
vi.mock('../../services/escolhaDefesa', async (o) => { const real = await o(); return { ...real, responderDefesa: vi.fn(real.responderDefesa) }; });

const tec = (elemento) => ({ id: elemento, nome: `T ${elemento}`, elemento, equipado: true });
const ficha = (over = {}) => ({ poderes: [], passivas: [], inventario: [], ...over });
const comElementos = (reacao = 1, extra = {}) => ficha({ ataquesElementais: [tec('Água'), tec('Vento'), tec('Terra')], acoes: { reacao: { atual: reacao } }, ...extra });
const pedido = (alvos = ['Heroi'], extra = { elemento: 'fogo' }) => ({ tipo: 'sistema', nome: 'Vilao', ts: 1, defesaPedido: { id: 'p1', alvos, ...extra } });
const aviso = vi.fn();
function preparar(over = {}) {
    useStore.setState({ mesaId: 'm', meuNome: 'Heroi', fichaDono: over.meuNome || 'Heroi', isMestre: false, cenario: {}, minhaFicha: comElementos(), feedCombate: [pedido()], adicionarAviso: aviso, personagens: { Vilao: ficha(), Heroi: comElementos(), Goblin: comElementos(2, { isNPC: true }) }, ...over });
    render(<DefesaEscolhaBarra />);
}
const seletor = (n = 'Heroi') => screen.queryByRole('combobox', { name: `Elemento da defesa de ${n}` });
const opcoes = () => [...seletor().options].map(o => o.textContent);
const clicar = (n) => fireEvent.click(screen.getByRole('button', { name: n }));
const enviados = () => enviarParaFeed.mock.calls.map(c => c[0]);
const barra = () => screen.queryByRole('region', { name: 'Escolha de defesa' });

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); });
afterEach(() => cleanup());

describe('seletor', () => {
    it('mostra o golpe e a previsão (protege/neutro)', () => {
        preparar();
        expect(barra().textContent).toContain('O golpe é de');
        expect(barra().textContent).toMatch(/O golpe é de .*Fogo/);
        const t = opcoes();
        expect(t[0]).toBe('Nenhum');
        expect(t.find(x => x.includes('Água'))).toContain('protege');
        expect(t.find(x => x.includes('Terra'))).toContain('(neutro)');
    });
    it('previsão piora (golpe de Água contra defesa de Fogo)', () => {
        preparar({ minhaFicha: ficha({ ataquesElementais: [tec('Fogo')] }), feedCombate: [pedido(['Heroi'], { elemento: 'agua' })] });
        expect(opcoes()[1]).toContain('piora');
    });
    it('golpe desconhecido: sem frase e sem previsão', () => {
        preparar({ feedCombate: [pedido(['Heroi'], {})] });
        expect(barra().textContent).not.toContain('O golpe é de');
        expect(opcoes().join('|')).not.toMatch(/protege|piora|neutro/);
    });
    it('sem Reação: não aparece', () => { preparar({ minhaFicha: comElementos(0) }); expect(seletor()).toBeNull(); });
    it('sem elementos: não aparece', () => { preparar({ minhaFicha: ficha() }); expect(seletor()).toBeNull(); });
    it('vantagens desligadas: não aparece', () => { preparar({ cenario: { vantagensElementais: { ligado: false } } }); expect(seletor()).toBeNull(); });
});

describe('resposta', () => {
    it('elemento + Esquiva chama a resposta com ele, gasta e fecha', () => {
        preparar();
        fireEvent.change(seletor(), { target: { value: 'agua' } });
        clicar('Esquiva de Heroi');
        expect(servico.responderDefesa).toHaveBeenCalledWith('p1', 'Heroi', 'evasiva', { nome: 'Heroi', porMestre: false, elemento: 'agua' });
        expect(useStore.getState().minhaFicha.acoes.reacao.atual).toBe(0);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(barra()).toBeNull();
    });
    it('sem elemento: chamada como antes', () => {
        preparar();
        clicar('Bloqueio de Heroi');
        expect(servico.responderDefesa).toHaveBeenCalledWith('p1', 'Heroi', 'resistencia', { nome: 'Heroi', porMestre: false });
        expect(useStore.getState().minhaFicha.acoes.reacao.atual).toBe(1);
    });
    it('false: avisa, mantém o cartão e deixa escolher de novo', () => {
        preparar();
        servico.responderDefesa.mockReturnValueOnce(false);
        fireEvent.change(seletor(), { target: { value: 'agua' } });
        clicar('Esquiva de Heroi');
        expect(aviso).toHaveBeenCalledWith(expect.stringContaining('nada foi gasto'), 'alerta');
        expect(barra()).not.toBeNull();
        fireEvent.change(seletor(), { target: { value: '' } });
        clicar('Bloqueio de Heroi');
        expect(enviados().at(-1).defesaEscolha.escolha).toBe('resistencia');
        expect(barra()).toBeNull();
    });
    it('Mestre escolhe pelo NPC com elemento', () => {
        preparar({ meuNome: 'Mestre', isMestre: true, feedCombate: [pedido(['Goblin'])] });
        fireEvent.change(seletor('Goblin'), { target: { value: 'agua' } });
        clicar('Esquiva de Goblin');
        expect(salvarCamposPersonagem).toHaveBeenCalledWith('Goblin', expect.anything());
        expect(enviados()[0]).toMatchObject({ nome: 'Mestre', defesaEscolha: { alvo: 'Goblin', porMestre: true, elemento: 'agua' } });
    });
    it('Mestre resolvendo por jogador', () => {
        preparar({ meuNome: 'Mestre', isMestre: true });
        expect(seletor()).toBeNull();
        clicar('Resolver por Heroi');
        expect(barra().textContent).toMatch(/O golpe é de .*Fogo/);
        fireEvent.change(seletor(), { target: { value: 'agua' } });
        clicar('Bloqueio de Heroi');
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        expect(salvarCamposPersonagem.mock.calls[0][0]).toBe('Heroi');
        expect(enviados()[0]).toMatchObject({ nome: 'Mestre', defesaEscolha: { alvo: 'Heroi', porMestre: true, elemento: 'agua' } });
    });
});
