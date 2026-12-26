import React from 'react';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MarcadosPanel from './Marcados';
import useStore from '../../stores/useStore';
import { irParaPagina } from './testeNavegacaoFicha';
import { URL_CARTA_PRATA } from './CartaRecolorida';
import { salvarFirebaseImediato } from '../../services/firebase-sync';

// QA — Página III (Domínios): cartões compactos, "adicionar" recolhido, papel claro e moldura recortada.

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarDivisorPoderMesa: vi.fn(),
}));

const STATS = ['vida', 'mana', 'aura', 'chakra', 'corpo', 'forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao'];
const LORE_CURA = ['Regeneração Básica', 'Cura Celular', 'Purificação', 'Reversão Temporal', 'Transferência Vital', 'Ressurreição Limitada'];
const CURA = 'Atributos de Cura e Suporte';
const SUMMONS = 'Contratos & Invocações';

function ficha({ dominios = {}, estetica = {}, avatar } = {}) {
    const f = {
        ascensaoBase: 1, divisores: {}, bio: {}, estetica, labels: {}, poderes: [], inventario: [],
        seresSelados: [], ataquesElementais: [], dominios,
    };
    STATS.forEach(s => { f[s] = { base: 1000000, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0 }; });
    if (avatar) f.avatar = avatar;
    return f;
}

function montar(minhaFicha) {
    const state = { minhaFicha, updateFicha: vi.fn(cb => cb(minhaFicha)), meuNome: 'Testador', importarDaAbaStatus: vi.fn(), isMestre: true }; // só o Mestre edita os Domínios
    useStore.mockImplementation(sel => (sel ? sel(state) : state));
    return state;
}

function abrirDominios(opts) {
    const f = ficha(opts);
    const state = montar(f);
    const utils = render(<MarcadosPanel />);
    irParaPagina(3);
    return { f, state, ...utils };
}

const cartao = (titulo) => screen.getByRole('heading', { level: 3, name: new RegExp(titulo) }).closest('.dominio-quadrante');
const abrir = (titulo) => fireEvent.click(screen.getByRole('button', { name: `Adicionar em ${titulo}` }));
const q = (titulo) => within(cartao(titulo));

beforeEach(() => {
    vi.clearAllMocks();
    window.alert = vi.fn();
    window.confirm = vi.fn(() => true);
    document.body.className = '';
});
afterEach(async () => { cleanup(); document.body.className = ''; await new Promise(r => setTimeout(r, 450)); });

describe('Domínios — botão de adicionar (abre/fecha)', () => {
    it('fechado: nenhum controle de adicionar é renderizado, aria-expanded=false', () => {
        const { container } = abrirDominios();
        const btn = screen.getByRole('button', { name: `Adicionar em ${CURA}` });
        expect(btn.getAttribute('aria-expanded')).toBe('false');
        expect(screen.queryByText('-- Escolher da Lore --')).toBeNull();
        expect(screen.queryByPlaceholderText('Criar novo...')).toBeNull();
        expect(screen.queryByRole('button', { name: /\+ (ADD|TUDO|CRIAR)/ })).toBeNull();
        expect(container.querySelector('.dominio-adicionar')).toBeNull();
    });

    it('abre só o cartão clicado, esconde "Vazio..." e fecha de novo', () => {
        abrirDominios();
        abrir(CURA);
        const fechar = screen.getByRole('button', { name: `Fechar ${CURA}` });
        expect(fechar.getAttribute('aria-expanded')).toBe('true');
        expect(q(CURA).getByPlaceholderText('Criar novo...')).toBeDefined();
        expect(q(CURA).getByRole('button', { name: '+ ADD' })).toBeDefined();
        expect(q(CURA).getByRole('button', { name: '+ TUDO' })).toBeDefined();
        expect(q(CURA).getByRole('button', { name: '+ CRIAR' })).toBeDefined();
        expect(q(CURA).queryByText('Vazio...')).toBeNull();
        expect(q(SUMMONS).queryByPlaceholderText('Criar novo...')).toBeNull();
        expect(q(SUMMONS).getByText('Vazio...')).toBeDefined();

        fireEvent.click(fechar);
        expect(q(CURA).queryByPlaceholderText('Criar novo...')).toBeNull();
        expect(q(CURA).getByText('Vazio...')).toBeDefined();
        expect(screen.getByRole('button', { name: `Adicionar em ${CURA}` }).getAttribute('aria-expanded')).toBe('false');
    });
});

describe('Domínios — adicionar e salvar', () => {
    it('"+ ADD" grava o item da Lore com nível 1 e a categoria, salva e limpa o select', async () => {
        const { f, state } = abrirDominios();
        abrir(CURA);
        const select = q(CURA).getByRole('combobox');
        fireEvent.change(select, { target: { value: 'Cura Celular' } });
        fireEvent.click(q(CURA).getByRole('button', { name: '+ ADD' }));
        expect(f.dominios).toEqual({ 'Cura Celular': { nivel: 1, categoria: 'cura' } });
        expect(state.updateFicha).toHaveBeenCalledTimes(1);
        await vi.waitFor(() => expect(salvarFirebaseImediato).toHaveBeenCalled());
        expect(q(CURA).getAllByRole('combobox')[0].value).toBe('');
    });

    it('"+ CRIAR" apara espaços e grava; nome vazio/só espaços não faz nada', () => {
        const { f, state } = abrirDominios();
        abrir(CURA);
        const input = q(CURA).getByPlaceholderText('Criar novo...');
        fireEvent.click(q(CURA).getByRole('button', { name: '+ CRIAR' }));
        fireEvent.change(input, { target: { value: '   ' } });
        fireEvent.click(q(CURA).getByRole('button', { name: '+ CRIAR' }));
        fireEvent.click(q(CURA).getByRole('button', { name: '+ ADD' }));
        expect(state.updateFicha).not.toHaveBeenCalled();

        fireEvent.change(input, { target: { value: '  Luz Ançã 癒  ' } });
        fireEvent.click(q(CURA).getByRole('button', { name: '+ CRIAR' }));
        expect(f.dominios['Luz Ançã 癒']).toEqual({ nivel: 1, categoria: 'cura' });
        expect(q(CURA).getByPlaceholderText('Criar novo...').value).toBe('');
    });

    it('criar um nome existente preserva o nível e troca a categoria', () => {
        const { f } = abrirDominios({ dominios: { Antigo: { nivel: 5, categoria: 'summons' } } });
        abrir(CURA);
        fireEvent.change(q(CURA).getByPlaceholderText('Criar novo...'), { target: { value: 'Antigo' } });
        fireEvent.click(q(CURA).getByRole('button', { name: '+ CRIAR' }));
        expect(f.dominios.Antigo).toEqual({ nivel: 5, categoria: 'cura' });
    });

    it('"+ TUDO" confirmado adiciona toda a Lore da categoria, preservando níveis', async () => {
        const { f } = abrirDominios({ dominios: { 'Cura Celular': { nivel: 7, categoria: 'cura' } } });
        abrir(CURA);
        fireEvent.click(q(CURA).getByRole('button', { name: '+ TUDO' }));
        expect(window.confirm).toHaveBeenCalledTimes(1);
        expect(Object.keys(f.dominios).sort()).toEqual([...LORE_CURA].sort());
        expect(f.dominios['Cura Celular']).toEqual({ nivel: 7, categoria: 'cura' });
        expect(f.dominios['Purificação']).toEqual({ nivel: 1, categoria: 'cura' });
        await vi.waitFor(() => expect(salvarFirebaseImediato).toHaveBeenCalled());
    });

    it('"+ TUDO" cancelado não altera nada', () => {
        window.confirm = vi.fn(() => false);
        const { f, state } = abrirDominios();
        abrir(CURA);
        fireEvent.click(q(CURA).getByRole('button', { name: '+ TUDO' }));
        expect(f.dominios).toEqual({});
        expect(state.updateFicha).not.toHaveBeenCalled();
    });
});

describe('Domínios — contagem e estado vazio', () => {
    it.each([[0, '0 domínios'], [1, '1 domínio'], [2, '2 domínios']])('com %i item(ns) mostra "%s"', (n, rotulo) => {
        const dominios = Object.fromEntries(Array.from({ length: n }, (_, i) => [`Item ${i}`, { nivel: 1, categoria: 'cura' }]));
        abrirDominios({ dominios });
        expect(q(CURA).getByLabelText(rotulo).textContent).toBe(String(n));
        expect(cartao(CURA).classList.contains('dominio-quadrante--vazio')).toBe(n === 0);
        expect(q(CURA).queryByText('Vazio...') !== null).toBe(n === 0);
    });

    it('entradas inválidas (null, número, sem nível) não contam', () => {
        abrirDominios({ dominios: { a: null, b: 3, c: { categoria: 'cura' }, d: { nivel: 0, categoria: 'cura' }, mana: { nivel: 2, categoria: 'cura' } } });
        expect(q(CURA).getByLabelText('0 domínios')).toBeDefined();
    });
});

describe('Domínios — item: nível, remover, mover', () => {
    const base = () => ({ Proprio: { nivel: 2, categoria: 'cura' } });

    it('select "Nível de <nome>" grava número e salva', async () => {
        const { f } = abrirDominios({ dominios: base() });
        fireEvent.change(screen.getByRole('combobox', { name: 'Nível de Proprio' }), { target: { value: '6' } });
        expect(f.dominios.Proprio.nivel).toBe(6);
        await vi.waitFor(() => expect(salvarFirebaseImediato).toHaveBeenCalled());
        expect(q(CURA).getByRole('checkbox', { name: 'Proprio' })).toBeDefined();
    });

    it('✖ confirmado remove; cancelado mantém', () => {
        window.confirm = vi.fn(() => false);
        const { f } = abrirDominios({ dominios: base() });
        fireEvent.click(q(CURA).getByRole('button', { name: '✖' }));
        expect(f.dominios.Proprio).toBeDefined();
        window.confirm = vi.fn(() => true);
        fireEvent.click(q(CURA).getByRole('button', { name: '✖' }));
        expect(f.dominios.Proprio).toBeUndefined();
    });

    it('mover troca a categoria e o item passa para o outro cartão', async () => {
        const { f, rerender } = abrirDominios({ dominios: base() });
        fireEvent.change(screen.getByRole('combobox', { name: 'Mover Proprio para outra categoria' }), { target: { value: 'summons' } });
        expect(f.dominios.Proprio).toEqual({ nivel: 2, categoria: 'summons' });
        await vi.waitFor(() => expect(salvarFirebaseImediato).toHaveBeenCalled());
        rerender(<MarcadosPanel />);
        expect(q(SUMMONS).getByRole('checkbox', { name: 'Proprio' })).toBeDefined();
        expect(q(CURA).queryByRole('checkbox', { name: 'Proprio' })).toBeNull();
    });

    it('item da Lore oficial não tem select de mover', () => {
        abrirDominios({ dominios: { 'Cura Celular': { nivel: 1, categoria: 'cura' } } });
        expect(screen.getByRole('combobox', { name: 'Nível de Cura Celular' })).toBeDefined();
        expect(screen.queryByRole('combobox', { name: /Mover Cura Celular/ })).toBeNull();
    });
});

describe('Ficha — papel claro (.ficha-papel--claro)', () => {
    const papel = (estetica, tema) => {
        if (tema) document.body.className = tema;
        const { container } = abrirDominios({ estetica });
        return container.querySelector('.ficha-diario').classList.contains('ficha-papel--claro');
    };

    it.each([
        ['cor padrão (lilás)', {}, true],
        ['branco', { diarioCor: '#ffffff' }, true],
        ['preto', { diarioCor: '#000000' }, false],
        ['azul escuro', { diarioCor: '#101830' }, false],
        ['cinza logo acima de 0.3', { diarioCor: '#969696' }, true],
        ['cinza logo abaixo de 0.3', { diarioCor: '#939393' }, false],
    ])('%s', (_n, estetica, esperado) => {
        expect(papel(estetica)).toBe(esperado);
    });

    it('nunca no theme-grimorio, mesmo com papel branco', () => {
        expect(papel({ diarioCor: '#ffffff' }, 'theme-grimorio')).toBe(false);
    });
});

describe('Ficha — moldura recortada (.carta-base-recortada)', () => {
    const moldura = (estetica) => {
        montar(ficha({ avatar: { base: 'data:image/png;base64,AAA' }, estetica }));
        render(<MarcadosPanel />);
        return screen.getByRole('img', { name: 'Moldura' });
    };
    const propria = { moldura: 'propria', corPropria: '#ff0000' };

    it('Carta (prata) recolorida em modo normal: recortada', () => {
        const img = moldura({ molduraAvatar: URL_CARTA_PRATA, modoMoldura: 'normal', carta: propria });
        expect(img.classList.contains('carta-base-recortada')).toBe(true);
    });

    it.each([
        ['sem personalização', { molduraAvatar: URL_CARTA_PRATA, modoMoldura: 'normal' }],
        ['modo screen', { molduraAvatar: URL_CARTA_PRATA, modoMoldura: 'screen', carta: propria }],
        ['outra moldura', { molduraAvatar: 'data:image/png;base64,BBB', modoMoldura: 'normal', carta: propria }],
    ])('%s: sem recorte', (_n, estetica) => {
        expect(moldura(estetica).classList.contains('carta-base-recortada')).toBe(false);
    });
});
