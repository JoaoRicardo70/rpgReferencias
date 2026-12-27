import { describe, it, expect } from 'vitest';
import { resolverDestinoTela, pedidoDeSecaoValido, VALIDADE_PEDIDO_PAGINA } from './telaSexta.js';
import { overridesDoCompendio, mesclarCompendio } from './compendioBase.js';

describe('destinos da Lore', () => {
    it('"supremo" abre a seção registro', () => {
        expect(resolverDestinoTela({ destino: 'supremo' })).toMatchObject({ aba: 'aba-compendio', secaoCompendio: 'registro' });
    });
    it.each([['condicoes', 'condicoes'], ['Condições', 'condicoes'], ['Regras', 'regras'], ['classe', 'classes'], ['supremo', 'registro'], ['Grands', 'grands'], ['elem', 'elementos']])('lore + %s', (pagina, secao) => {
        expect(resolverDestinoTela({ destino: 'lore', pagina }).secaoCompendio).toBe(secao);
    });
    it('página desconhecida ou curta dá erro; sem página não define seção', () => {
        for (const pagina of ['xpto', 'c', '12']) expect(resolverDestinoTela({ destino: 'lore', pagina }).erro).toBeTruthy();
        expect(resolverDestinoTela({ destino: 'lore' }).secaoCompendio).toBeUndefined();
    });
    it.each([['condição', 'condicoes'], ['Grimório Supremo', 'registro']])('lore + "%s" é aceito', (pagina, secao) => {
        expect(resolverDestinoTela({ destino: 'lore', pagina }).secaoCompendio).toBe(secao);
    });
    it('pedidoDeSecaoValido', () => {
        const agora = 100000;
        expect(pedidoDeSecaoValido({ secao: 'registro', em: agora }, agora)).toBe(true);
        expect(pedidoDeSecaoValido({ secao: 'registro', em: agora - VALIDADE_PEDIDO_PAGINA - 1 }, agora)).toBe(false);
        expect(pedidoDeSecaoValido({ secao: 'x', em: agora }, agora)).toBe(false);
        expect(pedidoDeSecaoValido(null, agora)).toBe(false);
        expect(pedidoDeSecaoValido({ secao: 'regras' }, agora)).toBe(false);
    });
});

describe('compendioBase', () => {
    it('minha ficha vence; seções ausentes viram {}', () => {
        const ov = overridesDoCompendio({ A: { compendioOverrides: { regras: { r: { titulo: 'deles' } } } }, B: null }, { compendioOverrides: { regras: { r: { titulo: 'minha' } } } });
        expect(ov.regras.r.titulo).toBe('minha');
        expect(ov.classes).toEqual({});
        expect(overridesDoCompendio().grands).toEqual({});
    });
    it('mesclar edita, apaga, cria e não muda a base', () => {
        const base = [{ id: 'a', nome: 'A', desc: 'd' }, { id: 'b', nome: 'B' }];
        const r = mesclarCompendio(base, { a: { nome: 'A2' }, b: { deletado: true }, c: { nome: 'C' }, d: null });
        expect(r).toEqual([{ id: 'a', nome: 'A2', desc: 'd' }, { nome: 'C', id: 'c' }]);
        expect(base[0].nome).toBe('A');
    });
});
