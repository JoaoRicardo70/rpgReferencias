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
    carregarChat: vi.fn(), salvarChat: vi.fn(), carregarEventosFeedDesde: vi.fn(), carregarTranscricoesDesde: vi.fn(),
    memorizarFato: vi.fn(), apagarFato: vi.fn(), lerUltimoResumoEm: vi.fn(), gravarUltimoResumoEm: vi.fn(),
    anexarNaFicha: vi.fn(), enviarPendente: vi.fn(), registrarDecisao: vi.fn(), reivindicarPendente: vi.fn(), removerDaFicha: vi.fn(), editarNaFichaRemota: vi.fn(),
}));
const dialogos = vi.hoisted(() => ({ avisar: vi.fn(), confirmar: vi.fn(), pedirTexto: vi.fn(), pedirTextos: vi.fn() }));
vi.mock('./DialogosSexta', () => ({ useDialogosSexta: () => dialogos, ModalSexta: () => null }));

import { AIFormProvider, useAIForm } from './AIFormContext';
import useStore from '../../stores/useStore';
import { chamarGemini } from '../../services/sextaFeiraIA';
import * as dados from '../../services/sextaFeiraDados';

const poder = { id: 'p1', nome: 'Golpe Solar', categoria: 'habilidade', dadosQtd: 4, dadosFaces: 8, custoPercentual: 10, ativa: true, usosRestantes: 2, imagemUrl: 'img.png' };
const fichaBase = (over = {}) => ({
    bio: { raca: 'Humano', classe: 'Guerreiro' }, vida: { base: 5000000, atual: 5000000 }, mana: { base: 50000000, atual: 50000000 },
    aura: { base: 50000000, atual: 50000000 }, chakra: { base: 50000000, atual: 50000000 }, corpo: { base: 50000000, atual: 50000000 }, forca: { base: 1000000 },
    poderes: [], inventario: [], passivas: [], seresSelados: [], ataquesElementais: [], combate: {}, supressaoPoder: 100, ...over,
});
const wrapper = ({ children }) => <AIFormProvider>{children}</AIFormProvider>;
const montar = () => renderHook(() => useAIForm(), { wrapper });
async function turno(r, chamadas, texto = 'edita') {
    const out = [];
    chamarGemini.mockImplementationOnce(async ({ ferramentas }) => { for (const [n, a] of chamadas) out.push(await ferramentas.executar(n, a)); return 'ok'; });
    act(() => r.current.setMensagem(texto));
    await act(async () => { await r.current.enviarMensagem(); });
    return out;
}
const msgsIA = (r) => r.current.historico.filter(m => m.role === 'ai');

beforeEach(() => {
    localStorage.clear(); vi.clearAllMocks();
    [chamarGemini, ...Object.values(dados).filter(v => typeof v === 'function' && v.mockReset)].forEach(m => m.mockReset());
    dados.carregarChat.mockResolvedValue(null); dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]); dados.carregarTranscricoesDesde.mockResolvedValue([]);
    dados.enviarPendente.mockResolvedValue({}); dados.registrarDecisao.mockResolvedValue(); dados.editarNaFichaRemota.mockResolvedValue(true);
    dialogos.confirmar.mockResolvedValue(true);
    useStore.setState({
        meuNome: 'Mestre', isMestre: true, mesaId: 'M1', minhaFicha: fichaBase({ poderes: [{ ...poder }] }),
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, registrosCompartilhados: false, sextaFeiraPendentes: {}, sextaFeiraDecisoes: {}, sextaFeiraMemoria: {},
        personagens: { Ana: fichaBase({ poderes: [{ ...poder, id: 'a1' }] }) }, resumoTurnoMapa: null, cenario: null,
        loreCapitulosPresente: [{ id: 1, titulo: 'C', tierList: [], arcos: [{ id: 11, titulo: 'A', texto: 't' }] }], loreCapitulosFuturo: [],
        loreCapituloAtivoId: 1, loreArcoAtivoIdPresente: 11, loreCapFuturoAtivoId: null, loreArcoAtivoIdFuturo: null,
    });
});
afterEach(() => cleanup());

describe('AIFormContext - edição', () => {
    it('proposta traz edicao; aplicar grava depois na própria ficha mantendo estado; desfazer restaura antes', async () => {
        const { result: r } = montar();
        const [t] = await turno(r, [['propor_habilidade', { editar: 'Golpe Solar', dadosQtd: 6 }]]);
        expect(t.ok).toBe(true);
        const p = msgsIA(r)[0].propostas[0];
        expect(p.edicao).toMatchObject({ id: 'p1', campo: 'poderes', chaves: ['dadosQtd', 'dadosFaces'] });
        expect(useStore.getState().minhaFicha.poderes[0].dadosQtd).toBe(4); // nada gravado ainda
        let ok; await act(async () => { ok = await r.current.aplicarProposta(r.current.historico.findIndex(m => m.propostas?.length), p.id); });
        expect(ok).toBe(true);
        const idx = r.current.historico.findIndex(m => m.propostas?.length);
        let it0 = useStore.getState().minhaFicha.poderes[0];
        expect(it0).toMatchObject({ dadosQtd: 6, dadosFaces: 8, ativa: true, usosRestantes: 2, imagemUrl: 'img.png', editadoEm: expect.any(Number) });
        expect(useStore.getState().minhaFicha.poderes).toHaveLength(1);
        expect(r.current.historico[idx].propostas[0]).toMatchObject({ estado: 'aplicada', gravado: { edicao: true } });
        // usuário mexe no estado depois: desfazer não pode mexer em usosRestantes
        act(() => { useStore.getState().updateFicha(f => { f.poderes[0].usosRestantes = 0; }); });
        await act(async () => { await r.current.desfazerProposta(idx, p.id); });
        it0 = useStore.getState().minhaFicha.poderes[0];
        expect(it0).toMatchObject({ dadosQtd: 4, dadosFaces: 8, usosRestantes: 0, ativa: true });
        expect(r.current.historico[idx].propostas[0].estado).toBe('nova');
        expect(dados.anexarNaFicha).not.toHaveBeenCalled();
        expect(dados.removerDaFicha).not.toHaveBeenCalled();
    });
    it('Mestre edita ficha de outro: serviço remoto com depois; desfazer com antes', async () => {
        const { result: r } = montar();
        await turno(r, [['propor_habilidade', { editar: 'Golpe Solar', alvo: 'Ana', dadosQtd: 7 }]]);
        const idx = r.current.historico.findIndex(m => m.propostas?.length);
        const p = r.current.historico[idx].propostas[0];
        await act(async () => { await r.current.aplicarProposta(idx, p.id); });
        expect(dados.editarNaFichaRemota).toHaveBeenLastCalledWith('M1', 'Ana', 'poderes', 'a1', p.edicao.depois, p.edicao.chaves);
        await act(async () => { await r.current.desfazerProposta(idx, p.id); });
        expect(dados.editarNaFichaRemota).toHaveBeenLastCalledWith('M1', 'Ana', 'poderes', 'a1', p.edicao.antes, p.edicao.chaves);
        expect(p.edicao.antes.dadosQtd).toBe(4);
    });
    it('aplicar com item removido da ficha -> erro, cartão continua nova', async () => {
        const { result: r } = montar();
        await turno(r, [['propor_habilidade', { editar: 'Golpe Solar', dadosQtd: 6 }]]);
        const idx = r.current.historico.findIndex(m => m.propostas?.length);
        const p = r.current.historico[idx].propostas[0];
        act(() => { useStore.getState().updateFicha(f => { f.poderes = []; }); });
        let ok; await act(async () => { ok = await r.current.aplicarProposta(idx, p.id); });
        expect(ok).toBe(false);
        expect(dialogos.avisar).toHaveBeenCalledWith(expect.stringMatching(/não está mais na ficha/), 'erro');
        expect(r.current.historico[idx].propostas[0].estado).toBe('nova');
    });
    it('jogador envia edicao para aprovação', async () => {
        useStore.setState({ isMestre: false, meuNome: 'Ana', minhaFicha: fichaBase({ poderes: [{ ...poder }] }) });
        const { result: r } = montar();
        await turno(r, [['propor_habilidade', { editar: 'p1', custoPercentual: 20 }]]);
        const idx = r.current.historico.findIndex(m => m.propostas?.length);
        const p = r.current.historico[idx].propostas[0];
        await act(async () => { await r.current.enviarPropostaParaAprovacao(idx, p.id); });
        expect(dados.enviarPendente).toHaveBeenCalledWith('M1', expect.objectContaining({ edicao: p.edicao, solicitante: 'Ana', alvo: 'Ana' }));
        expect(r.current.historico[idx].propostas[0].estado).toBe('enviada');
    });
    it('criação normal envia edicao: null (não força campo)', async () => {
        useStore.setState({ isMestre: false, meuNome: 'Ana', minhaFicha: fichaBase() });
        const { result: r } = montar();
        await turno(r, [['propor_habilidade', { nome: 'Novo', categoria: 'habilidade' }]]);
        const idx = r.current.historico.findIndex(m => m.propostas?.length);
        await act(async () => { await r.current.enviarPropostaParaAprovacao(idx, r.current.historico[idx].propostas[0].id); });
        expect(dados.enviarPendente.mock.calls[0][1].edicao).toBeNull();
    });
    it('ver_item_da_ficha via contexto devolve item', async () => {
        const { result: r } = montar();
        const [v] = await turno(r, [['ver_item_da_ficha', { tipo: 'habilidade', item: 'Golpe Solar' }]]);
        expect(v.item).toMatchObject({ id: 'p1', nome: 'Golpe Solar' });
        expect(v.item.ativa).toBeUndefined();
    });
});
