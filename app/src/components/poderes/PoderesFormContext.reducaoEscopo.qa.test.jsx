import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PoderesFormProvider, usePoderesForm } from './PoderesFormContext';
import { PoderesFormEditor } from './PoderesSubComponents';
import useStore from '../../stores/useStore';

// QA - efeitos de reducao de dano (reducao_dano / reducao_dano_fixa) com escopo no formulario do Livro dos Poderes. Store real.

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoSilencioso: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(),
    pararSincronizacaoFichaAlvo: vi.fn(),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
    enviarParaFeed: vi.fn(),
}));

let probe; let alertSpy; let fichaBase;
function Harness() { probe = usePoderesForm(); return null; }
const App = ({ comEditor = false }) => (<PoderesFormProvider><Harness />{comEditor && <PoderesFormEditor />}</PoderesFormProvider>);
const efeitos = () => useStore.getState().efeitosTemp;
const passivos = () => useStore.getState().efeitosTempPassivos;
const poderBase = (extra = {}) => ({ id: 5, nome: 'Barreira', descricao: 'd', categoria: 'habilidade', ativa: false, efeitos: [], efeitosPassivos: [], formas: [], dadosQtd: 0, dadosFaces: 20, ...extra });

function resetStore(poderes = []) {
    useStore.setState({
        minhaFicha: { ...fichaBase, poderes }, meuNome: 'Heroi', isMestre: false, personagens: {},
        efeitosTemp: [], efeitosTempPassivos: [], poderEditandoId: null, rascunhosPoder: {},
    });
}
function preencher({ atributo, escopo = '', valor = '10', nome = 'Efeito' }) {
    act(() => { probe.setNovoAtr(atributo); });
    act(() => { probe.setNovoProp('base'); });
    act(() => { probe.setNomeEfeito(nome); });
    act(() => { probe.setNovoVal(valor); });
    act(() => { probe.setNovoEscopo(escopo); });
}

beforeEach(() => {
    fichaBase = structuredClone(useStore.getState().minhaFicha);
    resetStore();
    alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Poderes: efeito de reducao com escopo (contexto)', () => {
    it.each([
        ['cat:elementos-avancados', 'cat:elementos-avancados'],
        ['Fogo', 'fogo'],
        ['dano:cortante', 'dano:cortante'],
        ['pol:yang', 'pol:yang'],
    ])('reducao_dano com escopo %j grava %j', (entrada, esperado) => {
        render(<App />);
        preencher({ atributo: 'reducao_dano', escopo: entrada, valor: '100' });
        act(() => { probe.addEfeitoTemp(); });
        expect(efeitos()).toHaveLength(1);
        expect(efeitos()[0]).toMatchObject({ atributo: 'reducao_dano', propriedade: 'base', valor: '100', escopo: esperado });
        expect(alertSpy).not.toHaveBeenCalled();
    });
    it('sem escopo (ou "todos") grava sem a chave escopo', () => {
        render(<App />);
        ['', 'todos'].forEach((esc) => {
            preencher({ atributo: 'reducao_dano', escopo: esc, valor: '30' });
            act(() => { probe.addEfeitoTemp(); });
        });
        expect(efeitos()).toHaveLength(2);
        efeitos().forEach(e => expect('escopo' in e).toBe(false));
    });
    it('troca de vantagem com escopo "ataque" para reducao_dano adiciona como "todo dano"', () => {
        render(<App />);
        preencher({ atributo: 'vantagem', escopo: 'ataque', valor: '1' });
        preencher({ atributo: 'reducao_dano', escopo: 'ataque', valor: '30' });
        act(() => { probe.addEfeitoTemp(); });
        expect(efeitos()).toHaveLength(1);
        expect('escopo' in efeitos()[0]).toBe(false);
    });
    it.each(['teste:', 'teste:intuicao', 'tudo', 'teste'])('sobra de escopo %j de vantagem nao vira escopo da reducao', (sobra) => {
        render(<App />);
        preencher({ atributo: 'reducao_dano_fixa', escopo: sobra, valor: '4' });
        act(() => { probe.addEfeitoTemp(); });
        expect(efeitos()).toHaveLength(1);
        expect('escopo' in efeitos()[0]).toBe(false);
    });
    it('reducao_dano_fixa com valor valido entra; passivo tambem', () => {
        render(<App />);
        preencher({ atributo: 'reducao_dano_fixa', escopo: 'cat:cinetico', valor: '12' });
        act(() => { probe.addEfeitoTemp(); });
        expect(efeitos()[0]).toMatchObject({ atributo: 'reducao_dano_fixa', valor: '12', escopo: 'cat:cinetico' });
        act(() => { probe.setNovoAtrPassivo('reducao_dano_fixa'); });
        act(() => { probe.setNovoPropPassivo('base'); });
        act(() => { probe.setNomeEfeitoPassivo('Placa'); });
        act(() => { probe.setNovoValPassivo('3'); });
        act(() => { probe.setNovoEscopoPassivo('fogo'); });
        act(() => { probe.addEfeitoPassivoTemp(); });
        expect(passivos()[0]).toMatchObject({ atributo: 'reducao_dano_fixa', valor: '3', escopo: 'fogo' });
    });
    it.each(['0', '-5', 'abc', '0.0'])('valor %j em reducao_dano_fixa e recusado com alerta', (valor) => {
        render(<App />);
        preencher({ atributo: 'reducao_dano_fixa', valor });
        act(() => { probe.addEfeitoTemp(); });
        expect(efeitos()).toHaveLength(0);
        expect(alertSpy).toHaveBeenCalledWith(expect.stringMatching(/Redução fixa/));
    });
    it('reducao_dano com valor 0 ou negativo continua aceito (fraqueza), compatibilidade', () => {
        render(<App />);
        preencher({ atributo: 'reducao_dano', valor: '-50', escopo: 'fogo' });
        act(() => { probe.addEfeitoTemp(); });
        expect(efeitos()[0]).toMatchObject({ valor: '-50', escopo: 'fogo' });
    });
    it('escopo invalido gravado a mao e tratado como todo dano ao adicionar (nao quebra)', () => {
        render(<App />);
        preencher({ atributo: 'reducao_dano', escopo: 'cat:inexistente', valor: '100' });
        act(() => { probe.addEfeitoTemp(); });
        expect(efeitos()).toHaveLength(1);
        expect('escopo' in efeitos()[0]).toBe(false);
    });
    it('formulario limpa o escopo depois de adicionar', () => {
        render(<App />);
        preencher({ atributo: 'reducao_dano', escopo: 'fogo', valor: '30' });
        act(() => { probe.addEfeitoTemp(); });
        expect(probe.novoEscopo).toBe('');
    });
    it('editar um Poder existente mantem o escopo dos efeitos e regrava igual', async () => {
        const efs = [{ nome: 'Manto', atributo: 'reducao_dano', propriedade: 'base', valor: '100', escopo: 'cat:elementos-avancados' }];
        const pas = [{ nome: 'Placa', atributo: 'reducao_dano_fixa', propriedade: 'base', valor: '5', escopo: 'fogo' }];
        resetStore([poderBase({ efeitos: efs, efeitosPassivos: pas })]);
        render(<App />);
        act(() => { probe.editarPoder(5); });
        expect(efeitos()[0]).toMatchObject({ escopo: 'cat:elementos-avancados' });
        expect(passivos()[0]).toMatchObject({ escopo: 'fogo' });
        await act(async () => { probe.salvarNovoPoder(); });
        const salvo = useStore.getState().minhaFicha.poderes.find(p => p.id === 5);
        expect(salvo.efeitos[0]).toMatchObject({ atributo: 'reducao_dano', valor: '100', escopo: 'cat:elementos-avancados' });
        expect(salvo.efeitosPassivos[0]).toMatchObject({ atributo: 'reducao_dano_fixa', escopo: 'fogo' });
    });
});

describe('Poderes: seletor "Contra" no editor', () => {
    const selAtributo = () => screen.getAllByRole('combobox').find(s => [...s.options].some(o => o.value === 'reducao_dano_fixa'));
    it('aparece so nos atributos de reducao', () => {
        render(<App comEditor />);
        expect(screen.queryByLabelText('Contra qual dano a redução vale')).toBeNull();
        fireEvent.change(selAtributo(), { target: { value: 'reducao_dano' } });
        expect(screen.getAllByLabelText('Contra qual dano a redução vale').length).toBeGreaterThan(0);
        fireEvent.change(selAtributo(), { target: { value: 'reducao_dano_fixa' } });
        expect(screen.getAllByLabelText('Contra qual dano a redução vale').length).toBeGreaterThan(0);
        fireEvent.change(selAtributo(), { target: { value: 'forca' } });
        expect(screen.queryByLabelText('Contra qual dano a redução vale')).toBeNull();
    });
    it('trocar de reducao_dano com escopo "fogo" para vantagem limpa o escopo; voltar para reducao_dano mostra "Todo dano"', () => {
        render(<App comEditor />);
        fireEvent.change(selAtributo(), { target: { value: 'reducao_dano' } });
        fireEvent.change(screen.getAllByLabelText('Contra qual dano a redução vale')[0], { target: { value: 'fogo' } });
        expect(probe.novoEscopo).toBe('fogo');
        fireEvent.change(selAtributo(), { target: { value: 'vantagem' } });
        expect(probe.novoEscopo).toBe('');
        fireEvent.change(selAtributo(), { target: { value: 'reducao_dano' } });
        expect(screen.getAllByLabelText('Contra qual dano a redução vale')[0].value).toBe('');
    });
    it('trocar de reducao_dano com escopo de categoria para reducao_dano_fixa mantem o escopo', () => {
        render(<App comEditor />);
        fireEvent.change(selAtributo(), { target: { value: 'reducao_dano' } });
        fireEvent.change(screen.getAllByLabelText('Contra qual dano a redução vale')[0], { target: { value: 'cat:elementos-basicos' } });
        fireEvent.change(selAtributo(), { target: { value: 'reducao_dano_fixa' } });
        expect(probe.novoEscopo).toBe('cat:elementos-basicos');
    });
    it('trocar de vantagem com escopo "ataque" para reducao_dano limpa o escopo no formulario', () => {
        render(<App comEditor />);
        fireEvent.change(selAtributo(), { target: { value: 'vantagem' } });
        act(() => { probe.setNovoEscopo('ataque'); });
        fireEvent.change(selAtributo(), { target: { value: 'reducao_dano' } });
        expect(probe.novoEscopo).toBe('');
    });
    it('a lista de efeitos mostra "contra ..." e nao "vale em" para reducao com escopo', () => {
        useStore.setState({ efeitosTemp: [
            { nome: 'Manto', atributo: 'reducao_dano', propriedade: 'base', valor: '100', escopo: 'cat:elementos-avancados' },
            { nome: 'Mira', atributo: 'vantagem', propriedade: 'base', valor: '1', escopo: 'ataque' },
        ] });
        render(<App comEditor />);
        expect(document.body.textContent).toMatch(/contra Elementos Avançados/);
        expect(document.body.textContent).toMatch(/vale em: ataque/);
        expect(document.body.textContent).not.toMatch(/vale em: cat/);
    });
});
