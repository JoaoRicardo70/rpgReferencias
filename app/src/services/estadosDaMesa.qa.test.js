import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../core/condicoes', async (importOriginal) => {
    const real = await importOriginal();
    return { ...real, registrarEstadosDaMesa: vi.fn(real.registrarEstadosDaMesa) };
});

import useStore from '../stores/useStore';
import { ESTADOS, registrarEstadosDaMesa, ehEstadoValido } from '../core/condicoes';
import { condicoesDoCompendio, sincronizarEstadosDaMesa, ligarEstadosDaMesa } from './estadosDaMesa';

const TAM_BASE = ESTADOS.length;
const fichaCom = (condicoes) => ({ compendioOverrides: { condicoes } });

let desligar = null;
beforeEach(() => {
    vi.clearAllMocks();
    useStore.setState({ personagens: {}, minhaFicha: {} });
    sincronizarEstadosDaMesa({}); // volta o catalogo ao vazio (e o "ultimo" do servico)
    vi.clearAllMocks();
});
afterEach(() => { if (desligar) { desligar(); desligar = null; } });

describe('condicoesDoCompendio', () => {
    it('sem argumento ou vazio devolve {}', () => {
        expect(condicoesDoCompendio()).toEqual({});
        expect(condicoesDoCompendio({})).toEqual({});
        expect(condicoesDoCompendio({ personagens: null, minhaFicha: null })).toEqual({});
    });
    it('mescla todas as fichas e a minha por cima', () => {
        const r = condicoesDoCompendio({
            personagens: { Heroi: fichaCom({ cond_1: { nome: 'A' }, cond_2: { nome: 'B' } }), Vilao: fichaCom({ cond_3: { nome: 'C' } }) },
            minhaFicha: fichaCom({ cond_1: { nome: 'A minha' } }),
        });
        expect(Object.keys(r).sort()).toEqual(['cond_1', 'cond_2', 'cond_3']);
        expect(r.cond_1.nome).toBe('A minha');
    });
    it('fichas sem compendioOverrides ou sem condicoes sao ignoradas', () => {
        const r = condicoesDoCompendio({ personagens: { A: {}, B: { compendioOverrides: {} }, C: null }, minhaFicha: undefined });
        expect(r).toEqual({});
    });
});

describe('sincronizarEstadosDaMesa', () => {
    it('registra quando muda e devolve true', () => {
        const r = sincronizarEstadosDaMesa({ personagens: { Heroi: fichaCom({ cond_1: { nome: 'Veneno' } }) } });
        expect(r).toBe(true);
        expect(registrarEstadosDaMesa).toHaveBeenCalledTimes(1);
        expect(ESTADOS.length).toBe(TAM_BASE + 1);
        expect(ehEstadoValido('cond_1')).toBe(true);
    });
    it('so sincroniza quando muda: segunda chamada igual devolve false e nao registra', () => {
        const est = { personagens: { Heroi: fichaCom({ cond_1: { nome: 'Veneno' } }) } };
        expect(sincronizarEstadosDaMesa(est)).toBe(true);
        expect(sincronizarEstadosDaMesa(JSON.parse(JSON.stringify(est)))).toBe(false);
        expect(registrarEstadosDaMesa).toHaveBeenCalledTimes(1);
    });
    it('mudanca no nome registra de novo', () => {
        sincronizarEstadosDaMesa({ minhaFicha: fichaCom({ cond_1: { nome: 'A' } }) });
        expect(sincronizarEstadosDaMesa({ minhaFicha: fichaCom({ cond_1: { nome: 'B' } }) })).toBe(true);
        expect(ESTADOS[TAM_BASE].nome).toBe('B');
    });
    it('remover (deletado) tira do catalogo', () => {
        sincronizarEstadosDaMesa({ minhaFicha: fichaCom({ cond_1: { nome: 'A' } }) });
        sincronizarEstadosDaMesa({ minhaFicha: fichaCom({ cond_1: { nome: 'A', deletado: true } }) });
        expect(ESTADOS.length).toBe(TAM_BASE);
    });
    it('estado vazio / sem nada nao quebra', () => {
        expect(() => sincronizarEstadosDaMesa(undefined)).not.toThrow();
        expect(() => sincronizarEstadosDaMesa({})).not.toThrow();
    });
});

describe('ligarEstadosDaMesa', () => {
    it('sincroniza o estado atual ao ligar', () => {
        useStore.setState({ minhaFicha: fichaCom({ cond_1: { nome: 'A' } }) });
        desligar = ligarEstadosDaMesa();
        expect(ESTADOS.length).toBe(TAM_BASE + 1);
        expect(typeof desligar).toBe('function');
    });
    it('reage a mudanca de personagens e da minha ficha', () => {
        desligar = ligarEstadosDaMesa();
        useStore.setState({ personagens: { Heroi: fichaCom({ cond_7: { nome: 'Sete' } }) } });
        expect(ehEstadoValido('cond_7')).toBe(true);
        useStore.setState({ minhaFicha: fichaCom({ cond_8: { nome: 'Oito' } }) });
        expect(ESTADOS.map(e => e.id)).toEqual(expect.arrayContaining(['cond_7', 'cond_8']));
    });
    it('mudanca sem relacao nao dispara novo registro', () => {
        desligar = ligarEstadosDaMesa();
        vi.clearAllMocks();
        useStore.setState({ meuNome: 'Outro' });
        expect(registrarEstadosDaMesa).not.toHaveBeenCalled();
    });
    it('depois de desligar, mudancas nao sincronizam', () => {
        desligar = ligarEstadosDaMesa();
        desligar(); desligar = null;
        useStore.setState({ personagens: { Heroi: fichaCom({ cond_9: { nome: 'Nove' } }) } });
        expect(ESTADOS.map(e => e.id)).not.toContain('cond_9');
    });
});
