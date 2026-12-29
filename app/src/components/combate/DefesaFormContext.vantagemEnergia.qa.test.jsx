import React from 'react';
import { render, screen, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DefesaFormProvider, useDefesaForm } from './DefesaFormContext';
import { DefesaSofrerDanoBox } from './DefesaSubComponents';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';

// QA - Vantagens entre energias na aba Defesa.
vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn() }));
vi.mock('../../services/danoAlvo', async (o) => ({ ...(await o()), gravarVidaDoAlvo: vi.fn(() => ({ textos: [] })) }));
vi.mock('../../core/engine', async (o) => ({ ...(await o()), calcularCA: vi.fn(() => 10) }));
vi.mock('../../core/disputaPoder', async (o) => ({ ...(await o()), getPoderParaDisputa: vi.fn(() => null) }));

const FATOR = 1000; const VIDA = 200000000;
let probe; let state;
function Harness() { probe = useDefesaForm(); return null; }
const energia = (atual = 1e12) => ({ base: 100000000, atual, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' });
const forma = (e, extra = {}) => ({ id: e, nome: 'Manto', ativa: true, custoPorTurno: { energia: e, valor: 5, modo: 'fixo' }, ...extra });
const ficha = (extra = {}) => ({
    vida: { base: VIDA, atual: VIDA, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' },
    mana: energia(), aura: energia(), chakra: energia(), corpo: energia(),
    forca: { base: 0 }, destreza: { base: 0 }, inteligencia: { base: 0 }, sabedoria: { base: 0 },
    energiaEsp: { base: 0 }, carisma: { base: 0 }, stamina: { base: 0 }, constituicao: { base: 0 },
    ascensaoBase: 1, divisores: { vida: 0.0001 }, bio: {}, estetica: {}, labels: {}, statusPool: 0,
    afinidades: {}, inventario: [], passivas: [], poderes: [forma('mana')], combate: {}, ...extra,
});
const golpe = (extra = {}) => ({ tipo: 'dano', nome: 'Vilao', ts: 100, dano: 1000, elemento: 'fisico', tipoAtaque: 'Energético', energiasUsadas: ['aura'], ...extra });

function montar({ f = ficha(), feed = [golpe()], cenario = {} } = {}) {
    state = { minhaFicha: f, meuNome: 'Heroi', personagens: {}, feedCombate: feed, divisorPoderMesa: 1, updateFicha: vi.fn((cb) => cb(f)), setAbaAtiva: vi.fn(), cenario: { zonas: [], ...cenario } };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<DefesaFormProvider><Harness /><DefesaSofrerDanoBox /></DefesaFormProvider>);
    return f;
}
function receber(antes) {
    act(() => { probe.setDanoDeDado(false); probe.setDanoRecebidoInc('1000'); });
    if (antes) act(() => { antes(); });
    const v = state.minhaFicha.vida.atual;
    act(() => { probe.sofrerDanoBruto(); });
    return (v - state.minhaFicha.vida.atual) / FATOR;
}
const caso = (opts, antes) => { cleanup(); montar(opts); return receber(antes); };
const textoFeed = () => enviarParaFeed.mock.calls.map(c => c[0]).filter(f => f.tipo === 'sistema').map(f => f.texto).join(' | ');
const avisos = () => enviarParaFeed.mock.calls.flatMap(c => c[0].avisosEnergia || []);
const doMestre = () => enviarParaFeed.mock.calls.map(c => c[0].textoMestre || '').join(' | ');
function declarar(e, perc = 1) {
    act(() => { probe.setRedEnergia(e); probe.setRedPerc(perc); probe.setRedMult(1); });
    act(() => { probe.declararReducao(); });
}

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });
afterEach(() => cleanup());

describe('Declarar Escudo grava a energia', () => {
    it.each(['mana', 'aura', 'chakra', 'poder'])('%s', (e) => {
        const f = montar();
        const antes = Date.now();
        declarar(e);
        expect(window.alert).not.toHaveBeenCalled();
        expect(f.combate.escudoEnergia.energia).toBe(e);
        expect(f.combate.escudoEnergia.ts).toBeGreaterThanOrEqual(antes);
    });
    it('com erro (sem energia) não grava nem sobrescreve o anterior', () => {
        const f = montar({ f: ficha({ aura: energia(0), combate: {} }) });
        declarar('aura', 50);
        expect(window.alert).toHaveBeenCalled();
        expect(f.combate.escudoEnergia).toBeUndefined();
    });
    it('o Escudo de Chakra declarado vale no golpe recebido (Chakra vence Aura: -25%), no lugar da Forma', () => {
        montar();
        declarar('chakra');
        expect(receber()).toBe(750);
    });
    it('Escudo de 0% não gasta nada e não conta', () => {
        const f = montar();
        declarar('chakra', 0);
        expect(f.combate.escudoEnergia).toBeUndefined();
        expect(receber()).toBe(1250);
    });
    it('Escudo com as três energias é neutro', () => {
        montar();
        declarar('poder');
        expect(receber()).toBe(1000);
    });
});

describe('Receber golpe do Feed', () => {
    it('Aura contra Mana +25%, Chakra contra Mana -25%, Mana contra Mana neutro', () => {
        expect(caso()).toBe(1250);
        expect(textoFeed()).not.toMatch(/energia|aura|\+25%/i);
        expect(avisos()).toEqual([{ texto: 'Vantagem de energia: Aura contra Mana (+25%)' }]);
        expect(doMestre()).toContain('+25% Vantagem de energia: Aura contra Mana');
        expect(caso({ feed: [golpe({ energiasUsadas: ['chakra'] })] })).toBe(750);
        expect(caso({ feed: [golpe({ energiasUsadas: ['mana'] })] })).toBe(1000);
    });
    it('energiasEscondidas contam e o texto não cita o nome', () => {
        expect(caso({ feed: [golpe({ energiasUsadas: [], energiasEscondidas: ['aura'] })] })).toBe(1250);
        expect(textoFeed()).not.toMatch(/aura|energia/i);
        expect(avisos()[0].oculta).toBe(true);
    });
    it('energia de Habilidade secreta do atacante marca o aviso', () => {
        expect(caso({ feed: [golpe({ energiaSecreta: true })] })).toBe(1250);
        expect(avisos()[0].oculta).toBe(true);
    });
    it('energiasEscondidas como objeto do Firebase', () => {
        expect(caso({ feed: [golpe({ energiasUsadas: undefined, energiasEscondidas: { 0: 'chakra' } })] })).toBe(750);
        expect(textoFeed()).not.toMatch(/chakra/i);
    });
    it('dano digitado depois do golpe já recebido não usa mais', () => {
        montar();
        expect(receber()).toBe(1250);
        expect(receber()).toBe(1000);
    });
    it('Dano Verdadeiro ignora', () => {
        expect(caso({}, () => probe.setDanoVerdadeiro(true))).toBe(1000);
    });
    it('golpe sem energia, sem golpe, golpe antigo, vantagens desligadas ou 0%: neutro; percentual do Mestre vale', () => {
        expect(caso({ feed: [golpe({ energiasUsadas: undefined })] })).toBe(1000);
        expect(caso({ feed: [] })).toBe(1000);
        expect(caso({ feed: [golpe({ tipoAtaque: undefined })] })).toBe(1000);
        expect(caso({ cenario: { vantagensElementais: { ligado: false } } })).toBe(1000);
        expect(caso({ cenario: { vantagensElementais: { energia: 0 } } })).toBe(1000);
        expect(caso({ cenario: { vantagensElementais: { energia: 40 } } })).toBe(1400);
    });
    it('vale junto com a vantagem elemental (dois passos)', () => {
        const emAgua = { vantagensElementais: { marcas: [{ id: 'm', nome: 'Heroi', elemento: 'agua', onde: 'si' }] } };
        const soElemento = caso({ cenario: emAgua, feed: [golpe({ energiasUsadas: [], elemento: 'raio' })] }, () => probe.setElementoInc('raio'));
        expect(soElemento).not.toBe(1000);
        const juntos = caso({ cenario: emAgua, feed: [golpe({ elemento: 'raio' })] }, () => probe.setElementoInc('raio'));
        expect(juntos).toBeCloseTo(soElemento * 1.25, 0);
    });
});

describe('Aviso "Energia em uso" na caixa de Receber Dano', () => {
    const aviso = () => screen.queryByText(/Energia em uso:/);
    it('mostra Mana com a Forma de Mana ligada', () => {
        montar();
        expect(aviso().textContent).toContain('Energia em uso: Mana');
    });
    it('não mostra sem energia, com vantagens desligadas ou em 0%', () => {
        montar({ f: ficha({ poderes: [] }) });
        expect(aviso()).toBeNull();
        cleanup(); montar({ cenario: { vantagensElementais: { ligado: false } } });
        expect(aviso()).toBeNull();
        cleanup(); montar({ cenario: { vantagensElementais: { energia: 0 } } });
        expect(aviso()).toBeNull();
    });
});
