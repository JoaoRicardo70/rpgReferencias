import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import { MapaHologramaAcao, MapaIniciativaTracker } from './MapaCombate';
import { DefesaSofrerDanoBox } from '../combate/DefesaSubComponents';
import useStore from '../../stores/useStore';
import useCegueira, { useNomesEscondidos, useNomeNaTela, mascararNomesAgora } from '../shared/useCegueira';
import { anunciarGolpeNoClone, posicionarEfeitoPorClique } from '../../services/ilusoes';
import { MARCA_FANTASMA } from '../../core/ilusoes';

vi.mock('@react-three/fiber', () => ({ Canvas: () => null, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('../../services/firebase-sync');
vi.mock('../../services/ilusoes', () => ({ anunciarGolpeNoClone: vi.fn(), posicionarEfeitoPorClique: vi.fn() }));

const FANTASMA = `Sombra${MARCA_FANTASMA}`;
const ficha = (x, y, extra = {}) => ({ iniciativa: 10, posicoes: { default: { x, y, z: 0 } }, poderes: [], passivas: [], inventario: [], condicoes: [], acoes: { padrao: { max: 1, atual: 1 }, bonus: { max: 1, atual: 1 }, reacao: { max: 1, atual: 1 } }, ...extra });
const ilusao = (extra = {}) => ({
    id: 'i1', usuario: 'Mestre1', poderId: 'p1', poderNome: 'Miragem', rank: 5, maestria: 0, sentidos: ['visao'], criadoEm: 1,
    alvos: [{ nome: 'Alice', estado: 'oculta', cd: 10 }],
    mapa: {
        e1: { id: 'e1', tipo: 'esconder', quem: 'Bruno', cena: 'default', criadoEm: 1 },
        e3: { id: 'e3', tipo: 'fantasma', nome: 'Sombra', imitar: 'Bruno', x: 5, y: 5, cena: 'default', criadoEm: 3 },
    },
    ...extra,
});
function preparar(over = {}) {
    useStore.setState({
        meuNome: 'Alice', fichaDono: 'Alice', isMestre: false, mesaId: 'm', abaAtiva: 'aba-mapa', alvoSelecionado: null, miradoFantasma: null, entidadeInspecionada: null, escolhendoCasa: null,
        minhaFicha: ficha(1, 1), divisorPoderMesa: 1, feedCombate: [],
        personagens: { Alice: ficha(1, 1), Bruno: ficha(2, 2, { iniciativa: 20 }), Mestre1: ficha(9, 9, { iniciativa: 0, poderes: [{ id: 'p1', ativa: true }] }) },
        cenario: { ativa: 'default', ilusoes: { i1: ilusao() } }, ...over,
    });
}
const texto = () => document.body.textContent;
beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); window.alert = vi.fn(); preparar(); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, escolhendoCasa: null }); });

describe('useCegueira: nomes escondidos por ilusao', () => {
    let r;
    function H() { r = { esc: useNomesEscondidos(), nome: useNomeNaTela(), ceg: useCegueira() }; return null; }
    it('enganado: Bruno vira "alguem", os outros intactos', () => {
        render(<H />);
        expect(r.esc).toEqual(['Bruno']);
        expect(r.nome('Bruno')).toBe('alguém');
        expect(r.nome('Mestre1')).toBe('Mestre1');
        expect(r.nome('Alice')).toBe('Alice');
        expect(r.nome('')).toBe('');
        expect(r.nome(undefined)).toBeUndefined();
    });
    it('Mestre ve tudo', () => {
        preparar({ isMestre: true });
        render(<H />);
        expect(r.esc).toEqual([]);
        expect(r.nome('Bruno')).toBe('Bruno');
        expect(mascararNomesAgora('Bruno atacou')).toBe('Bruno atacou');
    });
    it('jogador nao enganado (Carla) ve tudo', () => {
        preparar({ meuNome: 'Carla', personagens: { Carla: ficha(3, 3), Bruno: ficha(2, 2), Mestre1: ficha(9, 9, { poderes: [{ id: 'p1', ativa: true }] }) } });
        render(<H />);
        expect(r.esc).toEqual([]);
        expect(r.nome('Bruno')).toBe('Bruno');
    });
    it('cego mantem "vulto" mesmo para escondido; nivel 2 cai em "alguem"', () => {
        preparar({ minhaFicha: ficha(1, 1, { condicoes: [{ id: 'cego', stacks: 1 }] }), cenario: { ativa: 'default', percepcaoCegos: { Alice: 'vultos' }, ilusoes: { i1: ilusao() } } });
        render(<H />);
        expect(r.nome('Bruno')).toBe('vulto');
        cleanup();
        preparar({ minhaFicha: ficha(1, 1, { condicoes: [{ id: 'cego', stacks: 1 }] }), cenario: { ativa: 'default', percepcaoCegos: { Alice: 'distingue' }, ilusoes: { i1: ilusao() } } });
        render(<H />);
        expect(r.nome('Bruno')).toBe('alguém');
    });
    it('mascararNomesAgora troca so o nome escondido, respeita palavra inteira e case', () => {
        expect(mascararNomesAgora('Bruno acertou Mestre1; bruno! Brunoso')).toBe('alguém acertou Mestre1; alguém! Brunoso');
        expect(mascararNomesAgora('Alice foi atingida')).toBe('Alice foi atingida');
        expect(mascararNomesAgora('')).toBe('');
        expect(mascararNomesAgora(undefined)).toBe('');
    });
    it('cena diferente: nada escondido', () => {
        preparar({ cenario: { ativa: 'outra', ilusoes: { i1: ilusao() } } });
        render(<H />);
        expect(r.esc).toEqual([]);
    });
    it('estavel: mesma referencia entre renders sem mudanca', () => {
        const refs = [];
        function H2() { refs.push(useNomesEscondidos()); return null; }
        const { rerender } = render(<H2 />);
        rerender(<H2 />);
        expect(refs[0]).toBe(refs[refs.length - 1]);
    });
});

describe('moldura (MapaHologramaAcao) e tracker com golpe de escondido', () => {
    it('acao de Bruno (escondido) nao aparece: nem nome nem texto', () => {
        preparar({ feedCombate: [{ tipo: 'acerto', ts: Date.now(), nome: 'Bruno', rolagem: '<strong>15</strong>', alvoNome: 'Alice', acertoTotal: 33 }, { tipo: 'dano', ts: Date.now(), nome: 'Bruno', dano: 777, alvoNome: 'Alice' }] });
        render(<MapaFormProvider><MapaHologramaAcao /></MapaFormProvider>);
        expect(texto()).not.toContain('Bruno');
        expect(texto()).not.toContain('777');
    });
    it('Mestre ve a acao de Bruno', () => {
        preparar({ isMestre: true, meuNome: 'Mestre1', minhaFicha: ficha(9, 9), feedCombate: [{ tipo: 'sistema', ts: Date.now(), nome: 'Bruno', texto: 'Bruno fez algo' }] });
        render(<MapaFormProvider><MapaHologramaAcao /></MapaFormProvider>);
        expect(texto()).toContain('Bruno');
    });
    it('jogador nao enganado ve a acao de Bruno', () => {
        preparar({ meuNome: 'Carla', minhaFicha: ficha(3, 3), personagens: { Carla: ficha(3, 3), Bruno: ficha(2, 2), Mestre1: ficha(9, 9, { poderes: [{ id: 'p1', ativa: true }] }) }, feedCombate: [{ tipo: 'sistema', ts: Date.now(), nome: 'Bruno', texto: 'Bruno fez algo' }] });
        render(<MapaFormProvider><MapaHologramaAcao /></MapaFormProvider>);
        expect(texto()).toContain('Bruno');
    });
    it('inspecionar Bruno (escondido) via entidadeInspecionada nao mostra nada dele', () => {
        preparar({ entidadeInspecionada: { tipo: 'jogador', id: 'Bruno' } });
        render(<MapaFormProvider><MapaHologramaAcao /></MapaFormProvider>);
        expect(texto()).not.toContain('Bruno');
    });
    it('tracker: vez de Bruno (escondido, maior iniciativa) mostra "Alguem esta agindo" sem nome', () => {
        preparar({ cenario: { ativa: 'default', ilusoes: { i1: ilusao() } } });
        render(<MapaFormProvider><MapaIniciativaTracker /></MapaFormProvider>);
        expect(texto()).not.toContain('Bruno');
    });
});

describe('figura falsa: botao Mirar identico e chamada ao servico', () => {
    it('botao tem o mesmo rotulo/titulo do real e chama anunciarGolpeNoClone', () => {
        preparar({ entidadeInspecionada: { tipo: 'jogador', id: FANTASMA } });
        render(<MapaFormProvider><MapaHologramaAcao /></MapaFormProvider>);
        const falso = screen.getByRole('button', { name: '🎯 Mirar' });
        const tituloFalso = falso.getAttribute('title');
        fireEvent.click(falso);
        expect(anunciarGolpeNoClone).toHaveBeenCalledWith({ atacante: 'Alice', idFantasma: FANTASMA });
        cleanup();
        preparar({ entidadeInspecionada: { tipo: 'jogador', id: 'Mestre1' } });
        render(<MapaFormProvider><MapaHologramaAcao /></MapaFormProvider>);
        const real = screen.getByRole('button', { name: '🎯 Mirar' });
        expect(real.className).toBe(falso.className);
        expect(tituloFalso).toMatch(/^Escolher este .* como alvo dos seus ataques$/);
    });
    it('o real nao chama anunciarGolpeNoClone', () => {
        preparar({ entidadeInspecionada: { tipo: 'jogador', id: 'Mestre1' } });
        render(<MapaFormProvider><MapaHologramaAcao /></MapaFormProvider>);
        fireEvent.click(screen.getByRole('button', { name: '🎯 Mirar' }));
        expect(anunciarGolpeNoClone).not.toHaveBeenCalled();
    });
    it('depois de clicar Mirar o falso tambem vira "Alvo (soltar)", como o real', () => {
        preparar({ entidadeInspecionada: { tipo: 'jogador', id: FANTASMA } });
        render(<MapaFormProvider><MapaHologramaAcao /></MapaFormProvider>);
        fireEvent.click(screen.getByRole('button', { name: '🎯 Mirar' }));
        expect(screen.queryByRole('button', { name: /soltar/ })).toBeTruthy();
    });
});

describe('pedirMovimento com escolhendoCasa', () => {
    let ctx;
    function H() { ctx = useMapaForm(); return null; }
    const pick = { ilusaoId: 'i1', rascunho: { tipo: 'fantasma', nome: 'Sombra' } };
    beforeEach(() => { ctx = null; });
    it('Mestre: clique posiciona, limpa a escolha e NAO inicia movimento', () => {
        preparar({ isMestre: true, meuNome: 'Mestre1', minhaFicha: ficha(9, 9), escolhendoCasa: pick });
        render(<MapaFormProvider><H /></MapaFormProvider>);
        act(() => ctx.pedirMovimento(3, 4));
        expect(posicionarEfeitoPorClique).toHaveBeenCalledWith(pick, 3, 4, expect.any(String));
        expect(useStore.getState().escolhendoCasa).toBeNull();
        expect(ctx.movimentoPendente).toBeNull();
    });
    it('Mestre sem escolha: movimento normal', () => {
        preparar({ isMestre: true, meuNome: 'Mestre1', minhaFicha: ficha(9, 9) });
        render(<MapaFormProvider><H /></MapaFormProvider>);
        act(() => ctx.pedirMovimento(3, 4));
        expect(posicionarEfeitoPorClique).not.toHaveBeenCalled();
        expect(ctx.movimentoPendente).toEqual({ x: 3, y: 4 });
    });
    it('jogador com escolhendoCasa armado (estado residual) NAO e afetado', () => {
        preparar({ escolhendoCasa: pick });
        render(<MapaFormProvider><H /></MapaFormProvider>);
        act(() => ctx.pedirMovimento(3, 4));
        expect(posicionarEfeitoPorClique).not.toHaveBeenCalled();
        expect(ctx.movimentoPendente).toEqual({ x: 3, y: 4 });
        expect(useStore.getState().escolhendoCasa).toEqual(pick);
    });
    it('store: setEscolhendoCasa guarda e limpa (falsy vira null)', () => {
        useStore.getState().setEscolhendoCasa(pick);
        expect(useStore.getState().escolhendoCasa).toEqual(pick);
        useStore.getState().setEscolhendoCasa(undefined);
        expect(useStore.getState().escolhendoCasa).toBeNull();
        useStore.getState().setEscolhendoCasa(0);
        expect(useStore.getState().escolhendoCasa).toBeNull();
    });
});
