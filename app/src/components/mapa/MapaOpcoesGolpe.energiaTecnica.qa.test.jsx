import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { MapaOpcoesElemental } from './MapaOpcoesGolpe';

// QA — ⚙️ do atalho do Mapa (MapaOpcoesElemental): técnica flexível escolhe a energia; Kekkei tem o seletor travado.

afterEach(() => cleanup());

const ficha = { combate: {}, mana: { base: 1 }, aura: { base: 1 }, chakra: { base: 1 } };
const tec = (extra = {}) => ({ id: 7, nome: 'Rajada', elemento: 'Fogo', energiaCombustao: 'flexivel', custoValor: 5, custoValorMax: 10, ...extra });
const montar = (tecnica, f = ficha) => {
    const aoAjustar = vi.fn();
    render(<MapaOpcoesElemental tecnica={tecnica} ficha={f} aoAjustar={aoAjustar} aoFechar={vi.fn()} />);
    return { aoAjustar, select: screen.getByLabelText(/Energia da combustão/) };
};
const valores = (select) => [...select.options].map(o => o.value);

describe('MapaOpcoesElemental — técnica flexível', () => {
    it('rótulo "flexível", seletor habilitado, valor = energia real (não "flexivel")', () => {
        const { select } = montar(tec());
        expect(screen.getByText(/⇄ flexível: escolha/)).toBeTruthy();
        expect(select.disabled).toBe(false);
        expect(select.value).toBe('mana');
        expect(valores(select)).toEqual(['mana', 'aura', 'chakra', 'corpo']);
        expect(valores(select)).not.toContain('flexivel');
    });
    it('mostra a energiaEscolhida gravada', () => {
        expect(montar(tec({ energiaEscolhida: 'chakra' })).select.value).toBe('chakra');
    });
    it('trocar chama aoAjustar com a energia escolhida', () => {
        const { select, aoAjustar } = montar(tec());
        fireEvent.change(select, { target: { value: 'aura' } });
        expect(aoAjustar).toHaveBeenCalledWith(7, { energiaCombustao: 'aura' });
    });
    it('escolha Livre gravada entra como opção extra', () => {
        const { select } = montar(tec({ energiaEscolhida: 'livre' }));
        expect(select.value).toBe('livre');
        expect(valores(select)).toEqual(['mana', 'aura', 'chakra', 'corpo', 'livre']);
    });
    it('"Energia gasta" aparece porque a energia real (mana) existe na ficha', () => {
        montar(tec());
        expect(screen.getByText(/Energia gasta \(5% a 10%\)/)).toBeTruthy();
    });
});

describe('MapaOpcoesElemental — Kekkei (fixa)', () => {
    it('rótulo "fixa", seletor desabilitado com só a energia gravada', () => {
        const { select } = montar(tec({ elemento: 'Elemento Madeira', energiaCombustao: 'chakra' }));
        expect(screen.getByText(/🔒 fixa: Kekkei/)).toBeTruthy();
        expect(select.disabled).toBe(true);
        expect(valores(select)).toEqual(['chakra']);
        expect(select.value).toBe('chakra');
    });
    it('Kekkei gravada como flexivel mostra Chakra', () => {
        const { select } = montar(tec({ elemento: 'Elemento Veneno', energiaCombustao: 'flexivel' }));
        expect(valores(select)).toEqual(['chakra']);
    });
});

describe('MapaOpcoesElemental — demais categorias', () => {
    it('sem marca, seletor habilitado com a gravada', () => {
        const { select } = montar(tec({ elemento: 'Ki', energiaCombustao: 'aura' }));
        expect(screen.queryByText(/flexível: escolha|fixa: Kekkei/)).toBeNull();
        expect(select.disabled).toBe(false);
        expect(select.value).toBe('aura');
    });
    it('energia fora da lista (Pts. Vitais) entra como opção com rótulo', () => {
        const { select } = montar(tec({ elemento: 'Vida', energiaCombustao: 'pontosVitais' }));
        expect(select.value).toBe('pontosVitais');
        expect([...select.options].find(o => o.value === 'pontosVitais').textContent).toBe('Pts. Vitais');
    });
});
