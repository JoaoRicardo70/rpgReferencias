import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PoderesFormProvider, usePoderesForm } from './PoderesFormContext';
import useStore from '../../stores/useStore';
import * as firebaseSync from '../../services/firebase-sync';
import { FATOR_EXIBICAO_VITAIS } from '../../core/vitals';
import { ligarPoderNoRascunho } from '../../core/custoPorTurno';

// QA - teste para ligar (poder.testeAtivar) no togglePoder.
vi.mock('../../stores/useStore');
vi.mock('../../core/engine', () => ({ calcularDano: vi.fn(() => ({ dano: 10 })) }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
    enviarParaFeed: vi.fn(),
    salvarCenarioCompleto: vi.fn(),
}));

const F = FATOR_EXIBICAO_VITAIS;
let mockState; let probe;
function Harness() { probe = usePoderesForm(); return null; }
const vital = (atual) => ({ base: 100000000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mAbsoluto: 1.0, mUnico: '1.0', atual });
const poder = (extra = {}) => ({ id: 1, nome: 'Postura', categoria: 'habilidade', ativa: false, efeitos: [], efeitosPassivos: [], ...extra });
const PURO = (cd) => ({ teste: 'puro', cd });
// Math.random controla o d20: dado = floor(r*20)+1.
const dado = (n) => vi.spyOn(Math, 'random').mockReturnValue((n - 1) / 20 + 0.001);

function montarStore({ poderes = [], extra = {} } = {}) {
    mockState = {
        minhaFicha: { poderes, vida: vital(100 * F), mana: vital(100 * F), aura: vital(100 * F), chakra: vital(100 * F), corpo: vital(100 * F), combate: {}, iniciativa: 0, ...extra },
        meuNome: 'Heroi', isMestre: false,
        updateFicha: vi.fn((cb) => cb(mockState.minhaFicha)),
        efeitosTemp: [], setEfeitosTemp: vi.fn(), efeitosTempPassivos: [], setEfeitosTempPassivos: vi.fn(),
        poderEditandoId: null, setPoderEditandoId: vi.fn(),
        pastasFechadasMapaTecnicas: {}, setPastasFechadasMapaTecnicas: vi.fn(), personagens: {}, feedCombate: [], alvoSelecionado: null, abaAtiva: 'mapa', setAbaAtiva: vi.fn(),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(mockState) : mockState));
    useStore.getState = () => mockState;
    return render(<PoderesFormProvider><Harness /></PoderesFormProvider>);
}
const p0 = () => mockState.minhaFicha.poderes[0];
const feedSkill = () => firebaseSync.enviarParaFeed.mock.calls.map(c => c[0]).filter(e => e.tipo === 'skill');
const feedTodos = () => firebaseSync.enviarParaFeed.mock.calls.map(c => c[0]);

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('togglePoder com teste para ligar - passou', () => {
    it('passou no limite exato: liga e manda o resultado ao Feed como skill', () => {
        dado(6);
        montarStore({ poderes: [poder({ testeAtivar: PURO(6) })] });
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(true);
        expect(window.alert).not.toHaveBeenCalled();
        const s = feedSkill();
        expect(s).toHaveLength(1);
        expect(s[0]).toMatchObject({ tipo: 'skill', nome: 'Heroi', nomeTeste: 'Ligar Postura', total: 6 });
        expect(s[0].detalheCalc).toContain('dado 6');
        expect(s[0].detalheCalc).toContain('precisava de 6');
        expect(s[0].detalheCalc).toContain('Ligou.');
        expect(firebaseSync.salvarFichaSilencioso).toHaveBeenCalled();
    });

    it('passou bem acima do limite', () => {
        dado(20);
        montarStore({ poderes: [poder({ testeAtivar: PURO(6) })] });
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(true);
        expect(feedSkill()[0].total).toBe(20);
    });

    it('passou gasta o uso e inicia a recarga normalmente', () => {
        dado(15);
        montarStore({ poderes: [poder({ testeAtivar: PURO(6), usosMax: 2, usosPor: 'descanso', recargaTurnos: 3 })] });
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(true);
        expect(mockState.minhaFicha.combate.usosPoderes[1].n).toBe(1);
        expect(p0().recargaRestante).toBe(3);
    });

    it('passou paga o custo de ativacao', () => {
        dado(15);
        montarStore({ poderes: [poder({ testeAtivar: PURO(6), cobrarAoAtivar: true, custoPorTurno: { modo: 'fixo', valor: 12, energia: 'mana' } })] });
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(true);
        expect(mockState.minhaFicha.mana.atual).toBe((100 - 12) * F);
    });

    it('teste de atributo soma a dezena do atributo (25000 -> 25)', () => {
        dado(5);
        montarStore({ poderes: [poder({ testeAtivar: { teste: 'forca', cd: 30 } })], extra: { forca: { base: 25000 } } });
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(true);
        expect(feedSkill()[0].total).toBe(30);
    });

    it('pericia com proficiencia soma o bonus; um ponto a menos falha', () => {
        dado(5);
        const extra = { forca: { base: 25000 }, proficienciaBase: 3, proficiencias: { atletismo: 2 } };
        montarStore({ poderes: [poder({ testeAtivar: { teste: 'atletismo', cd: 36 } })], extra });
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(true);
        cleanup(); vi.clearAllMocks();
        montarStore({ poderes: [poder({ testeAtivar: { teste: 'atletismo', cd: 37 } })], extra });
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(false);
    });
});

describe('togglePoder com teste para ligar - falhou', () => {
    it('falhou: nao liga, avisa e registra o resultado no Feed', () => {
        dado(5);
        montarStore({ poderes: [poder({ testeAtivar: PURO(6) })] });
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(false);
        expect(window.alert).toHaveBeenCalledTimes(1);
        expect(window.alert.mock.calls[0][0]).toContain('não ligou');
        expect(window.alert.mock.calls[0][0]).toContain('tirou 5');
        expect(window.alert.mock.calls[0][0]).toContain('precisava de 6');
        const s = feedSkill();
        expect(s).toHaveLength(1);
        expect(s[0].detalheCalc).toContain('Não ligou.');
        expect(s[0].total).toBe(5);
    });

    it('falhou fora de combate: sem recarga e sem a frase de "proximo turno"', () => {
        dado(1);
        montarStore({ poderes: [poder({ testeAtivar: PURO(6) })], extra: { iniciativa: 0 } });
        act(() => { probe.togglePoder(1); });
        expect(p0()).not.toHaveProperty('recargaRestante');
        expect(window.alert.mock.calls[0][0]).not.toContain('próximo turno');
    });

    it('falhou em combate (iniciativa > 0): recargaRestante = 1 e avisa do proximo turno', () => {
        dado(1);
        montarStore({ poderes: [poder({ testeAtivar: PURO(6) })], extra: { iniciativa: 15 } });
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(false);
        expect(p0().recargaRestante).toBe(1);
        expect(window.alert.mock.calls[0][0]).toContain('próximo turno');
    });

    it('falhou em combate: nova tentativa no mesmo turno e barrada pela recarga, sem rolar de novo', () => {
        const s = dado(1);
        montarStore({ poderes: [poder({ testeAtivar: PURO(6) })], extra: { iniciativa: 15 } });
        act(() => { probe.togglePoder(1); });
        const rolagens = s.mock.calls.length;
        window.alert.mockClear();
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(false);
        expect(window.alert.mock.calls[0][0]).toContain('em recarga');
        expect(s.mock.calls.length).toBe(rolagens);
        expect(feedSkill()).toHaveLength(1);
    });

    it('falhou fora de combate: pode tentar de novo na hora e passar', () => {
        const s = dado(1);
        montarStore({ poderes: [poder({ testeAtivar: PURO(6) })] });
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(false);
        s.mockReturnValue(0.99);
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(true);
        expect(feedSkill()).toHaveLength(2);
    });

    it('falhou: nao gasta energia de ativacao nem uso', () => {
        dado(1);
        montarStore({ poderes: [poder({ testeAtivar: PURO(6), usosMax: 1, usosPor: 'descanso', cobrarAoAtivar: true, custoPorTurno: { modo: 'fixo', valor: 12, energia: 'mana' } })] });
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(false);
        expect(mockState.minhaFicha.mana.atual).toBe(100 * F);
        expect(mockState.minhaFicha.combate.usosPoderes).toBeUndefined();
    });

    it('falhou: nao inicia a recarga em turnos do Poder', () => {
        dado(1);
        montarStore({ poderes: [poder({ testeAtivar: PURO(6), recargaTurnos: 4 })] });
        act(() => { probe.togglePoder(1); });
        expect(p0()).not.toHaveProperty('recargaRestante');
    });

    it('falhou: nao dispara gatilho poderLigou nem cria escudo', () => {
        dado(1);
        const g = { id: 'g1', nome: 'Ao ligar', evento: { tipo: 'poderLigou' }, acoes: [{ tipo: 'mensagem', texto: 'ligou!' }] };
        montarStore({ poderes: [poder({ testeAtivar: PURO(6), gatilhos: [g], escudoAoLigar: { nome: 'Barreira', valor: 100, tipo: 'escudo' } })] });
        act(() => { probe.togglePoder(1); });
        expect(feedTodos().filter(e => e.tipo === 'sistema')).toEqual([]);
        expect(mockState.minhaFicha.escudos || []).toEqual([]);
    });

    it('o dado e rolado uma unica vez por clique', () => {
        const s = dado(3);
        montarStore({ poderes: [poder({ testeAtivar: PURO(6) })] });
        act(() => { probe.togglePoder(1); });
        expect(s).toHaveBeenCalledTimes(1);
    });
});

describe('togglePoder com teste para ligar - sem energia, desligar e outros caminhos', () => {
    it('sem energia para o custo de ativacao: avisa, nem rola e nao ha resultado no Feed', () => {
        const s = dado(20);
        montarStore({ poderes: [poder({ testeAtivar: PURO(6), cobrarAoAtivar: true, custoPorTurno: { modo: 'fixo', valor: 12, energia: 'mana' } })], extra: { mana: vital(0), iniciativa: 9 } });
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(false);
        expect(s).not.toHaveBeenCalled();
        expect(window.alert).toHaveBeenCalledTimes(1);
        expect(window.alert.mock.calls[0][0]).toContain('sem mana');
        expect(feedSkill()).toEqual([]);
        expect(p0()).not.toHaveProperty('recargaRestante'); // a tentativa nao se perde
    });

    it('com energia justa (igual ao custo) rola e liga', () => {
        dado(20);
        montarStore({ poderes: [poder({ testeAtivar: PURO(6), cobrarAoAtivar: true, custoPorTurno: { modo: 'fixo', valor: 12, energia: 'mana' } })], extra: { mana: vital(12 * F) } });
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(true);
        expect(mockState.minhaFicha.mana.atual).toBe(0);
    });

    it('desligar nunca pede teste, nem rola, nem escreve resultado no Feed', () => {
        const s = dado(1);
        montarStore({ poderes: [poder({ ativa: true, testeAtivar: PURO(999) })], extra: { iniciativa: 7 } });
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(false);
        expect(s).not.toHaveBeenCalled();
        expect(feedSkill()).toEqual([]);
        expect(window.alert).not.toHaveBeenCalled();
        expect(p0()).not.toHaveProperty('recargaRestante');
    });

    it('poder sem testeAtivar liga como antes: sem rolar e sem entrada skill', () => {
        const s = dado(1);
        montarStore({ poderes: [poder()] });
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(true);
        expect(s).not.toHaveBeenCalled();
        expect(feedSkill()).toEqual([]);
    });

    it('testeAtivar invalido e tratado como ausente', () => {
        const s = dado(1);
        montarStore({ poderes: [poder({ testeAtivar: { teste: 'xx', cd: 5 } })] });
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(true);
        expect(s).not.toHaveBeenCalled();
    });

    it('uso direto nao liga e nao rola (avisa para usar o botao)', () => {
        const s = dado(20);
        montarStore({ poderes: [poder({ uso: 'direto', testeAtivar: PURO(6) })] });
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(false);
        expect(s).not.toHaveBeenCalled();
        expect(window.alert.mock.calls[0][0]).toContain('uso direto');
        expect(feedSkill()).toEqual([]);
    });

    it('em recarga: barra antes de rolar', () => {
        const s = dado(20);
        montarStore({ poderes: [poder({ testeAtivar: PURO(6), recargaTurnos: 3, recargaRestante: 2 })] });
        act(() => { probe.togglePoder(1); });
        expect(s).not.toHaveBeenCalled();
        expect(window.alert.mock.calls[0][0]).toContain('em recarga');
    });

    it('sem usos restantes: barra antes de rolar', () => {
        const s = dado(20);
        montarStore({ poderes: [poder({ testeAtivar: PURO(6), usosMax: 1, usosPor: 'descanso' })], extra: { combate: { usosPoderes: { 1: { n: 1, cena: 'default' } } } } });
        act(() => { probe.togglePoder(1); });
        expect(s).not.toHaveBeenCalled();
        expect(p0().ativa).toBe(false);
    });

    it('so o Poder clicado rola; os outros ficam intactos', () => {
        dado(1);
        montarStore({ poderes: [poder({ testeAtivar: PURO(6) }), poder({ id: 2, nome: 'Outra', testeAtivar: PURO(6) })], extra: { iniciativa: 5 } });
        act(() => { probe.togglePoder(1); });
        expect(mockState.minhaFicha.poderes[1]).not.toHaveProperty('recargaRestante');
        expect(feedSkill()).toHaveLength(1);
    });
});

describe('gatilho que liga Poder nao pede teste (de proposito)', () => {
    it('ligarPoderNoRascunho liga mesmo com teste impossivel e sem rolar', () => {
        const s = dado(1);
        const ficha = { poderes: [poder({ testeAtivar: PURO(999) })], vida: vital(100 * F), mana: vital(100 * F), aura: vital(100 * F), chakra: vital(100 * F), corpo: vital(100 * F), combate: {}, iniciativa: 5 };
        const r = ligarPoderNoRascunho(ficha, 1);
        expect(r.ok).toBe(true);
        expect(ficha.poderes[0].ativa).toBe(true);
        expect(s).not.toHaveBeenCalled();
    });
});
