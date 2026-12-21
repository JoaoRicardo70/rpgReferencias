import { describe, it, expect, vi } from 'vitest';
import { resolverDestinoTela, executarAcaoTela } from './telaSexta';

const GRIMORIO = ['poderes', 'elementos', 'estados'];
const FICHA = ['identidade', 'analise', 'dominios', 'classificacao', 'arsenal', 'relicario', 'pactos', 'ajustes', 'combate'];

describe('página de outra aba (erro)', () => {
    it.each(GRIMORIO)('página do Grimório "%s" com destino mestre/perfil/mapa vira erro apontando grimorio', (p) => {
        ['mestre', 'perfil', 'mapa'].forEach((d) => {
            const r = resolverDestinoTela({ destino: d, pagina: p }, { isMestre: true });
            expect(r.erro).toMatch(/grimorio/);
            expect(r.aba).toBeUndefined();
        });
    });
    it.each(FICHA)('página da Ficha "%s" com destino perfil/config vira erro apontando ficha', (p) => {
        ['perfil', 'config'].forEach((d) => {
            const r = resolverDestinoTela({ destino: d, pagina: p }, {});
            expect(r.erro).toMatch(/ficha/);
        });
    });
    it('ignora caixa, acentos e prefixo "Página"', () => {
        expect(resolverDestinoTela({ destino: 'perfil', pagina: 'ANÁLISE' }, {}).erro).toMatch(/"ficha"/);
        expect(resolverDestinoTela({ destino: 'mapa', pagina: 'Página Elementos' }, {}).erro).toMatch(/"grimorio"/);
    });
    it('combate (aba) com página de outra tela: erro', () => {
        expect(resolverDestinoTela({ destino: 'combate', pagina: 'elementos' }, {}).erro).toMatch(/grimorio/);
        expect(resolverDestinoTela({ destino: 'combate', pagina: 'pactos' }, {}).erro).toMatch(/ficha/);
    });
    it('arsenal/combos são destinos da ficha, "estados" nunca vira Estado por engano', () => {
        expect(resolverDestinoTela({ destino: 'feed', pagina: 'arsenal' }, {}).erro).toMatch(/ficha/);
    });
});

describe('página que NÃO é erro', () => {
    it('aba com o mesmo nome da página', () => {
        const r = resolverDestinoTela({ destino: 'combate', pagina: 'combate' }, {});
        expect(r.erro).toBeUndefined();
        expect(r.aba).toBe('aba-combate');
    });
    it.each(['arsenal', 'combos'])('destino %s ignora página', (d) => {
        const r = resolverDestinoTela({ destino: d, pagina: 'combate' }, {});
        expect(r.erro).toBeUndefined();
        expect(r.paginaFicha).toBeDefined();
    });
    it.each(['5', 'Página 2', '12', '0'])('página numérica "%s" em outra aba', (p) => {
        expect(resolverDestinoTela({ destino: 'mapa', pagina: p }, {}).erro).toBeUndefined();
    });
    it.each(['ab', 'a', '', '  '])('texto curto "%s"', (p) => {
        expect(resolverDestinoTela({ destino: 'mapa', pagina: p }, {}).erro).toBeUndefined();
    });
    it.each(['est', 'elem', 'pode', 'ajust'])('nome parcial "%s"', (p) => {
        expect(resolverDestinoTela({ destino: 'mapa', pagina: p }, {}).erro).toBeUndefined();
    });
    it('pagina indefinida/nula e palavras sem relação', () => {
        expect(resolverDestinoTela({ destino: 'perfil' }, {}).erro).toBeUndefined();
        expect(resolverDestinoTela({ destino: 'perfil', pagina: null }, {}).erro).toBeUndefined();
        expect(resolverDestinoTela({ destino: 'perfil', pagina: 'qualquer coisa' }, {}).erro).toBeUndefined();
        expect(resolverDestinoTela({ destino: 'perfil', pagina: 'inicio' }, {}).erro).toBeUndefined();
    });
    it('não confunde nomes herdados do Object (constructor/toString)', () => {
        expect(resolverDestinoTela({ destino: 'perfil', pagina: 'constructor' }, {}).erro).toBeUndefined();
        expect(resolverDestinoTela({ destino: 'perfil', pagina: 'toString' }, {}).erro).toBeUndefined();
    });
});

describe('destinos grimorio e ficha mantêm o comportamento antigo', () => {
    it('grimorio com página válida e inválida', () => {
        expect(resolverDestinoTela({ destino: 'grimorio', pagina: 'elementos' }, {}).paginaGrimorio).toBe(2);
        expect(resolverDestinoTela({ destino: 'grimorio', pagina: '3' }, {}).paginaGrimorio).toBe(3);
        expect(resolverDestinoTela({ destino: 'grimorio', pagina: 'pactos' }, {}).erro).toMatch(/Páginas do Grimório/);
    });
    it('ficha com página válida e inválida', () => {
        expect(resolverDestinoTela({ destino: 'ficha', pagina: 'pactos' }, {}).paginaFicha).toBe(6);
        expect(resolverDestinoTela({ destino: 'ficha', pagina: 'elementos' }, {}).erro).toMatch(/Páginas da Ficha/);
    });
    it('sem página abre a aba', () => {
        expect(resolverDestinoTela({ destino: 'grimorio' }, {}).aba).toBe('aba-grimorio');
        expect(resolverDestinoTela({ destino: 'ficha' }, {}).aba).toBe('aba-Ficha Def');
    });
});

describe('executarAcaoTela com página errada', () => {
    it('retorna o erro e não chama navegar', () => {
        const navegar = vi.fn(() => 'agora');
        const r = executarAcaoTela('abrir_na_tela', { destino: 'mestre', pagina: 'estados' }, { isMestre: true }, { navegar });
        expect(r.erro).toMatch(/grimorio/);
        expect(r.ok).toBeUndefined();
        expect(navegar).not.toHaveBeenCalled();
    });
    it('pedido correto continua navegando', () => {
        const navegar = vi.fn(() => 'agora');
        const r = executarAcaoTela('abrir_na_tela', { destino: 'grimorio', pagina: 'estados' }, {}, { navegar });
        expect(r.ok).toBe(true);
        expect(navegar).toHaveBeenCalledTimes(1);
        expect(navegar.mock.calls[0][0].paginaGrimorio).toBe(3);
    });
});
