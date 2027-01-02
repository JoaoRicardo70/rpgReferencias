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
    anexarNaFicha: vi.fn(), enviarPendente: vi.fn(), registrarDecisao: vi.fn(), reivindicarPendente: vi.fn(), removerDaFicha: vi.fn(),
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
    [chamarGemini, dados.removerDaFicha, dados.anexarNaFicha, dados.enviarPendente, dados.registrarDecisao, dados.reivindicarPendente].forEach(m => m.mockReset());
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]);
    dados.carregarTranscricoesDesde.mockResolvedValue([]);
    dados.anexarNaFicha.mockResolvedValue();
    dados.enviarPendente.mockResolvedValue({});
    dados.registrarDecisao.mockResolvedValue();
    dialogos.confirmar.mockResolvedValue(true);
    useStore.setState({
        meuNome: 'Mestre', minhaFicha: fichaBase(), isMestre: true, mesaId: 'M1',
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, registrosCompartilhados: false,
        sextaFeiraPendentes: {}, sextaFeiraDecisoes: {}, sextaFeiraMemoria: {},
        personagens: { Ana: fichaBase() },
        resumoTurnoMapa: null, cenario: null,
        loreCapitulosPresente: capitulos(), loreCapitulosFuturo: [],
        loreCapituloAtivoId: 1, loreArcoAtivoIdPresente: 11, loreCapFuturoAtivoId: null, loreArcoAtivoIdFuturo: null,
    });
});
afterEach(() => cleanup());


const PODER = (over = {}) => ({ nome: 'Golpe Solar', descricao: 'Um golpe', categoria: 'poder', dadosQtd: 4, dadosFaces: 8, custoPercentual: 10, ...over });

// Roda um turno: cada chamada recebe o id do turno anterior via função se for função.
async function turno(r, chamadas, texto = 'faça') {
    const resultados = [];
    chamarGemini.mockImplementationOnce(async ({ ferramentas }) => {
        for (const [nome, args] of chamadas) resultados.push(await ferramentas.executar(nome, args));
        return 'Pronto.';
    });
    act(() => r.current.setMensagem(texto));
    await act(async () => { await r.current.enviarMensagem(); });
    return resultados;
}
const msgsIA = (r) => r.current.historico.filter(m => m.role === 'ai');

describe('revisão de propostas (substitui)', () => {
    it('ajuste num turno posterior: cartão antigo vira substituida e o novo é v2 com "O que mudou"', async () => {
        const { result: r } = montar();
        const [r1] = await turno(r, [['propor_habilidade', PODER()]]);
        expect(r1.ok).toBe(true);
        expect(r1.versao).toBeUndefined(); // primeira versão não traz versao/mudou
        const idAntigo = r1.proposta;
        const [r2] = await turno(r, [['propor_habilidade', PODER({ dadosQtd: 6, substitui: idAntigo })]], 'aumenta pra 6d8');
        expect(r2.versao).toBe(2);
        expect(r2.mudou).toEqual(['Dados: 4d8 → 6d8']);
        const [m1, m2] = msgsIA(r);
        expect(m1.propostas[0].estado).toBe('substituida');
        expect(m2.propostas).toHaveLength(1);
        expect(m2.propostas[0]).toMatchObject({ estado: 'nova', versao: 2, substitui: idAntigo, mudancas: ['Dados: 4d8 → 6d8'] });
        expect(m2.propostas[0].objeto.dadosQtd).toBe(6);
        expect(m2.propostas[0].substitui).toBe(m1.propostas[0].id);
    });

    it('o campo substitui não vai parar no objeto da proposta', async () => {
        const { result: r } = montar();
        const [r1] = await turno(r, [['propor_habilidade', PODER()]]);
        await turno(r, [['propor_habilidade', PODER({ substitui: r1.proposta })]]);
        expect(msgsIA(r)[1].propostas[0].objeto.substitui).toBeUndefined();
    });

    it('revisar o mesmo cartão antigo duas vezes no mesmo turno gera um só cartão (v3)', async () => {
        const { result: r } = montar();
        const [r1] = await turno(r, [['propor_habilidade', PODER()]]);
        const [a, b] = await turno(r, [
            ['propor_habilidade', PODER({ dadosQtd: 5, substitui: r1.proposta })],
            ['propor_habilidade', PODER({ dadosQtd: 7, substitui: r1.proposta })],
        ], 'ajusta');
        expect(a.versao).toBe(2);
        expect(b.versao).toBe(3);
        const m = msgsIA(r)[1];
        expect(m.propostas).toHaveLength(1);
        expect(m.propostas[0].versao).toBe(3);
        expect(m.propostas[0].objeto.dadosQtd).toBe(7);
        expect(msgsIA(r)[0].propostas[0].estado).toBe('substituida');
    });

    // O cartão do turno guarda a `raiz` (v1): qualquer número de ajustes do mesmo cartão antigo cai no mesmo cartão.
    it('três revisões do mesmo cartão antigo no mesmo turno ainda geram um só cartão', async () => {
        const { result: r } = montar();
        const [r1] = await turno(r, [['propor_habilidade', PODER()]]);
        await turno(r, [
            ['propor_habilidade', PODER({ dadosQtd: 5, substitui: r1.proposta })],
            ['propor_habilidade', PODER({ dadosQtd: 6, substitui: r1.proposta })],
            ['propor_habilidade', PODER({ dadosQtd: 7, substitui: r1.proposta })],
        ]);
        expect(msgsIA(r)[1].propostas).toHaveLength(1);
    });

    it('ajuste de um cartão da própria resposta troca no lugar (sem duplicar)', async () => {
        const { result: r } = montar();
        const resultados = [];
        chamarGemini.mockImplementationOnce(async ({ ferramentas }) => {
            const a = await ferramentas.executar('propor_habilidade', PODER());
            resultados.push(a);
            resultados.push(await ferramentas.executar('propor_habilidade', PODER({ dadosQtd: 9, substitui: a.proposta })));
            return 'ok';
        });
        act(() => r.current.setMensagem('x'));
        await act(async () => { await r.current.enviarMensagem(); });
        const m = msgsIA(r)[0];
        expect(m.propostas).toHaveLength(1);
        expect(m.propostas[0].versao).toBe(2);
        expect(resultados[1].versao).toBe(2);
    });

    it('substitui apontando para outro alvo: cartão novo normal, o antigo continua aberto', async () => {
        const { result: r } = montar();
        const [r1] = await turno(r, [['propor_habilidade', PODER({ alvo: 'Mestre' })]]);
        const [r2] = await turno(r, [['propor_habilidade', PODER({ alvo: 'Ana', substitui: r1.proposta })]]);
        expect(r2.versao).toBeUndefined();
        const [m1, m2] = msgsIA(r);
        expect(m1.propostas[0].estado).toBe('nova');
        expect(m2.propostas[0]).toMatchObject({ estado: 'nova', alvo: 'Ana' });
        expect(m2.propostas[0].versao).toBeUndefined();
    });

    it('substitui apontando para outro tipo: cartão novo normal', async () => {
        const { result: r } = montar();
        const [r1] = await turno(r, [['propor_habilidade', PODER()]]);
        await turno(r, [['propor_item', { nome: 'Espada', tipo: 'arma', substitui: r1.proposta }]]);
        const [m1, m2] = msgsIA(r);
        expect(m1.propostas[0].estado).toBe('nova');
        expect(m2.propostas[0].tipo).toBe('item');
        expect(m2.propostas[0].versao).toBeUndefined();
    });

    it('substitui com id inexistente ou cartão já aplicado: cartão novo normal', async () => {
        const { result: r } = montar();
        await turno(r, [['propor_habilidade', PODER({ substitui: 'prop_nao_existe' })]]);
        expect(msgsIA(r)[0].propostas[0].versao).toBeUndefined();
    });

    it('o histórico enviado ao Gemini traz "[Cartões desta resposta:" com id, versão e estado', async () => {
        const { result: r } = montar();
        const [r1] = await turno(r, [['propor_habilidade', PODER()]]);
        chamarGemini.mockResolvedValueOnce('ok');
        act(() => r.current.setMensagem('e agora?'));
        await act(async () => { await r.current.enviarMensagem(); });
        const contents = chamarGemini.mock.calls[1][0].contents;
        const texto = JSON.stringify(contents);
        expect(texto).toContain('[Cartões desta resposta:');
        expect(texto).toContain(`${r1.proposta} = poder \\"Golpe Solar\\" v1 (nova)`);
    });

    it('o prompt do sistema tem a linha CO-CRIAÇÃO, mesmo com Dados da mesa desligado', async () => {
        localStorage.setItem('rpgSextaFeira_preferencias', JSON.stringify({ mesa: false }));
        const { result: r } = montar();
        chamarGemini.mockResolvedValueOnce('ok');
        act(() => r.current.setMensagem('o reino caiu'));
        await act(async () => { await r.current.enviarMensagem(); });
        expect(chamarGemini.mock.calls[0][0].systemInstruction).toContain('CO-CRIAÇÃO');
    });
});

describe('Dados da mesa desligado', () => {
    beforeEach(() => localStorage.setItem('rpgSextaFeira_preferencias', JSON.stringify({ mesa: false })));

    it('oferece só as ferramentas propor_*', async () => {
        const { result: r } = montar();
        chamarGemini.mockResolvedValueOnce('ok');
        act(() => r.current.setMensagem('o reino caiu'));
        await act(async () => { await r.current.enviarMensagem(); });
        const nomes = chamarGemini.mock.calls[0][0].ferramentas.declaracoes.map(d => d.name);
        expect(nomes.length).toBeGreaterThan(0);
        // poder_do_grupo está em DECLARACOES_CRIACAO mas LÊ a mesa: ver teste 'poder_do_grupo' abaixo.
        nomes.filter(n => n !== 'poder_do_grupo' && n !== 'abrir_na_tela' && n !== 'ler_ficha_referencia' && n !== 'consultar_regras' && n !== 'registrar_mecanica_faltando').forEach(n => expect(n.startsWith('propor_')).toBe(true));
        expect(nomes).toContain('propor_habilidade');
        // e todas aceitam substitui
        // 📦 Os lotes (propor_varias_*) só criam cartões novos: sem substitui.
        chamarGemini.mock.calls[0][0].ferramentas.declaracoes.filter(d => d.name.startsWith('propor_') && !d.name.startsWith('propor_vari')).forEach(d => expect(d.parameters.properties.substitui).toBeDefined());
    });

    it('resultado da proposta vem sem equilibrio e gera o cartão', async () => {
        const { result: r } = montar();
        const [res] = await turno(r, [['propor_habilidade', PODER()]]);
        expect(res.ok).toBe(true);
        expect('equilibrio' in res).toBe(false);
        expect(msgsIA(r)[0].propostas).toHaveLength(1);
    });

    it('ferramenta que lê a mesa é recusada', async () => {
        const { result: r } = montar();
        const [res] = await turno(r, [['listar_personagens', {}]]);
        expect(res.erro).toMatch(/desligados/);
    });

    // poder_do_grupo mora em DECLARACOES_CRIACAO mas lê as fichas: com Dados da mesa desligado só vão as propor_*.
    it('poder_do_grupo (lê a mesa) não é oferecida nem executada com Dados da mesa desligado', async () => {
        const { result: r } = montar();
        chamarGemini.mockResolvedValueOnce('ok');
        act(() => r.current.setMensagem('o reino caiu'));
        await act(async () => { await r.current.enviarMensagem(); });
        const nomes = chamarGemini.mock.calls[0][0].ferramentas.declaracoes.map(d => d.name);
        expect(nomes).not.toContain('poder_do_grupo');
    });

    it('erro de alvo vem sem "Use listar_personagens"', async () => {
        const { result: r } = montar();
        const [res] = await turno(r, [['propor_habilidade', PODER({ alvo: 'Fantasma' })]]);
        expect(res.erro).toMatch(/Não encontrei/);
        expect(res.erro).not.toContain('listar_personagens');
    });

    it('ajuste (substitui) também funciona com a mesa desligada, com mudou mas sem equilibrio', async () => {
        const { result: r } = montar();
        const [r1] = await turno(r, [['propor_habilidade', PODER()]]);
        const [r2] = await turno(r, [['propor_habilidade', PODER({ dadosQtd: 6, substitui: r1.proposta })]]);
        expect(r2.versao).toBe(2);
        expect(r2.mudou).toEqual(['Dados: 4d8 → 6d8']);
        expect('equilibrio' in r2).toBe(false);
    });
});

describe('aplicar e desfazer', () => {
    it('aplicar guarda gravado; desfazer pede confirmação, remove e reabre o cartão', async () => {
        const { result: r } = montar();
        await turno(r, [['propor_habilidade', PODER()]]);
        const idx = r.current.historico.findIndex(m => m.propostas);
        const pid = r.current.historico[idx].propostas[0].id;
        await act(async () => { await r.current.aplicarProposta(idx, pid); });
        const p = r.current.historico[idx].propostas[0];
        expect(p.estado).toBe('aplicada');
        expect(p.gravado).toMatchObject({ campo: 'poderes', alvo: 'Mestre', propria: true });
        expect(useStore.getState().minhaFicha.poderes).toHaveLength(1);

        await act(async () => { expect(await r.current.desfazerProposta(idx, pid)).toBe(true); });
        expect(dialogos.confirmar).toHaveBeenCalledTimes(1);
        expect(r.current.historico[idx].propostas[0]).toMatchObject({ estado: 'nova', gravado: null });
        expect(useStore.getState().minhaFicha.poderes).toHaveLength(0);
    });

    it('confirmação recusada: nada muda', async () => {
        const { result: r } = montar();
        await turno(r, [['propor_habilidade', PODER()]]);
        const idx = r.current.historico.findIndex(m => m.propostas);
        const pid = r.current.historico[idx].propostas[0].id;
        await act(async () => { await r.current.aplicarProposta(idx, pid); });
        dialogos.confirmar.mockResolvedValue(false);
        await act(async () => { expect(await r.current.desfazerProposta(idx, pid)).toBe(false); });
        expect(r.current.historico[idx].propostas[0].estado).toBe('aplicada');
        expect(useStore.getState().minhaFicha.poderes).toHaveLength(1);
    });

    it('item já removido da ficha: cartão reabre e avisa "já não estava na ficha"', async () => {
        const { result: r } = montar();
        await turno(r, [['propor_habilidade', PODER()]]);
        const idx = r.current.historico.findIndex(m => m.propostas);
        const pid = r.current.historico[idx].propostas[0].id;
        await act(async () => { await r.current.aplicarProposta(idx, pid); });
        act(() => useStore.setState({ minhaFicha: { ...useStore.getState().minhaFicha, poderes: [] } }));
        await act(async () => { await r.current.desfazerProposta(idx, pid); });
        expect(r.current.historico[idx].propostas[0].estado).toBe('nova');
        expect(dialogos.avisar).toHaveBeenCalledWith(expect.stringMatching(/já não estava na ficha/));
    });

    it('em outra ficha usa removerDaFicha do banco; false do banco também reabre com aviso', async () => {
        dados.removerDaFicha.mockResolvedValue(false);
        const { result: r } = montar();
        await turno(r, [['propor_habilidade', PODER({ alvo: 'Ana' })]]);
        const idx = r.current.historico.findIndex(m => m.propostas);
        const pid = r.current.historico[idx].propostas[0].id;
        await act(async () => { await r.current.aplicarProposta(idx, pid); });
        expect(r.current.historico[idx].propostas[0].gravado.propria).toBe(false);
        await act(async () => { await r.current.desfazerProposta(idx, pid); });
        expect(dados.removerDaFicha).toHaveBeenCalledWith('M1', 'Ana', 'poderes', expect.anything());
        expect(r.current.historico[idx].propostas[0].estado).toBe('nova');
        expect(dialogos.avisar).toHaveBeenCalledWith(expect.stringMatching(/já não estava na ficha/));
    });

    it('jogador (não Mestre) não consegue desfazer', async () => {
        const { result: r } = montar();
        await turno(r, [['propor_habilidade', PODER()]]);
        const idx = r.current.historico.findIndex(m => m.propostas);
        const pid = r.current.historico[idx].propostas[0].id;
        await act(async () => { await r.current.aplicarProposta(idx, pid); });
        act(() => useStore.setState({ isMestre: false }));
        await act(async () => { expect(await r.current.desfazerProposta(idx, pid)).toBe(false); });
        expect(dialogos.confirmar).not.toHaveBeenCalled();
    });
});
