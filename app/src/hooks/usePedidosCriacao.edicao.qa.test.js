import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));
vi.mock('../services/sextaFeiraDados', () => ({
    anexarNaFicha: vi.fn(), removerDaFicha: vi.fn(), enviarPendente: vi.fn(), registrarDecisao: vi.fn(), reivindicarPendente: vi.fn(), editarNaFichaRemota: vi.fn(),
}));

import usePedidosCriacao from './usePedidosCriacao';
import useStore from '../stores/useStore';
import { salvarFichaSilencioso } from '../services/firebase-sync';
import * as dados from '../services/sextaFeiraDados';

const dialogos = { avisar: vi.fn(), confirmar: vi.fn() };
const montar = () => renderHook(() => usePedidosCriacao(dialogos));
const poder = { id: 'p1', nome: 'Golpe', categoria: 'habilidade', dadosQtd: 4, dadosFaces: 8, custoPercentual: 5, ativa: true, usosRestantes: 3 };

beforeEach(() => {
    vi.clearAllMocks();
    Object.values(dados).forEach(m => m.mockReset());
    dados.enviarPendente.mockResolvedValue({}); dados.registrarDecisao.mockResolvedValue(); dados.editarNaFichaRemota.mockResolvedValue(true);
    dialogos.confirmar.mockResolvedValue(true);
    useStore.setState({
        meuNome: 'Mestre', isMestre: true, mesaId: 'M1',
        minhaFicha: { poderes: [{ ...poder, id: 'm1', nome: 'Meu' }], ataquesElementais: [], inventario: [] },
        personagens: { Ana: { poderes: [{ ...poder }], ataquesElementais: [], inventario: [] } }, sextaFeiraPendentes: {},
    });
});
afterEach(() => cleanup());

describe('editarNaFicha', () => {
    it('própria ficha: aplica só as chaves, mantém estado, editadoEm, salva', async () => {
        const { result } = montar();
        let r; await act(async () => { r = await result.current.editarNaFicha({ campo: 'poderes', id: 'm1', alvo: 'Mestre', valores: { dadosQtd: 9 }, chaves: ['dadosQtd', 'id', 'ativa'] }); });
        expect(r).toMatchObject({ campo: 'poderes', id: 'm1', propria: true, edicao: true });
        const it0 = useStore.getState().minhaFicha.poderes[0];
        expect(it0).toMatchObject({ id: 'm1', dadosQtd: 9, dadosFaces: 8, ativa: true, usosRestantes: 3, editadoEm: expect.any(Number) });
        expect(salvarFichaSilencioso).toHaveBeenCalled();
        expect(dados.editarNaFichaRemota).not.toHaveBeenCalled();
    });
    it('própria ficha: item ausente -> false, nada salvo', async () => {
        const { result } = montar();
        let r; await act(async () => { r = await result.current.editarNaFicha({ campo: 'poderes', id: 'nao', alvo: 'Mestre', valores: {}, chaves: ['nome'] }); });
        expect(r).toBe(false); expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('outro jogador: usa serviço remoto; false se não achou', async () => {
        const { result } = montar();
        let r; await act(async () => { r = await result.current.editarNaFicha({ campo: 'poderes', id: 'p1', alvo: 'Ana', valores: { nome: 'X' }, chaves: ['nome'] }); });
        expect(dados.editarNaFichaRemota).toHaveBeenCalledWith('M1', 'Ana', 'poderes', 'p1', { nome: 'X' }, ['nome']);
        expect(r).toMatchObject({ propria: false, edicao: true });
        dados.editarNaFichaRemota.mockResolvedValue(false);
        await act(async () => { r = await result.current.editarNaFicha({ campo: 'poderes', id: 'p1', alvo: 'Ana', valores: {}, chaves: ['nome'] }); });
        expect(r).toBe(false);
    });
    it('campo inválido / id nulo lança', async () => {
        const { result } = montar();
        await expect(result.current.editarNaFicha({ campo: 'bio', id: 'p1', alvo: 'Ana', valores: {}, chaves: [] })).rejects.toThrow();
        await expect(result.current.editarNaFicha({ campo: 'poderes', id: null, alvo: 'Ana', valores: {}, chaves: [] })).rejects.toThrow();
    });
});

describe('aprovarPendente de edição', () => {
    const pedido = (over = {}) => ({
        tipo: 'poder', alvo: 'Ana', solicitante: 'Ana', em: 1, avisos: [],
        objeto: { ...poder, dadosQtd: 6 },
        edicao: { id: 'p1', campo: 'poderes', nome: 'FORJADO', chaves: ['dadosQtd', 'id', 'usosRestantes', 'racasAcesso'], antes: { dadosQtd: 'FORJ' }, depois: { id: 'HACK' } },
        ...over,
    });
    it('grava o depois VERIFICADO (sem chaves forjadas) e não cria item novo', async () => {
        useStore.setState({ sextaFeiraPendentes: { x: pedido({ objeto: { ...poder, dadosQtd: 6, usosRestantes: 99, id: 'HACK' } }) } });
        dados.reivindicarPendente.mockResolvedValue(useStore.getState().sextaFeiraPendentes.x);
        const { result } = montar();
        let ok; await act(async () => { ok = await result.current.aprovarPendente('x'); });
        expect(ok).toBe(true);
        expect(dados.anexarNaFicha).not.toHaveBeenCalled();
        const [mesa, alvo, campo, id, valores, chaves] = dados.editarNaFichaRemota.mock.calls[0];
        expect([mesa, alvo, campo, id]).toEqual(['M1', 'Ana', 'poderes', 'p1']);
        expect(chaves).toContain('dadosQtd');
        ['id', 'usosRestantes', 'racasAcesso'].forEach(k => expect(chaves).not.toContain(k));
        expect(valores.dadosQtd).toBe(6);
        expect(JSON.stringify(valores)).not.toMatch(/HACK|FORJ|99/);
        expect(dados.registrarDecisao).toHaveBeenCalledWith('M1', expect.objectContaining({ aprovado: true }));
    });
    it('item sumiu da ficha: erro, não reivindica', async () => {
        useStore.setState({ personagens: { Ana: { poderes: [], ataquesElementais: [], inventario: [] } }, sextaFeiraPendentes: { x: pedido() } });
        const { result } = montar();
        let ok; await act(async () => { ok = await result.current.aprovarPendente('x'); });
        expect(ok).toBe(false);
        expect(dialogos.avisar).toHaveBeenCalledWith(expect.stringMatching(/não está mais/), 'erro');
        expect(dados.reivindicarPendente).not.toHaveBeenCalled();
    });
    it('nada difere: erro', async () => {
        useStore.setState({ sextaFeiraPendentes: { x: pedido({ objeto: { ...poder } }) } });
        const { result } = montar();
        let ok; await act(async () => { ok = await result.current.aprovarPendente('x'); });
        expect(ok).toBe(false);
        expect(dialogos.avisar).toHaveBeenCalledWith(expect.stringMatching(/não muda nada/), 'erro');
    });
    it('falha ao editar devolve pedido à fila', async () => {
        const p = pedido(); useStore.setState({ sextaFeiraPendentes: { x: p } });
        dados.reivindicarPendente.mockResolvedValue(p);
        dados.editarNaFichaRemota.mockResolvedValue(false);
        const { result } = montar();
        let ok; await act(async () => { ok = await result.current.aprovarPendente('x'); });
        expect(ok).toBe(false);
        expect(dados.enviarPendente).toHaveBeenCalled();
        expect(dados.registrarDecisao).not.toHaveBeenCalled();
    });
    it('não-Mestre não aprova', async () => {
        useStore.setState({ isMestre: false, sextaFeiraPendentes: { x: pedido() } });
        const { result } = montar();
        let ok; await act(async () => { ok = await result.current.aprovarPendente('x'); });
        expect(ok).toBe(false); expect(dados.editarNaFichaRemota).not.toHaveBeenCalled();
    });
    it('validarPedido: edição de pedido com solicitante != alvo é recusada', () => {
        const { result } = montar();
        expect(result.current.validarPedido(pedido({ solicitante: 'Outro' })).erro).toMatch(/não é para a ficha/);
    });
});
