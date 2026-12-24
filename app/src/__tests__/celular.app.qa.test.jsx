import React from 'react';
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// App com os vizinhos pesados (Firebase, voz, abas) trocados por vazios; store, BarraCelular, hook e Aparência são os reais.
const vazio = vi.hoisted(() => () => ({ default: () => null }));
vi.mock('firebase/database', () => ({ ref: vi.fn(), onValue: vi.fn(() => () => {}), get: vi.fn(), set: vi.fn() }));
vi.mock('../services/firebase-config', () => ({ db: null, auth: null, storage: null, app: {} }));
vi.mock('../services/firebase-sync', async (original) => {
    const real = await original();
    const falso = Object.fromEntries(Object.keys(real).map(k => [k, typeof real[k] === 'function' ? vi.fn(() => () => {}) : real[k]]));
    falso.monitorarAuth = vi.fn((cb) => { cb('natsu'); return () => {}; });
    return falso;
});
vi.mock('../hooks/useFirebase', () => ({ default: () => ({ loading: false }) }));
vi.mock('../hooks/useSextaFeiraMesa', () => ({ default: () => {} }));
vi.mock('../hooks/useAbrirSextaPorNotificacao', () => ({ default: () => {} }));
vi.mock('../hooks/useSincronizarAcoes', () => ({ default: () => {} }));
vi.mock('../hooks/usePreferenciasDaConta', () => ({ usePreferenciasDaConta: () => {} }));
vi.mock('../hooks/useVoiceChat', () => ({ useVoiceChat: () => ({}) }));
vi.mock('../hooks/useChats', () => ({ useChats: () => ({}) }));
vi.mock('../components/comunicacao/DockComunicacao', vazio);
vi.mock('../components/comunicacao/AudioVozGlobal', vazio);
vi.mock('../components/combate/AvisosAcao', vazio);
vi.mock('../components/shared/ConfirmarExcecaoRaca', () => ({ ConfirmarExcecaoRacaHost: () => null }));
vi.mock('../components/combate/ReacaoPrompt', vazio);
vi.mock('../components/combate/IlusaoAviso', vazio);
vi.mock('../components/combate/IlusaoSentidos', vazio);
vi.mock('../components/combate/DefesaEscolhaBarra', vazio);
vi.mock('../components/combos/ComboPrompt', vazio);
vi.mock('../components/combate/AvisosDoAtor', () => ({ AvisosDoAtor: () => null }));
vi.mock('../components/combate/IdentificacaoAtaque', vazio);
vi.mock('../components/combate/EfeitosDeFundo', vazio);
vi.mock('../components/combate/TentativaDeArremesso', vazio);
vi.mock('../components/combate/BarraAgarrao', vazio);
vi.mock('../components/layout/Sidebar', () => ({ default: () => <div data-testid="sidebar" /> }));
vi.mock('../components/layout/AbaCarregavel', vazio);
vi.mock('../components/ia/BotaoSextaFeira', vazio);
vi.mock('../components/layout/PaletaNavegacao', vazio);
vi.mock('../components/layout/SessaoInfo', vazio);
vi.mock('../components/layout/OrbeNavegacao', () => ({ default: () => <div data-testid="orbe" /> }));
vi.mock('../components/layout/HubNavegacao', () => ({ default: () => null, BarraModoHub: () => <div data-testid="barra-hub" /> }));
vi.mock('../components/layout/GavetaMesa', () => ({ default: () => <div data-testid="gaveta-mesa" /> }));
vi.mock('../components/perfil/ModalConfirm', vazio);

import App from '../App';
import useStore from '../stores/useStore';

const original = window.matchMedia;
let consulta;
function tela(celular) {
    const ouvintes = new Set();
    consulta = {
        matches: celular,
        addEventListener: (t, f) => ouvintes.add(f),
        removeEventListener: (t, f) => ouvintes.delete(f),
        mudar(v) { this.matches = v; ouvintes.forEach(f => f()); },
    };
    window.matchMedia = () => consulta;
}
async function abrir({ celular = true, modo = 'orbe', aba = 'aba-Ficha Def', isMestre = false } = {}) {
    tela(celular);
    useStore.setState({ mesaId: 'sala', userLogado: 'natsu', meuNome: 'natsu', isMestre, modoNavegacao: modo, abaAtiva: aba, naTelaDeCelular: celular, sextaGavetaAberta: false, sextaRecados: [], sextaFeiraPendentes: {} });
    const r = render(<App />);
    await waitFor(() => expect(r.container.querySelector('.app-layout')).toBeTruthy());
    return r;
}
const layout = () => document.querySelector('.app-layout');
const aba = () => useStore.getState().abaAtiva;

beforeEach(() => { localStorage.clear(); window.requestIdleCallback = () => 0; });
afterEach(() => { cleanup(); window.matchMedia = original; document.body.className = ''; });

describe('App no celular', () => {
    it.each(['orbe', 'mesa', 'hub', 'barra'])('modo %s salvo: mostra só a barra de baixo e marca as classes', async (modo) => {
        await abrir({ modo });
        expect(layout().classList.contains('nav-celular')).toBe(true);
        expect(document.querySelector('.barra-celular')).toBeTruthy();
        ['orbe', 'sidebar', 'barra-hub', 'gaveta-mesa'].forEach(id => expect(screen.queryByTestId(id)).toBeNull());
        expect(document.body.classList.contains('tela-celular')).toBe(true);
        expect(layout().style.getPropertyValue('--altura-barra')).toBe('var(--altura-barra-celular)');
        expect(useStore.getState().modoNavegacao).toBe(modo);
    });
    it.each(['aba-hub', 'aba-inexistente', 'aba-mestre'])('%s (jogador) vai para a Ficha', async (inicial) => {
        await abrir({ aba: inicial });
        await waitFor(() => expect(aba()).toBe('aba-Ficha Def'));
    });
    it.each(['aba-mapa', 'aba-combate', 'aba-grimorio', 'aba-config', 'aba-perfil'])('%s fica', async (inicial) => {
        await abrir({ aba: inicial });
        expect(aba()).toBe(inicial);
    });
    it('Mestre fica no Painel do Mestre', async () => {
        await abrir({ aba: 'aba-mestre', isMestre: true });
        expect(aba()).toBe('aba-mestre');
    });
    it('girar para tela grande e voltar troca a navegação; a escolha é preservada', async () => {
        await abrir({ modo: 'hub', aba: 'aba-grimorio' });
        act(() => consulta.mudar(false));
        expect(document.querySelector('.barra-celular')).toBeNull();
        expect(layout().classList.contains('nav-hub')).toBe(true);
        expect(document.body.classList.contains('tela-celular')).toBe(false);
        act(() => consulta.mudar(true));
        expect(document.querySelector('.barra-celular')).toBeTruthy();
        expect(aba()).toBe('aba-grimorio');
    });
    it('desktop não muda nada; desmontar limpa a classe do body', async () => {
        const r = await abrir({ celular: false });
        expect(layout().classList.contains('nav-orbe')).toBe(true);
        expect(document.querySelector('.barra-celular')).toBeNull();
        act(() => consulta.mudar(true));
        expect(document.body.classList.contains('tela-celular')).toBe(true);
        r.unmount();
        expect(document.body.classList.contains('tela-celular')).toBe(false);
    });
    it.each(['hub', 'mesa'])('escolher o modo %s em Aparência no celular não tira o jogador da tela em que está', async (modo) => {
        await abrir({ aba: 'aba-config' });
        act(() => useStore.getState().setModoNavegacao(modo));
        expect(useStore.getState().modoNavegacao).toBe(modo);
        expect(aba()).toBe('aba-config');
    });
});

describe('Aparência: aviso do celular', () => {
    it('aparece só no celular', async () => {
        const { default: AparenciaPanel } = await import('../components/perfil/AparenciaPanel');
        useStore.setState({ naTelaDeCelular: false });
        const { container } = render(<AparenciaPanel />);
        expect(container.querySelector('.aparencia-nota-celular')).toBeNull();
        act(() => useStore.getState().setNaTelaDeCelular(1));
        expect(container.querySelector('.aparencia-nota-celular')).toBeTruthy();
        expect(useStore.getState().naTelaDeCelular).toBe(true);
    });
});
