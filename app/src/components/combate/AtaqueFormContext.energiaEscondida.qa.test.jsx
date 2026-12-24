import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';

// Motor de dano REAL: o que vai no Feed de quem esconde uma energia.
vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(),
}));

let mockState; let probe; let ficha;
function Harness() { probe = useAtaqueForm(); return null; }
const vital = () => ({ base: 100000000, atual: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' });
const acoes = () => ({ padrao: { max: 2, atual: 2, extra: 0 }, bonus: { max: 2, atual: 2, extra: 0 }, reacao: { max: 2, atual: 2, extra: 0 } });
const esconde = (on) => (on ? [{ nome: 'Ocultar', efeitos: [{ atributo: 'esconder_aura', propriedade: 'base', valor: 1 }] }] : []);

function montar({ escondido, poderes = [], tecnicas = [] }) {
    ficha = {
        poderes, inventario: [], passivas: esconde(escondido), hierarquia: {}, combate: {}, ataquesElementais: tecnicas,
        ataqueConfig: {}, acoes: acoes(), vida: vital(), mana: vital(), aura: vital(), chakra: vital(), corpo: vital(), forca: { base: 1000000 },
    };
    mockState = {
        minhaFicha: ficha, meuNome: 'Heroi', personagens: {},
        updateFicha: vi.fn((cb) => cb(ficha)),
        setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque', feedCombate: [], alvoSelecionado: null,
        ignorarTravaAcerto: true, setIgnorarTravaAcerto: vi.fn(), cenario: { zonas: [] }, adicionarAviso: vi.fn(),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(mockState) : mockState));
    useStore.getState = () => mockState;
    render(<AtaqueFormProvider><Harness /></AtaqueFormProvider>);
}
const poder = { id: 'p', nome: 'Golpe Forte', ativa: true, categoria: 'habilidade', energiaCombustao: 'aura', custoPercentual: 10, dadosQtd: 2, dadosFaces: 6, statusUsados: ['forca'], efeitos: [] };
const tecnica = { id: 't', nome: 'Lamina', equipado: true, elemento: 'Neutro', energiaCombustao: 'aura', custoValor: 10, dadosExtraQtd: 2, dadosExtraFaces: 6, statusUsados: ['forca'] };
const feedDano = () => { const f = enviarParaFeed.mock.calls.map(c => c[0]).find(x => x.tipo === "dano"); if (!f) throw new Error("sem dano: " + JSON.stringify([window.alert.mock.calls, mockState.adicionarAviso.mock.calls, enviarParaFeed.mock.calls])); return f; };
// Tudo o que os outros jogadores veem na tela deste Dano.
const publico = (f) => `${f.tipoAtaque} ${JSON.stringify(f.energiasUsadas)} ${f.detalheEnergia} ${f.detalheConta} ${f.narrativa || ''} ${f.narrativaComplemento || ''}`;

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); vi.spyOn(Math, 'random').mockReturnValue(0.5); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe.each([['Poder', { poderes: [poder] }], ['Tecnica', { tecnicas: [tecnica] }]])('rolarDano com custo de Aura (%s)', (_n, cfg) => {
    it('sem o efeito: a Aura sai como antes', () => {
        montar({ escondido: false, ...cfg });
        act(() => { probe.rolarDano(); });
        const f = feedDano();
        expect(f.energiasUsadas).toEqual(['aura']);
        expect(f.tipoAtaque).toBe('Energético');
        expect(f.detalheEnergia).toMatch(/AURA/);
        expect('detalheEnergiaOculta' in f).toBe(false);
        expect('energiasEscondidas' in f).toBe(false);
    });
    it('com esconder_aura: nada publico revela a Aura; o custo vai no campo oculto', () => {
        montar({ escondido: true, ...cfg });
        act(() => { probe.rolarDano(); });
        const f = feedDano();
        expect(f.energiasUsadas).toEqual([]);
        expect(f.energiasEscondidas).toEqual(['aura']);
        expect(f.tipoAtaque).toBe('Físico');
        expect(f.detalheEnergia).toBe('');
        expect(f.detalheEnergiaOculta).toMatch(/AURA/);
        expect(publico(f)).not.toMatch(/aura/i);
        expect(ficha.aura.atual).toBeLessThan(100000000); // o custo continua sendo pago
    });
});

describe('rolarDanoCustomizado (Ataque livre)', () => {
    it('sem o efeito: igual a antes', () => {
        montar({ escondido: false });
        act(() => { probe.rolarDanoCustomizado('100', 0, 'aura', 10); });
        const f = feedDano();
        expect(f.energiasUsadas).toEqual(['aura']);
        expect(f.tipoAtaque).toBe('Energético');
        expect(f.detalheEnergia).toMatch(/AURA/);
        expect(f.detalheConta).toMatch(/AURA/);
        expect('detalheEnergiaOculta' in f).toBe(false);
    });
    it('com esconder_aura: nada publico revela a Aura', () => {
        montar({ escondido: true });
        act(() => { probe.rolarDanoCustomizado('100', 0, 'aura', 10); });
        const f = feedDano();
        expect(f.energiasUsadas).toEqual([]);
        expect(f.energiasEscondidas).toEqual(['aura']);
        expect(f.tipoAtaque).toBe('Físico');
        expect(f.detalheEnergia).toBe('');
        expect(f.detalheEnergiaOculta).toMatch(/AURA/);
        expect(publico(f)).not.toMatch(/aura/i);
    });
    it('esconder outra energia nao mexe na que foi gasta', () => {
        montar({ escondido: true });
        act(() => { probe.rolarDanoCustomizado('100', 0, 'mana', 10); });
        const f = feedDano();
        expect(f.energiasUsadas).toEqual(['mana']);
        expect(f.detalheEnergia).toMatch(/MANA/);
        expect('energiasEscondidas' in f).toBe(false);
    });
});
