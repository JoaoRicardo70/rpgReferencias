import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('./firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(() => Promise.resolve(true)), salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn() }));

import useStore from '../stores/useStore';
import { enviarParaFeed } from './firebase-sync';
import { concentrarSentidos } from './ilusoes';

const ef = (atributo) => ({ atributo, propriedade: 'base', valor: 1 });
const ficha = (extras = [], acoes) => ({
    poderes: [{ id: 'd', nome: 'Sexto', ativa: true, maestria: 10, efeitos: [{ atributo: 'detectar_ilusao', propriedade: 'base', valor: 5 }] }],
    passivas: extras.length ? [{ nome: 'Calma', efeitos: extras.map(ef) }] : [], inventario: [], ...(acoes ? { acoes } : {}),
});
const zeradas = { padrao: { atual: 0, max: 1 }, bonus: { atual: 0, max: 1 }, reacao: { atual: 1, max: 1 } };
let gastar;
beforeEach(() => { vi.clearAllMocks(); gastar = vi.fn(); window.confirm = vi.fn(() => false); useStore.setState({ meuNome: 'Heroi', personagens: {}, cenario: {} }); });
afterEach(() => vi.restoreAllMocks());
const ir = (f) => concentrarSentidos({ nome: 'Heroi', ficha: f, gastar });

describe('concentrarSentidos - custo', () => {
    it('padrão gasta a Ação', async () => {
        expect((await ir(ficha())).ok).toBe(true);
        expect(gastar.mock.calls).toEqual([['padrao']]);
    });
    it('concentrar_bonus chama gastar("bonus")', async () => {
        await ir(ficha(['concentrar_bonus']));
        expect(gastar.mock.calls).toEqual([['bonus']]);
    });
    it('livre não chama gastar nem pergunta, mesmo sem nenhuma Ação', async () => {
        const r = await ir(ficha(['concentrar_livre'], zeradas));
        expect(r.ok).toBe(true);
        expect(gastar).not.toHaveBeenCalled();
        expect(window.confirm).not.toHaveBeenCalled();
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
    });
    it('bônus sem Bônus mas com Ação: não pergunta (a Ação paga)', async () => {
        await ir(ficha(['concentrar_bonus'], { ...zeradas, padrao: { atual: 1, max: 1 } }));
        expect(window.confirm).not.toHaveBeenCalled();
        expect(gastar).toHaveBeenCalledWith('bonus');
    });
    it('bônus sem nada: pergunta pela Ação Bônus e, recusando, não faz nada', async () => {
        const r = await ir(ficha(['concentrar_bonus'], zeradas));
        expect(window.confirm.mock.calls[0][0]).toContain('Bônus');
        expect(r).toEqual({ ok: false });
        expect(gastar).not.toHaveBeenCalled();
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
});
