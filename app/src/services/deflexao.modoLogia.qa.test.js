import { describe, it, expect, vi, beforeEach } from 'vitest';
import { aplicarDanoDeflexao } from './deflexao';
import { gravarVidaDoAlvo } from './danoAlvo';
import useStore from '../stores/useStore';

// QA - Deflexão contra atacante em Modo Logia.
vi.mock('./firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(), aplicarDanoDireto: vi.fn() }));
vi.mock('./danoAlvo', async (o) => ({ ...(await o()), gravarVidaDoAlvo: vi.fn(() => ({ textos: [] })) }));
vi.mock('../core/engine', async (o) => ({ ...(await o()), calcularCA: vi.fn(() => 10) }));

const vilao = { logiaAtiva: 'fogo', vida: { base: 100000000, atual: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' }, poderes: [] };
const defletir = (extra = {}) => aplicarDanoDeflexao({ atacante: 'Vilao', dano: 1000, personagens: { Vilao: vilao }, ...extra });

beforeEach(() => {
    vi.clearAllMocks();
    useStore.setState({ minhaFicha: { poderes: [] }, cenario: { logias: { Vilao: ['fogo'] } } });
});

describe('Deflexão x Logia', () => {
    it('golpe físico sem energia devolvido: 0', () => {
        expect(defletir({ energias: [] })).toMatchObject({ ok: true, final: 0 });
        expect(gravarVidaDoAlvo).not.toHaveBeenCalled();
    });
    it('com energia ou energia desconhecida: dano', () => {
        expect(defletir({ energias: ['aura'] }).final).toBe(1000);
        expect(defletir().final).toBe(1000);
    });
});
