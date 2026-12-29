import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { MapaIniciativaTracker, MapaHologramaAcao } from './MapaCombate';
import { MapaFormProvider } from './MapaFormContext';
import useStore from '../../stores/useStore';
import * as fb from '../../services/firebase-sync';

// ---------------------------------------------------------------------------
// QA — Barra "⚡ Iniciativa & Entidades" (MapaIniciativaTracker) e moldura (MapaHologramaAcao):
// ordem igual à dos turnos com o número da posição, ⏭️ próximo, 💀 caído, "⏭️ Depois: X",
// NPC oculto pelo Mestre (sem buraco na numeração, sem vazar o nome), botão 👁️ do Mestre e "🎲 NPCs".
// Mesmo esquema de MapaCombate.lados.test.jsx: provider real com useStore mockado.
// ---------------------------------------------------------------------------

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarCenarioCompleto: vi.fn(),
    salvarCamposPersonagem: vi.fn(),
    zerarIniciativaGlobal: vi.fn(),
    enviarParaFeed: vi.fn(),
    uploadImagem: vi.fn(),
    aplicarDanoDireto: vi.fn(),
    aplicarFadigaDireta: vi.fn(),
    aplicarElementoDireto: vi.fn(),
    aplicarElementoNivelDireto: vi.fn(),
}));

function criarStat(atual, base) {
    return { atual, base, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mUnico: '1.0', mAbsoluto: 1.0, reducaoCusto: 0, regeneracao: 0 };
}
function criarFicha(extra = {}) {
    const ficha = {
        posicoes: { default: { x: 1, y: 1 } },
        vida: criarStat(500000, 1000000),
        mana: criarStat(500, 100000), aura: criarStat(500, 100000), chakra: criarStat(500, 100000), corpo: criarStat(500, 100000),
        divisores: { vida: 1, status: 1, mana: 1, aura: 1, chakra: 1, corpo: 1 },
        ascensaoBase: 1000000,
    };
    ['forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao'].forEach(s => { ficha[s] = criarStat(0, 1000); });
    return { ...ficha, ...extra };
}
const npc = (iniciativa, extra = {}) => criarFicha({ isNPC: true, iniciativa, ...extra });

// Ordem: Slime(15), Sombra(12, oculto), Kakaroto(10, eu), Lobo(5, caído). Fora da ordem: Orc (NPC sem iniciativa).
function personagensPadrao() {
    return {
        Slime: npc(15),
        Sombra: npc(12),
        Lobo: npc(5, { vida: criarStat(0, 1000000) }),
        Orc: npc(0),
    };
}
function montarMockState(overrides = {}) {
    const mock = {
        minhaFicha: criarFicha({ iniciativa: 10 }),
        meuNome: 'Kakaroto',
        personagens: personagensPadrao(),
        feedCombate: [], updateFicha: vi.fn(), isMestre: false, modoJogador: false, mesaCriador: '', alvoSelecionado: null,
        cenario: { combates: { default: { ativo: true, rodada: 1 } }, turnoAtualIndex: 0, tokensOcultos: ['Sombra'] },
        abaAtiva: 'aba-mapa', divisorPoderMesa: 1, entidadeInspecionada: null, setEntidadeInspecionada: vi.fn(),
        adicionarAviso: vi.fn(),
        ...overrides,
    };
    mock.getState = () => mock;
    return mock;
}
function usarStore(mock) {
    useStore.mockImplementation((selector) => (typeof selector === 'function' ? selector(mock) : mock));
    useStore.getState = () => mock;
}
const montarBarra = (mock) => { usarStore(mock); return render(<MapaFormProvider><MapaIniciativaTracker /></MapaFormProvider>); };
const wrapperDe = (nome) => screen.queryByTitle(`${nome} — clique para ver o resumo`)?.parentElement || null;
const ordemNaTela = (container) => [...container.querySelectorAll('[data-ordem-turno]')].map(el => [el.querySelector('[title$="clique para ver o resumo"]').title.split(' — ')[0], el.getAttribute('data-ordem-turno')]);

afterEach(() => { cleanup(); vi.clearAllMocks(); vi.restoreAllMocks(); });

describe('MapaIniciativaTracker — ordem e posições', () => {
    it('jogador: lista na ordem dos turnos, numeração sem buraco do NPC oculto; fora da ordem por último sem número', () => {
        const { container } = montarBarra(montarMockState());
        expect(ordemNaTela(container)).toEqual([['Slime', '1'], ['Kakaroto', '2'], ['Lobo', '3']]);
        expect(wrapperDe('Sombra')).toBeNull();
        const orc = wrapperDe('Orc');
        expect(orc).not.toBeNull();
        expect(orc.getAttribute('data-ordem-turno')).toBeNull();
        expect(orc.querySelector('.mapa-turno-posicao')).toBeNull();
    });
    it('Mestre: vê o oculto, numeração com todos', () => {
        const { container } = montarBarra(montarMockState({ isMestre: true }));
        expect(ordemNaTela(container)).toEqual([['Slime', '1'], ['Sombra', '2'], ['Kakaroto', '3'], ['Lobo', '4']]);
    });
    it('ordem manual do Mestre é a que a barra segue', () => {
        const mock = montarMockState({ isMestre: true });
        mock.cenario.ordemTurnoManual = { default: ['p:Lobo', 'p:Kakaroto', 'p:Slime', 'p:Sombra'] };
        const { container } = montarBarra(mock);
        expect(ordemNaTela(container).map(([n]) => n)).toEqual(['Lobo', 'Kakaroto', 'Slime', 'Sombra']);
    });
    it('quem está na vez ganha a posição destacada; 💀 em quem está caído', () => {
        montarBarra(montarMockState());
        expect(wrapperDe('Slime').querySelector('.mapa-turno-posicao--vez')).not.toBeNull();
        expect(wrapperDe('Kakaroto').querySelector('.mapa-turno-posicao--vez')).toBeNull();
        expect(wrapperDe('Lobo').querySelector('.mapa-turno-caido')).not.toBeNull();
        expect(wrapperDe('Slime').querySelector('.mapa-turno-caido')).toBeNull();
    });
});

describe('MapaIniciativaTracker — próximo e "Depois"', () => {
    it('próximo visível: selo ⏭️ nele e "⏭️ Depois: X" no cartão da vez', () => {
        const mock = montarMockState();
        mock.cenario.turnoAtualIndex = 2; // Kakaroto -> próximo Lobo
        const { container } = montarBarra(mock);
        expect(wrapperDe('Lobo').getAttribute('data-proximo')).toBe('true');
        expect(wrapperDe('Lobo').querySelector('.mapa-turno-proximo')).not.toBeNull();
        expect(container.querySelector('.mapa-turno-depois').textContent).toBe('⏭️ Depois: Lobo');
    });
    it('próximo oculto: jogador não vê "Depois" nem selo ⏭️ em ninguém', () => {
        const { container } = montarBarra(montarMockState()); // Slime na vez -> próximo Sombra (oculto)
        expect(container.querySelector('.mapa-turno-depois')).toBeNull();
        expect(container.querySelector('[data-proximo]')).toBeNull();
        expect(container.textContent).not.toContain('Sombra');
    });
    it('próximo oculto: o Mestre vê "Depois: Sombra"', () => {
        const { container } = montarBarra(montarMockState({ isMestre: true }));
        expect(container.querySelector('.mapa-turno-depois').textContent).toBe('⏭️ Depois: Sombra');
    });
    it('dá a volta: do último, o próximo é o primeiro', () => {
        const mock = montarMockState();
        mock.cenario.turnoAtualIndex = 3; // Lobo -> Slime
        const { container } = montarBarra(mock);
        expect(container.querySelector('.mapa-turno-depois').textContent).toBe('⏭️ Depois: Slime');
    });
    it('sem combate iniciado não mostra próximo', () => {
        const mock = montarMockState();
        mock.cenario.combates = {};
        const { container } = montarBarra(mock);
        expect(container.querySelector('.mapa-turno-depois')).toBeNull();
        expect(container.querySelector('[data-proximo]')).toBeNull();
    });
    it('cego sem distinguir: não mostra "Depois"', () => {
        const mock = montarMockState({ minhaFicha: criarFicha({ iniciativa: 10, condicoes: [{ id: 'cego', stacks: 1 }] }) });
        mock.cenario.turnoAtualIndex = 2;
        const { container } = montarBarra(mock);
        expect(container.querySelector('.mapa-turno-depois')).toBeNull();
    });
});

describe('MapaIniciativaTracker — vez de um oculto', () => {
    it('jogador: cartão da vez escondido, "⏳ Alguém está agindo."', () => {
        const mock = montarMockState();
        mock.cenario.turnoAtualIndex = 1; // Sombra
        const { container } = montarBarra(mock);
        expect(container.textContent).toContain('⏳ Alguém está agindo.');
        expect(container.textContent).not.toContain('Sombra');
        expect(container.querySelector('.mapa-turno-depois')).toBeNull();
    });
    it('Mestre: vê o cartão com o nome', () => {
        const mock = montarMockState({ isMestre: true });
        mock.cenario.turnoAtualIndex = 1;
        const { container } = montarBarra(mock);
        expect(container.textContent).not.toContain('⏳ Alguém está agindo.');
        expect(container.querySelector('.mapa-turno-depois').textContent).toBe('⏭️ Depois: Kakaroto');
    });
    it('moldura (MapaHologramaAcao): jogador vê "❔ Alguém está agindo."; Mestre não', () => {
        const mock = montarMockState();
        mock.cenario.turnoAtualIndex = 1;
        usarStore(mock);
        const { container, unmount } = render(<MapaFormProvider><MapaHologramaAcao /></MapaFormProvider>);
        expect(container.textContent).toContain('❔ Alguém está agindo.');
        expect(container.textContent).not.toContain('Sombra');
        unmount();
        const mestre = montarMockState({ isMestre: true });
        mestre.cenario.turnoAtualIndex = 1;
        usarStore(mestre);
        const r = render(<MapaFormProvider><MapaHologramaAcao /></MapaFormProvider>);
        expect(r.container.textContent).not.toContain('Alguém está agindo');
    });
});

describe('MapaIniciativaTracker — controles do Mestre', () => {
    it('👁️ oculta pelo id (string) da entidade; 👻 revela', () => {
        montarBarra(montarMockState({ isMestre: true }));
        fireEvent.click(wrapperDe('Lobo').querySelector('button'));
        expect(fb.salvarCenarioCompleto).toHaveBeenCalledTimes(1);
        const ocultos = fb.salvarCenarioCompleto.mock.calls[0][0].tokensOcultos;
        expect(ocultos).toEqual(['Sombra', 'Lobo']);
        expect(ocultos.every(t => typeof t === 'string')).toBe(true);
        fireEvent.click(wrapperDe('Sombra').querySelector('button'));
        expect(fb.salvarCenarioCompleto.mock.calls[1][0].tokensOcultos).toEqual([]);
    });
    it('o clique no 👁️ não abre o resumo (stopPropagation)', () => {
        const mock = montarMockState({ isMestre: true });
        montarBarra(mock);
        fireEvent.click(wrapperDe('Lobo').querySelector('button'));
        expect(mock.setEntidadeInspecionada).not.toHaveBeenCalled();
    });
    it('jogador não tem 👁️ nem "🎲 NPCs"', () => {
        montarBarra(montarMockState());
        expect(wrapperDe('Lobo').querySelector('button')).toBeNull();
        expect(screen.queryByRole('button', { name: '🎲 NPCs' })).toBeNull();
    });
    it('"🎲 NPCs" do Mestre rola a iniciativa só do NPC da cena sem iniciativa (Orc)', () => {
        vi.spyOn(Math, 'random').mockReturnValue((9 - 0.5) / 20);
        montarBarra(montarMockState({ isMestre: true }));
        act(() => { fireEvent.click(screen.getByRole('button', { name: '🎲 NPCs' })); });
        expect(fb.salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        expect(fb.salvarCamposPersonagem).toHaveBeenCalledWith('Orc', { iniciativa: 9 });
        expect(fb.enviarParaFeed.mock.calls.map(c => c[0].texto)).toContain('🎲 Iniciativa dos NPCs: Orc 9 = 9');
    });
});
