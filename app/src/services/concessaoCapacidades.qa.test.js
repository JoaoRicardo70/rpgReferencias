import { describe, it, expect, vi, beforeEach } from 'vitest';

const banco = {};
vi.mock('firebase/database', async (orig) => ({
    ...(await orig()),
    ref: vi.fn((db, caminho) => caminho),
    runTransaction: vi.fn(async (caminho, fn) => {
        const novo = fn(banco[caminho] ?? null);
        if (novo === undefined) return { committed: false };
        banco[caminho] = novo;
        return { committed: true };
    }),
}));
vi.mock('./firebase-config', () => ({ db: {} }));
vi.mock('./firebase-sync', () => ({
    salvarCamposPersonagem: vi.fn(() => Promise.resolve(true)),
    salvarFichaSilencioso: vi.fn(),
    enviarParaFeed: vi.fn(),
}));

import { runTransaction } from 'firebase/database';
import useStore from '../stores/useStore';
import { salvarCamposPersonagem, salvarFichaSilencioso, enviarParaFeed } from './firebase-sync';
import { darCapacidade, ensinarCapacidade } from './concessaoCapacidades';

const item = (extra = {}) => ({ id: 1, nome: 'Chama', categoria: 'habilidade', ...extra });
const capDe = (it, dono = 'Heroi', tipo = 'poder') => ({ chave: 'k', dono, tipo, nome: it.nome, item: it });
const caminho = (n, c = 'poderes') => `mesas/m1/personagens/${n}/${c}`;
const racial = item({ nome: 'Sopro', categoria: 'habilidadeRaca', racasAcesso: ['dragao'] });
const chamadas = () => salvarCamposPersonagem.mock.calls;

beforeEach(() => {
    vi.clearAllMocks();
    Object.keys(banco).forEach(k => delete banco[k]);
    useStore.setState({
        isMestre: true, meuNome: 'Narrador', mesaId: 'm1', minhaFicha: { poderes: [] },
        cenario: { racas: [{ id: 'dragao', nome: 'Dragao' }] },
        personagens: {
            Heroi: { poderes: [item(), racial] },
            Aluno: { poderes: [], bio: { raca: 'Humano' } },
            Outro: { poderes: [], bio: { raca: 'Dragao' } },
            Vilao: { isNPC: true, poderes: [item({ nome: 'Sombra' }), racial] },
            Capanga: { isNPC: true, poderes: [] },
        },
    });
});

describe('darCapacidade', () => {
    it('anexa a cópia preservando o que o servidor já tem e avisa o Feed', async () => {
        banco[caminho('Aluno')] = [{ id: 9, nome: 'Antigo' }];
        const r = await darCapacidade({ cap: capDe(item()), item: item(), nivel: 20, alvos: ['Aluno'] });
        expect(r).toEqual({ dados: ['Aluno'], falhas: [] });
        expect(banco[caminho('Aluno')].map(p => p.nome)).toEqual(['Antigo', 'Chama']);
        expect(banco[caminho('Aluno')][1]).toMatchObject({ maestria: 20 });
        expect(banco[caminho('Aluno')][1].concedidoEm).toEqual(expect.any(Number));
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
    });
    it('técnica vai para ataquesElementais', async () => {
        const t = { id: 3, nome: 'Raio' };
        await darCapacidade({ cap: capDe(t, 'Heroi', 'tecnica'), item: t, nivel: 50, alvos: ['Aluno'] });
        expect(banco[caminho('Aluno', 'ataquesElementais')]).toHaveLength(1);
        expect(banco[caminho('Aluno')]).toBeUndefined();
    });
    it('NPC destinatário não entra no Feed', async () => {
        const r = await darCapacidade({ cap: capDe(item()), item: item(), nivel: 1, alvos: ['Capanga'] });
        expect(r.dados).toEqual(['Capanga']);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('não duplica por nome (maiúsculas/espaços), nem libera a categoria', async () => {
        const inf = item({ categoria: 'infinity' });
        banco[caminho('Aluno')] = [{ id: 5, nome: '  CHAMA ' }];
        const r = await darCapacidade({ cap: capDe(inf), item: inf, nivel: 1, alvos: ['Aluno'] });
        expect(r.dados).toEqual([]);
        expect(r.falhas).toHaveLength(1);
        expect(banco[caminho('Aluno')]).toHaveLength(1);
        expect(chamadas()).toHaveLength(0);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('Infinity: grava o item e depois a liberação', async () => {
        const inf = item({ categoria: 'infinity' });
        await darCapacidade({ cap: capDe(inf), item: inf, nivel: 1, alvos: ['Aluno'] });
        expect(salvarCamposPersonagem).toHaveBeenCalledWith('Aluno', { 'hierarquia/infinity': true });
        expect(runTransaction.mock.invocationCallOrder[0]).toBeLessThan(salvarCamposPersonagem.mock.invocationCallOrder[0]);
    });
    it('falha só na liberação aparece como aviso junto do entregue', async () => {
        salvarCamposPersonagem.mockResolvedValueOnce(false);
        const inf = item({ categoria: 'ocular' });
        const r = await darCapacidade({ cap: capDe(inf), item: inf, nivel: 1, alvos: ['Aluno'] });
        expect(r.dados).toEqual(['Aluno']);
        expect(r.falhas[0].erro).toMatch(/não consegui liberar/);
    });
    it('transação rejeitada: falha, sem liberar, e segue para o próximo', async () => {
        runTransaction.mockRejectedValueOnce(new Error('PERMISSION_DENIED'));
        const inf = item({ categoria: 'infinity' });
        const r = await darCapacidade({ cap: capDe(inf), item: inf, nivel: 1, alvos: ['Aluno', 'Outro'] });
        expect(r.dados).toEqual(['Outro']);
        expect(r.falhas.map(f => f.nome)).toEqual(['Aluno']);
        expect(chamadas().map(c => c[0])).toEqual(['Outro']);
    });
    it('Singularidade nunca é gravada', async () => {
        const s = item({ categoria: 'singularidade' });
        const r = await darCapacidade({ cap: capDe(s), item: s, nivel: 1, alvos: ['Aluno'], excecaoConfirmada: true });
        expect(r.dados).toEqual([]);
        expect(runTransaction).not.toHaveBeenCalled();
    });
    it('Raça sem acesso só entra como exceção confirmada', async () => {
        const cap = capDe(racial);
        expect((await darCapacidade({ cap, item: racial, nivel: 1, alvos: ['Aluno'] })).dados).toEqual([]);
        expect(runTransaction).not.toHaveBeenCalled();
        await darCapacidade({ cap, item: racial, nivel: 1, alvos: ['Aluno', 'Outro'], excecaoConfirmada: true });
        expect(banco[caminho('Aluno')][0].racaExcecao).toBe(true);
        expect(banco[caminho('Outro')][0].racaExcecao).toBeUndefined();
    });
    it('para o próprio Mestre usa a ficha local e o save com debounce', async () => {
        useStore.setState({ personagens: { ...useStore.getState().personagens, Narrador: { poderes: [] } } });
        const r = await darCapacidade({ cap: capDe(item()), item: item(), nivel: 1, alvos: ['Narrador'] });
        expect(r.dados).toEqual(['Narrador']);
        expect(useStore.getState().minhaFicha.poderes.map(p => p.nome)).toEqual(['Chama']);
        expect(salvarFichaSilencioso).toHaveBeenCalled();
        expect(runTransaction).not.toHaveBeenCalled();
    });
    it('jogador comum não grava nada', async () => {
        useStore.setState({ isMestre: false });
        const a = { cap: capDe(item()), item: item(), nivel: 1, alvos: ['Aluno'] };
        expect((await darCapacidade(a)).dados).toEqual([]);
        expect((await ensinarCapacidade(a)).dados).toEqual([]);
        expect(runTransaction).not.toHaveBeenCalled();
        expect(chamadas()).toHaveLength(0);
    });
    it('alvo inexistente e lista ausente', async () => {
        const base = { cap: capDe(item()), item: item(), nivel: 1 };
        expect((await darCapacidade({ ...base, alvos: ['Ninguem'] })).falhas[0].erro).toBe('ficha não encontrada');
        expect(await darCapacidade({ ...base })).toEqual({ dados: [], falhas: [] });
    });
});

describe('ensinarCapacidade', () => {
    const oferta = (i = 0) => Object.values(chamadas()[i][1])[0];

    it('manda oferta com o nível, sem tocar na lista, com um único aviso no Feed', async () => {
        const r = await ensinarCapacidade({ cap: capDe(item()), item: item(), nivel: 35, alvos: ['Aluno', 'Outro'] });
        expect(r.dados).toEqual(['Aluno', 'Outro']);
        expect(oferta()).toMatchObject({ de: 'Heroi', nivel: 35 });
        expect(runTransaction).not.toHaveBeenCalled();
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
    });
    it('NPC doador sai como "Mestre" e o nome não aparece na oferta nem no Feed', async () => {
        const s = item({ nome: 'Sombra' });
        await ensinarCapacidade({ cap: capDe(s, 'Vilao'), item: s, nivel: 1, alvos: ['Aluno'] });
        expect(oferta().de).toBe('Mestre');
        expect(JSON.stringify([chamadas(), enviarParaFeed.mock.calls])).not.toContain('Vilao');
    });
    it('comportamento atual: Habilidade de Raça de NPC mantém o dono real na oferta (nome visível)', async () => {
        await ensinarCapacidade({ cap: capDe(racial, 'Vilao'), item: racial, nivel: 1, alvos: ['Outro'] });
        expect(oferta().de).toBe('Vilao');
    });
    it('recusa NPC, quem já tem e quem tem oferta pendente', async () => {
        const p = useStore.getState().personagens;
        useStore.setState({ personagens: { ...p, Aluno: { poderes: [item()] }, Outro: { ensinamentos: { o: { tipo: 'poder', item: { nome: 'chama' } } } } } });
        const r = await ensinarCapacidade({ cap: capDe(item()), item: item(), nivel: 1, alvos: ['Capanga', 'Aluno', 'Outro'] });
        expect(r.dados).toEqual([]);
        expect(r.falhas).toHaveLength(3);
        expect(chamadas()).toHaveLength(0);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('Raça sem acesso não vira oferta', async () => {
        const r = await ensinarCapacidade({ cap: capDe(racial), item: racial, nivel: 1, alvos: ['Aluno'] });
        expect(r.falhas[0].erro).toMatch(/use "Dar"/);
        expect(chamadas()).toHaveLength(0);
    });
    it('Singularidade não vira oferta', async () => {
        const s = item({ categoria: 'singularidade' });
        const r = await ensinarCapacidade({ cap: capDe(s), item: s, nivel: 1, alvos: ['Aluno'] });
        expect(r.dados).toEqual([]);
        expect(chamadas()).toHaveLength(0);
    });
    it('Ocular: envia a oferta e depois libera', async () => {
        const o = item({ categoria: 'ocular' });
        await ensinarCapacidade({ cap: capDe(o), item: o, nivel: 1, alvos: ['Aluno'] });
        expect(chamadas()[1]).toEqual(['Aluno', { 'hierarquia/ocular': true }]);
    });
    it('servidor recusou a oferta: não libera nem avisa', async () => {
        salvarCamposPersonagem.mockResolvedValueOnce(false);
        const o = item({ categoria: 'ocular' });
        const r = await ensinarCapacidade({ cap: capDe(o), item: o, nivel: 1, alvos: ['Aluno'] });
        expect(r.dados).toEqual([]);
        expect(chamadas()).toHaveLength(1);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
});
