import React from 'react';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import { AtaqueElementoSelector } from './AtaqueSubComponents';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { calcularDano } from '../../core/engine';

// QA - Tipos de Dano no Ataque: tipos das fontes + marcas manuais, ajuste (so Mestre), Cena, Reflexo, reset e feed.

vi.mock('../../stores/useStore');
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularDano: vi.fn() }));
vi.mock('../../core/disputaPoder', async (importOriginal) => ({
    ...(await importOriginal()),
    calcularDisputaPoder: vi.fn(() => ({ ativa: false })),
    aplicarDisputaAoDano: vi.fn((dano) => dano),
}));
vi.mock('../../core/danoProporcional', async (importOriginal) => ({
    ...(await importOriginal()),
    escalarDanoPelaVida: vi.fn((dano) => dano),
}));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

let probe; let state;
function Harness() { probe = useAtaqueForm(); return null; }
const FATOR = 1000;
const VIDA = 100000000;
const stat = (atual, base = VIDA) => ({ base, atual, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1 });
const red = (nome, percentual, elementos, extra = {}) => ({ id: nome, nome, percentual, elementos, tipo: 'passiva', ...extra });
const tanque = (extra = {}) => ({
    vida: stat(VIDA), mana: stat(100000), iniciativa: 10, destreza: { base: 50 }, poderes: [],
    reducoesDano: [red('Placas', 40, ['dano:cortante']), red('Couro', 20, ['dano:perfurante']), red('Rigidez', -30, ['dano:contundente'])], ...extra,
});
const cenarioCom = (mods) => ({ zonas: [], ativa: 'c1', lista: { c1: { nome: 'Chuva', modificadoresDano: mods } } });
const mod = (alvo, bonus, extra = {}) => ({ id: alvo + bonus, nome: 'Clima', alvo, bonus, ligado: true, ...extra });

function montar({ ficha = {}, personagens = { Ana: tanque() }, alvo = 'pj:Ana', cenario = { zonas: [] }, isMestre = false, feed = [], filho = null } = {}) {
    const minhaFicha = { poderes: [], inventario: [], passivas: [], ataquesElementais: [], hierarquia: {}, combate: {}, iniciativa: 10, vida: stat(VIDA), ...ficha };
    state = {
        minhaFicha, meuNome: 'Boss', personagens, alvoSelecionado: alvo, isMestre,
        updateFicha: vi.fn((cb) => cb(minhaFicha)), setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque', feedCombate: feed,
        ignorarTravaAcerto: false, setIgnorarTravaAcerto: vi.fn(), cenario, adicionarAviso: vi.fn(),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<AtaqueFormProvider><Harness />{filho}</AtaqueFormProvider>);
}
const feeds = () => enviarParaFeed.mock.calls.map(c => c[0]).filter(f => f.tipo === 'dano');
const ultimo = () => feeds().at(-1);
const rolar = () => act(() => { probe.rolarDano(); });
const livre = (formula = '1000') => { act(() => { probe.setCustomFormula(formula); }); act(() => { probe.rolarDanoCustomizado(); }); };

const poderCorte = { id: 'p1', nome: 'Lamina', ativa: true, tiposDano: ['cortante'] };
const armaPerf = { id: 'a1', nome: 'Lanca', tipo: 'arma', equipado: true, tiposDano: ['perfurante'] };
const tecMagica = { id: 'm1', nome: 'Runa', equipado: true, tipoMecanica: 'ataque', tiposDano: ['magico'] };

beforeEach(() => {
    vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true);
    calcularDano.mockReturnValue({ dano: 1000, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' });
});
afterEach(() => cleanup());

describe('Ataque - golpe unico com Tipos de Dano', () => {
    it('sem Tipos nem Cena: dano igual ao de antes e feed sem tiposDano/ajusteGolpe', () => {
        montar(); rolar();
        expect(ultimo().danoAplicado).toBe(1000);
        expect('tiposDano' in ultimo()).toBe(false);
        expect('ajusteGolpe' in ultimo()).toBe(false);
    });
    it('Poder + Tecnica + arma somam os Tipos (ordem oficial) e valem todas as Reducoes que combinam', () => {
        montar({ ficha: { poderes: [poderCorte], inventario: [armaPerf], ataquesElementais: [tecMagica] } }); rolar();
        expect(ultimo().tiposDano).toEqual(['perfurante', 'cortante', 'magico']);
        expect(ultimo().danoAplicado).toBe(480);
    });
    it('arma NAO equipada e Poder desligado nao contribuem', () => {
        montar({ ficha: { poderes: [{ ...poderCorte, ativa: false }], inventario: [{ ...armaPerf, equipado: false }] } }); rolar();
        expect(ultimo().danoAplicado).toBe(1000);
        expect(ultimo().tiposDano).toBeUndefined();
    });
    it('marca manual aplica fraqueza e e zerada depois do golpe', () => {
        montar();
        act(() => { probe.setTiposDanoGolpe(['contundente']); }); rolar();
        expect(ultimo().danoAplicado).toBe(1300);
        expect(ultimo().tiposDano).toEqual(['contundente']);
        expect(probe.tiposDanoGolpe).toEqual([]);
        rolar();
        expect(ultimo().danoAplicado).toBe(1000);
        expect(ultimo().tiposDano).toBeUndefined();
    });
    it('erro de calculo nao consome as marcas', () => {
        calcularDano.mockReturnValueOnce({ erro: 'sem energia' });
        montar({ isMestre: true });
        act(() => { probe.setTiposDanoGolpe(['cortante']); probe.setAjusteGolpe('10'); }); rolar();
        expect(probe.tiposDanoGolpe).toEqual(['cortante']);
        expect(probe.ajusteGolpe).toBe('10');
    });
    it('Mestre: ajuste +50 soma ao golpe, vai ao feed e zera', () => {
        montar({ isMestre: true });
        act(() => { probe.setAjusteGolpe('50'); }); rolar();
        expect(ultimo().danoAplicado).toBe(1500);
        expect(ultimo().ajusteGolpe).toBe(50);
        expect(ultimo().textoReducao).toContain('Circunstância');
        expect(probe.ajusteGolpe).toBe('');
        rolar();
        expect(ultimo().danoAplicado).toBe(1000);
    });
    it('jogador: ajuste e ignorado mesmo que o estado seja preenchido', () => {
        montar({ isMestre: false });
        act(() => { probe.setAjusteGolpe('50'); }); rolar();
        expect(ultimo().danoAplicado).toBe(1000);
        expect(ultimo().ajusteGolpe).toBeUndefined();
    });
    it('Cena ativa: alvo por tipo e por elemento somam em sequencia; desligado nao vale', () => {
        montar({ cenario: cenarioCom([mod('dano:magico', 100), mod('Raio', 25), mod('todos', 500, { ligado: false })]) });
        act(() => { probe.setTiposDanoGolpe(['magico']); probe.setElementoAtivo('raio'); }); rolar();
        expect(ultimo().danoAplicado).toBe(2500);
    });
    it('Dano Verdadeiro ignora Reducoes, Cena e ajuste', () => {
        montar({ isMestre: true, cenario: cenarioCom([mod('todos', 100)]) });
        act(() => { probe.setDanoVerdadeiro(true); probe.setAjusteGolpe('-90'); probe.setTiposDanoGolpe(['cortante']); }); rolar();
        expect(ultimo().danoAplicado).toBe(1000);
    });
    it('Lacerante atravessa a defesa fisica e o texto avisa', () => {
        montar();
        act(() => { probe.setTiposDanoGolpe(['cortante', 'lacerante']); }); rolar();
        expect(ultimo().danoAplicado).toBe(1000);
        expect(ultimo().textoReducao).toMatch(/Lacerante atravessou: Placas/);
    });
});

describe('Ataque - formula livre', () => {
    it('aplica marcas, ajuste e Cena; feed carrega os campos e tudo zera', () => {
        montar({ isMestre: true, cenario: cenarioCom([mod('todos', 100)]) });
        act(() => { probe.setTiposDanoGolpe(['cortante']); probe.setAjusteGolpe('-50'); });
        livre();
        expect(ultimo().danoAplicado).toBe(600);
        expect(ultimo().tiposDano).toEqual(['cortante']);
        expect(ultimo().ajusteGolpe).toBe(-50);
        expect(probe.tiposDanoGolpe).toEqual([]);
        expect(probe.ajusteGolpe).toBe('');
    });
    it('sem alvo: o dano do feed e o rolado (a Defesa aplica), com tiposDano e ajusteGolpe', () => {
        montar({ isMestre: true, alvo: null });
        act(() => { probe.setTiposDanoGolpe(['magico']); probe.setAjusteGolpe('30'); });
        livre();
        expect(ultimo().dano).toBe(1000);
        expect(ultimo().tiposDano).toEqual(['magico']);
        expect(ultimo().ajusteGolpe).toBe(30);
    });
});

describe('Ataque - dano em area e reusos', () => {
    const acerto = { tipo: 'acerto', nome: 'Boss', ts: 5, alvosArea: [{ alvoId: 'pj:Ana', nome: 'Ana', acertou: true }, { alvoId: 'pj:Bia', nome: 'Bia', acertou: true }] };
    it('area: Tipos, ajuste e Cena valem uma vez em cada alvo', () => {
        montar({ isMestre: true, alvo: null, feed: [acerto], personagens: { Ana: tanque(), Bia: tanque({ reducoesDano: [] }) }, cenario: cenarioCom([mod('todos', 100)]) });
        act(() => { probe.setTiposDanoGolpe(['cortante']); probe.setAjusteGolpe('50'); }); rolar();
        const f = ultimo();
        expect(f.alvosAplicados).toEqual(['Ana', 'Bia']);
        expect(f.detalheDisputa).toContain('Ana: 1.800');
        expect(f.detalheDisputa).toContain('Bia: 3.000');
        expect(f.tiposDano).toEqual(['cortante']);
        expect(f.ajusteGolpe).toBe(50);
    });
    it('reusos repetem as marcas do 1o golpe (cada entrada do feed com tiposDano/ajusteGolpe) e depois zeram', () => {
        montar({ isMestre: true, ficha: { poderes: [{ id: 'p', nome: 'Rajada', ativa: true, reutilizacao: { porAlvos: { 1: 2 } } }] } });
        act(() => { probe.setTiposDanoGolpe(['contundente']); probe.setAjusteGolpe('100'); }); rolar();
        expect(feeds()).toHaveLength(3);
        feeds().forEach(f => { expect(f.tiposDano).toEqual(['contundente']); expect(f.ajusteGolpe).toBe(100); expect(f.danoAplicado).toBe(2600); });
        expect(probe.tiposDanoGolpe).toEqual([]);
        expect(probe.ajusteGolpe).toBe('');
    });
});

describe('Ataque - Reflexo devolvido e Cena (uma vez so)', () => {
    const espelho = (modo) => tanque({ reducoesDano: [], poderes: [{ id: 'r', nome: 'Espelho', ativa: true, reflexo: { modo, mult: 100, automatico: true } }] });
    const perdeu = () => (VIDA - state.minhaFicha.vida.atual) / FATOR;
    const cena = cenarioCom([mod('todos', 50)]);
    it.each(['devolver', 'compartilhar', 'contra'])('modo %s: o atacante recebe 1500 (Cena uma unica vez)', (modo) => {
        montar({ personagens: { Ana: espelho(modo) }, cenario: cena }); rolar();
        expect(perdeu()).toBe(1500);
    });
    it('formula livre + contra: Cena uma unica vez no devolvido', () => {
        montar({ personagens: { Ana: espelho('contra') }, cenario: cena }); livre();
        expect(perdeu()).toBe(1500);
    });
    it('area com um alvo devolvendo e outro em contra-golpe: 1500 + 1500', () => {
        const acerto = { tipo: 'acerto', nome: 'Boss', ts: 5, alvosArea: [{ alvoId: 'pj:Ana', nome: 'Ana', acertou: true }, { alvoId: 'pj:Bia', nome: 'Bia', acertou: true }] };
        montar({ alvo: null, feed: [acerto], cenario: cena, personagens: { Ana: espelho('devolver'), Bia: espelho('contra') } }); rolar();
        expect(perdeu()).toBe(3000);
    });
    it('Tipos do golpe valem nas MINHAS defesas contra o devolvido', () => {
        montar({ personagens: { Ana: espelho('devolver') }, ficha: { reducoesDano: [red('Escama', 50, ['dano:cortante'])] } });
        act(() => { probe.setTiposDanoGolpe(['cortante']); }); rolar();
        expect(perdeu()).toBe(500);
    });
    it('interruptor Dano Verdadeiro + contra: sem Cena', () => {
        montar({ personagens: { Ana: espelho('contra') }, cenario: cena });
        act(() => { probe.setDanoVerdadeiro(true); }); rolar();
        expect(perdeu()).toBe(1000);
    });
    it('Dano Verdadeiro vindo do PODER + contra: o devolvido tambem deveria ignorar a Cena', () => {
        montar({ personagens: { Ana: espelho('contra') }, cenario: cena, ficha: { poderes: [{ id: 'v', nome: 'Final', ativa: true, danoVerdadeiro: true }] } }); rolar();
        expect(perdeu()).toBe(1000);
    });
});

describe('AtaqueElementoSelector - controles', () => {
    it('jogador ve os marcadores, nao ve o ajuste; clicar marca no contexto', () => {
        montar({ filho: <AtaqueElementoSelector /> });
        expect(screen.queryByLabelText(/Ajuste de circunstância/)).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /Cortante/ }));
        expect(probe.tiposDanoGolpe).toEqual(['cortante']);
        expect(screen.getByRole('button', { name: /Cortante/ }).getAttribute('aria-pressed')).toBe('true');
    });
    it('Mestre ve o ajuste', () => {
        montar({ isMestre: true, filho: <AtaqueElementoSelector /> });
        fireEvent.change(screen.getByLabelText(/Ajuste de circunstância/), { target: { value: '-20' } });
        expect(probe.ajusteGolpe).toBe('-20');
    });
});
