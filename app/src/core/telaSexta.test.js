import { describe, it, expect, vi } from 'vitest';
import {
    DECLARACOES_TELA, NOMES_TELA, DESTINOS_TELA, PAGINAS_GRIMORIO, PAGINAS_FICHA,
    acharNaFicha, resolverDestinoTela, executarAcaoTela, pedidoDePaginaValido, VALIDADE_PEDIDO_PAGINA,
} from './telaSexta';

const ficha = () => ({
    poderes: [{ id: 1, nome: 'Golpe Solar' }, { id: 2, nome: 'Golpe Lunar' }, { id: 3, nome: 'Barreira' }],
    ataquesElementais: { a: { id: 'e1', nome: 'Chama Azul' } },
    inventario: [{ id: 'i1', nome: 'Espada Longa' }, { id: 'i2', nome: 'Escudo' }],
});

describe('declarações', () => {
    it('expõe abrir_na_tela', () => {
        expect(NOMES_TELA).toEqual(['abrir_na_tela']);
        expect(DECLARACOES_TELA[0].parameters.properties.destino.enum).toContain('grimorio');
    });
    it('mapas de páginas', () => {
        expect(PAGINAS_GRIMORIO).toEqual({ poderes: 1, elementos: 2, estados: 3 });
        expect(PAGINAS_FICHA.arsenal).toBe(5);
        expect(DESTINOS_TELA.mestre.soMestre).toBe(true);
    });
});

describe('acharNaFicha', () => {
    it('exato, ignorando caixa e acentos', () => {
        expect(acharNaFicha(ficha(), 'golpe solar').item.id).toBe(1);
        expect(acharNaFicha(ficha(), 'ESCÚDO').campo).toBe('inventario');
    });
    it('parcial único', () => {
        expect(acharNaFicha(ficha(), 'barr').item.id).toBe(3);
    });
    it('parcial ambíguo => null', () => {
        expect(acharNaFicha(ficha(), 'golpe')).toBeNull();
    });
    it('exato vence parcial', () => {
        const f = { poderes: [{ id: 1, nome: 'Golpe' }, { id: 2, nome: 'Golpe Forte' }] };
        expect(acharNaFicha(f, 'golpe').item.id).toBe(1);
    });
    it('objetos (não só arrays) e campo correto', () => {
        const r = acharNaFicha(ficha(), 'chama');
        expect(r.campo).toBe('ataquesElementais');
    });
    it('vazios / sem id', () => {
        expect(acharNaFicha(null, 'x')).toBeNull();
        expect(acharNaFicha(ficha(), '')).toBeNull();
        expect(acharNaFicha({ poderes: [{ nome: 'Sem Id' }] }, 'sem id')).toBeNull();
        expect(acharNaFicha(ficha(), 'inexistente')).toBeNull();
    });
});

describe('resolverDestinoTela', () => {
    it('aba simples', () => {
        expect(resolverDestinoTela({ destino: 'combate' })).toMatchObject({ aba: 'aba-combate' });
        expect(resolverDestinoTela({ destino: 'MAPA' })).toMatchObject({ aba: 'aba-mapa' });
    });
    it('destino inválido', () => {
        expect(resolverDestinoTela({ destino: 'xyz' }).erro).toMatch(/Destinos válidos/);
        expect(resolverDestinoTela().erro).toBeTruthy();
    });
    it('mestre só para Mestre', () => {
        expect(resolverDestinoTela({ destino: 'mestre' }, { isMestre: false }).erro).toMatch(/Mestre/);
        const ok = resolverDestinoTela({ destino: 'mestre' }, { isMestre: true });
        expect(ok.aba).toBe('aba-mestre');
        expect(ok.soMestre).toBeUndefined();
    });
    it('páginas do grimório', () => {
        expect(resolverDestinoTela({ destino: 'grimorio', pagina: 'elementos' })).toMatchObject({ aba: 'aba-grimorio', paginaGrimorio: 2 });
        expect(resolverDestinoTela({ destino: 'grimorio', pagina: '3' }).paginaGrimorio).toBe(3);
        expect(resolverDestinoTela({ destino: 'grimorio', pagina: 'Página 1' }).paginaGrimorio).toBe(1);
        expect(resolverDestinoTela({ destino: 'grimorio', pagina: '9' }).erro).toMatch(/Grimório/);
        expect(resolverDestinoTela({ destino: 'grimorio', pagina: 'nada' }).erro).toBeTruthy();
    });
    it('páginas da ficha', () => {
        expect(resolverDestinoTela({ destino: 'ficha', pagina: 'pactos' }).paginaFicha).toBe(6);
        expect(resolverDestinoTela({ destino: 'ficha', pagina: 'análise' }).paginaFicha).toBe(2);
        expect(resolverDestinoTela({ destino: 'ficha', pagina: '8' }).paginaFicha).toBe(8);
        expect(resolverDestinoTela({ destino: 'ficha', pagina: '0' }).erro).toBeTruthy();
        expect(resolverDestinoTela({ destino: 'ficha', pagina: '99' }).erro).toBeTruthy();
    });
    it('arsenal tem página 5', () => {
        expect(resolverDestinoTela({ destino: 'arsenal' }).paginaFicha).toBe(5);
    });
    it('item', () => {
        const r = resolverDestinoTela({ item: 'Barreira' }, { minhaFicha: ficha() });
        expect(r).toMatchObject({ aba: 'aba-grimorio', paginaGrimorio: 1, destaque: { campo: 'poderes', id: 3 } });
        const i = resolverDestinoTela({ item: 'escudo' }, { minhaFicha: ficha() });
        expect(i).toMatchObject({ paginaFicha: 5, destaque: { campo: 'inventario', id: 'i2' } });
        expect(i.rotulo).toMatch(/Arsenal/);
    });
    it('item sem ficha / não achado / ambíguo', () => {
        expect(resolverDestinoTela({ item: 'x' }, {}).erro).toMatch(/desligados/);
        expect(resolverDestinoTela({ item: 'nada' }, { minhaFicha: ficha() }).erro).toMatch(/Não achei/);
        expect(resolverDestinoTela({ item: 'golpe' }, { minhaFicha: ficha() }).erro).toMatch(/Não achei/);
    });
});

describe('executarAcaoTela', () => {
    it('agora / depois', () => {
        const r1 = executarAcaoTela('abrir_na_tela', { destino: 'mapa' }, {}, { navegar: () => 'agora' });
        expect(r1.ok).toBe(true);
        expect(r1.instrucao).not.toMatch(/assim que terminar/);
        const r2 = executarAcaoTela('abrir_na_tela', { destino: 'mapa' }, {}, { navegar: () => 'depois' });
        expect(r2.instrucao).toMatch(/assim que terminar/);
    });
    it('passa o destino ao navegar', () => {
        const navegar = vi.fn(() => 'agora');
        executarAcaoTela('abrir_na_tela', { destino: 'grimorio', pagina: 'estados' }, {}, { navegar });
        expect(navegar).toHaveBeenCalledWith(expect.objectContaining({ paginaGrimorio: 3 }));
    });
    it('erros', () => {
        expect(executarAcaoTela('outra', {}, {}, {}).erro).toMatch(/desconhecida/);
        expect(executarAcaoTela('abrir_na_tela', { destino: 'zzz' }, {}, { navegar: vi.fn() }).erro).toBeTruthy();
        expect(executarAcaoTela('abrir_na_tela', { destino: 'mapa' }, {}, {}).erro).toBeTruthy();
        expect(executarAcaoTela('abrir_na_tela', { destino: 'mapa' }, {}, { navegar: () => false }).erro).toMatch(/Não consegui/);
        const navegar = () => { throw new Error('boom'); };
        expect(executarAcaoTela('abrir_na_tela', { destino: 'mapa' }, {}, { navegar }).erro).toMatch(/boom/);
    });
    it('não navega quando o destino é inválido', () => {
        const navegar = vi.fn();
        executarAcaoTela('abrir_na_tela', { destino: 'mestre' }, { isMestre: false }, { navegar });
        expect(navegar).not.toHaveBeenCalled();
    });
});

describe('pedidoDePaginaValido', () => {
    const agora = 1_000_000;
    it('vale por 5 s', () => {
        expect(pedidoDePaginaValido({ pagina: 2, em: agora - 1000 }, agora)).toBe(true);
        expect(pedidoDePaginaValido({ pagina: 2, em: agora - VALIDADE_PEDIDO_PAGINA }, agora)).toBe(true);
        expect(pedidoDePaginaValido({ pagina: 2, em: agora - 5001 }, agora)).toBe(false);
    });
    it('inválidos', () => {
        expect(pedidoDePaginaValido(null, agora)).toBe(false);
        expect(pedidoDePaginaValido({ pagina: 0, em: agora }, agora)).toBe(false);
        expect(pedidoDePaginaValido({ pagina: 1 }, agora)).toBe(false);
    });
});
