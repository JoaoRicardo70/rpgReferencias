import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed, salvarCamposPersonagem } from '../../services/firebase-sync';
import { calcularDano } from '../../core/engine';
import { trocarCatalogoDaMesa } from '../../core/estadosDaMesa';
import { energiasDeclaradas } from '../../core/energiasDaFicha';

// Absorcao do Dominio Simples e condicao golpeFraco no fluxo do Dano (service real; so a gravacao e simulada).
vi.mock('../../stores/useStore');
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularDano: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

let probe; let state; let minha;
function Harness() { probe = useAtaqueForm(); return null; }
const stat = (atual, base = 1000000) => ({ base, atual, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1 });
const stats = () => Object.fromEntries(['mana', 'aura', 'chakra', 'corpo', 'forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao'].map(k => [k, stat(100000, 100000)]));
const pos = (x) => ({ posicoes: { c1: { x, y: 0, z: 0 } } });
const donoDS = () => ({ ...stats(), ...pos(0), vida: stat(500000), mana: stat(1000, 100000), poderes: [{ id: 'd', nome: 'Barreira', categoria: 'habilidade', ativa: true, dominioSimples: { raio: 3, absorve: true } }], inventario: [], passivas: [] });
const resultado = (extra = {}) => ({ dano: 100, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '', drenos: [{ key: 'mana', valor: 5000 }], custosPoder: [], ...extra });

function montar({ extra = {}, personagens = { Aliado: donoDS() }, feed = [] } = {}) {
    minha = { ...stats(), ...pos(1), poderes: [], inventario: [], passivas: [], ataquesElementais: [], hierarquia: {}, combate: {}, iniciativa: 10, vida: stat(900000), ...extra };
    state = {
        minhaFicha: minha, meuNome: 'Heroi', personagens, alvoSelecionado: null, feedCombate: feed, divisorPoderMesa: 1,
        updateFicha: vi.fn((cb) => cb(minha)), setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque', adicionarAviso: vi.fn(),
        ignorarTravaAcerto: false, setIgnorarTravaAcerto: vi.fn(),
        cenario: { ativa: 'c1', zonas: [], combates: { c1: { ativo: true, rodada: 1, iniciadoEm: 7 } } },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<AtaqueFormProvider><Harness /></AtaqueFormProvider>);
}
const rolar = () => act(() => { probe.rolarDano(); });
const livre = (formula, tipo, custo) => act(() => { probe.rolarDanoCustomizado(formula, 0, tipo, custo); });
const doDono = () => salvarCamposPersonagem.mock.calls.filter(c => c[0] === 'Aliado').map(c => c[1]);
const poderNoFeed = () => enviarParaFeed.mock.calls.map(c => c[0]).filter(f => f.tipo === 'dano').at(-1).poderAtacante;
const reacao = () => ({ combate: { reacoesPendentes: [{ id: 'universal', nome: 'Atacar o ataque', efeito: 'atacar_ataque', atacante: 'Vilao', criadoEm: Date.now() }] } });

beforeEach(() => {
    vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', window.confirm);
    calcularDano.mockReturnValue(resultado());
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); trocarCatalogoDaMesa({}); });

describe('absorcao no golpe', () => {
    it('golpe normal: o dono ganha, o atacante paga uma vez so', () => {
        montar(); rolar();
        expect(minha.mana.atual).toBe(95000);
        expect(doDono()).toEqual([{ 'mana/atual': 6000, 'combate/absorveuGasto': 'c1:7:1' }]);
    });
    it('Ataque livre: absorve o que foi realmente drenado', () => {
        montar({ extra: { mana: stat(2000, 100000) } });
        livre('10', 'mana', 10);
        expect(minha.mana.atual).toBe(0);
        expect(doDono()[0]['mana/atual']).toBe(3000);
    });
    it('Ataque livre sem energia: nada', () => {
        montar(); livre('10', 'nenhum', 10);
        expect(doDono()).toEqual([]);
    });
    it('Reacao atacar o ataque: absorve', () => {
        montar({ extra: reacao() }); rolar();
        expect(minha.combate.reacoesPendentes[0].danoReacao).toBe(100);
        expect(doDono()[0]['mana/atual']).toBe(6000);
    });
    it('golpe sem debito: nem gasta nem absorve', () => {
        montar();
        act(() => { probe.rolarAtaqueSalvo({ id: 1, nome: 'C', versao: 2, config: { armaStatusUsados: ['forca'], armaEnergiaCombustao: 'mana', armaPercEnergia: 3, poderesIds: [], magiasIds: [], skillConfigs: {} } }, { debitar: false }); });
        expect(calcularDano).toHaveBeenCalled();
        expect(minha.mana.atual).toBe(100000);
        expect(doDono()).toEqual([]);
    });
    it('reuso: absorve so no primeiro golpe (o reuso nao gasta)', () => {
        const vilao = { ...stats(), ...pos(20), vida: stat(900000), poderes: [], inventario: [], passivas: [], reducoesDano: [] };
        montar({
            extra: { poderes: [{ id: 'r', nome: 'Eco', ativa: true, reutilizacao: { chance: 100, max: 2 } }] },
            personagens: { Aliado: donoDS(), Vilao: vilao },
            feed: [{ tipo: 'acerto', nome: 'Heroi', ts: 1, alvosArea: [{ alvoId: 'pj:Vilao', nome: 'Vilao', acertou: true }] }],
        });
        rolar();
        expect(calcularDano).toHaveBeenCalledTimes(3);
        expect(doDono()).toHaveLength(1);
        expect(minha.mana.atual).toBe(95000);
    });
    it('erro na gravacao da absorcao nao derruba o golpe', () => {
        const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
        salvarCamposPersonagem.mockImplementationOnce(() => { throw new Error('x'); });
        montar(); rolar();
        expect(enviarParaFeed.mock.calls.some(c => c[0].tipo === 'dano')).toBe(true);
        erro.mockRestore();
    });
});

describe('golpeFraco no golpe', () => {
    const circuito = { condicoes: [{ id: 'cond_circuito', stacks: 2 }] };
    const arma = [{ id: 'a', nome: 'Lamina', tipo: 'arma', equipado: true }];
    const declaraMana = { inventario: arma, ataqueConfig: { armaStatusUsados: ['destreza'], armaEnergiaCombustao: 'mana', armaPercEnergia: 5 } };
    const declaraAura = { inventario: arma, ataqueConfig: { armaStatusUsados: ['destreza'], armaEnergiaCombustao: 'aura', armaPercEnergia: 5 } };
    const medir = (extra, drenos, acao = rolar) => {
        trocarCatalogoDaMesa({ cond_circuito: { nome: 'Circuito', mecanica: { golpeFraco: 25, golpeFracoEnergia: 'mana' } } });
        calcularDano.mockReturnValue(resultado({ drenos }));
        montar({ extra, personagens: {} }); acao();
        const p = poderNoFeed(); cleanup(); enviarParaFeed.mockClear(); return p;
    };
    it('pre-condicao: a ficha com arma realmente declara a energia', () => {
        expect(energiasDeclaradas({ ...declaraMana, poderes: [] })).toEqual(['mana']);
    });
    it('golpe que gasta mana perde 50%, mesmo com a ficha declarando aura', () => {
        const cheio = medir(declaraAura, [{ key: 'mana', valor: 100 }]);
        const fraco = medir({ ...declaraAura, ...circuito }, [{ key: 'mana', valor: 100 }]);
        expect(cheio).toBeGreaterThan(0);
        expect(fraco / cheio).toBeCloseTo(0.5);
    });
    it('golpe que NAO gasta mana fica inteiro, mesmo com a ficha declarando mana', () => {
        const cheio = medir(declaraMana, [{ key: 'aura', valor: 100 }]);
        const comCondicao = medir({ ...declaraMana, ...circuito }, [{ key: 'aura', valor: 100 }]);
        expect(comCondicao / cheio).toBeCloseTo(1);
    });
    it('Ataque livre com mana enfraquece', () => {
        const cheio = medir(declaraAura, [], () => livre('10', 'mana', 1));
        const fraco = medir({ ...declaraAura, ...circuito }, [], () => livre('10', 'mana', 1));
        expect(fraco / cheio).toBeCloseTo(0.5);
    });
    it('Ataque livre SEM energia nao usa as energias declaradas na ficha', () => {
        const cheio = medir(declaraMana, [], () => livre('10', 'nenhum', 0));
        const comCondicao = medir({ ...declaraMana, ...circuito }, [], () => livre('10', 'nenhum', 0));
        expect(comCondicao / cheio).toBeCloseTo(1);
    });
});
