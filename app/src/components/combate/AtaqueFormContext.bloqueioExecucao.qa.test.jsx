import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed, salvarCamposPersonagem, aplicarDanoDireto } from '../../services/firebase-sync';
import { calcularDano } from '../../core/engine';
import { calcularDisputaPoder, aplicarDisputaAoDano } from '../../core/disputaPoder';

// QA - ligacao no fluxo completo do Dano: bloqueio parcial, execucao, externos dos gatilhos do alvo e poder_do_golpe.
vi.mock('../../stores/useStore');
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularDano: vi.fn() }));
vi.mock('../../core/disputaPoder', async (importOriginal) => {
    const real = await importOriginal();
    return { ...real, calcularDisputaPoder: vi.fn(), aplicarDisputaAoDano: vi.fn() };
});
vi.mock('../../core/danoProporcional', async (importOriginal) => ({ ...(await importOriginal()), escalarDanoPelaVida: vi.fn((d) => d) }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

const real = await vi.importActual('../../core/disputaPoder');
let probe; let state; let minha;
function Harness() { probe = useAtaqueForm(); return null; }
const stat = (atual, base = 1000000) => ({ base, atual, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1 });
const stats = () => Object.fromEntries(['mana', 'aura', 'chakra', 'corpo', 'forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao'].map(k => [k, stat(100000, 100000)]));
const alvoFicha = (extra = {}) => ({ ...stats(), vida: stat(500000), reducoesDano: [], poderes: [], inventario: [], passivas: [], iniciativa: 10, ...extra });
const gat = (evento, acoes, extra = {}) => ({ poderes: [{ id: 'g', nome: 'Guarda', ativa: true, gatilhos: [{ id: 'g1', nome: 'Aparar', evento, acoes, ...extra }] }] });
const acerto = (...alvos) => ({ tipo: 'acerto', nome: 'Heroi', ts: 1, alvosArea: alvos.map(([n, o = {}]) => ({ alvoId: `pj:${n}`, nome: n, acertou: true, ...o })) });
const EXE = (valor = 100) => ({ id: 'x', nome: 'Guilhotina', ativa: true, aoAcertar: [{ tipo: 'executarAlvo', valor }] });

function montar({ feed = [], alvo = null, personagens = {}, poderes = [], cfg } = {}) {
    minha = { ...stats(), poderes, inventario: [], passivas: [], ataquesElementais: [], hierarquia: {}, combate: {}, iniciativa: 10, vida: stat(900000), ...(cfg ? { ataqueConfig: cfg } : {}) };
    state = {
        minhaFicha: minha, meuNome: 'Heroi', personagens, alvoSelecionado: alvo, feedCombate: feed, divisorPoderMesa: 1,
        updateFicha: vi.fn((cb) => cb(minha)), setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque',
        ignorarTravaAcerto: false, setIgnorarTravaAcerto: vi.fn(), cenario: { zonas: [] },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<AtaqueFormProvider><Harness /></AtaqueFormProvider>);
}
const rolar = () => act(() => { probe.rolarDano(); });
const feedDano = () => enviarParaFeed.mock.calls.map(c => c[0]).filter(f => f.tipo === 'dano').at(-1);
const textos = () => ((feedDano() || {}).textoPosGolpe || []).join(' | ');
const vidaGravada = (n) => (aplicarDanoDireto.mock.calls.filter(c => c[0] === n).at(-1) || [])[1];
const perda = (n) => 500000 - vidaGravada(n);
const gravado = (n) => Object.assign({}, ...salvarCamposPersonagem.mock.calls.filter(c => c[0] === n).map(c => c[1]));

beforeEach(() => {
    vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true);
    calcularDano.mockReturnValue({ dano: 100, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '', drenos: [], custosPoder: [] });
    calcularDisputaPoder.mockImplementation(() => ({ ativa: false }));
    aplicarDisputaAoDano.mockImplementation((d) => d);
});
afterEach(() => cleanup());

describe('golpe bloqueado (item do Feed)', () => {
    const cfg = { estadosGolpe: [{ id: 'queimado', stacks: 4 }] };
    const stacks = () => ((gravado('Vilao').condicoes || []).find(c => c.id === 'queimado') || {}).stacks;
    const bater = (item) => { montar({ feed: [acerto(['Vilao', item])], personagens: { Vilao: alvoFicha() }, cfg }); rolar(); };
    it('inteiro x bloqueado: metade do dano e estados pela metade, texto de Bloqueio', () => {
        bater({});
        const cheio = perda('Vilao');
        expect(cheio).toBeGreaterThan(0); expect(stacks()).toBe(4); expect(textos()).not.toContain('Bloqueio:');
        cleanup(); vi.mocked(aplicarDanoDireto).mockClear(); salvarCamposPersonagem.mockClear();
        bater({ bloqueado: 'reduzidos', evasao: 50 });
        expect(perda('Vilao')).toBe(cheio / 2);
        expect(stacks()).toBe(2);
        expect(textos()).toContain('Bloqueio: Vilao segurou 50% do golpe');
        expect(textos()).not.toContain('Evasão');
    });
    it('efeitos nenhum: sem estados', () => {
        bater({ bloqueado: 'nenhum', evasao: 50 });
        expect(stacks()).toBeUndefined();
        expect(perda('Vilao')).toBeGreaterThan(0);
    });
});

describe('executarAlvo', () => {
    const unico = (ficha = alvoFicha(), valor) => { montar({ alvo: 'pj:Vilao', personagens: { Vilao: ficha }, poderes: [EXE(valor)] }); rolar(); };
    const laco = (personagens, valor) => { montar({ feed: [acerto(...Object.keys(personagens).map(n => [n]))], personagens, poderes: [EXE(valor)] }); rolar(); };
    it('alvo unico: Vida 0 e anuncio', () => {
        unico();
        expect(vidaGravada('Vilao')).toBe(0);
        expect(textos()).toContain('Guilhotina executou Vilao');
    });
    it('alvo unico acima do limite: sem execucao', () => {
        unico(alvoFicha(), 1);
        expect(vidaGravada('Vilao')).toBeGreaterThan(0);
        expect(textos()).not.toContain('executou');
    });
    it('laco de alvosArea: cada um a 0, um anuncio por alvo', () => {
        laco({ Vilao: alvoFicha(), Goblin: alvoFicha() });
        expect(vidaGravada('Vilao')).toBe(0); expect(vidaGravada('Goblin')).toBe(0);
        expect(textos().match(/executou Vilao/g)).toHaveLength(1);
        expect(textos().match(/executou Goblin/g)).toHaveLength(1);
    });
    it('laco bloqueado: nao executa', () => {
        montar({ feed: [acerto(['Vilao', { bloqueado: 'inteiros', evasao: 50 }])], personagens: { Vilao: alvoFicha() }, poderes: [EXE()] });
        rolar();
        expect(vidaGravada('Vilao')).toBeGreaterThan(0);
        expect(textos()).not.toContain('executou');
    });
    const salva = () => alvoFicha(gat({ tipo: 'danoQueZeraria' }, [{ tipo: 'anularDano' }, { tipo: 'definirVida', valor: 1 }]));
    it.each([['alvo unico', () => unico(salva())], ['laco', () => laco({ Vilao: salva() })]])('%s: gatilho danoQueZeraria salva, sem anuncio', (_n, rodar) => {
        rodar();
        expect(vidaGravada('Vilao')).toBeGreaterThan(0);
        expect(textos()).not.toContain('executou');
        expect(textos()).toContain('Aparar');
    });
});

describe('gatilho atingido do alvo agindo em mim', () => {
    const ATINGIDO = { tipo: 'atingido', nivel: 'qualquer' };
    const modos = {
        'alvo unico': (f) => montar({ alvo: 'pj:Vilao', personagens: { Vilao: f } }),
        'laco de alvosArea': (f) => montar({ feed: [acerto(['Vilao'])], personagens: { Vilao: f } }),
    };
    describe.each(Object.entries(modos))('%s', (_n, preparar) => {
        it('debuff e estado chegam na minha ficha uma unica vez', () => {
            preparar(alvoFicha(gat(ATINGIDO, [{ tipo: 'debuffNoAtacante', valor: 5 }, { tipo: 'estadoNoAtacante', estado: 'queimado', stacks: 2 }])));
            rolar();
            expect(minha.buffsTemporarios).toHaveLength(1);
            expect(minha.buffsTemporarios[0].efeitos[0].valor).toBe(-5);
            expect(minha.condicoes.filter(c => c.id === 'queimado')).toEqual([expect.objectContaining({ stacks: 2 })]);
            expect(textos().match(/Heroi com -5/g)).toHaveLength(1);
            expect(textos().match(/Heroi ficou com/g)).toHaveLength(1);
        });
        it('danoNoAtacante uma unica vez', () => {
            preparar(alvoFicha(gat(ATINGIDO, [{ tipo: 'danoNoAtacante', modo: 'fixo', valor: 10 }])));
            rolar();
            expect(textos().match(/Heroi sofreu 10 de dano devolvido/g)).toHaveLength(1);
            expect(900000 - minha.vida.atual).toBe(10 * 1000);
        });
    });
});

describe('poder_do_golpe na Disputa', () => {
    it('aumenta o dano no alvo', () => {
        calcularDisputaPoder.mockImplementation(real.calcularDisputaPoder);
        aplicarDisputaAoDano.mockImplementation(real.aplicarDisputaAoDano);
        const bater = (poderes) => {
            vi.mocked(aplicarDanoDireto).mockClear();
            montar({ alvo: 'pj:Vilao', personagens: { Vilao: alvoFicha() }, poderes }); rolar();
            const r = { perda: perda('Vilao'), poder: feedDano().poderAtacante }; cleanup(); return r;
        };
        const sem = bater([]);
        const com = bater([{ id: 'pg', nome: 'Furia', ativa: true, efeitos: [{ atributo: 'poder_do_golpe', propriedade: 'base', valor: 100 }] }]);
        expect(sem.perda).toBeGreaterThan(0);
        expect(com.poder / sem.poder).toBeCloseTo(2);
        expect(com.perda).toBeGreaterThan(sem.perda);
    });
});
