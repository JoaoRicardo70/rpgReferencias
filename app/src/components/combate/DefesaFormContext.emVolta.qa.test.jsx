import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DefesaFormProvider, useDefesaForm } from './DefesaFormContext';
import { DefesaSofrerDanoBox } from './DefesaSubComponents';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { reduzirDanoNoAlvo } from '../../core/alvoCombate';
import { calcularDanoRapido } from '../../core/danoRapido';

// QA - Defesa > Receber Dano com elementos em volta: mesmo resultado dos outros dois caminhos.
vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn() }));
vi.mock('../../services/danoAlvo', async (o) => ({ ...(await o()), gravarVidaDoAlvo: vi.fn(() => ({ textos: [] })) }));
vi.mock('../../core/engine', async (o) => ({ ...(await o()), calcularCA: vi.fn(() => 10) }));
vi.mock('../../core/disputaPoder', async (o) => ({ ...(await o()), getPoderParaDisputa: vi.fn(() => null) }));

const FATOR = 1000; const VIDA = 200000000;
let probe; let state;
function Harness() { probe = useDefesaForm(); return null; }
const pos = { x: 0, y: 0, z: 0, cenaId: 'c1' };
const ficha = (extra = {}) => ({
    vida: { base: VIDA, atual: VIDA, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' },
    mana: { base: 0 }, aura: { base: 0 }, chakra: { base: 0 }, corpo: { base: 0 },
    forca: { base: 0 }, destreza: { base: 0 }, inteligencia: { base: 0 }, sabedoria: { base: 0 },
    energiaEsp: { base: 0 }, carisma: { base: 0 }, stamina: { base: 0 }, constituicao: { base: 0 },
    ascensaoBase: 1, divisores: { vida: 0.0001 }, bio: {}, estetica: {}, labels: {}, statusPool: 0,
    afinidades: {}, inventario: [], poderes: [], combate: {}, posicao: pos, ...extra,
});
const zona = { id: 1, nome: 'Zona de Vilao (fogo)', elemento: 'fogo', x: 0, y: 0, z: 0, raio: 2, cenaId: 'c1' };
const cen = (extra = {}) => ({ ativa: 'c1', lista: { c1: { escala: 1.5 } }, zonas: [zona], ...extra });
const manto = { id: 'p', nome: 'Manto', ativa: true, vertente: 'Elemental', elemento: 'fogo' };
const auraSecreta = { id: 's', nome: 'Brasa Oculta', ativa: true, secreta: true, vertente: 'Elemental', elemento: 'fogo', auraTurno: { raio: 2, efeitos: { dano: { valor: '1' } } } };

function montar({ f = ficha(), elemento = 'agua', cenario = cen(), personagens = {} } = {}) {
    state = { minhaFicha: f, meuNome: 'Heroi', personagens, feedCombate: [{ tipo: 'dano', nome: 'Goblin', ts: 100, dano: 1000, elemento }], divisorPoderMesa: 1, updateFicha: vi.fn((cb) => cb(f)), setAbaAtiva: vi.fn(), cenario };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    const r = render(<DefesaFormProvider><Harness /><DefesaSofrerDanoBox /></DefesaFormProvider>);
    return { f, ...r };
}
function receber() {
    act(() => { probe.setDanoDeDado(false); probe.setDanoRecebidoInc('1000'); });
    act(() => { probe.sofrerDanoBruto(); });
}
const perdeu = (f) => (VIDA - f.vida.atual) / FATOR;
beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });
afterEach(() => cleanup());

describe('Defesa x elementos em volta', () => {
    it.each([
        ['Água em Zona de Fogo', { elemento: 'agua' }, 1250],
        ['Vento em Zona de Fogo', { elemento: 'vento' }, 750],
        ['Fogo em si + Zona: só 50%', { elemento: 'agua', poderes: [manto] }, 1500],
        ['desligado', { elemento: 'agua', cenario: cen({ vantagensElementais: { ligado: false } }) }, 1000],
    ])('%s: igual nos três caminhos', (_, o, esperado) => {
        const f = ficha({ poderes: o.poderes || [] });
        const c = o.cenario || cen();
        montar({ f, elemento: o.elemento, cenario: c });
        const copia = JSON.parse(JSON.stringify(f));
        const a = reduzirDanoNoAlvo({ isPersonagem: true, nome: 'Heroi', ficha: copia }, 1000, o.elemento, { cenario: c }).final;
        const b = calcularDanoRapido({ alvo: { nome: 'Heroi', ficha: copia }, fichaDoAlvo: copia, dano: 1000, elemento: o.elemento, divisorMesa: 1, pontosVida: 0, cenario: c }).valor;
        receber();
        expect([perdeu(f), a, b]).toEqual([esperado, esperado, esperado]);
    });
    it('Dano Verdadeiro ignora', () => {
        const { f } = montar();
        act(() => { probe.setDanoVerdadeiro(true); });
        receber();
        expect(perdeu(f)).toBe(1000);
    });
    it('a nota mostra o que está em volta', () => {
        const { container } = montar();
        expect(container.textContent).toMatch(/à sua volta: Fogo \(em volta, Zona de Vilao \(fogo\)\)/);
    });
    it('aura secreta de outro: aplica, mas não aparece na tela nem no Feed', () => {
        const { f, container } = montar({ cenario: cen({ zonas: [] }), personagens: { Vilao: ficha({ poderes: [auraSecreta] }) } });
        expect(container.textContent).not.toContain('Brasa Oculta');
        receber();
        expect(perdeu(f)).toBe(1250);
        const textos = enviarParaFeed.mock.calls.map(c => JSON.stringify(c[0])).join(' ');
        expect(textos).not.toMatch(/Brasa Oculta|contra Fogo/);
    });
    it('Expansão secreta de outro: o nome dela não aparece na tela', () => {
        const exp = { id: 'e', nome: 'Jardim Escondido', categoria: 'expansao', ativa: true, secreta: true, vertente: 'Elemental', elemento: 'fogo', expansaoAtiva: { x: 0, y: 0, z: 0, raio: 3, cenaId: 'c1', em: 1 } };
        const { container } = montar({ cenario: cen({ zonas: [] }), personagens: { Vilao: ficha({ poderes: [exp] }) } });
        expect(container.textContent).not.toContain('Jardim Escondido');
    });
});
