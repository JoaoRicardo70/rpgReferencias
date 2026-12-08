import React from 'react';
import { render, screen, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import { MapaTecnicasRapidas } from './MapaCombate';
import { PoderesFormProvider } from '../poderes/PoderesFormContext';
import { PoderesLista } from '../poderes/PoderesSubComponents';
import useStore from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';
import { FATOR_EXIBICAO_VITAIS } from '../../core/vitals';

vi.mock('../../stores/useStore', () => ({ default: vi.fn(), sanitizarNome: (n) => String(n || '') }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()), enviarParaFeed: vi.fn(),
    salvarCamposPersonagem: vi.fn(), uploadImagem: vi.fn(), salvarCenarioCompleto: vi.fn(), zerarIniciativaGlobal: vi.fn(),
}));

const F = FATOR_EXIBICAO_VITAIS;
const stat = (atual) => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
const ficha = (extra = {}) => ({
    iniciativa: 10, posicao: { x: 0, y: 0, z: 0 },
    acoes: { padrao: { max: 1, atual: 1 }, bonus: { max: 1, atual: 1 }, reacao: { max: 1, atual: 1 } },
    vida: stat(1), mana: stat(100 * F), aura: stat(100 * F), chakra: stat(100 * F), corpo: stat(100 * F),
    poderes: [], inventario: [], passivas: [], combate: { fadigaTurnos: 0 }, ...extra,
});
let st;
function montarStore(minha, extra = {}) {
    st = {
        minhaFicha: minha, meuNome: 'Aria', isMestre: false, mesaCriador: '', feedCombate: [], alvoSelecionado: null, abaAtiva: 'mapa',
        updateFicha: vi.fn((cb) => cb(minha)), setAbaAtiva: vi.fn(),
        efeitosTemp: [], setEfeitosTemp: vi.fn(), efeitosTempPassivos: [], setEfeitosTempPassivos: vi.fn(),
        poderEditandoId: null, setPoderEditandoId: vi.fn(), pastasFechadasMapaTecnicas: {}, setPastasFechadasMapaTecnicas: vi.fn(),
        cenario: { ativa: 'default', combates: { default: { ativo: true, rodada: 1 } }, lista: { default: { nome: 'Cena', escala: 1.5 } }, turnoAtualIndex: 0 },
        ...extra,
        personagens: { Filler: { nome: 'Filler', iniciativa: 20, posicao: { x: 5, y: 5, z: 0 } }, ...(extra.personagens || {}) },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(st) : st));
    useStore.getState = () => st;
}
let probe;
function Harness() { probe = useMapaForm(); return null; }
const turno = () => act(() => { probe.avancarTurno(); });

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('inicio de turno - recargas de habilidades', () => {
    it('minha ficha: cai 1 e fica {} ao zerar', () => {
        const minha = ficha({ combate: { fadigaTurnos: 0, recargasHab: { a: 2, b: 1 } } });
        montarStore(minha);
        render(<MapaFormProvider><Harness /></MapaFormProvider>);
        turno();
        expect(minha.combate.recargasHab).toEqual({ a: 1 });
    });
    it('outro jogador: grava o mapa (inclusive vazio) sem mutar o espelho', () => {
        const amigo = ficha({ iniciativa: 15, combate: { fadigaTurnos: 0, recargasHab: { a: 1 } } });
        const minha = ficha();
        montarStore(minha, { personagens: { Aria: minha, Borin: amigo } });
        render(<MapaFormProvider><Harness /></MapaFormProvider>);
        turno();
        const [nome, campos] = sync.salvarCamposPersonagem.mock.calls[0];
        expect(nome).toBe('Borin');
        expect(campos['combate/recargasHab']).toEqual({});
        expect(amigo.combate.recargasHab).toEqual({ a: 1 });
    });
    it('outro jogador sem recargas: o caminho nem e gravado', () => {
        const minha = ficha();
        montarStore(minha, { personagens: { Aria: minha, Borin: ficha({ iniciativa: 15 }) } });
        render(<MapaFormProvider><Harness /></MapaFormProvider>);
        turno();
        expect('combate/recargasHab' in sync.salvarCamposPersonagem.mock.calls[0][1]).toBe(false);
    });
});

const hab = (id, nome, extra = {}) => ({ id, nome, tipo: 'livre', ...extra });
const poderes = [
    { id: 1, nome: 'Olho Rubro', categoria: 'ocular', ativa: true, efeitos: [], efeitosPassivos: [], habilidades: [hab('a', 'Visao Rubra')] },
    { id: 2, nome: 'Sem Fim', categoria: 'infinity', ativa: false, efeitos: [], efeitosPassivos: [], habilidades: [hab('b', 'Barreira', { semPoderLigado: true }), hab('c', 'Colapso')] },
    { id: 3, nome: 'Ponto Zero', categoria: 'singularidade', ativa: true, efeitos: [], efeitosPassivos: [], habilidades: [hab('d', 'Nulo')] },
    { id: 4, nome: 'Simples', categoria: 'habilidade', ativa: true, efeitos: [], efeitosPassivos: [] },
    null,
];

describe('painel de tecnicas do Mapa', () => {
    it('mostra so as habilidades utilizaveis de todas as categorias', () => {
        montarStore(ficha({ poderes }));
        render(<PoderesFormProvider><MapaTecnicasRapidas /></PoderesFormProvider>);
        ['Visao Rubra', 'Barreira', 'Nulo'].forEach(n => expect(screen.getByRole('button', { name: `Usar ${n}` })).toBeTruthy());
        expect(screen.queryByRole('button', { name: 'Usar Colapso' })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Editar/ })).toBeNull();
        expect(document.querySelectorAll('.hab-poder')).toHaveLength(3);
    });
});

describe('Grimorio - cada categoria tem a secao de Habilidades', () => {
    it('a secao aparece nos cartoes da lista', () => {
        montarStore(ficha({ poderes: [{ id: 9, nome: 'Golpe', categoria: 'habilidade', ativa: false, efeitos: [], efeitosPassivos: [] }] }));
        render(<PoderesFormProvider><PoderesLista /></PoderesFormProvider>);
        expect(screen.getByRole('button', { name: /Habilidades \(0\)/ })).toBeTruthy();
    });
});
