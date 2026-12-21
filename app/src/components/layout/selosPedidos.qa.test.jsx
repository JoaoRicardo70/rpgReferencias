import React from 'react';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Sidebar from './Sidebar';
import HubNavegacao from './HubNavegacao';
import OrbeNavegacao from './OrbeNavegacao';
import useStore from '../../stores/useStore';

// Sem pré-carregar o módulo: o selo precisa aparecer depois da carga sob demanda.
const pedidos = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i}`, {
    tipo: 'poder', alvo: 'Ana', solicitante: 'Ana', em: i + 1, avisos: [], objeto: { nome: `Golpe ${i}` },
}]));
const selo = () => document.querySelector('.sidebar-badge-pedidos');

beforeEach(() => { localStorage.clear(); useStore.setState({ isMestre: true, souMestreReal: true, modoJogador: false, abaAtiva: 'aba-hub', meuNome: 'Ana', sextaFeiraPendentes: pedidos(3) }); });
afterEach(() => cleanup());

const casos = [['Sidebar', () => <Sidebar onResetClick={() => {}} />], ['HubNavegacao', () => <HubNavegacao />], ['OrbeNavegacao', () => <OrbeNavegacao />]];

describe.each(casos)('%s selo de pedidos', (nome, el) => {
    it('Mestre: mostra o selo após carregar', async () => {
        render(el());
        await waitFor(() => expect(selo()?.textContent).toBe('3'));
    });
    it('Mestre com 12 pedidos: 9+', async () => {
        useStore.setState({ sextaFeiraPendentes: pedidos(12) });
        render(el());
        await waitFor(() => expect(selo()?.textContent).toBe('9+'));
    });
    it('jogador nunca vê o selo', async () => {
        useStore.setState({ isMestre: false, souMestreReal: false });
        render(el());
        await new Promise(r => setTimeout(r, 50));
        expect(selo()).toBeNull();
    });
});
