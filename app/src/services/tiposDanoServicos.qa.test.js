import { describe, it, expect, beforeEach, vi } from 'vitest';

const gravar = vi.hoisted(() => vi.fn(() => ({ textos: [] })));
vi.mock('./danoAlvo', async (importOriginal) => ({ ...(await importOriginal()), gravarVidaDoAlvo: gravar }));
vi.mock('./firebase-sync', async (importOriginal) => ({ ...(await importOriginal()), salvarCamposPersonagem: vi.fn() }));

import useStore from '../stores/useStore';
import { aplicarDanoDeflexao } from './deflexao';
import { criarPosGolpe, resolverReflexoAutomatico } from './posGolpe';
import { danoExibidoParaBruto } from '../core/vitals';

const VIDA = 100000000;
const pj = (extra = {}) => ({
    bio: {}, vida: { base: VIDA, atual: VIDA },
    forca: { base: 500 }, destreza: { base: 500 }, inteligencia: { base: 500 }, sabedoria: { base: 500 },
    energiaEsp: { base: 500 }, carisma: { base: 500 }, stamina: { base: 500 }, constituicao: { base: 500 }, divisores: {}, ...extra,
});
const escama = { reducoesDano: [{ id: 'e', nome: 'Escama', percentual: 50, elementos: ['dano:cortante'], tipo: 'passiva' }] };
const cenario = { ativa: 'c', lista: { c: { modificadoresDano: [{ id: 'm', nome: 'Chuva', alvo: 'Fogo', bonus: 100 }] } } };
const defletir = ({ ficha, ...extra } = {}) => aplicarDanoDeflexao({ atacante: 'Boss', dano: 1000, personagens: { Boss: pj(ficha) }, ...extra });

beforeEach(() => { gravar.mockClear(); useStore.setState({ cenario: { ativa: 'default', lista: {} }, personagens: {} }); });

describe('aplicarDanoDeflexao com Tipos, ajuste e Cena', () => {
    it('sem Tipos nem Cena: igual a antes', () => {
        expect(defletir({ ficha: escama }).final).toBe(1000);
        expect(gravar.mock.calls[0][2]).toBe(VIDA - danoExibidoParaBruto(1000));
    });
    it('Tipos do golpe batem nas Reducoes do atacante', () => {
        expect(defletir({ ficha: escama, tiposDano: ['cortante'] }).final).toBe(500);
    });
    it('Cena ativa vale pelo elemento e o ajuste soma em sequencia', () => {
        useStore.setState({ cenario });
        expect(defletir({ elemento: 'fogo' }).final).toBe(2000);
        expect(defletir({ elemento: 'fogo', ajuste: -50 }).final).toBe(1000);
        expect(defletir({ elemento: 'gelo' }).final).toBe(1000);
    });
    it('tiposDano/ajuste undefined (feed antigo) nao quebram', () => {
        expect(defletir({ tiposDano: undefined, ajuste: undefined }).final).toBe(1000);
    });
    it('ajuste -100 anula sem gravar', () => {
        expect(defletir({ ajuste: -100 })).toEqual({ ok: true, final: 0, textos: [] });
        expect(gravar).not.toHaveBeenCalled();
    });
});

describe('posGolpe - marca do Dano devolvido que ainda nao passou pela Cena', () => {
    const alvo = (modo, nome = 'Ana') => ({ isPersonagem: true, personagemNome: nome, nome, ficha: { poderes: [{ id: 'r', nome: 'Espelho', ativa: true, reflexo: { modo, mult: 100, automatico: true } }] } });
    it('contra: antesDaCena = true; devolver/compartilhar: false', () => {
        const dados = { danoNoAlvo: 1500, danoOriginal: 1000 };
        expect(resolverReflexoAutomatico({ ...dados, alvo: alvo('contra') }).antesDaCena).toBe(true);
        expect(resolverReflexoAutomatico({ ...dados, alvo: alvo('devolver') }).antesDaCena).toBe(false);
        expect(resolverReflexoAutomatico({ ...dados, alvo: alvo('compartilhar') }).antesDaCena).toBe(false);
    });
    it('resultado() separa a parte antes da Cena e omite o campo quando nao ha', () => {
        const pg = criarPosGolpe({ danoOriginal: 1000 });
        pg.aplicar('pj:Ana', alvo('devolver'), 1500);
        expect('danoAtacanteAntesDaCena' in pg.resultado()).toBe(false);
        pg.aplicar('pj:Bia', alvo('contra', 'Bia'), 1500);
        expect(pg.resultado().danoAtacante).toBe(2500);
        expect(pg.resultado().danoAtacanteAntesDaCena).toBe(1000);
    });
});
