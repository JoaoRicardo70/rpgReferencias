import { describe, it, expect, vi, beforeEach } from 'vitest';
import { podeAplicarDanoNoAlvo, podeAplicarDanoEmArea } from './ajustePoderReacao';
import { salvarCamposPersonagem } from './firebase-sync';

vi.mock('./firebase-sync', () => ({ salvarCamposPersonagem: vi.fn() }));

const alvoAjustando = { isPersonagem: true, nome: 'Defensor', ficha: { combate: { ajustePoderReacao: { estado: 'ajustando' } } } };
const alvoLivre = { isPersonagem: true, nome: 'Ana', ficha: { combate: {} } };

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });

describe('podeAplicarDanoNoAlvo', () => {
    it('alvo livre, sem alvo ou que não é personagem: segue', () => {
        expect(podeAplicarDanoNoAlvo(alvoLivre)).toBe(true);
        expect(podeAplicarDanoNoAlvo(null)).toBe(true);
        expect(podeAplicarDanoNoAlvo({ isPersonagem: false })).toBe(true);
    });

    it('jogador contra alvo ajustando: avisa e para, sem mexer em nada', () => {
        expect(podeAplicarDanoNoAlvo(alvoAjustando, { souMestre: false })).toBe(false);
        expect(window.alert).toHaveBeenCalledTimes(1);
        expect(window.alert.mock.calls[0][0]).toMatch(/Defensor está ajustando/);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });

    it('Mestre pode liberar: cancela o ajuste do alvo e segue', () => {
        expect(podeAplicarDanoNoAlvo(alvoAjustando, { souMestre: true })).toBe(true);
        expect(salvarCamposPersonagem).toHaveBeenCalledWith('Defensor', { 'combate/ajustePoderReacao': null });
    });

    it('Mestre que não quer liberar: para e não grava', () => {
        window.confirm = vi.fn(() => false);
        expect(podeAplicarDanoNoAlvo(alvoAjustando, { souMestre: true })).toBe(false);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
});

describe('podeAplicarDanoEmArea', () => {
    const personagens = { Defensor: alvoAjustando.ficha, Ana: alvoLivre.ficha };

    it('só confere os atingidos que são personagens', () => {
        const ok = podeAplicarDanoEmArea([{ alvoId: 'pj:Ana', acertou: true }, { alvoId: 'pj:Defensor', acertou: false }], { personagens, meuNome: 'Toga' });
        expect(ok).toBe(true);
    });

    it('um atingido ajustando segura o golpe todo', () => {
        const ok = podeAplicarDanoEmArea([{ alvoId: 'pj:Ana', acertou: true }, { alvoId: 'pj:Defensor', acertou: true }], { personagens, meuNome: 'Toga' });
        expect(ok).toBe(false);
    });

    it('lista vazia ou inválida segue', () => {
        expect(podeAplicarDanoEmArea([], { personagens })).toBe(true);
        expect(podeAplicarDanoEmArea(undefined, { personagens })).toBe(true);
    });
});
