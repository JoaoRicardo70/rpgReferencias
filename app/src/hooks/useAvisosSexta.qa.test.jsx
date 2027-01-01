// QA: hook dos avisos (balão e 3D) e notificação real (services/notificacoes) com o navegador simulado.
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, cleanup } from '@testing-library/react';

vi.mock('../services/falaSexta', () => ({ falar: vi.fn(), estaFalando: vi.fn(() => false) }));
vi.mock('../services/chamadaSexta', () => ({ lerChamada: vi.fn(() => ({ emChamada: false })) }));

import { ESPERA_FOTO_MS } from './useAvisosSexta';
import useStore from '../stores/useStore';
import AvisosSextaBalao from '../components/ia/AvisosSextaBalao.jsx';
import AvisosSexta3D from '../components/mapa/AvisosSexta3D.jsx';
import { CARENCIA_AVISOS, DURACAO_AVISO, DURACAO_AVISO_LONGO } from '../core/avisosSexta';
import { salvarConfig } from '../core/configuracoes';

const ficha = (atual) => ({ vida: { base: 100, atual }, poderes: [] });
const turno = (i) => ({ combateAtivo: true, rodadaAtual: 1, turnoAtualIndex: i, ordem: [{ nome: 'Kage' }, { nome: 'B' }, { nome: 'Ana' }] });
const andar = (ms) => act(() => { vi.advanceTimersByTime(ms); });
const mudar = (p) => act(() => { useStore.setState(p); });
const ajustar = (p) => { mudar(p); andar(ESPERA_FOTO_MS); };
const passar = () => andar(CARENCIA_AVISOS + 100);
const itens = (c = document) => [...c.querySelectorAll('.avisos-sexta3d-item')].map(e => e.querySelector('.avisos-sexta3d-texto').textContent);

beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    useStore.setState({ meuNome: 'Ana', mesaId: 'm', isMestre: false, souMestreReal: false, modoJogador: false, minhaFicha: ficha(100), personagens: {}, feedCombate: [], resumoTurnoMapa: turno(0), abaAtiva: 'aba-Ficha Def', modoNavegacao: 'barra', sextaGavetaAberta: false, sextaPedido: null, modoAusente: false, personaIAEscolhida: 'sexta' });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('foto agrupada', () => {
    it('rajada de mudanças vira uma foto só, com o estado final', () => {
        render(<AvisosSextaBalao />);
        passar();
        [60, 45, 30, 20].forEach((v) => { mudar({ minhaFicha: ficha(v) }); andar(50); });
        andar(ESPERA_FOTO_MS);
        expect(itens()).toHaveLength(1);
        expect(itens()[0]).toContain('20%');
    });
    it('cair e voltar dentro da mesma janela não avisa', () => {
        render(<AvisosSextaBalao />);
        passar();
        mudar({ minhaFicha: ficha(10) }); andar(100);
        ajustar({ minhaFicha: ficha(100) });
        expect(itens()).toEqual([]);
    });
    it('mudança contínua (a cada 100 ms) não adia o aviso', () => {
        render(<AvisosSextaBalao />);
        passar();
        mudar({ minhaFicha: ficha(40) });
        for (let i = 1; i <= 4; i++) { andar(100); mudar({ feedCombate: [{ nome: 'B', i }] }); }
        expect(itens()).toHaveLength(1);
    });
    it('perigo fica 10 s; atenção 6 s', () => {
        render(<AvisosSextaBalao />);
        passar();
        ajustar({ minhaFicha: ficha(20) });
        andar(DURACAO_AVISO);
        expect(itens()).toHaveLength(1);
        andar(DURACAO_AVISO_LONGO - DURACAO_AVISO);
        expect(itens()).toEqual([]);
    });
    it('Vida oscilando no limite não repete o aviso antes de 30 s', () => {
        render(<AvisosSextaBalao />);
        passar();
        ajustar({ minhaFicha: ficha(50) });
        andar(DURACAO_AVISO);
        ajustar({ minhaFicha: ficha(60) });
        ajustar({ minhaFicha: ficha(50) });
        expect(itens()).toEqual([]);
        andar(30000);
        ajustar({ minhaFicha: ficha(60) });
        ajustar({ minhaFicha: ficha(50) });
        expect(itens()).toHaveLength(1);
    });
});

describe('mesa e papel', () => {
    const npc = (atual) => ({ Kage: { ...ficha(atual), isNPC: true } });
    const comoMestre = () => act(() => { useStore.setState({ personagens: npc(100) }); useStore.getState().setIsMestre(true); });
    it('trocar de mesa apaga o que está na tela e recomeça a carência', () => {
        render(<AvisosSextaBalao />);
        passar();
        ajustar({ minhaFicha: ficha(40) });
        expect(itens()).toHaveLength(1);
        ajustar({ mesaId: 'outra', minhaFicha: ficha(100) });
        expect(itens()).toEqual([]);
        ajustar({ minhaFicha: ficha(10) });
        expect(itens()).toEqual([]);
        passar();
        ajustar({ minhaFicha: ficha(0) });
        expect(itens()).toHaveLength(1);
    });
    it('Mestre em Modo Jogador: o aviso com nome de NPC some e não chega outro', () => {
        render(<AvisosSextaBalao />);
        comoMestre();
        passar();
        ajustar({ personagens: npc(20) });
        expect(itens().join()).toContain('Kage');
        act(() => { useStore.getState().setModoJogador(true); });
        expect(useStore.getState().isMestre).toBe(false);
        expect(itens()).toEqual([]);
        passar();
        ajustar({ personagens: npc(0), minhaFicha: ficha(99) });
        ajustar({ resumoTurnoMapa: turno(2) });
        expect(itens().join()).not.toContain('Kage');
        expect(itens()).toHaveLength(1); // a minha vez continua chegando
    });
    it('voltar a ser Mestre não solta o que aconteceu enquanto era jogador', () => {
        render(<AvisosSextaBalao />);
        comoMestre();
        act(() => { useStore.getState().setModoJogador(true); });
        passar();
        ajustar({ personagens: npc(0) });
        act(() => { useStore.getState().setModoJogador(false); });
        andar(ESPERA_FOTO_MS);
        passar();
        ajustar({ feedCombate: [{ nome: 'B' }] });
        expect(itens()).toEqual([]);
    });
    it('BB só para o Mestre: jogador com BB escolhida ouve a Sexta', () => {
        render(<AvisosSextaBalao />);
        mudar({ personaIAEscolhida: 'bb' });
        passar();
        ajustar({ minhaFicha: ficha(40) });
        expect(itens()[0]).not.toContain('Senpai');
        expect(document.querySelector('.sexta-balao.persona-bb')).toBeNull();
    });
});

describe('desmontar e alternar 3D/balão', () => {
    it('desmontar com foto marcada não deixa timer', () => {
        const r = render(<><AvisosSextaBalao /><AvisosSexta3D ativo={false} /></>);
        passar();
        mudar({ minhaFicha: ficha(20) });
        r.unmount();
        expect(vi.getTimerCount()).toBe(0);
    });
    it('3D → balão → 3D: um aviso só por vez, sem reaparecer o antigo, e o 3D desmontado devolve o balão', () => {
        const Tela = ({ tres }) => <><div data-testid="b"><AvisosSextaBalao /></div>{tres && <div data-testid="t"><AvisosSexta3D ativo={useStore.getState().abaAtiva === 'aba-mapa'} /></div>}</>;
        useStore.setState({ abaAtiva: 'aba-mapa' });
        const r = render(<Tela tres />);
        passar();
        ajustar({ minhaFicha: ficha(40) });
        expect(itens(screen.getByTestId('t'))).toHaveLength(1);
        expect(itens(screen.getByTestId('b'))).toEqual([]);
        r.rerender(<Tela tres={false} />);
        andar(ESPERA_FOTO_MS);
        expect(itens()).toEqual([]);
        ajustar({ minhaFicha: ficha(20) });
        expect(itens(screen.getByTestId('b'))).toHaveLength(1);
        r.rerender(<Tela tres />);
        andar(ESPERA_FOTO_MS);
        expect(itens()).toEqual([]);
        passar(); // o tabuleiro montou de novo: carência dele
        ajustar({ minhaFicha: ficha(5) });
        expect(itens(screen.getByTestId('t'))).toHaveLength(1);
        expect(itens(screen.getByTestId('b'))).toEqual([]);
    });
});

describe('notificação da vez (services/notificacoes real)', () => {
    let mostrar; let visibilidade;
    const flush = async () => { await act(async () => { await vi.advanceTimersByTimeAsync(0); }); };
    beforeEach(() => {
        mostrar = vi.fn(() => Promise.resolve());
        visibilidade = 'hidden';
        window.Notification = Object.assign(vi.fn(), { permission: 'granted' });
        Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve({ showNotification: mostrar, getNotifications: () => Promise.resolve([]) }) } });
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibilidade });
    });
    afterEach(() => { delete window.Notification; delete navigator.serviceWorker; delete document.visibilityState; });
    const minhaVez = async () => { render(<AvisosSextaBalao />); passar(); ajustar({ resumoTurnoMapa: turno(2) }); await flush(); };
    it('em segundo plano notifica, com título, corpo sem emoji e detalhe', async () => {
        useStore.setState({ minhaFicha: ficha(40) });
        await minhaVez();
        expect(mostrar).toHaveBeenCalledTimes(1);
        const [titulo, op] = mostrar.mock.calls[0];
        expect(titulo).toMatch(/Sexta.*sua vez!/);
        expect(op.body).toMatch(/vez|Palco|É com você/i);
        expect(op.body).toContain('Vida 40%');
        expect(op.body).not.toMatch(/^🎯/);
    });
    it('com o app à vista não notifica', async () => { visibilidade = 'visible'; await minhaVez(); expect(mostrar).not.toHaveBeenCalled(); });
    it('sem permissão não notifica', async () => { window.Notification.permission = 'denied'; await minhaVez(); expect(mostrar).not.toHaveBeenCalled(); });
    it('com "notificarSexta" desligado não notifica', async () => { salvarConfig({ notificarSexta: false }); await minhaVez(); expect(mostrar).not.toHaveBeenCalled(); });
    it('com avisos em "nada" não notifica', async () => { salvarConfig({ avisosSexta: 'nada' }); await minhaVez(); expect(mostrar).not.toHaveBeenCalled(); });
    it('outros avisos (Vida) não viram notificação', async () => {
        render(<AvisosSextaBalao />); passar(); ajustar({ minhaFicha: ficha(5) }); await flush();
        expect(mostrar).not.toHaveBeenCalled();
    });
});
