import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderHook, act, cleanup } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn(), listarModelosGemini: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60,
    carregarChat: vi.fn(), salvarChat: vi.fn(),
    carregarEventosFeedDesde: vi.fn(), carregarTranscricoesDesde: vi.fn(),
    memorizarFato: vi.fn(), apagarFato: vi.fn(),
    lerUltimoResumoEm: vi.fn(), gravarUltimoResumoEm: vi.fn(),
    lerFichaReferencia: vi.fn(), guardarFichaReferencia: vi.fn(), apagarFichaReferencia: vi.fn(),
}));

import { AIFormProvider, useAIForm, limparCacheReferencia } from './AIFormContext';
import useStore from '../../stores/useStore';
import * as dados from '../../services/sextaFeiraDados';
import { chamarGemini } from '../../services/sextaFeiraIA';

const montar = () => renderHook(() => useAIForm(), { wrapper: ({ children }) => <AIFormProvider>{children}</AIFormProvider> });
const PREF = 'rpgSextaFeira_preferencias';
const preferir = (p) => localStorage.setItem(PREF, JSON.stringify(p));
const enviar = async (texto, result = montar().result) => {
    await act(async () => { await result.current.enviarMensagem(texto); });
    return result;
};
const ultima = (r) => r.current.historico[r.current.historico.length - 1];
beforeEach(() => {
    limparCacheReferencia();
    localStorage.clear();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    chamarGemini.mockReset().mockResolvedValue('resposta da IA');
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    useStore.setState({
        meuNome: 'Ana', minhaFicha: { vida: { base: 10000000, atual: 5000000 } }, isMestre: false, mesaId: 'M1',
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, sextaFeiraMemoria: {}, personagens: { Bruno: {} },
        loreCapitulosPresente: [], loreCapitulosFuturo: [], mapaSexta: null, acoesSextaMapa: null,
    });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const so = () => preferir({ soLocal: true });
const andar = async (r, textos) => { for (const t of textos) await enviar(t, r); };
const cartoes = (r) => r.current.historico.flatMap(m => m.propostas || []);

describe('item, Combo, Tier List e NPC no chat, só local', () => {
    afterEach(() => expect(chamarGemini).not.toHaveBeenCalled());
    it('arma: perguntas, cartão e ajuste vira a v2', async () => {
        so();
        const r = await enviar('crie uma arma');
        await andar(r, ['Espada', 'Kusanagi', 'Lendária', 'Forte', 'Nenhum', 'Rouba vida']);
        expect(cartoes(r)).toHaveLength(1);
        expect(cartoes(r)[0]).toMatchObject({ tipo: 'item', estado: 'nova', objeto: { nome: 'Kusanagi', dadosQtd: 156, aoAcertar: [{ tipo: 'curarAtacante' }] } });
        await enviar('raridade espiritual', r);
        expect(cartoes(r)).toHaveLength(2);
        expect(cartoes(r)[1]).toMatchObject({ versao: 2, objeto: { raridade: 'espiritual', nome: 'Kusanagi' } });
    });
    it('Combo: "adiciona" e "tira" mexem no mesmo cartão', async () => {
        so();
        const r = await enviar('crie um combo chamado Tempestade: Soco, Chute, Joelhada');
        await enviar('Nenhum', r);
        expect(cartoes(r)[0]).toMatchObject({ tipo: 'combo', objeto: { nome: 'Tempestade', passos: [{ nome: 'Chute' }, { nome: 'Joelhada' }] } });
        await andar(r, ['adiciona Chute Final (acerto +2)', 'tira o Chute']);
        expect(cartoes(r).at(-1).objeto.passos.map(p => p.nome)).toEqual(['Joelhada', 'Chute Final']);
    });
    it('poder que puxava passa a empurrar no mesmo cartão', async () => {
        so();
        const r = await enviar('crie um poder de ataque chamado Gancho que puxa 3 casas, forte, alcance 3, custo 10%');
        await enviar('✅ Criar já', r);
        expect(cartoes(r)[0].objeto).toMatchObject({ empurrao: 3, arremesso: { puxa: true } });
        await enviar('empurra 4 casas', r);
        expect(cartoes(r)[1].objeto.empurrao).toBe(4);
        expect(cartoes(r)[1].objeto.arremesso).toBeFalsy();
    });
    it('editar arma que já está na ficha, pelo nome', async () => {
        so();
        useStore.setState({ minhaFicha: { inventario: [{ id: 'i1', nome: 'Espada Velha', tipo: 'arma', armaTipo: 'espada', dadosQtd: 2, dadosFaces: 20, raridade: 'comum' }] } });
        const r = await enviar('deixa a Espada Velha mais forte');
        expect(cartoes(r)[0]).toMatchObject({ edicao: { id: 'i1' }, objeto: { dadosQtd: 3 } });
    });
    it('jogador não vê os golpes da ficha de outro', async () => {
        so();
        useStore.setState({ personagens: { Bruno: { ataquesElementais: [{ id: 1, nome: 'Golpe Secreto', dadosExtraQtd: 2, dadosExtraFaces: 10 }, { id: 2, nome: 'Olho Oculto', dadosExtraQtd: 2, dadosExtraFaces: 10 }] } } });
        const r = await enviar('crie um combo para o Bruno');
        expect(ultima(r).texto).toContain('próprio personagem');
        expect(JSON.stringify(r.current.historico)).not.toContain('Golpe Secreto');
    });
    it('Tier List: o Mestre monta; o jogador não', async () => {
        so();
        const j = await enviar('monte a tier list');
        expect(cartoes(j)).toHaveLength(0);
        cleanup();
        useStore.setState({ isMestre: true });
        const r = await enviar('tier list: Bruno em S, Ana em A+');
        expect(cartoes(r)[0]).toMatchObject({ tipo: 'tierlist', objeto: { ranks: [{ nome: 'Bruno', rank: 'S' }, { nome: 'Ana', rank: 'A+' }] } });
    });
    it('NPC: "Mais forte" refaz a ficha num nível acima', async () => {
        so();
        useStore.setState({ isMestre: true });
        const r = await enviar('crie o npc Kage');
        await andar(r, ['📝 Perguntas', 'Comum', '✅ Criar já']);
        expect(ultima(r).opcoes).toContain('Mais forte');
        await enviar('Mais forte', r);
        expect(cartoes(r)).toHaveLength(2);
        expect(cartoes(r)[0].estado).toBe('substituida');
        expect(ultima(r).npcArgs.ameaca).toBe('forte');
    });
});
