import { describe, it, expect, vi, beforeEach } from 'vitest';
import useStore from '../stores/useStore';
import { marcarNoPlano } from './expansaoAcoes';
import { salvarFirebaseImediato, salvarFichaAlvoImediato } from './firebase-sync';
import { runTransaction, ref } from 'firebase/database';

vi.mock('firebase/database', () => ({
    ref: vi.fn((db, path) => ({ path })),
    runTransaction: vi.fn(),
    set: vi.fn(() => Promise.resolve()),
    remove: vi.fn(() => Promise.resolve()),
    push: vi.fn(() => Promise.resolve()),
}));
vi.mock('./firebase-config', () => ({ db: {} }));
vi.mock('./firebase-sync', () => ({
    enviarParaFeed: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    salvarCamposPersonagem: vi.fn(() => Promise.resolve()),
}));

const ficha = (extra = {}) => ({ bio: {}, poderes: [], posicoes: {}, ...extra });
const m = (chave = 'k1') => ({ chave, dono: 'Vilao', nome: 'Alma' });
function preparar({ minha, personagens = {}, isMestre = false, mesaId = 'mesa1' } = {}) {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: minha || ficha(), personagens, isMestre, mesaId });
}
function simular(remoto) {
    const st = { valor: remoto, chamou: 0 };
    runTransaction.mockImplementation(async (r, up) => {
        st.chamou++;
        const novo = up(remoto);
        if (novo === undefined) return { committed: false };
        st.valor = novo;
        return { committed: true, snapshot: { val: () => novo } };
    });
    return st;
}

beforeEach(() => { vi.clearAllMocks(); });

describe('marcarNoPlano: caminho local', () => {
    it('minha ficha: poe a marca e salva', async () => {
        preparar();
        expect(await marcarNoPlano('Heroi', m())).toBe(true);
        expect(useStore.getState().minhaFicha.combate.planoExpansao).toEqual(m());
        expect(salvarFirebaseImediato).toHaveBeenCalledTimes(1);
        expect(runTransaction).not.toHaveBeenCalled();
    });
    it('minha ficha: tira a marca (sem chave) e salva', async () => {
        preparar({ minha: ficha({ combate: { planoExpansao: m() } }) });
        expect(await marcarNoPlano('Heroi', null)).toBe(true);
        expect(useStore.getState().minhaFicha.combate.planoExpansao).toBeUndefined();
    });
    it('tirar com chave igual apaga', async () => {
        preparar({ minha: ficha({ combate: { planoExpansao: m('k1') } }) });
        expect(await marcarNoPlano('Heroi', null, 'k1')).toBe(true);
        expect(useStore.getState().minhaFicha.combate.planoExpansao).toBeUndefined();
    });
    it('tirar com chave de OUTRO plano nao apaga nem salva', async () => {
        preparar({ minha: ficha({ combate: { planoExpansao: m('novo') } }) });
        expect(await marcarNoPlano('Heroi', null, 'velho')).toBe(false);
        expect(useStore.getState().minhaFicha.combate.planoExpansao.chave).toBe('novo');
        expect(salvarFirebaseImediato).not.toHaveBeenCalled();
    });
    it('poe marca mesmo se ficha sem combate', async () => {
        preparar({ minha: { bio: {}, poderes: [] } });
        expect(await marcarNoPlano('Heroi', m())).toBe(true);
        expect(useStore.getState().minhaFicha.combate.planoExpansao.chave).toBe('k1');
    });
    it('NPC como Mestre: usa store e salva a ficha do alvo', async () => {
        preparar({ isMestre: true, personagens: { Chefe: ficha({ isNPC: true }) } });
        expect(await marcarNoPlano('Chefe', m())).toBe(true);
        expect(useStore.getState().personagens.Chefe.combate.planoExpansao).toEqual(m());
        expect(salvarFichaAlvoImediato).toHaveBeenCalledWith('Chefe');
        expect(salvarFirebaseImediato).not.toHaveBeenCalled();
        expect(runTransaction).not.toHaveBeenCalled();
    });
    it('falha ao salvar nao derruba', async () => {
        preparar();
        salvarFirebaseImediato.mockReturnValueOnce(Promise.reject(new Error('x')));
        expect(await marcarNoPlano('Heroi', m())).toBe(true);
    });
    it('tirar sem marca existente com chave: nada a conferir, "mudou" true (delete idempotente)', async () => {
        preparar();
        expect(await marcarNoPlano('Heroi', null, 'k1')).toBe(true);
    });
});

describe('marcarNoPlano: caminho remoto', () => {
    const outros = () => ({ Aliado: ficha() });
    it('transacao em combate/planoExpansao poe a marca', async () => {
        preparar({ personagens: outros() });
        const s = simular(null);
        expect(await marcarNoPlano('Aliado', m())).toBe(true);
        expect(ref).toHaveBeenCalledWith(expect.anything(), 'mesas/mesa1/personagens/Aliado/combate/planoExpansao');
        expect(s.valor).toEqual(m());
    });
    it('limpar grava null (apaga) quando sem chave', async () => {
        preparar({ personagens: outros() });
        const s = simular(m('k1'));
        expect(await marcarNoPlano('Aliado', null)).toBe(true);
        expect(s.valor).toBeNull();
    });
    it('limpar com a mesma chave apaga', async () => {
        preparar({ personagens: outros() });
        const s = simular(m('k1'));
        expect(await marcarNoPlano('Aliado', null, 'k1')).toBe(true);
        expect(s.valor).toBeNull();
    });
    it('limpar com chave diferente aborta e preserva a marca nova', async () => {
        preparar({ personagens: outros() });
        const s = simular(m('novo'));
        expect(await marcarNoPlano('Aliado', null, 'velho')).toBe(false);
        expect(s.valor.chave).toBe('novo');
    });
    it('limpar com chave quando o no esta vazio: apaga/commita', async () => {
        preparar({ personagens: outros() });
        simular(null);
        expect(await marcarNoPlano('Aliado', null, 'k1')).toBe(true);
    });
    it('NPC e nao-Mestre vai pelo remoto', async () => {
        preparar({ isMestre: false, personagens: { Chefe: ficha({ isNPC: true }) } });
        simular(null);
        await marcarNoPlano('Chefe', m());
        expect(runTransaction).toHaveBeenCalledTimes(1);
    });
    it('personagem desconhecido: false sem transacao', async () => {
        preparar({ personagens: outros() });
        expect(await marcarNoPlano('Fantasma', m())).toBe(false);
        expect(runTransaction).not.toHaveBeenCalled();
    });
    it('sem mesaId: false', async () => {
        preparar({ personagens: outros(), mesaId: null });
        expect(await marcarNoPlano('Aliado', m())).toBe(false);
        expect(runTransaction).not.toHaveBeenCalled();
    });
    it('erro na transacao: false, sem lancar', async () => {
        preparar({ personagens: outros() });
        runTransaction.mockRejectedValueOnce(new Error('rede'));
        expect(await marcarNoPlano('Aliado', m())).toBe(false);
    });
    it('usa sanitizarNome no caminho', async () => {
        preparar({ personagens: { 'A.li': ficha() } });
        simular(null);
        await marcarNoPlano('A.li', m());
        const caminho = ref.mock.calls.at(-1)[1];
        expect(caminho).not.toMatch(/A\.li/);
        expect(caminho).toMatch(/personagens\/A_li\/combate\/planoExpansao$/);
    });
});
