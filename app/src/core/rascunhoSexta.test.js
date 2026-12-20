import { describe, it, expect } from 'vitest';
import {
    campoDoRascunho, criarRascunho, rascunhoRecente, linhasDoRascunho, msPorCaractere, revelarRascunho,
    MS_POR_CARACTERE, PAUSA_ENTRE_LINHAS, DURACAO_MAX_ESCRITA, JANELA_NAVEGACAO_RASCUNHO,
} from './rascunhoSexta';

const L = (...t) => t.map(x => ({ rotulo: '', texto: x }));

describe('campoDoRascunho / criarRascunho', () => {
    it('mapeia tipos', () => {
        expect(campoDoRascunho('poder')).toBe('poderes');
        expect(campoDoRascunho('magia')).toBe('ataquesElementais');
        expect(campoDoRascunho('item')).toBe('inventario');
        expect(campoDoRascunho('tierlist')).toBeNull();
        expect(campoDoRascunho(undefined)).toBeNull();
    });
    it('cria rascunho', () => {
        const r = criarRascunho({ id: 'p1', tipo: 'poder', objeto: { nome: 'X' }, versao: 3 }, 500);
        expect(r).toEqual({ id: 'p1', tipo: 'poder', campo: 'poderes', objeto: { nome: 'X' }, versao: 3, em: 500, edicao: null });
        expect(criarRascunho({ id: 'p1', tipo: 'poder', objeto: {} }, 1).versao).toBe(1);
        expect(criarRascunho({ id: 7, tipo: 'item', objeto: {}, versao: 0 }, 1).id).toBe('7');
    });
    it('null quando inválido', () => {
        expect(criarRascunho({ id: 'a', tipo: 'tierlist', objeto: {} })).toBeNull();
        expect(criarRascunho({ id: 'a', tipo: 'poder' })).toBeNull();
        expect(criarRascunho({ tipo: 'poder', objeto: {} })).toBeNull();
    });
});

describe('rascunhoRecente', () => {
    it('janela de 10 s', () => {
        expect(JANELA_NAVEGACAO_RASCUNHO).toBe(10000);
        expect(rascunhoRecente({ em: 1000 }, 5000)).toBe(true);
        expect(rascunhoRecente({ em: 1000 }, 11000)).toBe(true);
        expect(rascunhoRecente({ em: 1000 }, 11001)).toBe(false);
        expect(rascunhoRecente(null)).toBe(false);
        expect(rascunhoRecente({})).toBe(false);
    });
});

describe('linhasDoRascunho', () => {
    it('vazio sem objeto', () => { expect(linhasDoRascunho('poder', null)).toEqual([]); });
    it('nome e descrição', () => {
        const l = linhasDoRascunho('poder', { nome: 'Golpe', descricao: 'Um  golpe\n forte', categoria: 'habilidade', dadosQtd: 2, dadosFaces: 6 });
        expect(l[0]).toEqual({ rotulo: 'Nome', texto: 'Golpe' });
        expect(l.find(x => x.rotulo === 'Descrição').texto).toBe('Um golpe forte');
    });
    it('sem nome => "Sem nome"', () => {
        expect(linhasDoRascunho('item', {})[0].texto).toBe('Sem nome');
    });
    it('corta textos longos em 220 com reticências', () => {
        const l = linhasDoRascunho('poder', { nome: 'A', descricao: 'x'.repeat(500) });
        const d = l.find(x => x.rotulo === 'Descrição').texto;
        expect(Array.from(d)).toHaveLength(220);
        expect(d.endsWith('…')).toBe(true);
    });
    it('efeitos ativos e passivos', () => {
        const l = linhasDoRascunho('item', { nome: 'E', efeitos: [{ nome: 'Fogo', atributo: 'forca', propriedade: 'bonus', valor: 5 }], efeitosPassivos: [{ atributo: 'vida', propriedade: 'mult', valor: 2 }, null] });
        expect(l.some(x => x.rotulo === '⚡' && x.texto.includes('Fogo: forca · bonus = 5'))).toBe(true);
        expect(l.some(x => x.rotulo === '🛡️' && x.texto.startsWith('Efeito:'))).toBe(true);
    });
    it('limita a 14 linhas', () => {
        const efeitos = Array.from({ length: 30 }, (_, i) => ({ nome: `e${i}`, atributo: 'a', propriedade: 'p', valor: i }));
        expect(linhasDoRascunho('item', { nome: 'E', efeitos }).length).toBeLessThanOrEqual(14);
    });
});

describe('msPorCaractere', () => {
    it('padrão para textos curtos', () => {
        expect(msPorCaractere(L('abc'))).toBe(MS_POR_CARACTERE);
        expect(msPorCaractere([])).toBe(MS_POR_CARACTERE);
        expect(msPorCaractere(null)).toBe(MS_POR_CARACTERE);
        expect(msPorCaractere(L(''))).toBe(MS_POR_CARACTERE);
    });
    it('acelera textos longos, mínimo 2', () => {
        const longo = L('x'.repeat(1000));
        const ms = msPorCaractere(longo);
        expect(ms).toBeLessThan(MS_POR_CARACTERE);
        expect(ms * 1000).toBeLessThanOrEqual(DURACAO_MAX_ESCRITA);
        expect(msPorCaractere(L('x'.repeat(100000)))).toBe(2);
    });
    it('total (com pausas) cabe em ~4.5 s (piso de 2 ms/char limita textos enormes)', () => {
        const linhas = L(...Array.from({ length: 5 }, () => 'y'.repeat(200)));
        const ms = msPorCaractere(linhas);
        const total = 1000 * ms + PAUSA_ENTRE_LINHAS * 4;
        expect(total).toBeLessThanOrEqual(DURACAO_MAX_ESCRITA + 1);
    });
});

describe('revelarRascunho', () => {
    const linhas = [{ rotulo: 'Nome', texto: 'abc' }, { rotulo: 'Tipo', texto: 'de' }];
    it('em 0: só a primeira linha vazia com cursor', () => {
        const r = revelarRascunho(linhas, 0);
        expect(r.completo).toBe(false);
        expect(r.linhas).toEqual([{ rotulo: 'Nome', texto: '', digitando: true }]);
    });
    it('digita por caractere', () => {
        const r = revelarRascunho(linhas, MS_POR_CARACTERE * 2);
        expect(r.linhas[0]).toMatchObject({ texto: 'ab', digitando: true });
    });
    it('pausa entre linhas: cursor fica na linha pronta', () => {
        const r = revelarRascunho(linhas, MS_POR_CARACTERE * 3 + 10);
        expect(r.completo).toBe(false);
        expect(r.linhas).toHaveLength(1);
        expect(r.linhas[0]).toMatchObject({ texto: 'abc', digitando: true });
    });
    it('segunda linha começa depois da pausa', () => {
        const r = revelarRascunho(linhas, MS_POR_CARACTERE * 3 + PAUSA_ENTRE_LINHAS + MS_POR_CARACTERE);
        expect(r.linhas).toHaveLength(2);
        expect(r.linhas[0].digitando).toBe(false);
        expect(r.linhas[1]).toMatchObject({ texto: 'd', digitando: true });
    });
    it('completo', () => {
        const r = revelarRascunho(linhas, 100000);
        expect(r.completo).toBe(true);
        expect(r.linhas.map(l => l.texto)).toEqual(['abc', 'de']);
        expect(r.linhas.every(l => !l.digitando)).toBe(true);
        expect(revelarRascunho(linhas, Number.MAX_SAFE_INTEGER).completo).toBe(true);
    });
    it('emojis não são partidos', () => {
        const r = revelarRascunho([{ rotulo: '', texto: '🔥🔥🔥' }], MS_POR_CARACTERE * 2);
        expect(r.linhas[0].texto).toBe('🔥🔥');
    });
    it('entradas inválidas', () => {
        expect(revelarRascunho(null, 10)).toEqual({ linhas: [], completo: true });
        expect(revelarRascunho(linhas, -5).linhas[0].texto).toBe('');
        expect(revelarRascunho(linhas, 'abc').linhas[0].texto).toBe('');
    });
    it('terminar em ≤ ~4.5 s para texto longo', () => {
        const longas = [{ rotulo: '', texto: 'z'.repeat(220) }, { rotulo: '', texto: 'z'.repeat(220) }, { rotulo: '', texto: 'z'.repeat(220) }];
        expect(revelarRascunho(longas, DURACAO_MAX_ESCRITA + 50).completo).toBe(true);
    });
});
