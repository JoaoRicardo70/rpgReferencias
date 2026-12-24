import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import useStore from '../../stores/useStore';
import { salvarCamposPersonagem, salvarCenarioCompleto } from '../../services/firebase-sync';
import { normalizarGatilhos } from '../../core/gatilhos';

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(),
    uploadImagem: vi.fn(), salvarCenarioCompleto: vi.fn(() => Promise.resolve()), zerarIniciativaGlobal: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

let storeState; let probe;
function Harness() { probe = useMapaForm(); return null; }
const vital = () => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: 1000, regeneracao: 0 });
const ficha = (extra = {}) => ({
    iniciativa: 10, posicao: { x: 0, y: 0, z: 0 },
    acoes: { padrao: { max: 2, atual: 0, extra: 0 }, bonus: { max: 2, atual: 0, extra: 0 }, reacao: { max: 2, atual: 0, extra: 0 } },
    vida: vital(), mana: vital(), poderes: [], inventario: [], passivas: [], combate: { fadigaTurnos: 0, fadigaPorTurno: 5 }, ...extra,
});
const poderCom = (acoes) => ({ id: 'p1', nome: 'Maldicao', ativa: true, gatilhos: normalizarGatilhos([{ id: 'g1', nome: 'Tontura', evento: { tipo: 'turnoInicio' }, acoes }]).gatilhos });
function passarTurno(outro) {
    const minha = ficha({ iniciativa: 20 });
    storeState = {
        minhaFicha: minha, meuNome: 'Heroi', personagens: { Vilao: outro }, updateFicha: vi.fn((cb) => cb(minha)), feedCombate: [], isMestre: true, mesaCriador: 'Heroi', alvoSelecionado: null, abaAtiva: 'mapa',
        cenario: { ativa: 'default', combates: { default: { ativo: true, rodada: 1 } }, lista: { default: { nome: 'C', escala: 1.5 } }, turnoAtualIndex: 0 },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(storeState) : storeState));
    useStore.getState = () => storeState;
    render(<MapaFormProvider><Harness /></MapaFormProvider>);
    act(() => { probe.avancarTurno(); });
}
// O update() do Firebase lança erro se um caminho do objeto for ancestral de outro.
function conflitos(campos) {
    const chaves = Object.keys(campos);
    return chaves.flatMap(a => chaves.filter(b => b.startsWith(`${a}/`)).map(b => `${a} <> ${b}`));
}
const chamadas = () => salvarCamposPersonagem.mock.calls.filter(c => c[0] === 'Vilao').map(c => c[1]);
const semUndefined = (o) => !Object.values(o).some(v => v === undefined);

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('passar o turno para OUTRO com turnoInicio -> perderAcoes', () => {
    it.each([['padrao', [1, 2, 2]], ['bonus', [2, 1, 2]], ['reacao', [2, 2, 1]], ['todas', [1, 1, 1]]])('%s: grava o atual reduzido sem caminho ancestral de outro', (tipo, esperado) => {
        passarTurno(ficha({ poderes: [poderCom([{ tipo: 'perderAcoes', acao: tipo, valor: 1 }])] }));
        expect(chamadas().length).toBeGreaterThan(0);
        for (const campos of chamadas()) {
            expect(conflitos(campos)).toEqual([]);
            expect('acoes' in campos).toBe(false);
            expect(semUndefined(campos)).toBe(true);
        }
        const turno = chamadas().find(c => 'acoes/padrao/atual' in c);
        expect(['padrao', 'bonus', 'reacao'].map(t => turno[`acoes/${t}/atual`])).toEqual(esperado);
    });
    it('dentro de rolarTabela, junto de outras acoes e contador', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0);
        const outro = ficha({
            contadores: [{ id: 'c1', nome: 'Carga', valor: 0 }],
            poderes: [poderCom([
                { tipo: 'rolarTabela', dado: '1d4', resultados: [{ ate: 4, texto: 'x', acoes: [{ tipo: 'perderAcoes', acao: 'todas', valor: 5 }] }] },
                { tipo: 'curar', modo: 'fixo', valor: 1 },
                { tipo: 'contador', id: 'Carga', op: 'somar', valor: 1 },
                { tipo: 'aplicarEstado', estado: 'queimado', stacks: 1, duracao: 2 },
            ])],
        });
        passarTurno(outro);
        for (const campos of chamadas()) expect(conflitos(campos)).toEqual([]);
        const turno = chamadas().find(c => 'acoes/padrao/atual' in c);
        expect(turno['acoes/padrao/atual']).toBe(0);
        expect(turno['acoes/bonus/atual']).toBe(0);
        expect(turno['acoes/reacao/atual']).toBe(0);
        expect(salvarCenarioCompleto).toHaveBeenCalled();
    });
});
