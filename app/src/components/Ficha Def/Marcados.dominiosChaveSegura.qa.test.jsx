import React from 'react';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MarcadosPanel from './Marcados';
import useStore from '../../stores/useStore';
import { irParaPagina } from './testeNavegacaoFicha';
import { nomeDoDominio, getNivelDominio } from '../../core/dominios';

// QA — Domínios com "/" ou "." no nome viram chaves aceitas pelo Firebase (página III).

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarDivisorPoderMesa: vi.fn(),
}));

const PROIBIDOS = /[/.#$[\]]/;
const MANA = 'Artes de Mana (Grimório)';
const TRUQUES = 'Truques Arcanos/Negros';
const CICLO = 'Magias Arcanas/Negra de 1º a 10º Ciclo';
const STATS = ['vida', 'mana', 'aura', 'chakra', 'corpo', 'forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao'];

let store;
function abrir(dominios = {}) {
    const ficha = { ascensaoBase: 1, divisores: {}, bio: {}, estetica: {}, labels: {}, poderes: [], inventario: [], seresSelados: [], ataquesElementais: [], dominios };
    STATS.forEach(s => { ficha[s] = { base: 1000000, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0 }; });
    const ouvintes = new Set();
    store = {
        minhaFicha: ficha, meuNome: 'Testador', importarDaAbaStatus: vi.fn(), isMestre: true, // só o Mestre edita os Domínios
        updateFicha: vi.fn(cb => {
            const nova = structuredClone(store.minhaFicha);
            cb(nova);
            store = { ...store, minhaFicha: nova };
            ouvintes.forEach(f => f());
        }),
    };
    useStore.mockImplementation(sel => React.useSyncExternalStore(
        f => { ouvintes.add(f); return () => ouvintes.delete(f); },
        () => (sel ? sel(store) : store),
    ));
    render(<MarcadosPanel />);
    irParaPagina(3);
}

const cartao = (titulo) => Array.from(document.querySelectorAll('.dominio-quadrante'))
    .find(q => q.querySelector('.dominio-quadrante-titulo').textContent.includes(titulo));
const abrirMana = () => fireEvent.click(screen.getByRole('button', { name: `Adicionar em ${MANA}` }));
const nomesNoCartao = () => Array.from(cartao(MANA).querySelectorAll('.dominio-item-nome strong')).map(e => nomeDoDominio(e.textContent));
const chaves = () => Object.keys(store.minhaFicha.dominios);
const semProibidos = () => chaves().forEach(k => expect(k).not.toMatch(PROIBIDOS));
const buscar = (t) => fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar ou adicionar domínio' }), { target: { value: t } });

beforeEach(() => { localStorage.clear(); vi.spyOn(window, 'confirm').mockReturnValue(true); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('escritores da página III usam chave segura', () => {
    it('"+ TUDO" no Grimório: chaves sem caracteres proibidos e itens visíveis no cartão', () => {
        abrir();
        abrirMana();
        fireEvent.click(within(cartao(MANA)).getByRole('button', { name: '+ TUDO' }));
        semProibidos();
        expect(chaves().map(nomeDoDominio)).toEqual(expect.arrayContaining([TRUQUES, CICLO]));
        expect(nomesNoCartao()).toEqual(expect.arrayContaining([TRUQUES, CICLO]));
        expect(nomesNoCartao()).toHaveLength(chaves().length);
        expect(getNivelDominio(store.minhaFicha, TRUQUES)).toBe(1);
    });

    it('"+ TUDO" duas vezes não duplica', () => {
        abrir();
        abrirMana();
        fireEvent.click(within(cartao(MANA)).getByRole('button', { name: '+ TUDO' }));
        const n = chaves().length;
        fireEvent.click(within(cartao(MANA)).getByRole('button', { name: '+ TUDO' }));
        expect(chaves()).toHaveLength(n);
    });

    it('"+ ADD" da Lore grava chave segura', () => {
        abrir();
        abrirMana();
        fireEvent.change(within(cartao(MANA)).getByRole('combobox'), { target: { value: TRUQUES } });
        fireEvent.click(within(cartao(MANA)).getByRole('button', { name: '+ ADD' }));
        semProibidos();
        expect(chaves().map(nomeDoDominio)).toEqual([TRUQUES]);
    });

    it.each(['Sr. Fogo/Gelo', '  Arte #1 $ [II]  '])('"+ CRIAR" com "%s" grava chave segura', (nome) => {
        abrir();
        abrirMana();
        fireEvent.change(within(cartao(MANA)).getByPlaceholderText('Criar novo...'), { target: { value: nome } });
        fireEvent.click(within(cartao(MANA)).getByRole('button', { name: '+ CRIAR' }));
        semProibidos();
        expect(chaves().map(nomeDoDominio)).toEqual([nome.trim()]);
        expect(nomesNoCartao()).toEqual([nome.trim()]);
    });

    it('sugestão da busca grava chave segura', () => {
        abrir();
        buscar('arcanos');
        fireEvent.click(screen.getByRole('button', { name: `Adicionar ${TRUQUES} em ${MANA}` }));
        semProibidos();
        expect(nomesNoCartao()).toEqual([TRUQUES]);
    });
});

describe('o item aprendido é reconhecido como da Lore', () => {
    const aprender = () => {
        abrir();
        abrirMana();
        fireEvent.change(within(cartao(MANA)).getByRole('combobox'), { target: { value: TRUQUES } });
        fireEvent.click(within(cartao(MANA)).getByRole('button', { name: '+ ADD' }));
    };

    it('buscar "arcanos" não o sugere de novo, mas o mostra', () => {
        aprender();
        buscar('arcanos');
        expect(screen.queryByRole('button', { name: `Adicionar ${TRUQUES} em ${MANA}` })).toBeNull();
        expect(nomesNoCartao()).toEqual([TRUQUES]);
    });

    it('buscar com a barra comum encontra o item', () => {
        aprender();
        buscar('arcanos/neg');
        expect(nomesNoCartao()).toEqual([TRUQUES]);
    });

    it('não tem seletor "mover categoria" (item próprio tem)', () => {
        aprender();
        expect(within(cartao(MANA)).queryByRole('combobox', { name: /^Mover / })).toBeNull();
        cleanup();
        abrir({ Proprio: { nivel: 1, categoria: 'mana' } });
        expect(within(cartao(MANA)).getByRole('combobox', { name: /^Mover / })).toBeDefined();
    });

    it('riscar e mudar nível agem na chave segura', () => {
        aprender();
        fireEvent.change(within(cartao(MANA)).getByRole('combobox', { name: /^Nível de / }), { target: { value: '6' } });
        expect(getNivelDominio(store.minhaFicha, TRUQUES)).toBe(6);
        fireEvent.click(within(cartao(MANA)).getByRole('button', { name: '✖' }));
        expect(chaves()).toEqual([]);
    });
});
