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

const resultados = [];
async function pedir(r, chamadas) {
    resultados.length = 0;
    chamarGemini.mockImplementation(async ({ ferramentas }) => {
        for (const [nome, args] of chamadas) resultados.push(await ferramentas.executar(nome, args));
        return 'Preparei.';
    });
    act(() => r.current.setMensagem('traga minhas técnicas'));
    await act(async () => { await r.current.enviarMensagem(); });
    return r.current.historico.length - 1;
}
const NOMES = ['Bola de Fogo', 'Lança Rubra', 'Sol Menor'];
const LOTE = ['propor_varias_magias', { itens: NOMES.map(nome => ({ nome, elemento: 'Fogo' })) }];
const estados = (r, i) => r.current.historico[i].propostas.map(p => p.estado);
const magias = () => useStore.getState().minhaFicha.ataquesElementais;
async function todas(r, i) { let n; await act(async () => { n = await r.current.aprovarTodasPropostas(i); }); return n; }

describe('aprovarTodasPropostas', () => {
    it('Mestre: aplica todas em ordem, com ids distintos mesmo com Date.now constante', async () => {
        const { result } = montar();
        const i = await pedir(result, [LOTE]);
        expect(result.current.historico[i].propostas).toHaveLength(3);
        vi.spyOn(Date, 'now').mockReturnValue(1234);
        expect(await todas(result, i)).toBe(3);
        expect(magias().map(m => m.nome)).toEqual(NOMES);
        expect(new Set(magias().map(m => m.id)).size).toBe(3);
        expect(estados(result, i)).toEqual(['aplicada', 'aplicada', 'aplicada']);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(3);
        expect(dados.enviarPendente).not.toHaveBeenCalled();
    });
    it('cada cartão pode ser desfeito sozinho depois', async () => {
        const { result } = montar();
        const i = await pedir(result, [LOTE]);
        vi.spyOn(Date, 'now').mockReturnValue(1234);
        await todas(result, i);
        await act(async () => { await result.current.desfazerProposta(i, result.current.historico[i].propostas[1].id); });
        expect(magias().map(m => m.nome)).toEqual([NOMES[0], NOMES[2]]);
    });
    it('jogador: envia cada cartão ao Mestre e não grava', async () => {
        useStore.setState({ isMestre: false, meuNome: 'Ana' });
        const { result } = montar();
        const i = await pedir(result, [LOTE]);
        expect(await todas(result, i)).toBe(3);
        expect(dados.enviarPendente.mock.calls.map(c => c[1].objeto.nome)).toEqual(NOMES);
        expect(estados(result, i)).toEqual(['enviada', 'enviada', 'enviada']);
        expect(magias()).toHaveLength(0);
    });
    it('falha no envio de um não para os outros nem conta', async () => {
        useStore.setState({ isMestre: false, meuNome: 'Ana' });
        dados.enviarPendente.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('rede'));
        const { result } = montar();
        const i = await pedir(result, [LOTE]);
        expect(await todas(result, i)).toBe(2);
        expect(estados(result, i)).toEqual(['enviada', 'nova', 'enviada']);
    });
    it('pula cartões já aplicados ou descartados', async () => {
        const { result } = montar();
        const i = await pedir(result, [LOTE]);
        const ids = result.current.historico[i].propostas.map(p => p.id);
        await act(async () => { await result.current.aplicarProposta(i, ids[0]); });
        act(() => { result.current.descartarProposta(i, ids[1]); });
        expect(await todas(result, i)).toBe(1);
        expect(magias().map(m => m.nome)).toEqual([NOMES[0], NOMES[2]]);
        expect(estados(result, i)).toEqual(['aplicada', 'descartada', 'aplicada']);
        expect(await todas(result, i)).toBe(0);
    });
    it('chamada concorrente devolve 0 e não duplica; depois libera', async () => {
        const { result } = montar();
        const i = await pedir(result, [LOTE]);
        let r;
        await act(async () => { r = await Promise.all([result.current.aprovarTodasPropostas(i), result.current.aprovarTodasPropostas(i)]); });
        expect(r).toEqual([3, 0]);
        expect(magias()).toHaveLength(3);
        expect(await todas(result, i)).toBe(0);
    });
    it('índice inexistente → 0', async () => {
        const { result } = montar();
        expect(await todas(result, 99)).toBe(0);
    });
});

describe('lote pela conversa', () => {
    it.each([[true], [false]])('Dados da mesa = %s: equilibrio em cartoes só com os dados ligados', async (mesa) => {
        localStorage.setItem('rpgSextaFeira_preferencias', JSON.stringify({ mesa }));
        const { result } = montar();
        // custo/dados absurdos geram aviso de equilíbrio
        await pedir(result, [['propor_varias_habilidades', { itens: [{ nome: 'Fim do Mundo', categoria: 'habilidade', dadosQtd: 999, dadosFaces: 1000, custoPercentual: 0 }] }]]);
        const [res] = resultados;
        expect(res.ok).toBe(true);
        expect('equilibrio' in res.cartoes[0]).toBe(mesa);
        expect('equilibrio' in res).toBe(false);
    });
    // Sem "Dados da mesa", a dica "Use listar_personagens." (ferramenta desligada) não pode voltar no resultado.
    it('Dados da mesa desligado: nenhum lote falhou → erro sem a dica em NENHUM item', async () => {
        localStorage.setItem('rpgSextaFeira_preferencias', JSON.stringify({ mesa: false }));
        const { result } = montar();
        await pedir(result, [['propor_varias_magias', { alvo: 'Zzz', itens: [{ nome: 'A', elemento: 'Fogo' }, { nome: 'B', elemento: 'Fogo' }] }]]);
        expect(resultados[0].erro).toBeTruthy();
        expect(resultados[0].erro).not.toContain('listar_personagens');
    });
    it('Dados da mesa desligado: erro parcial sai sem a dica', async () => {
        localStorage.setItem('rpgSextaFeira_preferencias', JSON.stringify({ mesa: false }));
        const { result } = montar();
        await pedir(result, [['propor_varias_magias', { itens: [{ nome: 'A', elemento: 'Fogo' }, { nome: 'B', elemento: 'Fogo', alvo: 'Zzz' }] }]]);
        expect(resultados[0].cartoes[1].erro).toMatch(/Não encontrei/);
        expect(resultados[0].cartoes[1].erro).not.toContain('listar_personagens');
    });
});
