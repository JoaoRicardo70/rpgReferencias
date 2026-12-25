import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PoderesFormProvider, usePoderesForm } from './PoderesFormContext';
import useStore from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';

vi.mock('../../stores/useStore');
vi.mock('../../core/engine', () => ({ calcularDano: vi.fn(() => ({ dano: 10 })) }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()), uploadImagem: vi.fn(),
    enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(),
}));

const F = 1000;
const vital = (atual) => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual });
let state; let probe;
function Harness() { probe = usePoderesForm(); return null; }
const P = (id, extra = {}) => ({ id, nome: `Poder ${id}`, categoria: 'habilidade', ativa: false, grupoExclusivo: 'Posturas', efeitos: [], efeitosPassivos: [], ...extra });
function montar(poderes, extra = {}) {
    state = {
        minhaFicha: { poderes, vida: vital(100 * F), mana: vital(100 * F), aura: vital(100 * F), chakra: vital(100 * F), corpo: vital(100 * F), combate: {}, inventario: [], ...extra },
        meuNome: 'Heroi', isMestre: false,
        updateFicha: vi.fn((cb) => cb(state.minhaFicha)),
        efeitosTemp: [], setEfeitosTemp: vi.fn(), efeitosTempPassivos: [], setEfeitosTempPassivos: vi.fn(),
        poderEditandoId: null, setPoderEditandoId: vi.fn(), personagens: {}, feedCombate: [], alvoSelecionado: null,
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    return render(<PoderesFormProvider><Harness /></PoderesFormProvider>);
}
const ativos = () => state.minhaFicha.poderes.filter(p => p.ativa).map(p => p.id);
const feed = () => sync.enviarParaFeed.mock.calls.map(c => c[0].texto || '').join(' | ');
const ligar = (id) => act(() => { probe.togglePoder(id); });

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('togglePoder: só um por vez', () => {
    it('troca, avisa no Feed e salva', () => {
        montar([P(1), P(2, { ativa: true })]);
        ligar(1);
        expect(ativos()).toEqual([1]);
        expect(feed()).toContain('Heroi trocou: desligou Poder 2');
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
    });
    it('quem sai sofre o dano ao desligar e inicia o bloqueio pós-uso', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0);
        montar([P(1), P(2, { ativa: true, aoDesligar: { dadosQtd: 3, dadosFaces: 6 }, bloqueioDepois: { turnos: 2, energias: ['mana'] } })]);
        const vida = state.minhaFicha.vida.atual;
        ligar(1);
        expect(state.minhaFicha.vida.atual).toBeLessThan(vida);
        expect(feed()).toContain('Poder 2 ao desligar causou');
        expect(state.minhaFicha.combate.bloqueios.map(b => b.poderId)).toEqual(['2']);
    });
    it('o Feed não cita o nome secreto nem no dano', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0);
        montar([P(1), P(2, { ativa: true, secreta: true, nome: 'Segredo', aoDesligar: { dadosQtd: 3, dadosFaces: 6 }, bloqueioDepois: { turnos: 1, energias: ['mana'] } })]);
        ligar(1);
        expect(ativos()).toEqual([1]);
        expect(feed()).not.toContain('Segredo');
        expect(feed()).not.toContain('trocou');
        expect(feed()).toContain('Uma Habilidade ao desligar causou');
    });
    it('sem energia para ativar: não desliga o outro nem rola dano', () => {
        montar([P(1, { cobrarAoAtivar: true, custoPorTurno: { modo: 'fixo', valor: 999999, energia: 'mana' } }), P(2, { ativa: true })]);
        ligar(1);
        expect(ativos()).toEqual([2]);
        expect(window.alert).toHaveBeenCalled();
    });
    it('escudo: a vaga aberta pela troca é usada, sem aviso de falta de espaço', () => {
        const cheios = Array.from({ length: 11 }, (_, i) => ({ id: `m${i}`, nome: `E${i}`, valor: 1, tipo: 'escudo' }));
        montar([P(1, { escudoAoLigar: { nome: 'Novo', valor: 50 } }), P(2, { ativa: true })], { escudos: [...cheios, { id: 'v', nome: 'Velho', valor: 5, tipo: 'escudo', poderId: 2 }] });
        ligar(1);
        expect(state.minhaFicha.escudos.map(e => e.nome)).toContain('Novo');
        expect(feed()).not.toContain('Sem espaço');
    });
    it('contrato: desligar o que o suspendia guarda a arma e avisa', () => {
        montar([P(1, { ativa: true, grupoExclusivo: '', efeitos: [{ atributo: 'ignora_contrato', propriedade: 'base', valor: 1 }] })], {
            armaEspiritual: { nome: 'Lamina', contrato: true, acessoArma: true, equipada: true },
            inventario: [{ id: 9, tipo: 'arma', nome: 'Espada', equipado: true }],
        });
        ligar(1);
        expect(state.minhaFicha.inventario[0].equipado).toBe(false);
        expect(feed()).toContain('guardou Espada');
    });
    it('contrato: trocar de Poder no grupo também avisa que a arma foi guardada', () => {
        montar([P(1), P(2, { ativa: true, efeitos: [{ atributo: 'ignora_contrato', propriedade: 'base', valor: 1 }] })], {
            armaEspiritual: { nome: 'Lamina', contrato: true, acessoArma: true, equipada: true },
            inventario: [{ id: 9, tipo: 'arma', nome: 'Espada', equipado: true }],
        });
        ligar(1);
        expect(state.minhaFicha.inventario[0].equipado).toBe(false);
        expect(feed()).toContain('guardou Espada');
    });
});
