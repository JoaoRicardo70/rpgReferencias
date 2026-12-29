import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import { DefesaFormProvider, useDefesaForm } from './DefesaFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { gravarVidaDoAlvo } from '../../services/danoAlvo';
import { calcularDano } from '../../core/engine';
import { danoExibidoParaBruto } from '../../core/vitals';

// QA - Vantagens entre energias no Ataque.
vi.mock('../../stores/useStore');
vi.mock('../../core/engine', async (o) => ({ ...(await o()), calcularDano: vi.fn(), calcularCA: vi.fn(() => 10) }));
vi.mock('../../core/disputaPoder', async (o) => ({ ...(await o()), calcularDisputaPoder: vi.fn(() => ({ ativa: false })), aplicarDisputaAoDano: vi.fn((d) => d), getPoderParaDisputa: vi.fn(() => null) }));
vi.mock('../../core/danoProporcional', async (o) => ({ ...(await o()), escalarDanoPelaVida: vi.fn((d) => d) }));
vi.mock('../../services/danoAlvo', async (o) => ({ ...(await o()), gravarVidaDoAlvo: vi.fn(() => ({ textos: [] })) }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

let probe; let state;
function Harness() { probe = useAtaqueForm(); return null; }
const VIDA = 100000000;
const stat = (atual) => ({ base: VIDA, atual, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1 });
const forma = (e) => ({ id: e, nome: 'Manto', ativa: true, custoPorTurno: { energia: e, valor: 5, modo: 'fixo' } });
const alvoFicha = (extra = {}) => ({ vida: stat(VIDA), mana: stat(100000), iniciativa: 10, destreza: { base: 50 }, poderes: [forma('mana')], ...extra });
const resultado = (e = 'aura') => ({ dano: 1000, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '', drenos: e ? [{ key: e, valor: 10 }] : [] });
const esconderAura = [{ nome: 'Ocultar', efeitos: [{ atributo: 'esconder_aura', propriedade: 'base', valor: 1 }] }];

function montar({ ficha = {}, cenario = {}, feed = [], personagens } = {}) {
    const minhaFicha = { poderes: [], inventario: [], passivas: [], ataquesElementais: [], hierarquia: {}, combate: {}, iniciativa: 10, vida: stat(VIDA), mana: stat(100000), aura: stat(100000), chakra: stat(100000), ...ficha };
    state = {
        minhaFicha, meuNome: 'Heroi', personagens: personagens || { Goblin: alvoFicha(), Vilao: alvoFicha({ poderes: [forma('chakra')] }) }, alvoSelecionado: 'pj:Goblin', isMestre: false,
        updateFicha: vi.fn((cb) => cb(minhaFicha)), setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque', feedCombate: feed,
        ignorarTravaAcerto: true, setIgnorarTravaAcerto: vi.fn(), cenario: { zonas: [], ...cenario }, adicionarAviso: vi.fn(),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<AtaqueFormProvider><Harness /></AtaqueFormProvider>);
}
const feedDano = () => enviarParaFeed.mock.calls.map(c => c[0]).filter(f => f.tipo === 'dano').at(-1);
const danoEm = (nome) => (VIDA - gravarVidaDoAlvo.mock.calls.filter(c => c[0] === `pj:${nome}`).at(-1)[2]) / danoExibidoParaBruto(1);
const rolar = () => act(() => { probe.rolarDano(); });
const acertoArea = [{ tipo: 'acerto', nome: 'Heroi', ts: 1, alvosArea: ['Goblin', 'Vilao'].map(n => ({ alvoId: `pj:${n}`, nome: n, acertou: true })) }];
const publico = (f) => `${f.tipoAtaque} ${JSON.stringify(f.energiasUsadas)} ${f.detalheEnergia} ${f.detalheConta} ${f.detalheDisputa || ''} ${JSON.stringify(f.textoPosGolpe || '')}`;

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); calcularDano.mockImplementation(() => resultado()); });
afterEach(() => cleanup());

describe('rolarDano x energia do alvo', () => {
    it('alvo único: Aura contra Forma de Mana +25%, com o aviso à parte', () => {
        montar(); rolar();
        expect(danoEm('Goblin')).toBe(1250);
        expect(feedDano().avisosEnergia).toEqual([{ texto: 'Vantagem de energia: Aura contra Mana (+25%)' }]);
        expect(publico(feedDano())).not.toMatch(/antagem de energia/);
        expect(feedDano().textoReducao).toContain('Vantagem de energia');
    });
    it('Chakra -25%; sem energia neutro; Aura+Mana+Chakra neutro', () => {
        for (const [drenos, esperado] of [[['chakra'], 750], [[], 1000], [['mana', 'aura', 'chakra'], 1000]]) {
            cleanup(); gravarVidaDoAlvo.mockClear();
            calcularDano.mockImplementation(() => ({ ...resultado(null), drenos: drenos.map(key => ({ key, valor: 1 })) }));
            montar(); rolar();
            expect(danoEm('Goblin')).toBe(esperado);
        }
    });
    it('área: cada alvo com a sua energia', () => {
        montar({ feed: acertoArea }); rolar();
        expect(danoEm('Goblin')).toBe(1250); // Aura x Mana
        expect(danoEm('Vilao')).toBe(750);   // Aura x Chakra
        expect(feedDano().avisosEnergia.map(a => a.texto)).toEqual(['Goblin: Vantagem de energia: Aura contra Mana (+25%)', 'Vilao: Desvantagem de energia: Aura contra Chakra (−25%)']);
    });
    it('o Escudo do alvo vale no lugar da Forma', () => {
        montar({ personagens: { Goblin: alvoFicha({ combate: { escudoEnergia: { energia: 'chakra', ts: Date.now() } } }) } }); rolar();
        expect(danoEm('Goblin')).toBe(750);
    });
    it('Dano Verdadeiro ignora', () => {
        montar(); act(() => { probe.setDanoVerdadeiro(true); }); rolar();
        expect(danoEm('Goblin')).toBe(1000);
    });
    it('esconder_aura: o dano conta e o Feed não cita a Aura', () => {
        montar({ ficha: { passivas: esconderAura } }); rolar();
        expect(danoEm('Goblin')).toBe(1250);
        expect(feedDano().energiasEscondidas).toEqual(['aura']);
        expect(feedDano().avisosEnergia[0].oculta).toBe(true);
        expect(feedDano().textoReducao).toContain('Vantagem de energia');
        expect(publico(feedDano())).not.toMatch(/aura/i);
    });
    it('energia de Habilidade secreta: o aviso sai marcado', () => {
        montar({ ficha: { poderes: [{ id: 's', nome: 'Segredo', ativa: true, secreta: true, efeitos: [] }] } }); rolar();
        expect(danoEm('Goblin')).toBe(1250);
        expect(feedDano().energiaSecreta).toBe(true);
        expect(feedDano().avisosEnergia[0].oculta).toBe(true);
    });
    it('mesmo golpe na aba Defesa dá o mesmo dano (ida e volta pelo Feed)', () => {
        for (const passivas of [[], esconderAura]) {
            cleanup(); gravarVidaDoAlvo.mockClear(); enviarParaFeed.mockClear();
            montar({ ficha: { passivas } }); rolar();
            const noAtaque = danoEm('Goblin');
            const golpe = feedDano();
            cleanup();
            const V = 200000000;
            const f = { ...alvoFicha(), vida: { ...stat(V), base: V }, combate: {}, inventario: [], passivas: [], ascensaoBase: 1, divisores: { vida: 0.0001 } };
            state = { minhaFicha: f, meuNome: 'Goblin', personagens: {}, feedCombate: [{ ...golpe, dano: 1000, alvoNome: undefined, alvosAplicados: undefined }], divisorPoderMesa: 1, updateFicha: vi.fn((cb) => cb(f)), setAbaAtiva: vi.fn(), cenario: { zonas: [] } };
            let def;
            const D = () => { def = useDefesaForm(); return null; };
            render(<DefesaFormProvider><D /></DefesaFormProvider>);
            act(() => { def.setDanoDeDado(false); def.setDanoRecebidoInc('1000'); });
            act(() => { def.sofrerDanoBruto(); });
            expect((V - f.vida.atual) / 1000).toBe(noAtaque);
        }
    });
    it('vale junto com a vantagem elemental (dois passos)', () => {
        const emAgua = { vantagensElementais: { marcas: [{ id: 'm', nome: 'Goblin', elemento: 'agua', onde: 'si' }] } };
        const ficha = { ataquesElementais: [{ id: 't', nome: 'Faisca', elemento: 'Raio', equipado: true }] };
        calcularDano.mockImplementation(() => resultado(null));
        montar({ ficha, cenario: emAgua }); rolar();
        const soElemento = danoEm('Goblin');
        expect(soElemento).not.toBe(1000);
        cleanup(); gravarVidaDoAlvo.mockClear();
        calcularDano.mockImplementation(() => resultado('aura'));
        montar({ ficha, cenario: emAgua }); rolar();
        expect(danoEm('Goblin')).toBeCloseTo(soElemento * 1.25, 0);
    });
});

describe('fórmula livre com tipoAtiva aura', () => {
    const livre = (perc = 10) => act(() => { probe.rolarDanoCustomizado('1000', 0, 'aura', perc); });
    const base = () => { montar({ personagens: { Goblin: alvoFicha({ poderes: [] }) } }); livre(); const d = danoEm('Goblin'); cleanup(); gravarVidaDoAlvo.mockClear(); enviarParaFeed.mockClear(); return d; };
    it('+25% contra Mana', () => {
        const neutro = base();
        montar(); livre();
        expect(danoEm('Goblin')).toBeCloseTo(neutro * 1.25, 0);
    });
    it('0% de custo não conta como energia', () => {
        const neutro = base();
        montar(); livre(0);
        expect(danoEm('Goblin')).toBe(neutro);
    });
    it('esconder_aura: Feed não cita', () => {
        montar({ ficha: { passivas: esconderAura } }); livre();
        expect(feedDano().textoReducao).toContain('Vantagem de energia');
        expect(publico(feedDano())).not.toMatch(/aura/i);
    });
});
