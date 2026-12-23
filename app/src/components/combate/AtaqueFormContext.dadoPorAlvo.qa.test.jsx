import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { calcularDano } from '../../core/engine';

// QA - dadoPorAlvo no fluxo de Dano em area: a contagem vem do ultimo Acerto (alvosArea com acertou).

vi.mock('../../stores/useStore');
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularDano: vi.fn() }));
vi.mock('../../core/disputaPoder', async (importOriginal) => ({
    ...(await importOriginal()),
    calcularDisputaPoder: vi.fn(() => ({ ativa: false })),
    aplicarDisputaAoDano: vi.fn((dano) => dano),
}));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

let probe; let state;
function Harness() { probe = useAtaqueForm(); return null; }
const stat = (atual, base = 100000000) => ({ base, atual, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1 });
const outro = () => ({ vida: stat(100000000), mana: stat(100000), reducoesDano: [], iniciativa: 10, destreza: { base: 50 } });
const area = (...alvos) => ({ tipo: 'acerto', nome: 'Heroi', ts: 1, alvosArea: alvos.map(([n, acertou]) => ({ alvoId: `pj:${n}`, nome: n, acertou })) });

function montar({ ficha = {}, feed = [], alvo = 'pj:Vilao1' } = {}) {
    const minhaFicha = { poderes: [], inventario: [], passivas: [], ataquesElementais: [], hierarquia: {}, combate: {}, iniciativa: 10, vida: stat(500000), ...ficha };
    state = {
        minhaFicha, meuNome: 'Heroi', personagens: { Vilao1: outro(), Vilao2: outro(), Vilao3: outro() }, alvoSelecionado: alvo,
        updateFicha: vi.fn((cb) => cb(minhaFicha)), setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque', feedCombate: feed,
        ignorarTravaAcerto: false, setIgnorarTravaAcerto: vi.fn(), cenario: { zonas: [] },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<AtaqueFormProvider><Harness /></AtaqueFormProvider>);
}
const rolar = () => act(() => { probe.rolarDano(); });
const habs = (i = 0) => calcularDano.mock.calls[i][0].configHabilidades;
const poderComCampo = (extra = {}) => ({ id: 'p1', nome: 'Onda', ativa: true, dadosQtd: 3, dadosFaces: 6, dadoPorAlvo: '2d6', ...extra });

beforeEach(() => {
    vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true);
    calcularDano.mockReturnValue({ dano: 1000, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Ataque em area com dadoPorAlvo', () => {
    it('3 alvos, 2 acertados: +2d6 (1 alem do primeiro) entra no golpe', () => {
        montar({ ficha: { poderes: [poderComCampo()] }, alvo: null, feed: [area(['Vilao1', true], ['Vilao2', true], ['Vilao3', false])] });
        rolar();
        expect(calcularDano).toHaveBeenCalledTimes(1);
        expect(habs()[0].dadosExtra).toEqual([{ qtd: 2, faces: 6 }]);
    });
    it('3 alvos, 3 acertados: +4d6', () => {
        montar({ ficha: { poderes: [poderComCampo()] }, alvo: null, feed: [area(['Vilao1', true], ['Vilao2', true], ['Vilao3', true])] });
        rolar();
        expect(habs()[0].dadosExtra).toEqual([{ qtd: 4, faces: 6 }]);
    });
    it('area com so 1 acertado: nada extra', () => {
        montar({ ficha: { poderes: [poderComCampo()] }, alvo: null, feed: [area(['Vilao1', true], ['Vilao2', false], ['Vilao3', false])] });
        rolar();
        expect(habs()[0]).not.toHaveProperty('dadosExtra');
    });
    it('area com 0 acertados nao quebra e nao soma', () => {
        montar({ ficha: { poderes: [poderComCampo()] }, alvo: null, feed: [area(['Vilao1', false], ['Vilao2', false])] });
        rolar();
        if (calcularDano.mock.calls.length) expect(habs()[0]).not.toHaveProperty('dadosExtra');
    });
    it('dano sem area (acerto sem alvosArea): configuracao identica a de antes', () => {
        montar({ ficha: { poderes: [poderComCampo()] }, feed: [{ tipo: 'acerto', nome: 'Heroi', ts: 1 }] });
        rolar();
        expect(habs()[0]).not.toHaveProperty('dadosExtra');
        expect(habs()[0].statusUsados).toEqual(['forca']);
    });
    it('dano sem nenhum acerto no feed: configuracao identica a de antes', () => {
        montar({ ficha: { poderes: [poderComCampo()] } });
        rolar();
        expect(habs()[0]).not.toHaveProperty('dadosExtra');
    });
    it('Poder sem o campo: area com 3 acertados nao muda nada', () => {
        montar({ ficha: { poderes: [poderComCampo({ dadoPorAlvo: undefined })] }, alvo: null, feed: [area(['Vilao1', true], ['Vilao2', true], ['Vilao3', true])] });
        rolar();
        expect(habs()[0]).not.toHaveProperty('dadosExtra');
    });
    it('vale o ULTIMO acerto do atacante (acerto antigo com mais alvos e ignorado)', () => {
        const antigo = { ...area(['Vilao1', true], ['Vilao2', true], ['Vilao3', true]), ts: 1 };
        const novo = { ...area(['Vilao1', true], ['Vilao2', true], ['Vilao3', false]), ts: 2 };
        montar({ ficha: { poderes: [poderComCampo()] }, alvo: null, feed: [antigo, novo] });
        rolar();
        expect(habs()[0].dadosExtra).toEqual([{ qtd: 2, faces: 6 }]);
    });
    it('acerto de OUTRO atacante nao conta', () => {
        const dele = { ...area(['Vilao1', true], ['Vilao2', true], ['Vilao3', true]), nome: 'Outro' };
        montar({ ficha: { poderes: [poderComCampo()] }, alvo: null, feed: [dele, area(['Vilao1', true], ['Vilao2', false])] });
        rolar();
        expect(habs()[0]).not.toHaveProperty('dadosExtra');
    });
    it('Tecnica equipada tambem soma', () => {
        const tec = { id: 'm1', nome: 'Rajada', equipado: true, tipoMecanica: 'ataque', elemento: 'Neutro', dadosExtraQtd: 2, dadosExtraFaces: 6, dadoPorAlvo: '1d8' };
        montar({ ficha: { ataquesElementais: [tec] }, alvo: null, feed: [area(['Vilao1', true], ['Vilao2', true], ['Vilao3', true])] });
        rolar();
        expect(habs()[0].dadosExtra).toEqual([{ qtd: 2, faces: 8 }]);
    });
    it('feed tambem tem alvo com acertou ausente/null: nao conta como atingido', () => {
        const a = { tipo: 'acerto', nome: 'Heroi', ts: 1, alvosArea: [{ alvoId: 'pj:Vilao1', nome: 'Vilao1', acertou: true }, { alvoId: 'pj:Vilao2', nome: 'Vilao2' }] };
        montar({ ficha: { poderes: [poderComCampo()] }, alvo: null, feed: [a] });
        rolar();
        expect(habs()[0]).not.toHaveProperty('dadosExtra');
    });
    it('fonte sem dano proprio: em area com 3 atingidos nao traz Forca; com 1 atingido traz', () => {
        montar({ ficha: { poderes: [poderComCampo({ dadosQtd: 0 })] }, alvo: null, feed: [area(['Vilao1', true], ['Vilao2', true], ['Vilao3', true])] });
        rolar();
        expect(habs()[0].statusUsados).toEqual([]);
        expect(habs()[0].dadosExtra).toEqual([{ qtd: 4, faces: 6 }]);
        cleanup(); vi.clearAllMocks();
        calcularDano.mockReturnValue({ dano: 1, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' });
        montar({ ficha: { poderes: [poderComCampo({ dadosQtd: 0 })] }, alvo: null, feed: [area(['Vilao1', true], ['Vilao2', false])] });
        rolar();
        expect(habs()[0].statusUsados).toEqual(['forca']);
    });
});

describe('Ataque em area com dadoPorAlvo e reuso', () => {
    it('o golpe reutilizado leva o mesmo dado por alvo (mesma contagem, mesma configuracao)', () => {
        const p = poderComCampo({ reutilizacao: { porAlvos: { 2: 1 } } });
        montar({ ficha: { poderes: [p] }, alvo: null, feed: [area(['Vilao1', true], ['Vilao2', true], ['Vilao3', false])] });
        rolar();
        expect(calcularDano.mock.calls.length).toBeGreaterThanOrEqual(2);
        calcularDano.mock.calls.forEach(c => expect(c[0].configHabilidades[0].dadosExtra).toEqual([{ qtd: 2, faces: 6 }]));
        expect(enviarParaFeed.mock.calls.filter(c => c[0].tipo === 'dano').length).toBeGreaterThanOrEqual(2);
    });
    it('reuso com dado extra de chance soma ao por alvo no Poder dono', () => {
        const p = poderComCampo({ reutilizacao: { chance: 100, max: 1, extra: '1d4' } });
        montar({ ficha: { poderes: [p] }, alvo: null, feed: [area(['Vilao1', true], ['Vilao2', true])] });
        rolar();
        const extras = calcularDano.mock.calls.map(c => c[0].configHabilidades[0].dadosExtra);
        expect(extras[0]).toEqual([{ qtd: 2, faces: 6 }]);
        expect(extras).toHaveLength(2); expect(extras[1]).toEqual([{ qtd: 2, faces: 6 }, { qtd: 1, faces: 4 }]);
    });
});
