import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm, aplicarInicioDeTurno } from './MapaFormContext';
import useStore from '../../stores/useStore';
import * as firebaseSync from '../../services/firebase-sync';
import { FATOR_EXIBICAO_VITAIS } from '../../core/vitals';
import { motivoEnergiaBloqueada } from '../../core/bloqueioDepois';

// QA - Bloqueio pos-uso no inicio do turno (aplicarInicioDeTurno e gravacao em outro jogador via avancarTurno).
vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')), salvarCenarioCompleto: vi.fn(), zerarIniciativaGlobal: vi.fn(),
}));

let storeState;
function mockUseStore(state) {
    storeState = state;
    useStore.mockImplementation((selector) => (typeof selector === 'function' ? selector(storeState) : storeState));
    useStore.getState = () => storeState;
}
const F = FATOR_EXIBICAO_VITAIS;
const energia = (atual) => ({ base: 100000000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mAbsoluto: 1.0, mUnico: '1.0', atual, regeneracao: 0 });
const ficha = (overrides = {}, combate = {}) => ({
    iniciativa: 10, posicao: { x: 0, y: 0, z: 0 },
    acoes: { padrao: { max: 1, atual: 0 }, bonus: { max: 1, atual: 0 }, reacao: { max: 1, atual: 0 } },
    vida: energia(1), mana: energia(100 * F), aura: energia(100 * F), chakra: energia(100 * F), corpo: energia(100 * F),
    poderes: [], inventario: [], passivas: [], combate: { fadigaTurnos: 0, fadigaPorTurno: 5, ...combate }, ...overrides,
});
const estado = (minha, extra = {}) => ({
    minhaFicha: minha, meuNome: 'Heroi', personagens: {}, updateFicha: vi.fn((cb) => cb(minha)), feedCombate: [], isMestre: false, mesaCriador: '',
    alvoSelecionado: null, abaAtiva: 'mapa',
    cenario: { ativa: 'default', combates: { default: { ativo: true, rodada: 1 } }, lista: { default: { nome: 'Cena', escala: 1.5 } }, turnoAtualIndex: 0 },
    ...extra, personagens: { Filler: { nome: 'Filler', iniciativa: 20, posicao: { x: 5, y: 5, z: 0 } }, ...((extra && extra.personagens) || {}) },
});
let probe;
function Harness() { probe = useMapaForm(); return null; }
function montar(state) { mockUseStore(state); probe = undefined; return render(<MapaFormProvider><Harness /></MapaFormProvider>); }
const passarTurno = () => act(() => { probe.avancarTurno(); });
const pod = (id, extra = {}) => ({ id, nome: `P${id}`, ativa: true, efeitos: [], efeitosPassivos: [], ...extra });
const bl = (poderId, restam, extra = {}) => ({ poderId, nome: `Modo ${poderId}`, turnos: 3, restam, energias: ['chakra'], ...extra });

beforeEach(() => { vi.clearAllMocks(); vi.spyOn(Math, 'random').mockReturnValue(0); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('aplicarInicioDeTurno (exportada) e bloqueios', () => {
    it('cada inicio de turno tira 1; ao chegar a 0 sai e a lista fica vazia', () => {
        const f = ficha({}, { bloqueios: [bl('a', 2)] });
        aplicarInicioDeTurno(f, 'Heroi');
        expect(f.combate.bloqueios).toEqual([{ ...bl('a', 1) }]);
        aplicarInicioDeTurno(f, 'Heroi');
        expect(f.combate.bloqueios).toEqual([]);
    });
    it('ficha SEM o campo: nenhuma chave nova em combate e poderesAlterados falso', () => {
        const f = ficha();
        const r = aplicarInicioDeTurno(f, 'Heroi');
        expect(f.combate).not.toHaveProperty('bloqueios');
        expect(r.poderesAlterados).toBe(false);
    });
    it('com bloqueio, poderesAlterados e verdadeiro (para gravar)', () => {
        const f = ficha({}, { bloqueios: [bl('a', 2)] });
        expect(aplicarInicioDeTurno(f, 'Heroi').poderesAlterados).toBe(true);
    });
    it('desligar por falta de energia no inicio do turno comeca a contar JA: restam = N + 1 ao fim do inicio', () => {
        const f = ficha({ mana: energia(1), poderes: [pod('x', { custoPorTurno: { modo: 'fixo', valor: 50, energia: 'mana' }, bloqueioDepois: { turnos: 2, energias: ['chakra'] } })] });
        aplicarInicioDeTurno(f, 'Heroi');
        expect(f.poderes[0].ativa).toBe(false);
        expect(f.combate.bloqueios).toHaveLength(1);
        expect(f.combate.bloqueios[0].restam).toBe(3);
        const estados = [];
        for (let i = 0; i < 3; i++) { aplicarInicioDeTurno(f, 'Heroi'); estados.push(!!motivoEnergiaBloqueada(f, 'chakra')); }
        expect(estados).toEqual([true, true, false]);
    });
    it('um bloqueio ja existente de outro poder e decrementado e o novo nao e decrementado no mesmo inicio', () => {
        const f = ficha({ mana: energia(1), poderes: [pod('x', { custoPorTurno: { modo: 'fixo', valor: 50, energia: 'mana' }, bloqueioDepois: { turnos: 4, energias: ['aura'] } })] }, { bloqueios: [bl('velho', 3)] });
        aplicarInicioDeTurno(f, 'Heroi');
        const porId = Object.fromEntries(f.combate.bloqueios.map(b => [b.poderId, b.restam]));
        expect(porId).toEqual({ velho: 2, x: 5 });
    });
    it('religar o poder desligado por falta de energia nao duplica o registro', () => {
        const f = ficha({ mana: energia(1), poderes: [pod('x', { custoPorTurno: { modo: 'fixo', valor: 50, energia: 'mana' }, bloqueioDepois: { turnos: 2, energias: ['chakra'] } })] });
        aplicarInicioDeTurno(f, 'Heroi');
        f.mana.atual = 1; f.poderes[0].ativa = true;
        aplicarInicioDeTurno(f, 'Heroi');
        expect(f.combate.bloqueios).toHaveLength(1);
        expect(f.combate.bloqueios[0].restam).toBe(3);
    });
    it('sem undefined/NaN gravado', () => {
        const f = ficha({}, { bloqueios: { 0: bl('a', '3') } });
        aplicarInicioDeTurno(f, 'Heroi');
        expect(JSON.stringify(f.combate.bloqueios)).not.toMatch(/undefined|NaN/);
        expect(f.combate.bloqueios[0].restam).toBe(2);
    });
});

describe('avancarTurno: meu proprio turno', () => {
    it('decrementa meu bloqueio e libera ao zerar', () => {
        const f = ficha({}, { bloqueios: [bl('a', 2)] });
        montar(estado(f));
        passarTurno();
        expect(f.combate.bloqueios[0].restam).toBe(1);
    });
    it('sem campo: combate intacto', () => {
        const f = ficha();
        montar(estado(f));
        passarTurno();
        expect(f.combate).not.toHaveProperty('bloqueios');
    });
    it('duplo clique conta uma vez so', () => {
        const f = ficha({}, { bloqueios: [bl('a', 3)] });
        montar(estado(f));
        act(() => { probe.avancarTurno(); probe.avancarTurno(); });
        expect(f.combate.bloqueios[0].restam).toBe(2);
    });
});

describe('avancarTurno: outro jogador (grava so caminhos)', () => {
    const amigoCom = (combate, extra = {}) => ficha({ iniciativa: 15, ...extra }, combate);
    const rodar = (amigo) => {
        const minha = ficha();
        montar(estado(minha, { personagens: { Heroi: minha, Amigo: amigo } }));
        passarTurno();
        return firebaseSync.salvarCamposPersonagem.mock.calls.find(c => c[0] === 'Amigo');
    };
    it('grava combate/bloqueios decrementado e nao muta o espelho local', () => {
        const amigo = amigoCom({ bloqueios: [bl('a', 3)] });
        const [, campos] = rodar(amigo);
        expect(campos['combate/bloqueios']).toEqual([bl('a', 2)]);
        expect(amigo.combate.bloqueios[0].restam).toBe(3);
        expect(JSON.stringify(campos)).not.toContain('undefined');
    });
    it('ao zerar grava lista vazia (limpa no servidor)', () => {
        const [, campos] = rodar(amigoCom({ bloqueios: [bl('a', 1)] }));
        expect(campos['combate/bloqueios']).toEqual([]);
    });
    it('SEM o campo nao grava nada de combate/bloqueios', () => {
        const [, campos] = rodar(amigoCom({}));
        expect('combate/bloqueios' in campos).toBe(false);
    });
    it('objeto vindo do Firebase vira lista decrementada', () => {
        const [, campos] = rodar(amigoCom({ bloqueios: { 0: bl('a', 3) } }));
        expect(campos['combate/bloqueios']).toEqual([bl('a', 2)]);
    });
    it('desligar por falta de energia grava o novo bloqueio (restam N+1) e o ativa=false', () => {
        const amigo = amigoCom({}, { mana: energia(1), poderes: [pod('x', { custoPorTurno: { modo: 'fixo', valor: 50, energia: 'mana' }, bloqueioDepois: { turnos: 2, energias: ['chakra'] } })] });
        const [, campos] = rodar(amigo);
        expect(campos['poderes/0/ativa']).toBe(false);
        expect(campos['combate/bloqueios']).toEqual([{ poderId: 'x', nome: 'Px', turnos: 2, restam: 3, energias: ['chakra'] }]);
    });
});
