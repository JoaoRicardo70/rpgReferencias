import React from 'react';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MarcadosPanel from './Marcados';
import useStore from '../../stores/useStore';
import { irParaPagina } from './testeNavegacaoFicha';

// QA — Página III (Hierarquia de Domínios): só o Mestre (isMestre === true) ajusta; o jogador só vê.

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarDivisorPoderMesa: vi.fn(),
}));

const STATS = ['vida', 'mana', 'aura', 'chakra', 'corpo', 'forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao'];
const BASICOS = 'Elementos Básicos';
const CURA = 'Atributos de Cura e Suporte';

function ficha(dominios = {}) {
    const f = { ascensaoBase: 1, divisores: {}, bio: {}, estetica: {}, labels: {}, poderes: [], inventario: [], seresSelados: [], ataquesElementais: [], dominios };
    STATS.forEach(s => { f[s] = { base: 1000000, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0 }; });
    return f;
}

function abrir(dominios, isMestre) {
    const minhaFicha = ficha(dominios);
    const state = { minhaFicha, updateFicha: vi.fn(cb => cb(minhaFicha)), meuNome: 'Testador', importarDaAbaStatus: vi.fn() };
    if (isMestre !== undefined) state.isMestre = isMestre;
    useStore.mockImplementation(sel => (sel ? sel(state) : state));
    const utils = render(<MarcadosPanel />);
    irParaPagina(3);
    return { minhaFicha, state, ...utils };
}

const DOIS = { Fogo: { nivel: 4, categoria: 'elementos_basicos' }, Raio: { nivel: 2, categoria: 'elementos_basicos' }, Inventado: { nivel: 3, categoria: 'cura' } };
const cartao = (titulo) => screen.getByRole('heading', { level: 3, name: new RegExp(titulo) }).closest('.dominio-quadrante');
const busca = () => screen.getByRole('searchbox');
const aviso = () => screen.queryByText(/Só o Mestre ajusta os Domínios/);

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); document.body.className = ''; });
afterEach(async () => { cleanup(); document.body.className = ''; await new Promise(r => setTimeout(r, 450)); });

describe.each([['jogador (isMestre false)', false], ['sem isMestre na store (undefined)', undefined], ['isMestre truthy não-booleano ("sim")', 'sim']])('Página III — %s: só leitura', (_, isMestre) => {
    it('mostra o aviso e esconde os controles de edição', () => {
        abrir(DOIS, isMestre);
        expect(aviso()).toBeTruthy();
        expect(aviso().textContent).toMatch(/cada nível vale 10% e as magias do elemento seguem essa %/);
        expect(screen.queryAllByRole('button', { name: /^Adicionar em / })).toHaveLength(0);
        expect(screen.queryAllByRole('button', { name: /^(Fechar) / })).toHaveLength(0);
        expect(screen.queryAllByTitle(/^Riscar /)).toHaveLength(0);
        expect(screen.queryAllByRole('combobox', { name: /^Mover / })).toHaveLength(0);
        expect(within(cartao(BASICOS)).queryAllByRole('checkbox')).toHaveLength(0);
        expect(screen.queryByText('Selecionar Todos')).toBeNull();
        expect(screen.queryByRole('button', { name: /APLICAR A/ })).toBeNull();
    });
    it('ainda mostra os Domínios e o nível (select desabilitado com dica)', () => {
        abrir(DOIS, isMestre);
        const sel = screen.getByRole('combobox', { name: 'Nível de Fogo' });
        expect(sel.value).toBe('4');
        expect(sel.disabled).toBe(true);
        expect(sel.title).toBe('Só o Mestre ajusta o Domínio');
        expect(within(cartao(CURA)).getByText('Inventado')).toBeTruthy();
    });
    it('mudar o nível à força (evento no select desabilitado) não grava nem salva', () => {
        const { minhaFicha, state } = abrir(DOIS, isMestre);
        fireEvent.change(screen.getByRole('combobox', { name: 'Nível de Fogo' }), { target: { value: '9' } });
        expect(state.updateFicha).not.toHaveBeenCalled();
        expect(minhaFicha.dominios.Fogo.nivel).toBe(4);
    });
    it('busca só filtra: placeholder/rótulo sem "adicionar" e sem sugestões da Lore', () => {
        abrir(DOIS, isMestre);
        const b = busca();
        expect(b.getAttribute('aria-label')).toBe('Buscar domínio');
        expect(b.getAttribute('placeholder')).toBe('🔎 Buscar domínio…');
        fireEvent.change(b, { target: { value: 'Vento' } });
        expect(screen.queryByRole('group', { name: 'Adicionar da Lore' })).toBeNull();
        expect(document.querySelectorAll('.dominios-sugestao')).toHaveLength(0);
        fireEvent.change(b, { target: { value: 'Fog' } });
        expect(screen.getByRole('combobox', { name: 'Nível de Fogo' })).toBeTruthy();
        expect(screen.queryByRole('combobox', { name: 'Nível de Raio' })).toBeNull();
    });
    it('quadrante vazio só diz "Vazio..."', () => {
        abrir({}, isMestre);
        expect(within(cartao(CURA)).getByText('Vazio...')).toBeTruthy();
    });
});

describe('Página III — Mestre (isMestre === true): edita', () => {
    it('sem o aviso, com os controles e o select habilitado', () => {
        abrir(DOIS, true);
        expect(aviso()).toBeNull();
        expect(screen.getAllByRole('button', { name: /^Adicionar em / }).length).toBeGreaterThan(0);
        expect(screen.getAllByTitle(/^Riscar /).length).toBe(3);
        expect(screen.getByRole('combobox', { name: 'Mover Inventado para outra categoria' })).toBeTruthy();
        expect(within(cartao(BASICOS)).getAllByRole('checkbox').length).toBeGreaterThan(0);
        const sel = screen.getByRole('combobox', { name: 'Nível de Fogo' });
        expect(sel.disabled).toBe(false);
        expect(sel.title).toBe('');
        expect(busca().getAttribute('aria-label')).toBe('Buscar ou adicionar domínio');
    });
    it('muda o nível e grava', () => {
        const { minhaFicha, state } = abrir(DOIS, true);
        fireEvent.change(screen.getByRole('combobox', { name: 'Nível de Fogo' }), { target: { value: '9' } });
        expect(state.updateFicha).toHaveBeenCalledTimes(1);
        expect(minhaFicha.dominios.Fogo.nivel).toBe(9);
    });
    it('vê as sugestões da Lore na busca', () => {
        abrir(DOIS, true);
        fireEvent.change(busca(), { target: { value: 'Vento' } });
        expect(document.querySelectorAll('.dominios-sugestao').length).toBeGreaterThan(0);
    });
});

describe('Página III — textos dos níveis seguem a nova curva de custo', () => {
    it.each([[2, '−20% Custo'], [3, '−30% Custo'], [5, '−50% Custo'], [8, '−80% Custo'], [9, 'Custo ZERO']])('Nv. %s mostra "%s"', (nivel, txt) => {
        abrir({ Fogo: { nivel, categoria: 'elementos_basicos' } }, false);
        expect(within(cartao(BASICOS)).getByText(new RegExp(txt))).toBeTruthy();
    });
});
