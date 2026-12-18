import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';

// QA - etapa 5: golpe em area do Mapa nao atinge NPCs de outro plano (Expansao Especial).

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../core/engine', async (importOriginal) => ({
    ...(await importOriginal()),
    calcularAcerto: vi.fn(() => ({ acertoTotal: 50, rolagem: '1d20' })),
}));
vi.mock('../../services/imagemFicha', () => ({ imagemParaCenario: vi.fn(() => Promise.resolve('x')) }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), uploadImagem: vi.fn(() => Promise.resolve('x')),
    salvarCenarioCompleto: vi.fn(), zerarIniciativaGlobal: vi.fn(), aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(),
    aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(), salvarCamposPersonagem: vi.fn(),
}));

function fichaBase(overrides = {}) {
    const barra = (b) => ({ base: b, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mAbsoluto: 1.0, mUnico: '1.0', atual: b, regeneracao: 0 });
    return {
        iniciativa: 0, posicao: { x: 0, y: 0, z: 0, cenaId: 'default' },
        acoes: { padrao: { max: 2, atual: 2 }, bonus: { max: 1, atual: 1 }, reacao: { max: 1, atual: 1 } },
        vida: barra(5000000), mana: barra(1000000), aura: barra(1000000), chakra: barra(1000000), corpo: barra(1000000),
        forca: { base: 1000000 }, destreza: { base: 1000000 }, inteligencia: { base: 1000000 },
        sabedoria: { base: 1000000 }, energiaEsp: { base: 1000000 }, carisma: { base: 1000000 },
        stamina: { base: 1000000 }, constituicao: { base: 1000000 },
        multiplicadorVida: 1, multiplicadorMorte: 1, divisores: {},
        poderes: [], inventario: [], passivas: [], dominios: {},
        combate: { fadigaTurnos: 0, fadigaPorTurno: 5, fadigaExtra: 0 },
        ...overrides,
    };
}
let probe;
function Harness() { probe = useMapaForm(); return null; }

const PLANO = 'e1|1';
const noPlano = (f) => ({ ...f, combate: { ...f.combate, planoExpansao: { chave: PLANO, dono: 'Chefe', nome: 'Alma' } } });
const npc = (x, y, extra = {}) => fichaBase({ isNPC: true, posicao: { x, y, z: 0, cenaId: 'default' }, ...extra });
const dono = () => noPlano(npc(40, 40, { poderes: [{ id: 'e1', nome: 'Alma', categoria: 'expansao', ativa: true, expansaoAtiva: { plano: PLANO, isolados: [], cenaId: 'default' } }] }));
const armaArea = (a) => [{ tipo: 'arma', equipado: true, areaQuad: a }];

function montar({ ficha, nome, isMestre, personagens, alvoSelecionado }) {
    const state = {
        minhaFicha: ficha, meuNome: nome, personagens, atorCombate: null,
        updateFicha: vi.fn((cb) => cb(ficha)), feedCombate: [], isMestre, mesaCriador: 'Mestre', alvoSelecionado, abaAtiva: 'mapa',
        cenario: { ativa: 'default', lista: { default: { nome: 'Cena', escala: 1.5 } }, turnoAtualIndex: 0 },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<MapaFormProvider><Harness /></MapaFormProvider>);
}
const nomes = () => enviarParaFeed.mock.calls.map(c => c[0]).filter(f => f.tipo === 'acerto')[0]?.alvosArea.map(a => a.nome).sort();
const mundo = () => ({ Chefe: dono(), Orc: noPlano(npc(10, 10)), 'Orc (2)': npc(11, 10), 'Orc (3)': noPlano(npc(10, 11)) });

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => cleanup());

describe('Area no Mapa com plano', () => {
    it('jogador no plano: area pega so quem esta no plano', () => {
        montar({ ficha: noPlano(fichaBase({ inventario: armaArea(3) })), nome: 'Heroi', isMestre: false, personagens: mundo(), alvoSelecionado: 'pj:Orc' });
        act(() => { probe.rolarAcertoRapido(); });
        expect(nomes()).toEqual(['Orc', 'Orc (3)']);
    });
    it('jogador FORA do plano mirando alguem fora: nao atinge os do plano', () => {
        const p = mundo(); p.Alvo = npc(10, 12);
        montar({ ficha: fichaBase({ inventario: armaArea(3) }), nome: 'Heroi', isMestre: false, personagens: p, alvoSelecionado: 'pj:Alvo' });
        act(() => { probe.rolarAcertoRapido(); });
        expect(nomes()).toEqual(['Alvo', 'Orc (2)']);
    });
    it('Mestre com a propria ficha: atinge todos, de qualquer plano', () => {
        montar({ ficha: fichaBase({ inventario: armaArea(3) }), nome: 'Mestre', isMestre: true, personagens: mundo(), alvoSelecionado: 'pj:Orc (2)' });
        act(() => { probe.rolarAcertoRapido(); });
        expect(nomes()).toEqual(['Orc', 'Orc (2)', 'Orc (3)']);
    });
    it('jogador no plano mirando alguem de fora: golpe bloqueado, nada no feed', () => {
        montar({ ficha: noPlano(fichaBase({ inventario: armaArea(3) })), nome: 'Heroi', isMestre: false, personagens: mundo(), alvoSelecionado: 'pj:Orc (2)' });
        act(() => { probe.rolarAcertoRapido(); });
        expect(nomes()).toBeUndefined();
    });
    it('marca velha (Expansao acabou): area atinge todos', () => {
        const p = mundo(); p.Chefe = npc(40, 40);
        montar({ ficha: noPlano(fichaBase({ inventario: armaArea(3) })), nome: 'Heroi', isMestre: false, personagens: p, alvoSelecionado: 'pj:Orc' });
        act(() => { probe.rolarAcertoRapido(); });
        expect(nomes()).toEqual(['Orc', 'Orc (2)', 'Orc (3)']);
    });
});
