import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ArsenalFormProvider } from './ArsenalFormContext';
import { ArsenalInventarioList } from './ArsenalSubComponents';
import useStore, { fichaPadrao } from '../../stores/useStore';

// QA - destaque da Sexta-Feira: ArsenalInventarioList marca com `destaque-sexta` só o item montado.

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoSilencioso: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(),
    pararSincronizacaoFichaAlvo: vi.fn(),
    enviarParaFeed: vi.fn(),
}));

const item = (id, nome, tipo = 'arma') => ({ id, nome, tipo, equipado: false, quantidade: 1, peso: 1, desc: '' });
function semear(inventario) {
    const ficha = JSON.parse(JSON.stringify(fichaPadrao));
    ficha.inventario = inventario;
    useStore.setState({ minhaFicha: ficha, meuNome: 'Heroi', isMestre: false, destaqueSexta: null, itemEditandoId: null });
}
const montar = () => render(<ArsenalFormProvider><ArsenalInventarioList /></ArsenalFormProvider>);
const destacar = (id, campo = 'inventario', em = Date.now()) => act(() => useStore.getState().setDestaqueSexta({ campo, id, em }));
const destacados = () => [...document.querySelectorAll('.destaque-sexta')];

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('ArsenalInventarioList - destaque da Sexta-Feira', () => {
    it('sem destaque: nenhum item marcado', () => {
        semear([item(1, 'Espada'), item(2, 'Escudo', 'armadura')]);
        montar();
        expect(destacados()).toHaveLength(0);
    });
    it('marca só o item do id destacado', () => {
        semear([item(1, 'Espada'), item(2, 'Cota de Malha', 'armadura')]);
        montar();
        destacar(2);
        const m = destacados();
        expect(m).toHaveLength(1);
        expect(m[0].className).toContain('def-box');
        expect(m[0].textContent).toContain('Cota de Malha');
        expect(m[0].textContent).not.toContain('Espada');
    });
    it('id numérico no item e texto no destaque (ou vice-versa) também casam', () => {
        semear([item(2, 'Espada')]);
        montar();
        destacar('2');
        expect(destacados()).toHaveLength(1);
    });
    it('campo errado, id inexistente ou destaque expirado: nada marcado', () => {
        semear([item(1, 'Espada')]);
        montar();
        destacar(1, 'poderes');
        expect(destacados()).toHaveLength(0);
        destacar(99);
        expect(destacados()).toHaveLength(0);
        destacar(1, 'inventario', Date.now() - 20000);
        expect(destacados()).toHaveLength(0);
    });
    it('limpar o destaque tira a classe', () => {
        semear([item(1, 'Espada')]);
        montar();
        destacar(1);
        expect(destacados()).toHaveLength(1);
        act(() => useStore.getState().setDestaqueSexta(null));
        expect(destacados()).toHaveLength(0);
    });
    it('rola até o item destacado', () => {
        semear([item(1, 'Espada')]);
        const rolar = vi.fn();
        Element.prototype.scrollIntoView = rolar;
        try { montar(); destacar(1); expect(rolar).toHaveBeenCalled(); } finally { delete Element.prototype.scrollIntoView; }
    });
});
