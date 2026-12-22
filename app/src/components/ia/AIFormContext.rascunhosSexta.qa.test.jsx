import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderHook, act, cleanup } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60,
    carregarChat: vi.fn(), salvarChat: vi.fn(),
    carregarEventosFeedDesde: vi.fn(), carregarTranscricoesDesde: vi.fn(),
    memorizarFato: vi.fn(), apagarFato: vi.fn(), lerUltimoResumoEm: vi.fn(), gravarUltimoResumoEm: vi.fn(),
    anexarNaFicha: vi.fn(), enviarPendente: vi.fn(), registrarDecisao: vi.fn(), reivindicarPendente: vi.fn(),
}));
const dialogos = vi.hoisted(() => ({
    avisar: vi.fn(), confirmar: vi.fn(), pedirTexto: vi.fn(), pedirTextos: vi.fn(),
}));
vi.mock('./DialogosSexta', () => ({ useDialogosSexta: () => dialogos, ModalSexta: () => null }));

import { AIFormProvider, useAIForm } from './AIFormContext';
import useStore from '../../stores/useStore';
import { chamarGemini } from '../../services/sextaFeiraIA';
import { salvarFichaSilencioso } from '../../services/firebase-sync';
import * as dados from '../../services/sextaFeiraDados';

const fichaBase = (over = {}) => ({
    bio: { raca: 'Humano', classe: 'Guerreiro' },
    vida: { base: 5000000, atual: 5000000 }, mana: { base: 50000000, atual: 50000000 },
    aura: { base: 50000000, atual: 50000000 }, chakra: { base: 50000000, atual: 50000000 },
    corpo: { base: 50000000, atual: 50000000 }, forca: { base: 1000000 },
    poderes: [], inventario: [], passivas: [], seresSelados: [], ataquesElementais: [], combate: {}, supressaoPoder: 100,
    ...over,
});
const capitulos = () => [
    { id: 1, titulo: 'Cap Um', tierList: [], arcos: [{ id: 11, titulo: 'A1', texto: 't' }] },
    { id: 2, titulo: 'Cap Dois', tierList: [{ nome: 'Ana', avatar: 'av.png', rank: 'C' }], arcos: [{ id: 21, titulo: 'A2', texto: 't' }] },
];
const wrapper = ({ children }) => <AIFormProvider>{children}</AIFormProvider>;
const montar = () => renderHook(() => useAIForm(), { wrapper });

beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    [chamarGemini, dados.anexarNaFicha, dados.enviarPendente].forEach(m => m.mockReset());
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]);
    dados.carregarTranscricoesDesde.mockResolvedValue([]);
    dados.anexarNaFicha.mockResolvedValue();
    dados.enviarPendente.mockResolvedValue({});
    dialogos.confirmar.mockResolvedValue(true);
    useStore.setState({
        meuNome: 'Mestre', minhaFicha: fichaBase(), isMestre: true, mesaId: 'M1', rascunhoSexta: null, rascunhosSexta: [], acaoRascunhoSexta: null,
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, registrosCompartilhados: false,
        sextaFeiraPendentes: {}, sextaFeiraDecisoes: {}, sextaFeiraMemoria: {},
        personagens: { Ana: fichaBase() }, resumoTurnoMapa: null, cenario: null,
        loreCapitulosPresente: capitulos(), loreCapitulosFuturo: [],
        loreCapituloAtivoId: 1, loreArcoAtivoIdPresente: 11, loreCapFuturoAtivoId: null, loreArcoAtivoIdFuturo: null,
    });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function pedir(r, chamadas, { falhar = false } = {}) {
    const resultados = [];
    chamarGemini.mockImplementation(async ({ ferramentas }) => {
        for (const [nome, args] of chamadas) resultados.push(await ferramentas.executar(nome, args));
        if (falhar) throw new Error('caiu');
        return 'Preparei.';
    });
    act(() => r.current.setMensagem('traga minhas técnicas'));
    await act(async () => { await r.current.enviarMensagem(); });
    return r.current.historico.length - 1;
}
const NOMES = ['Bola de Fogo', 'Lança Rubra', 'Sol Menor'];
const LOTE = ['propor_varias_magias', { itens: NOMES.map(nome => ({ nome, elemento: 'Fogo' })) }];
const abertos = () => useStore.getState().rascunhosSexta;
const nomes = () => abertos().map(r => r.objeto.nome);

describe('lote da Sexta-Feira → vários rascunhos na store', () => {
    it('propor_varias_magias com 3 itens deixa 3 rascunhos, um por cartão', async () => {
        const { result } = montar();
        const i = await pedir(result, [LOTE]);
        expect(nomes()).toEqual(NOMES);
        expect(abertos().every(r => r.campo === 'ataquesElementais' && r.dono === 'Mestre')).toBe(true);
        expect(abertos().map(r => r.id)).toEqual(result.current.historico[i].propostas.map(p => p.id));
    });
    it.each([[0], [1], [2]])('montar o cartão %i tira só o rascunho dele', async (k) => {
        const { result } = montar();
        const i = await pedir(result, [LOTE]);
        const id = result.current.historico[i].propostas[k].id;
        await act(async () => { await result.current.aplicarProposta(i, id); });
        expect(nomes()).toEqual(NOMES.filter((_, j) => j !== k));
    });
    it('descartar um cartão tira só o rascunho dele', async () => {
        const { result } = montar();
        const i = await pedir(result, [LOTE]);
        act(() => { result.current.descartarProposta(i, result.current.historico[i].propostas[1].id); });
        expect(nomes()).toEqual([NOMES[0], NOMES[2]]);
    });
    it('Aprovar pelo rascunho do meio monta só ele', async () => {
        const { result } = montar();
        await pedir(result, [LOTE]);
        const alvo = abertos()[1].id;
        await act(async () => { useStore.getState().setAcaoRascunhoSexta({ id: alvo, acao: 'aprovar', em: Date.now() }); });
        expect(useStore.getState().minhaFicha.ataquesElementais.map(m => m.nome)).toEqual([NOMES[1]]);
        expect(nomes()).toEqual([NOMES[0], NOMES[2]]);
        expect(useStore.getState().acaoRascunhoSexta).toBeNull();
    });
    it('aprovar todas esvazia a lista', async () => {
        const { result } = montar();
        const i = await pedir(result, [LOTE]);
        await act(async () => { await result.current.aprovarTodasPropostas(i); });
        expect(abertos()).toEqual([]);
        expect(useStore.getState().rascunhoSexta).toBeNull();
    });
    it('ajuste (substitui) num turno seguinte troca só o rascunho daquele cartão', async () => {
        const { result } = montar();
        const i = await pedir(result, [LOTE]);
        const antigo = result.current.historico[i].propostas[0].id;
        await pedir(result, [['propor_magia', { nome: 'Bola de Fogo II', elemento: 'Fogo', substitui: antigo }]]);
        expect(nomes()).toEqual([NOMES[1], NOMES[2], 'Bola de Fogo II']);
        expect(abertos().map(r => r.id)).not.toContain(antigo);
        expect(abertos()[2].versao).toBe(2);
    });
    it('ajuste no mesmo turno não deixa as duas versões', async () => {
        const { result } = montar();
        chamarGemini.mockImplementationOnce(async ({ ferramentas }) => {
            const a = await ferramentas.executar('propor_magia', { nome: 'Raio', elemento: 'Fogo' });
            await ferramentas.executar('propor_magia', { nome: 'Raio II', elemento: 'Fogo', substitui: a.id_cartao || a.id || abertos()[0].id });
            return 'Preparei.';
        });
        act(() => result.current.setMensagem('crie'));
        await act(async () => { await result.current.enviarMensagem(); });
        expect(nomes()).toEqual(['Raio II']);
    });
    it('resposta que falha tira só os rascunhos daquele turno', async () => {
        const { result } = montar();
        await pedir(result, [LOTE]);
        await pedir(result, [['propor_varias_magias', { itens: [{ nome: 'X', elemento: 'Fogo' }, { nome: 'Y', elemento: 'Fogo' }] }]], { falhar: true });
        expect(result.current.historico.at(-1).role).toBe('erro');
        expect(nomes()).toEqual(NOMES);
    });
});
