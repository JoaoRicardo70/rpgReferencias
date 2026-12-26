import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PoderesFormProvider, usePoderesForm } from './PoderesFormContext';
import { PoderesFormEditor } from './PoderesSubComponents';
import useStore from '../../stores/useStore';
import { getNivelDominio } from '../../core/dominios';
import { ESCALA_VAZIA } from '../../core/escalaEfeito';

// QA - efeito dominio_elemental no formulario do Grimorio.

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')), enviarParaFeed: vi.fn(),
}));

let probe; let alertSpy; let fichaBase;
function Harness() { probe = usePoderesForm(); return null; }
const App = ({ comEditor = false }) => (<PoderesFormProvider><Harness />{comEditor && <PoderesFormEditor />}</PoderesFormProvider>);
const efeitos = () => useStore.getState().efeitosTemp;
const passivos = () => useStore.getState().efeitosTempPassivos;
const poderBase = { id: 5, nome: 'Forma do Gelo', descricao: 'd', categoria: 'forma', ativa: false, efeitos: [], efeitosPassivos: [], formas: [], dadosQtd: 0, dadosFaces: 20 };
function preencher({ escopo = '', valor = '2' }) {
    act(() => { probe.setNovoAtr('dominio_elemental'); });
    act(() => { probe.setNovoProp('base'); });
    act(() => { probe.setNomeEfeito('Pulso'); });
    act(() => { probe.setNovoVal(valor); });
    act(() => { probe.setNovoEscopo(escopo); });
}

beforeEach(() => {
    fichaBase = structuredClone(useStore.getState().minhaFicha);
    useStore.setState({ minhaFicha: { ...fichaBase, poderes: [structuredClone(poderBase)] }, meuNome: 'Heroi', isMestre: false, personagens: {}, efeitosTemp: [], efeitosTempPassivos: [], poderEditandoId: null, rascunhosPoder: {} });
    alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); useStore.setState({ minhaFicha: fichaBase }); });

describe('formulario: dominio_elemental', () => {
    it.each(['', 'todos', 'fisico', 'cat:elementos-basicos', 'banana'])('escopo %j e recusado pedindo o elemento', (escopo) => {
        render(<App />);
        preencher({ escopo });
        act(() => { probe.addEfeitoTemp(); });
        expect(efeitos()).toHaveLength(0);
        expect(alertSpy).toHaveBeenCalledWith(expect.stringMatching(/de qual elemento/));
    });
    it.each(['0', '-2', '0.5', 'abc'])('valor %j e recusado', (valor) => {
        render(<App />);
        preencher({ escopo: 'fogo', valor });
        act(() => { probe.addEfeitoTemp(); });
        expect(efeitos()).toHaveLength(0);
        expect(alertSpy).toHaveBeenCalledWith(expect.stringMatching(/Domínio elemental/));
    });
    it.each(['0', '0.5'])('com escala por contador o valor %j e aceito e cresce com o contador', async (valor) => {
        useStore.setState({ minhaFicha: { ...useStore.getState().minhaFicha, contadores: [{ id: 'c1', nome: 'Carga', valor: 3 }] } });
        render(<App />);
        act(() => { probe.editarPoder(5); });
        preencher({ escopo: 'raio', valor });
        act(() => { probe.setNovoEscala({ ...ESCALA_VAZIA, contadorId: 'c1', fator: '1' }); });
        act(() => { probe.addEfeitoTemp(); });
        expect(alertSpy).not.toHaveBeenCalled();
        expect(efeitos()[0]).toMatchObject({ valor, escopo: 'raio', escalaContador: { contadorId: 'c1' } });
        await act(async () => { probe.salvarNovoPoder(); });
        act(() => { useStore.getState().updateFicha(f => { f.poderes[0].ativa = true; }); });
        expect(getNivelDominio(useStore.getState().minhaFicha, 'Raio')).toBe(3);
        act(() => { useStore.getState().updateFicha(f => { f.contadores[0].valor = 5; }); });
        expect(getNivelDominio(useStore.getState().minhaFicha, 'Raio')).toBe(5);
    });
    it('contador nao dispensa o elemento', () => {
        render(<App />);
        preencher({ escopo: '', valor: '0' });
        act(() => { probe.setNovoEscala({ ...ESCALA_VAZIA, contadorId: 'c1', fator: '1' }); });
        act(() => { probe.addEfeitoTemp(); });
        expect(efeitos()).toHaveLength(0);
    });
    it('passivo tambem exige elemento e grava com o escopo', () => {
        render(<App />);
        act(() => { probe.setNovoAtrPassivo('dominio_elemental'); probe.setNomeEfeitoPassivo('Aura'); probe.setNovoValPassivo('1'); });
        act(() => { probe.addEfeitoPassivoTemp(); });
        expect(passivos()).toHaveLength(0);
        act(() => { probe.setNovoEscopoPassivo('Água'); });
        act(() => { probe.addEfeitoPassivoTemp(); });
        expect(passivos()[0]).toMatchObject({ atributo: 'dominio_elemental', valor: '1', escopo: 'agua' });
    });
    it('o efeito fica gravado no Poder com o escopo e vale ao ligar', async () => {
        render(<App />);
        act(() => { probe.editarPoder(5); });
        preencher({ escopo: 'Gelo', valor: '3' });
        act(() => { probe.addEfeitoTemp(); });
        await act(async () => { probe.salvarNovoPoder(); });
        const salvo = useStore.getState().minhaFicha.poderes.find(p => p.id === 5);
        expect(salvo.efeitos[0]).toMatchObject({ atributo: 'dominio_elemental', propriedade: 'base', valor: '3', escopo: 'gelo' });
        expect(alertSpy).not.toHaveBeenCalled();
        act(() => { useStore.getState().updateFicha(f => { f.poderes[0].ativa = true; }); });
        expect(getNivelDominio(useStore.getState().minhaFicha, 'Gelo')).toBe(3);
    });
    it('seletor "Elemento": so elementos, sem categorias nem Cinetico', () => {
        render(<App comEditor />);
        const sel = screen.getAllByRole('combobox').find(s => [...s.options].some(o => o.value === 'dominio_elemental'));
        fireEvent.change(sel, { target: { value: 'dominio_elemental' } });
        const alvo = screen.getAllByLabelText('De qual elemento o Domínio sobe')[0];
        const valores = [...alvo.options].map(o => o.value);
        expect(valores).toContain('fogo');
        expect(valores).not.toContain('fisico');
        expect(valores.filter(v => v.includes(':'))).toEqual([]);
        expect(alvo.options[0].textContent).toBe('Escolha o elemento');
    });
    it('lista de efeitos descreve "em Fogo" e nao "vale em"', () => {
        useStore.setState({ efeitosTemp: [{ nome: 'Pulso', atributo: 'dominio_elemental', propriedade: 'base', valor: '2', escopo: 'fogo' }] });
        render(<App comEditor />);
        expect(document.body.textContent).toMatch(/em Fogo/);
        expect(document.body.textContent).not.toMatch(/vale em: fogo/);
    });
});
