import { renderHook, act, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({ reivindicarEmpurrao: vi.fn() }));
vi.mock('../../services/arremesso', () => ({ processarPedido: vi.fn() }));

import useStore from '../../stores/useStore';
import { reivindicarEmpurrao } from '../../services/firebase-sync';
import { processarPedido } from '../../services/arremesso';
import useArremessoAutomatico, { ESPERA_CRIADOR_MS, ESPERA_CO_MESTRE_MS, VALIDADE_PEDIDO_MS } from './useArremessoAutomatico';

const pedido = (extra = {}) => ({ id: 'e1', alvo: 'Bruno', atacante: 'Alice', casas: 2, auto: true, cenaId: 'default', criadoEm: Date.now(), ...extra });
const cenario = (lista, extra = {}) => ({ ativa: 'default', empurroes: Object.fromEntries(lista.map(p => [p.id, p])), ...extra });
const montar = (lista, { isMestre = true, login = 'gm', extra = {} } = {}) => {
    useStore.setState({ isMestre, meuNome: 'Carla', userLogado: login, mesaCriador: 'gm', cenario: cenario(lista, extra) });
    return renderHook(() => useArremessoAutomatico());
};
const passar = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const mudar = (c) => act(() => { useStore.setState({ cenario: c }); });

beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); reivindicarEmpurrao.mockResolvedValue(true); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('useArremessoAutomatico', () => {
    it('Mestre criador: reivindica e executa depois da espera', async () => {
        const p = pedido();
        montar([p]);
        await passar(ESPERA_CRIADOR_MS - 1);
        expect(processarPedido).not.toHaveBeenCalled();
        await passar(1);
        expect(reivindicarEmpurrao).toHaveBeenCalledWith('e1', 'Carla');
        expect(processarPedido).toHaveBeenCalledWith(p);
    });
    it('Co-Mestre espera mais', async () => {
        montar([pedido()], { login: 'outro' });
        await passar(ESPERA_CO_MESTRE_MS - 1);
        expect(reivindicarEmpurrao).not.toHaveBeenCalled();
        await passar(1);
        expect(processarPedido).toHaveBeenCalledTimes(1);
    });
    it('jogador nunca executa', async () => {
        montar([pedido()], { isMestre: false });
        await passar(60000);
        expect(reivindicarEmpurrao).not.toHaveBeenCalled();
        expect(processarPedido).not.toHaveBeenCalled();
    });
    it('reivindicação recusada: não executa', async () => {
        reivindicarEmpurrao.mockResolvedValue(false);
        montar([pedido()]);
        await passar(10000);
        expect(reivindicarEmpurrao).toHaveBeenCalledTimes(1);
        expect(processarPedido).not.toHaveBeenCalled();
    });
    it.each([
        ['antigo', { criadoEm: Date.now() - VALIDADE_PEDIDO_MS - 60000 }],
        ['sem data', { criadoEm: undefined }],
        ['manual', { manual: true }],
        ['não automático', { auto: undefined }],
        ['já com executor', { executor: 'Golem' }],
    ])('pedido %s é pulado', async (_, extra) => {
        montar([pedido(extra)]);
        await passar(10000);
        expect(reivindicarEmpurrao).not.toHaveBeenCalled();
    });
    it('interruptor desligado: nada', async () => {
        montar([pedido()], { extra: { arremessoManual: true } });
        await passar(10000);
        expect(reivindicarEmpurrao).not.toHaveBeenCalled();
    });
    it('desligado durante a espera: não executa', async () => {
        const p = pedido();
        montar([p]);
        mudar(cenario([p], { arremessoManual: true }));
        await passar(10000);
        expect(reivindicarEmpurrao).not.toHaveBeenCalled();
    });
    it('desligar e religar durante a espera (pedido marcado manual): não voa de surpresa', async () => {
        const p = pedido();
        montar([p]);
        mudar(cenario([p], { arremessoManual: true }));
        mudar(cenario([{ ...p, manual: true }]));
        await passar(10000);
        expect(processarPedido).not.toHaveBeenCalled();
    });
    it('pedido ignorado durante a espera: não executa', async () => {
        montar([pedido()]);
        mudar(cenario([]));
        await passar(10000);
        expect(reivindicarEmpurrao).not.toHaveBeenCalled();
    });
    it('atualizações do cenário não agendam o mesmo pedido duas vezes', async () => {
        const p = pedido();
        montar([p]);
        mudar(cenario([p], { x: 1 }));
        mudar(cenario([p], { x: 2 }));
        await passar(10000);
        expect(processarPedido).toHaveBeenCalledTimes(1);
    });
    it('vários pedidos saem escalonados', async () => {
        montar([pedido(), pedido({ id: 'e2' })]);
        await passar(ESPERA_CRIADOR_MS);
        expect(processarPedido).toHaveBeenCalledTimes(1);
        await passar(300);
        expect(processarPedido).toHaveBeenCalledTimes(2);
    });
    it('erro ao processar não derruba o app', async () => {
        const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
        processarPedido.mockImplementationOnce(() => { throw new Error('boom'); });
        montar([pedido()]);
        await passar(10000);
        expect(aviso).toHaveBeenCalled();
        aviso.mockRestore();
    });
    it('desmontar cancela os agendados', async () => {
        const h = montar([pedido()]);
        h.unmount();
        await passar(10000);
        expect(reivindicarEmpurrao).not.toHaveBeenCalled();
    });
});
