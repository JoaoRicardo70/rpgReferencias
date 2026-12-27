import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderHook, act, cleanup } from '@testing-library/react';

const banco = vi.hoisted(() => ({ modelos: {} }));
vi.mock('firebase/database', () => ({
    ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(),
    get: vi.fn(async (p) => ({ exists: () => true, val: () => (p === 'mesas/M1/registro' ? { modelos: JSON.parse(JSON.stringify(banco.modelos)) } : null) })),
}));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));
vi.mock('../../services/registro-sync', () => ({
    salvarModelo: vi.fn(async (m) => { banco.modelos[m.id] = m; return true; }),
    removerModelo: vi.fn(async (id) => { delete banco.modelos[id]; return true; }),
}));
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
import { salvarModelo, removerModelo } from '../../services/registro-sync';
import * as dados from '../../services/sextaFeiraDados';

const fichaBase = () => ({ bio: {}, vida: { base: 5000000, atual: 5000000 }, poderes: [], inventario: [], passivas: [], seresSelados: [], ataquesElementais: [], combate: {}, supressaoPoder: 100 });
const wrapper = ({ children }) => <AIFormProvider>{children}</AIFormProvider>;
const montar = () => renderHook(() => useAIForm(), { wrapper });
async function enviar(r, impl) {
    chamarGemini.mockImplementationOnce(impl);
    act(() => r.current.setMensagem('faz'));
    await act(async () => { await r.current.enviarMensagem(); });
}
const comFerramenta = (nome, args) => async ({ ferramentas }) => { await ferramentas.executar(nome, args); return 'ok'; };
const cartao = (r) => { const idx = r.current.historico.findIndex(m => m.propostas?.length); return [idx, r.current.historico[idx].propostas[0]]; };
const aplicar = async (r) => { const [i, p] = cartao(r); let ok; await act(async () => { ok = await r.current.aplicarProposta(i, p.id); }); return ok; };
const desfazer = async (r) => { const [i, p] = cartao(r); let ok; await act(async () => { ok = await r.current.desfazerProposta(i, p.id); }); return ok; };
const magia = { nome: 'Lança Gélida', elemento: 'Gelo', dadosExtraQtd: 2, dadosExtraFaces: 10, alvo: 'Supremo' };

beforeEach(() => {
    localStorage.clear(); vi.clearAllMocks(); chamarGemini.mockReset();
    banco.modelos = { mod_1: { id: 'mod_1', tipo: 'tecnica', criadoEm: 5, atualizadoEm: 5, item: { nome: 'Bola de Fogo', elemento: 'Fogo', dadosExtraQtd: 2, dadosExtraFaces: 10 } } };
    dados.carregarChat.mockResolvedValue(null); dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]); dados.carregarTranscricoesDesde.mockResolvedValue([]);
    dialogos.confirmar.mockResolvedValue(true);
    useStore.setState({
        meuNome: 'Mestre', isMestre: true, mesaId: 'M1', minhaFicha: fichaBase(), personagens: {},
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, registrosCompartilhados: false, sextaFeiraPendentes: {}, sextaFeiraDecisoes: {}, sextaFeiraMemoria: {},
        resumoTurnoMapa: null, cenario: null, loreCapitulosPresente: [], loreCapitulosFuturo: [],
    });
});
afterEach(() => cleanup());

describe('resposta cortada', () => {
    it('guarda o parcial marcado e depois o erro', async () => {
        const { result: r } = montar();
        await enviar(r, async () => { throw Object.assign(new Error('Caiu.'), { textoParcial: 'Metade da ideia' }); });
        const [ai, erro] = r.current.historico.slice(-2);
        expect(ai).toMatchObject({ role: 'ai', cortada: true });
        expect(ai.texto).toContain('Metade da ideia\n\n✂️ (A conexão caiu');
        expect(erro.role).toBe('erro');
        expect(erro.texto).toMatch(/^Caiu\..*Tentar de novo/);
    });
    it('sem parcial (ou só espaços) só o erro', async () => {
        const { result: r } = montar();
        await enviar(r, async () => { throw Object.assign(new Error('Caiu.'), { textoParcial: '  ' }); });
        expect(r.current.historico.filter(m => m.cortada)).toHaveLength(0);
        expect(r.current.historico.at(-1)).toMatchObject({ role: 'erro', texto: 'Caiu.' });
    });
});

describe('cartões do Grimório Supremo', () => {
    it('aplicar grava o modelo (não a ficha); desfazer remove', async () => {
        const { result: r } = montar();
        await enviar(r, comFerramenta('propor_magia', magia));
        expect(cartao(r)[1]).toMatchObject({ destino: 'supremo', alvo: 'Grimório Supremo' });
        expect(await aplicar(r)).toBe(true);
        expect(salvarModelo).toHaveBeenCalledTimes(1);
        expect(salvarModelo.mock.calls[0][0]).toMatchObject({ tipo: 'tecnica', item: { nome: 'Lança Gélida' } });
        expect(useStore.getState().minhaFicha.ataquesElementais).toEqual([]);
        expect(dados.anexarNaFicha).not.toHaveBeenCalled();
        const id = cartao(r)[1].gravado.modeloId;
        expect(await desfazer(r)).toBe(true);
        expect(removerModelo).toHaveBeenCalledWith(id);
        expect(cartao(r)[1].estado).toBe('nova');
    });
    it('desfazer não apaga modelo com outro criadoEm', async () => {
        const { result: r } = montar();
        await enviar(r, comFerramenta('propor_magia', magia));
        await aplicar(r);
        banco.modelos[cartao(r)[1].gravado.modeloId].criadoEm += 1;
        await desfazer(r);
        expect(removerModelo).not.toHaveBeenCalled();
        expect(cartao(r)[1].estado).toBe('nova');
    });
    it('edição: aplicar muda o modelo, desfazer restaura o antes', async () => {
        const { result: r } = montar();
        await enviar(r, comFerramenta('propor_magia', { alvo: 'Supremo', editar: 'Bola de Fogo', dadosExtraQtd: 4 }));
        expect(await aplicar(r)).toBe(true);
        expect(banco.modelos.mod_1.item.dadosExtraQtd).toBe(4);
        expect(await desfazer(r)).toBe(true);
        expect(banco.modelos.mod_1.item.dadosExtraQtd).toBe(2);
        expect(banco.modelos.mod_1.criadoEm).toBe(5);
        expect(removerModelo).not.toHaveBeenCalled();
    });
    it('edição de modelo que sumiu avisa e o cartão continua novo', async () => {
        const { result: r } = montar();
        await enviar(r, comFerramenta('propor_magia', { alvo: 'Supremo', editar: 'Bola de Fogo', dadosExtraQtd: 4 }));
        banco.modelos = {};
        expect(await aplicar(r)).toBe(false);
        expect(dialogos.avisar).toHaveBeenCalledWith(expect.stringMatching(/não está mais no Grimório Supremo/), 'erro');
        expect(cartao(r)[1].estado).toBe('nova');
    });
    it('enviar para aprovação recusa destino supremo', async () => {
        const { result: r } = montar();
        await enviar(r, comFerramenta('propor_magia', magia));
        const [i, p] = cartao(r);
        let ok; await act(async () => { ok = await r.current.enviarPropostaParaAprovacao(i, p.id); });
        expect(ok).toBe(false);
        expect(dados.enviarPendente).not.toHaveBeenCalled();
    });
});
