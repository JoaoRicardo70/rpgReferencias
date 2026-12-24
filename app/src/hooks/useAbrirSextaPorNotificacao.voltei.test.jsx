import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import useAbrirSextaPorNotificacao from './useAbrirSextaPorNotificacao';
import useStore from '../stores/useStore';

function Sonda() { useAbrirSextaPorNotificacao(); return null; }
let ouvintes = [];
beforeEach(() => {
    ouvintes = [];
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { addEventListener: (t, f) => ouvintes.push(f), removeEventListener: (t, f) => { ouvintes = ouvintes.filter(x => x !== f); } } });
    useStore.setState({ modoAusente: true, abaAtiva: 'aba-Ficha Def', sextaGavetaAberta: false });
});
afterEach(() => { cleanup(); window.history.replaceState(null, '', '/'); });

describe('🚶 tocar no aviso do modo ausente', () => {
    it('com o app fechado: abre em /?voltei=1, desliga o modo, vai ao Mapa e limpa o endereço', () => {
        window.history.replaceState(null, '', '/?voltei=1&x=2');
        render(<Sonda />);
        expect(useStore.getState().modoAusente).toBe(false);
        expect(useStore.getState().abaAtiva).toBe('aba-mapa');
        expect(useStore.getState().sextaGavetaAberta).toBe(false);
        expect(window.location.search).toBe('?x=2');
    });
    it('com o app aberto: a mensagem do service worker com o endereço "voltei" desliga o modo (não abre a Sexta)', () => {
        render(<Sonda />);
        act(() => { ouvintes.forEach(f => f({ data: { tipo: 'rpg-abrir-sexta', url: '/?voltei=1' } })); });
        expect(useStore.getState().modoAusente).toBe(false);
        expect(useStore.getState().abaAtiva).toBe('aba-mapa');
        expect(useStore.getState().sextaGavetaAberta).toBe(false);
    });
    it('as outras notificações continuam abrindo a Sexta', () => {
        render(<Sonda />);
        act(() => { ouvintes.forEach(f => f({ data: { tipo: 'rpg-abrir-sexta', url: '/?sexta=1' } })); });
        expect(useStore.getState().sextaGavetaAberta).toBe(true);
        expect(useStore.getState().modoAusente).toBe(true);
        act(() => { ouvintes.forEach(f => f({ data: { tipo: 'rpg-abrir-sexta' } })); });
        expect(useStore.getState().sextaGavetaAberta).toBe(true);
    });
});
