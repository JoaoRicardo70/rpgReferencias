import { describe, it, expect, vi, beforeEach } from 'vitest';
import useStore from '../stores/useStore';
import { resolverGolpeNoClone } from './ilusoes';
import { salvarCenarioCompleto, enviarParaFeed } from './firebase-sync';
import { MARCA_FANTASMA, LIMITE_FEED_FALSO } from '../core/ilusoes';

vi.mock('./firebase-sync', () => ({ salvarCenarioCompleto: vi.fn(() => Promise.resolve(true)), enviarParaFeed: vi.fn() }));

const ID = `Sombra${MARCA_FANTASMA}`;
const aviso = vi.fn();
const mirar = vi.fn();

function preparar(figura = {}, extra = {}) {
    useStore.setState({
        meuNome: 'Alice', isMestre: false, adicionarAviso: aviso, setMiradoFantasma: mirar,
        personagens: { Mestre1: { poderes: [{ id: 'p1', ativa: true }] } },
        cenario: {
            ilusoes: {
                i1: {
                    id: 'i1', usuario: 'Mestre1', poderId: 'p1', rank: 5, sentidos: ['visao'], criadoEm: 1,
                    alvos: [{ nome: 'Alice', estado: 'oculta', cd: 10 }],
                    mapa: {
                        f1: { id: 'f1', tipo: 'fantasma', nome: 'Sombra', x: 1, y: 1, cena: 'default', criadoEm: 2, ...figura },
                        v1: { id: 'v1', tipo: 'vida', quem: ID, pct: 90, cena: 'default', criadoEm: 1 },
                    },
                    ...extra,
                },
            },
        },
    });
}
const salvo = () => salvarCenarioCompleto.mock.calls[0][0].ilusoes.i1;
const golpear = (over = {}) => resolverGolpeNoClone({ atacante: 'Alice', idFantasma: ID, dano: 1234, ...over });

beforeEach(() => vi.clearAllMocks());

describe('resolverGolpeNoClone', () => {
    it('apanha: atualiza a figura, escreve no feed falso e avisa o Mestre em privado', () => {
        preparar({ reacao: 'apanha', aguenta: 3 });
        expect(golpear()).toBe(true);
        expect(salvo().mapa.f1).toMatchObject({ levados: 1, vidaPct: 67 });
        expect(salvo().mapa.v1).toBeDefined();
        expect(Object.values(salvo().feedFalso).map(m => m.texto)).toEqual([expect.stringContaining('Golpe de Alice em Sombra')]);
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        const msg = enviarParaFeed.mock.calls[0][0];
        expect(msg.privado).toBe(true);
        expect(msg.texto).toContain('Dano rolado: 1234');
        expect(msg.texto).toContain('Resolvido pelo app');
        expect(aviso).toHaveBeenCalledWith(expect.stringContaining('Sombra'), 'info');
        expect(mirar).not.toHaveBeenCalled();
    });

    it('ultimo golpe: remove a figura e a Vida falsa dela, e solta a mira', () => {
        preparar({ reacao: 'apanha', aguenta: 3, levados: 2 });
        expect(golpear()).toBe(true);
        expect(salvo().mapa).toBeUndefined();
        expect(Object.keys(salvo().feedFalso)).toHaveLength(1);
        expect(mirar).toHaveBeenCalledWith(null);
    });

    it('atravessa: a figura some', () => {
        preparar({ reacao: 'atravessa' });
        golpear();
        expect(salvo().mapa).toBeUndefined();
        expect(mirar).toHaveBeenCalledWith(null);
    });

    it('esquiva: a figura fica', () => {
        preparar({ reacao: 'esquiva' });
        golpear();
        expect(salvo().mapa.f1.reacao).toBe('esquiva');
        expect(Object.values(salvo().feedFalso)[0].texto).toContain('esquivou');
    });

    it('Mestre resolve: nada e gravado, so o aviso privado', () => {
        preparar();
        expect(golpear()).toBe(true);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        expect(enviarParaFeed.mock.calls[0][0]).toMatchObject({ privado: true, texto: expect.stringContaining('Resolva') });
        expect(aviso).not.toHaveBeenCalled();
    });

    it('feed falso cheio: a linha mais antiga sai', () => {
        const feedFalso = Object.fromEntries(Array.from({ length: LIMITE_FEED_FALSO }, (_, i) => [`m${i}`, { id: `m${i}`, texto: `linha ${i}`, criadoEm: i + 1 }]));
        preparar({ reacao: 'esquiva' }, { feedFalso });
        golpear();
        expect(Object.keys(salvo().feedFalso)).toHaveLength(LIMITE_FEED_FALSO);
        expect(salvo().feedFalso.m0).toBeUndefined();
        expect(salvo().feedFalso.m1).toBeDefined();
    });

    it.each([
        ['alvo que nao e clone', { idFantasma: 'Bruno' }],
        ['clone inexistente', { idFantasma: `Outro${MARCA_FANTASMA}` }],
        ['atacante que nao esta enganado', { atacante: 'Bruno' }],
        ['sem alvo', { idFantasma: null }],
    ])('%s devolve false e nao grava nem anuncia', (_, over) => {
        preparar({ reacao: 'apanha' });
        expect(golpear(over)).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
});
