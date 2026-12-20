import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ElementosFormProvider, useElementosForm } from './ElementosFormContext';
import { ElementosMagiaCard } from './ElementosSubComponents';
import { FichaAlvoProvider } from '../Ficha Def/FichaAlvoContext';
import useStore, { fichaPadrao } from '../../stores/useStore';

// QA - destaque da Sexta-Feira: ElementosFormContext abre o capitulo/elemento da tecnica nova uma vez só;
// ElementosMagiaCard marca com `destaque-sexta` somente a tecnica destacada.

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(),
    pararSincronizacaoFichaAlvo: vi.fn(),
    enviarParaFeed: vi.fn(),
}));

let probe;
function Harness() { probe = useElementosForm(); return null; }
const magia = (id, nome, elemento) => ({ id, nome, elemento, equipado: false, descricao: 'd', dadosQtd: 1, dadosFaces: 6 });

function semear(ataquesElementais, extra = {}) {
    const ficha = JSON.parse(JSON.stringify(fichaPadrao));
    ficha.ataquesElementais = ataquesElementais;
    useStore.setState({ minhaFicha: ficha, meuNome: 'Heroi', isMestre: false, destaqueSexta: null, personagens: {}, ...extra });
}
const destacar = (id, campo = 'ataquesElementais', em = Date.now()) => act(() => useStore.getState().setDestaqueSexta({ campo, id, em }));
const destacados = () => [...document.querySelectorAll('.destaque-sexta')];

beforeEach(() => { vi.clearAllMocks(); vi.spyOn(window, 'confirm').mockReturnValue(true); vi.spyOn(window, 'alert').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('ElementosFormContext - destaque da Sexta-Feira', () => {
    const montar = (alvo) => render(<FichaAlvoProvider nome={alvo}><ElementosFormProvider><Harness /></ElementosFormProvider></FichaAlvoProvider>);

    it('seleciona o elemento da tecnica destacada', () => {
        semear([magia(1, 'Bola', 'Fogo'), magia(2, 'Lanca', 'Gelo')]);
        montar();
        expect(probe.elemSelecionado).toBe('Neutro');
        destacar(2);
        expect(probe.elemSelecionado).toBe('Gelo');
    });
    it('magia sem elemento cai em Neutro', () => {
        semear([magia(1, 'Bola', 'Fogo'), magia(2, 'Sem', '')]);
        montar();
        act(() => probe.selecionarElemento('Fogo'));
        destacar(2);
        expect(probe.elemSelecionado).toBe('Neutro');
    });
    it('uma vez só: troca manual depois nao e revertida por atualizacao da ficha', () => {
        semear([magia(1, 'Bola', 'Fogo'), magia(2, 'Lanca', 'Gelo')]);
        montar();
        destacar(2);
        expect(probe.elemSelecionado).toBe('Gelo');
        act(() => probe.selecionarElemento('Fogo'));
        expect(probe.elemSelecionado).toBe('Fogo');
        act(() => useStore.setState(s => ({ minhaFicha: { ...s.minhaFicha, ataquesElementais: [...s.minhaFicha.ataquesElementais, magia(3, 'Nova', 'Raio')] } })));
        expect(probe.elemSelecionado).toBe('Fogo');
        act(() => useStore.getState().setDestaqueSexta(null));
        expect(probe.elemSelecionado).toBe('Fogo');
    });
    it('destaque novo (outro em) navega de novo', () => {
        semear([magia(1, 'Bola', 'Fogo'), magia(2, 'Lanca', 'Gelo')]);
        montar();
        destacar(2);
        act(() => probe.selecionarElemento('Fogo'));
        destacar(2, 'ataquesElementais', Date.now() + 10);
        expect(probe.elemSelecionado).toBe('Gelo');
    });
    it('destaque de outro campo ou id que nao existe: nao muda', () => {
        semear([magia(1, 'Bola', 'Fogo')]);
        montar();
        destacar(1, 'poderes');
        expect(probe.elemSelecionado).toBe('Neutro');
        destacar(77);
        expect(probe.elemSelecionado).toBe('Neutro');
    });
    it('Grimorio de outro personagem: nao muda', () => {
        semear([], { isMestre: true, personagens: { Outro: { ...JSON.parse(JSON.stringify(fichaPadrao)), ataquesElementais: [magia(2, 'Lanca', 'Gelo')] } } });
        montar('Outro');
        destacar(2);
        expect(probe.elemSelecionado).toBe('Neutro');
    });
});

describe('ElementosMagiaCard - classe destaque-sexta', () => {
    const cartao = (m) => render(<FichaAlvoProvider><ElementosFormProvider><ElementosMagiaCard magia={m} /></ElementosFormProvider></FichaAlvoProvider>);
    it('sem destaque: sem classe', () => {
        const m = magia(2, 'Lanca', 'Gelo');
        semear([m]);
        cartao(m);
        expect(destacados()).toHaveLength(0);
    });
    it('marca só quando o id bate', () => {
        const a = magia(1, 'Bola', 'Fogo'); const b = magia(2, 'Lanca', 'Gelo');
        semear([a, b]);
        render(<FichaAlvoProvider><ElementosFormProvider><ElementosMagiaCard magia={a} /><ElementosMagiaCard magia={b} /></ElementosFormProvider></FichaAlvoProvider>);
        destacar(2);
        const marcados = destacados();
        expect(marcados).toHaveLength(1);
        expect(marcados[0].textContent).toContain('Lanca');
        expect(marcados[0].textContent).not.toContain('Bola');
    });
    it('campo errado ou expirado: sem classe', () => {
        const m = magia(2, 'Lanca', 'Gelo');
        semear([m]);
        cartao(m);
        destacar(2, 'poderes');
        expect(destacados()).toHaveLength(0);
        destacar(2, 'ataquesElementais', Date.now() - 20000);
        expect(destacados()).toHaveLength(0);
    });
    it('rola até a técnica destacada', () => {
        const m = magia(2, 'Lanca', 'Gelo');
        semear([m]);
        const rolar = vi.fn();
        Element.prototype.scrollIntoView = rolar;
        try { cartao(m); destacar(2); expect(rolar).toHaveBeenCalled(); } finally { delete Element.prototype.scrollIntoView; }
    });
});
