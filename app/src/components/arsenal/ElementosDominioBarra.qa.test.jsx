import React from 'react';
import { render, screen, cleanup, fireEvent, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ElementosPanel from './ElementosPanel';
import useStore, { fichaPadrao } from '../../stores/useStore';
import { salvarFichaSilencioso, salvarFichaAlvoSilencioso } from '../../services/firebase-sync';
import { chaveDominio } from '../../core/dominios';

// QA — Barra de Domínio no topo do capítulo do Grimório › Elementos (estilo da barra da Força).
// Só o Mestre ajusta (passos de 10% = 1 nível, grava na Hierarquia de Domínios); o jogador só vê.

vi.mock('../forca/ForcaPainel', () => ({ default: () => <div data-testid="painel-forca" /> }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()), iniciarSincronizacaoFichaAlvo: vi.fn(),
    pararSincronizacaoFichaAlvo: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(),
}));

const nova = (extra = {}) => ({ ...JSON.parse(JSON.stringify(fichaPadrao)), ...extra });
const montar = (ficha, isMestre = false) => {
    useStore.setState({ minhaFicha: ficha, meuNome: 'Heroi', isMestre, destaqueSexta: null, rascunhoSexta: null, personagens: {} });
    return render(<ElementosPanel />);
};
// Texto do chip sem os selos (nível / polaridade): só os nós de texto diretos ("🔥", " ", "Fogo").
const textoChip = (b) => Array.from(b.childNodes).filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
const chip = (nome) => Array.from(document.querySelectorAll('.el-chip')).find(b => textoChip(b).endsWith(` ${nome}`));
const escolher = (nome) => fireEvent.click(chip(nome));
const barra = (nome) => screen.getByRole('region', { name: `Domínio de ${nome}` });
const medidor = (nome) => within(barra(nome)).getByRole('meter');
const slider = (nome) => screen.queryByRole('slider', { name: `Domínio de ${nome} (%)` });
const dominios = () => useStore.getState().minhaFicha.dominios;
const capitulo = (valor) => fireEvent.change(screen.getByRole('combobox', { name: 'Capítulo' }), { target: { value: valor } });

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); useStore.setState({ isMestre: false }); });

describe('ElementosDominioBarra — jogador (só vê)', () => {
    it('aparece no topo do capítulo com 0% para elemento sem Domínio', () => {
        montar(nova());
        escolher('Fogo');
        const m = medidor('Fogo');
        expect(m.getAttribute('aria-valuenow')).toBe('0');
        expect(m.textContent).toBe('0% · sem Domínio');
        expect(within(barra('Fogo')).getByText(/maestria 0% e com o custo cheio/)).toBeTruthy();
        expect(within(barra('Fogo')).getByText('Só o Mestre ajusta o Domínio.')).toBeTruthy();
        expect(slider('Fogo')).toBeNull();
    });
    it('vem antes do formulário e da lista de magias (topo do capítulo)', () => {
        montar(nova({ ataquesElementais: [{ id: 1, nome: 'Bola', elemento: 'Fogo', custoValor: 10, energiaCombustao: 'mana' }] }));
        escolher('Fogo');
        const sec = barra('Fogo');
        const titulo = screen.getByRole('heading', { name: /Pergaminhos de Fogo/ });
        expect(sec.compareDocumentPosition(titulo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
    it('Nv. 4: 40%, nome do nível, efeito e "40% mais baratas"', () => {
        montar(nova({ dominios: { Fogo: { nivel: 4, categoria: 'elementos_basicos' } } }));
        escolher('Fogo');
        expect(medidor('Fogo').getAttribute('aria-valuenow')).toBe('40');
        expect(medidor('Fogo').textContent).toBe('40% · Nv. 4 Virtuoso');
        expect(within(barra('Fogo')).getByText(/maestria 40% e 40% mais baratas/)).toBeTruthy();
        expect(within(barra('Fogo')).getByText(/Ignora Resistências Menores/)).toBeTruthy();
    });
    it('Nv. 9: sem custo (Domínio Absoluto)', () => {
        montar(nova({ dominios: { Fogo: { nivel: 9 } } }));
        escolher('Fogo');
        expect(within(barra('Fogo')).getByText(/sem custo \(Domínio Absoluto\)/)).toBeTruthy();
    });
    it('contagem de magias do elemento (singular e plural)', () => {
        const m = (id) => ({ id, nome: 'M' + id, elemento: 'Fogo', custoValor: 10, energiaCombustao: 'mana' });
        montar(nova({ ataquesElementais: [m(1)] }));
        escolher('Fogo');
        expect(within(barra('Fogo')).getByText(/^As 1 magia de Fogo seguem esta %/)).toBeTruthy();
        cleanup();
        montar(nova({ ataquesElementais: [m(1), m(2), { ...m(3), elemento: 'Gelo' }] }));
        escolher('Fogo');
        expect(within(barra('Fogo')).getByText(/^As 2 magias de Fogo seguem esta %/)).toBeTruthy();
    });
    it('elemento inato (Hierarquia): piso aparece e as magias são livres', () => {
        montar(nova({ hierarquia: { infinity: true, infinityVertente: 'Elemental', infinityElemento: 'Fogo' }, dominios: { Fogo: { nivel: 2 } } }));
        escolher('Fogo');
        expect(medidor('Fogo').getAttribute('aria-valuenow')).toBe('60');
        expect(within(barra('Fogo')).getByText(/livres \(elemento inato\)/)).toBeTruthy();
        expect(within(barra('Fogo')).getByText('A Hierarquia garante pelo menos Nv. 6 neste elemento (treinado: Nv. 2).')).toBeTruthy();
    });
    it('capítulo da Força não mostra a barra', () => {
        montar(nova({ forcaConexao: { acesso: true, tecnicas: {} } }));
        capitulo('forca');
        expect(screen.queryByRole('region', { name: /^Domínio de / })).toBeNull();
    });
});

describe('ElementosDominioBarra — Mestre (ajusta)', () => {
    it('slider 0-100 em passos de 10, valor = % treinada; sem o aviso de "Só o Mestre"', () => {
        montar(nova({ dominios: { Fogo: { nivel: 3, categoria: 'elementos_basicos' } } }), true);
        escolher('Fogo');
        const s = slider('Fogo');
        expect(s).toBeTruthy();
        expect([s.min, s.max, s.step, s.value]).toEqual(['0', '100', '10', '30']);
        expect(within(barra('Fogo')).queryByText('Só o Mestre ajusta o Domínio.')).toBeNull();
    });
    it('mover o slider grava o nível pelo contexto e salva (com debounce)', () => {
        montar(nova(), true);
        escolher('Fogo');
        vi.clearAllMocks();
        fireEvent.change(slider('Fogo'), { target: { value: '70' } });
        expect(dominios().Fogo).toEqual({ nivel: 7, categoria: 'elementos_basicos' });
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(salvarFichaAlvoSilencioso).not.toHaveBeenCalled();
        expect(medidor('Fogo').textContent).toBe('70% · Nv. 7 Molecular');
        expect(slider('Fogo').value).toBe('70');
        expect(chip('Fogo').textContent).toContain('(Nv.7)');
    });
    it('atualiza entrada existente (sem acento) mantendo a categoria', () => {
        montar(nova({ dominios: { 'Água': { nivel: 1, categoria: 'elementos_basicos_verdadeiros' } } }), true);
        escolher('Agua');
        fireEvent.change(slider('Agua'), { target: { value: '50' } });
        expect(dominios()['Água']).toEqual({ nivel: 5, categoria: 'elementos_basicos_verdadeiros' });
        expect(dominios().Agua).toBeUndefined();
    });
    it('0% apaga o Domínio treinado', () => {
        montar(nova({ dominios: { Fogo: { nivel: 6, categoria: 'elementos_basicos' } } }), true);
        escolher('Fogo');
        fireEvent.change(slider('Fogo'), { target: { value: '0' } });
        expect(dominios().Fogo).toBeUndefined();
        expect(medidor('Fogo').textContent).toBe('0% · sem Domínio');
    });
    it('com piso maior que o treinado: slider mostra o treinado, medidor o efetivo', () => {
        montar(nova({ hierarquia: { infinity: true, infinityVertente: 'Elemental', infinityElemento: 'Fogo' } }), true);
        escolher('Fogo');
        expect(slider('Fogo').value).toBe('0');
        expect(medidor('Fogo').getAttribute('aria-valuenow')).toBe('60');
        fireEvent.change(slider('Fogo'), { target: { value: '80' } });
        expect(dominios().Fogo.nivel).toBe(8);
        expect(medidor('Fogo').getAttribute('aria-valuenow')).toBe('80');
    });
    it('capítulo da Mana: categoria "mana" e chave segura para o nome com "/"', () => {
        montar(nova(), true);
        capitulo('mana');
        escolher('Truques Arcanos/Negros');
        fireEvent.change(slider('Truques Arcanos/Negros'), { target: { value: '40' } });
        const chave = chaveDominio('Truques Arcanos/Negros');
        expect(dominios()[chave]).toEqual({ nivel: 4, categoria: 'mana' });
        expect(Object.keys(dominios()).some(k => /[/.#$[\]]/.test(k))).toBe(false);
    });
    it('capítulo dos Astrais grava na categoria "astral"', () => {
        montar(nova(), true);
        capitulo('astrais');
        escolher('Vida');
        fireEvent.change(slider('Vida'), { target: { value: '20' } });
        expect(dominios().Vida).toEqual({ nivel: 2, categoria: 'astral' });
    });
    it('Mestre deixa de ser Mestre: o slider some sem remontar', () => {
        montar(nova(), true);
        escolher('Fogo');
        expect(slider('Fogo')).toBeTruthy();
        act(() => { useStore.setState({ isMestre: false }); });
        expect(slider('Fogo')).toBeNull();
        expect(within(barra('Fogo')).getByText('Só o Mestre ajusta o Domínio.')).toBeTruthy();
    });
});

describe('Cartões de magia seguem o Domínio', () => {
    it('maestria = % do Domínio, custo com desconto e contador "(N)" no título', () => {
        montar(nova({
            dominios: { Fogo: { nivel: 4 } },
            ataquesElementais: [{ id: 1, nome: 'Bola', elemento: 'Fogo', custoValor: 10, energiaCombustao: 'chakra' }, { id: 2, nome: 'Lança', elemento: 'Fogo', custoValor: 0, energiaCombustao: 'mana' }],
        }));
        escolher('Fogo');
        expect(screen.getByRole('heading', { name: /Pergaminhos de Fogo/ }).querySelector('.grimorio-pasta-total').textContent).toBe('(2)');
        expect(screen.getAllByText(/Maestria 40% · segue o Domínio de Fogo \(Nv\. 4 - Virtuoso\)/)).toHaveLength(2);
        expect(screen.getByText(/6% \(CHAKRA\) · −40% pelo Domínio/)).toBeTruthy();
        const barras = screen.getAllByRole('progressbar', { name: /^Maestria de / });
        expect(barras.map(b => b.getAttribute('aria-valuenow'))).toEqual(['40', '40']);
    });
    it('Mestre muda o Domínio: os cartões acompanham na hora', () => {
        montar(nova({ ataquesElementais: [{ id: 1, nome: 'Bola', elemento: 'Fogo', custoValor: 10, energiaCombustao: 'chakra' }] }), true);
        escolher('Fogo');
        fireEvent.change(slider('Fogo'), { target: { value: '90' } });
        expect(screen.getByText(/Maestria 90% · segue o Domínio de Fogo \(Nv\. 9 - Absoluto\)/)).toBeTruthy();
        expect(screen.getByText(/Livre \(Domínio Absoluto\)/)).toBeTruthy();
    });
});
