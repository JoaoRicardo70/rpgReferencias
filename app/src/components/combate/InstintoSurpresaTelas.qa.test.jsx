import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AcertoFormProvider, useAcertoForm } from './AcertoFormContext';
import { MapaFormProvider, useMapaForm } from '../mapa/MapaFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';

vi.mock('../../stores/useStore', () => ({ default: vi.fn(), sanitizarNome: (n) => String(n || '') }));
vi.mock('../../services/imagemFicha', () => ({ imagemParaCenario: vi.fn(() => Promise.resolve('x')) }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), uploadImagem: vi.fn(), salvarCenarioCompleto: vi.fn(), zerarIniciativaGlobal: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(), salvarCamposPersonagem: vi.fn(),
}));

const barra = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: b, regeneracao: 0 });
const ficha = (o = {}) => ({
    iniciativa: 10, posicao: { x: 0, y: 0, z: 0, cenaId: 'default' },
    acoes: { padrao: { max: 2, atual: 2 }, bonus: { max: 1, atual: 1 }, reacao: { max: 1, atual: 1 } },
    vida: barra(5000000), mana: barra(1000000), aura: barra(1000000), chakra: barra(1000000), corpo: barra(1000000),
    forca: { base: 1000 }, destreza: { base: 1000 }, inteligencia: { base: 1000 }, sabedoria: { base: 1000 }, energiaEsp: { base: 1000 }, carisma: { base: 1000 }, stamina: { base: 1000 }, constituicao: { base: 1000 },
    divisores: {}, poderes: [], inventario: [], passivas: [], dominios: {}, combate: {}, ...o,
});
const instinto = { passivas: [{ nome: 'DomRaro', efeitos: [{ atributo: 'instinto_superior', propriedade: 'base', valor: 1 }] }] };
let probe;
const HarnessA = () => { probe = useAcertoForm(); return null; };
const HarnessM = () => { probe = useMapaForm(); return null; };

function montar(tela, { area = 0, estadosAlvo = [], estadosMeus = [], extraAlvo = {}, meus = {} } = {}) {
    const minha = ficha({ condicoes: estadosMeus.map(id => ({ id, stacks: 1 })), inventario: [{ id: 'a', tipo: 'arma', equipado: true, alcance: 100, ...(area ? { areaQuad: area } : {}) }], ataquesElementais: [], ...meus });
    const vilao = ficha({ isNPC: true, posicao: { x: 1, y: 0, z: 0, cenaId: 'default' }, condicoes: estadosAlvo.map(id => ({ id, stacks: 1 })), ...extraAlvo });
    const state = {
        minhaFicha: minha, meuNome: 'Heroi', personagens: { Vilao: vilao }, atorCombate: null, isMestre: false, mesaCriador: 'Mestre', alvoSelecionado: 'pj:Vilao', abaAtiva: 'mapa', divisorPoderMesa: 1,
        updateFicha: vi.fn((cb) => cb(minha)), setAbaAtiva: vi.fn(), feedCombate: [],
        cenario: { ativa: 'default', lista: { default: { nome: 'Cena', escala: 1.5 } }, turnoAtualIndex: 0, zonas: [] },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    if (tela === 'acerto') render(<AcertoFormProvider><HarnessA /></AcertoFormProvider>);
    else render(<MapaFormProvider><HarnessM /></MapaFormProvider>);
    act(() => { if (tela === 'acerto') probe.rolarAcerto(); else probe.rolarAcertoRapido(); });
    const entrada = enviarParaFeed.mock.calls.map(c => c[0]).find(f => f.tipo === 'acerto');
    expect(entrada).toBeTruthy();
    return entrada;
}
beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => cleanup());

describe.each(['acerto', 'mapa'])('tela %s com engine real', (tela) => {
    it.each([['atordoado', 1], ['incapacitado', 2], ['imobilizado', 1], ['surpreso', 1]])('alvo %s: +%i uma unica vez', (estado, v) => {
        expect(montar(tela, { estadosAlvo: [estado] }).vantagemLiquida).toBe(v);
    });
    it('atacante invisivel: +1', () => expect(montar(tela, { estadosMeus: ['invisivel'] }).vantagemLiquida).toBe(1));
    it('Instinto do alvo: -1', () => expect(montar(tela, { extraAlvo: instinto }).vantagemLiquida).toBe(-1));
    it('Instinto com o dobro do Poder do atacante: nao age', () => {
        const forte = {};
        for (const k of ['vida', 'mana', 'aura', 'chakra', 'corpo']) forte[k] = barra(900000000);
        for (const k of ['forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao']) forte[k] = { base: 900000 };
        expect(montar(tela, { extraAlvo: instinto, meus: forte }).vantagemLiquida || 0).toBe(0);
    });
    it('golpe em area: nada de estado, surpresa ou Instinto', () => {
        const e = montar(tela, { area: 3, estadosAlvo: ['atordoado', 'surpreso'], estadosMeus: ['invisivel'], extraAlvo: instinto });
        expect(e.vantagemLiquida || 0).toBe(0);
        expect(String(e.profBonusTexto || '')).not.toMatch(/Surpresa|Estado do alvo|impõe/);
    });
    it('Feed nao revela Instinto, forca bruta nem ocultacao', () => {
        montar(tela, { estadosMeus: ['invisivel'], extraAlvo: instinto });
        const tudo = JSON.stringify(enviarParaFeed.mock.calls.map(c => c[0]).filter(f => !f.privado));
        expect(tudo).not.toMatch(/instinto|for[çc]a bruta|invis[ií]vel|escondid|DomRaro/i);
    });
});
