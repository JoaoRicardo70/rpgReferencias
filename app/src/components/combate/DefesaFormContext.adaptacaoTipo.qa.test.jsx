import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DefesaFormProvider, useDefesaForm } from './DefesaFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';

// QA - Adaptacao por tipo na aba Defesa: o golpe que esta sendo recebido nao reduz a si mesmo; o seguinte sim.

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn() }));
vi.mock('../../services/danoAlvo', async (importOriginal) => ({ ...(await importOriginal()), gravarVidaDoAlvo: vi.fn(() => ({ textos: [] })) }));
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularCA: vi.fn(() => 10) }));
vi.mock('../../core/disputaPoder', async (importOriginal) => ({ ...(await importOriginal()), getPoderParaDisputa: vi.fn(() => null) }));

const FATOR = 1000; const VIDA = 200000000;
let probe; let state;
function Harness() { probe = useDefesaForm(); return null; }
const EFEITO = { atributo: 'adaptacao_tipo', propriedade: 'base', valor: 10, nome: 'Conversao' };
const ficha = (adaptacao, extra = {}) => ({
    vida: { base: VIDA, atual: VIDA, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' },
    mana: { base: 0 }, aura: { base: 0 }, chakra: { base: 0 }, corpo: { base: 0 },
    forca: { base: 0 }, destreza: { base: 0 }, inteligencia: { base: 0 }, sabedoria: { base: 0 },
    energiaEsp: { base: 0 }, carisma: { base: 0 }, stamina: { base: 0 }, constituicao: { base: 0 },
    ascensaoBase: 1, divisores: { vida: 0.0001 }, bio: {}, estetica: {}, labels: {}, statusPool: 0,
    afinidades: {}, inventario: [], reducoesDano: [],
    poderes: [{ id: 1, nome: 'Adapt', ativa: true, efeitos: [EFEITO] }],
    combate: adaptacao ? { adaptacaoTipos: adaptacao } : {},
    ...extra,
});
const golpe = (extra = {}) => ({ tipo: 'dano', nome: 'Boss', ts: 100, dano: 1000, ...extra });

function montar({ f, feed = [golpe()], elemento = 'raio' }) {
    state = { minhaFicha: f, meuNome: 'Ana', personagens: {}, feedCombate: feed, divisorPoderMesa: 1, updateFicha: vi.fn((cb) => cb(f)), setAbaAtiva: vi.fn(), cenario: { zonas: [] } };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<DefesaFormProvider><Harness /></DefesaFormProvider>);
    act(() => { probe.setElementoInc(elemento); });
    return f;
}
function receber(dano = 1000) {
    act(() => { probe.setDanoDeDado(false); probe.setDanoRecebidoInc(String(dano)); });
    act(() => { probe.sofrerDanoBruto(); });
}
const perdeu = (f) => (VIDA - f.vida.atual) / FATOR;
const ultimo = () => enviarParaFeed.mock.calls.at(-1)[0];

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });
afterEach(() => cleanup());

describe('Defesa - Adaptacao por tipo', () => {
    it('sem nada acumulado: dano cheio', () => {
        const f = montar({ f: ficha(null) });
        receber();
        expect(perdeu(f)).toBe(1000);
    });

    it('golpe que ainda nao foi contado (outro ts): usa o acumulado inteiro (3 golpes = 30%)', () => {
        const f = montar({ f: ficha({ marco: 'k1', golpes: { raio: 3 }, ultimo: { ts: 50, tipos: ['raio'] } }) });
        receber();
        expect(perdeu(f)).toBe(700);
        expect(ultimo().texto).toContain('Conversao (Raio)');
    });

    it('o golpe sendo recebido (ja contado, mesmo ts) NAO reduz a si mesmo: 3 contados, vale 2 = 20%', () => {
        const f = montar({ f: ficha({ marco: 'k1', golpes: { raio: 3 }, ultimo: { ts: 100, tipos: ['raio'] } }) });
        receber();
        expect(perdeu(f)).toBe(800);
    });

    it('o primeiro golpe da luta, ja contado, nao tem reducao nenhuma', () => {
        const f = montar({ f: ficha({ marco: 'k1', golpes: { raio: 1 }, ultimo: { ts: 100, tipos: ['raio'] } }) });
        receber();
        expect(perdeu(f)).toBe(1000);
        expect(ultimo().texto).not.toContain('Conversao');
    });

    it('o golpe SEGUINTE (outro ts) ja e reduzido pelo anterior', () => {
        const dados = { marco: 'k2', golpes: { raio: 1 }, ultimo: { ts: 100, tipos: ['raio'] } };
        const f1 = montar({ f: ficha(dados) });
        receber();
        expect(perdeu(f1)).toBe(1000);
        cleanup();
        // o seguinte (ts 200): o anterior (ts 100) ja foi contado, mais ele proprio contado (2 golpes; ultimo.ts = 200)
        const f2 = montar({ f: ficha({ marco: 'k3', golpes: { raio: 2 }, ultimo: { ts: 200, tipos: ['raio'] } }), feed: [golpe({ ts: 100 }), golpe({ ts: 200 })] });
        receber();
        expect(perdeu(f2)).toBe(900);
    });

    it('golpe de OUTRO tipo (fogo) nao e reduzido pelo acumulado de raio', () => {
        const f = montar({ f: ficha({ marco: 'k1', golpes: { raio: 5 }, ultimo: { ts: 50, tipos: ['raio'] } }), elemento: 'fogo' });
        receber();
        expect(perdeu(f)).toBe(1000);
    });

    it('teto de 50% vale na Defesa', () => {
        const f = montar({ f: ficha({ marco: 'k1', golpes: { raio: 30 }, ultimo: { ts: 50, tipos: ['raio'] } }) });
        receber();
        expect(perdeu(f)).toBe(500);
    });

    it('nao muta a ficha de adaptacao ao receber (o acumulado fica como estava)', () => {
        const dados = { marco: 'k1', golpes: { raio: 3 }, ultimo: { ts: 100, tipos: ['raio'] } };
        const f = montar({ f: ficha(dados) });
        receber();
        expect(f.combate.adaptacaoTipos.golpes).toEqual({ raio: 3 });
    });

    it('efeito desligado (Poder desligado): sem reducao mesmo com acumulado', () => {
        const f = montar({ f: ficha({ marco: 'k1', golpes: { raio: 3 }, ultimo: { ts: 50, tipos: ['raio'] } }, { poderes: [{ id: 1, nome: 'Adapt', ativa: false, efeitos: [EFEITO] }] }) });
        receber();
        expect(perdeu(f)).toBe(1000);
    });

    it('Dano Verdadeiro ignora a adaptacao', () => {
        const f = montar({ f: ficha({ marco: 'k1', golpes: { raio: 3 }, ultimo: { ts: 50, tipos: ['raio'] } }) });
        act(() => { probe.setDanoVerdadeiro(true); });
        receber();
        expect(perdeu(f)).toBe(1000);
    });
});
