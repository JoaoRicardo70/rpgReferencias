import { describe, it, expect } from 'vitest';
import {
    prepararFichaReferencia, indiceDaReferencia, resumoDaReferencia, lerReferencia,
    MAX_FICHA_REFERENCIA, MAX_TRECHO_REFERENCIA, MAX_SECOES_INDICE,
} from './fichaReferencia';

describe('prepararFichaReferencia', () => {
    it('normaliza CRLF/CR, apara e limita linhas vazias', () => {
        expect(prepararFichaReferencia('  a\r\nb\rc\n\n\n\n\n\nd  ')).toEqual({ texto: 'a\nb\nc\n\n\nd', cortado: false, tamanhoOriginal: 9 });
    });
    it.each([undefined, null, '', '  \n\t '])('vazio (%j)', (v) => {
        expect(prepararFichaReferencia(v)).toEqual({ texto: '', cortado: false, tamanhoOriginal: 0 });
    });
    it('corta só acima do limite', () => {
        expect(prepararFichaReferencia('a'.repeat(MAX_FICHA_REFERENCIA)).cortado).toBe(false);
        const r = prepararFichaReferencia('a'.repeat(MAX_FICHA_REFERENCIA + 1));
        expect(r).toMatchObject({ cortado: true, tamanhoOriginal: MAX_FICHA_REFERENCIA + 1 });
        expect(r.texto).toHaveLength(MAX_FICHA_REFERENCIA);
    });
});

describe('índice e resumo', () => {
    it('índice traz título e tamanho', () => {
        const i = indiceDaReferencia('# A\nx\n# B\ny\n# C\nz');
        expect(i.map(s => s.titulo)).toEqual(['A', 'B', 'C']);
        expect(i[0].tamanho).toBe(5);
        expect(indiceDaReferencia('')).toEqual([]);
    });
    it('resumo com e sem data, singular e plural', () => {
        expect(resumoDaReferencia(null)).toBe('');
        expect(resumoDaReferencia({ texto: '' })).toBe('');
        expect(resumoDaReferencia({ texto: 'abc' })).toBe('3 caracteres · 1 seção');
        expect(resumoDaReferencia({ texto: '# A\nx\n# B\ny\n# C\nz', em: Date.now() })).toMatch(/^17 caracteres · 3 seções · \d\d\/\d\d/);
    });
});

describe('lerReferencia: índice e erros', () => {
    const texto = Array.from({ length: 3 }, (_, i) => `# Parte ${i}\nx`).join('\n');
    it('sem secao devolve títulos sem "outras"', () => {
        const r = lerReferencia(texto);
        expect(r).toMatchObject({ secoes: ['Parte 0', 'Parte 1', 'Parte 2'], total: 3 });
        expect(r.outras).toBeUndefined();
    });
    // A ficha de referência não junta seções (precisa de todos os títulos): o índice lista 120 e avisa o resto.
    it('o índice lista até 120 títulos e avisa quantos ficaram de fora', () => {
        const r = lerReferencia(Array.from({ length: 200 }, (_, i) => `# P${i}\nx`).join('\n'));
        expect(r.secoes.length).toBe(MAX_SECOES_INDICE);
        expect(r.total).toBe(200);
        expect(r.outras).toMatch(/\+80/);
    });
    it('vazia, só stop words e seção desconhecida', () => {
        expect(lerReferencia('  ').erro).toMatch(/vazia/);
        expect(lerReferencia(texto, 'da ficha').secoes).toHaveLength(3);
        expect(lerReferencia(texto, 'da ficha').erro).toBeTruthy();
        const r = lerReferencia(texto, 'necromancia');
        expect(r.erro).toContain('necromancia');
        expect(r.secoes).toHaveLength(3);
    });
    it('sem título que bata, procura no conteúdo', () => {
        const r = lerReferencia('# A\nnada\n# B\num dragão\n# C\nnada', 'dragao');
        expect(r.encontradas).toEqual(['B']);
    });
});

const layouts = {
    'markdown #/##': '# Técnicas de Fogo\n## Bola Ardente\ngolpe-um\n## Muralha Rubra\ngolpe-dois\n# Técnicas de Água\n## Jato\nagua-x',
    'CAIXA ALTA com subtítulos em CAIXA ALTA': 'TÉCNICAS DE FOGO\nBOLA ARDENTE\ngolpe-um\nMURALHA RUBRA\ngolpe-dois\nTÉCNICAS DE ÁGUA\nJATO\nagua-x',
    '"Técnicas de Fogo:" com "Nome:"': 'Técnicas de Fogo:\nBola Ardente:\ngolpe-um\nMuralha Rubra:\ngolpe-dois\nTécnicas de Água:\nJato:\nagua-x',
    'capítulos com emoji': '🔥 Fogo\nBola Ardente:\ngolpe-um\nMuralha Rubra:\ngolpe-dois\n💧 Água\nJato:\nagua-x',
    'CAIXA ALTA com "Nome:"': 'TÉCNICAS DE FOGO\nBola Ardente:\ngolpe-um\nMuralha Rubra:\ngolpe-dois\nTÉCNICAS DE ÁGUA\nJato:\nagua-x',
};
const temOsDois = (t) => {
    for (const q of ['Técnicas de Fogo', 'fogo']) {
        const r = lerReferencia(t, q);
        expect(r.texto).toContain('golpe-um');
        expect(r.texto).toContain('golpe-dois');
        expect(r.texto).not.toContain('agua-x');
    }
};

describe('lerReferencia: capítulos', () => {
    it.each(Object.entries(layouts))('%s', (_, t) => temOsDois(t));
    it('"# Fogo/## Bola/# Água/y" não inclui Água', () => {
        const r = lerReferencia('# Fogo\n## Bola\nx\n# Água\ny', 'fogo');
        expect(r.encontradas).toEqual(['Fogo', 'Bola']);
    });
});

// Variações comuns em fichas do Google Docs.
describe('lerReferencia: capítulo com texto próprio ou "Descrição:" dentro da técnica', () => {
    it('"Técnicas de Fogo:" com uma linha de introdução', () =>
        temOsDois(layouts['"Técnicas de Fogo:" com "Nome:"'].replace('Fogo:\n', 'Fogo:\nGolpes do clã.\n')));
    it('CAIXA ALTA com introdução e subtítulos em CAIXA ALTA', () =>
        temOsDois(layouts['CAIXA ALTA com subtítulos em CAIXA ALTA'].replace('FOGO\n', 'FOGO\nGolpes do clã.\n')));
    it('cada técnica com "Descrição:" na linha de baixo', () =>
        temOsDois('Técnicas de Fogo:\nBola Ardente:\nDescrição:\ngolpe-um\nMuralha Rubra:\nDescrição:\ngolpe-dois\nTécnicas de Água:\nJato:\nagua-x'));
});

// Acima de 120 títulos, separarBlocos junta os menores (os cabeçalhos de capítulo) ao bloco anterior.
describe('lerReferencia: ficha grande (mais de 120 títulos)', () => {
    const tecnicas = (p, n) => Array.from({ length: n }, (_, i) => `${p} ${i}:\ngolpe-${p}-${i} com uma descrição razoável do efeito`).join('\n');
    const ficha = `Técnicas de Terra:\n${tecnicas('terra', 70)}\nTécnicas de Fogo:\n${tecnicas('chama', 3)}\nTécnicas de Água:\n${tecnicas('onda', 70)}`;
    it('"Técnicas de Fogo" traz só o fogo', () => {
        const r = lerReferencia(ficha, 'Técnicas de Fogo');
        expect(r.texto).toContain('golpe-chama-0');
        expect(r.texto).toContain('golpe-chama-2');
        expect(r.texto).not.toContain('golpe-onda');
        expect(r.texto).not.toContain('golpe-terra');
    });
});

describe('lerReferencia: paginação', () => {
    const linhas = Array.from({ length: 4000 }, (_, i) => `linha ${i} do grimorio sem titulo nenhum.`);
    const juntar = (texto) => {
        const primeira = lerReferencia(texto, 'grimorio');
        const paginas = [primeira];
        for (let p = 2; p <= primeira.paginas; p++) paginas.push(lerReferencia(texto, 'grimorio', p));
        return paginas;
    };
    it.each([['linhas', '\n'], ['parágrafos', '\n\n']])('160 mil sem títulos (%s): tudo alcançável', (_, sep) => {
        const texto = linhas.join(sep);
        expect(texto.length).toBeGreaterThan(155000);
        const paginas = juntar(texto);
        const tudo = paginas.map(p => p.texto).join('\n');
        expect(linhas.filter(l => !tudo.includes(l))).toEqual([]);
        paginas.forEach((p, i) => {
            expect(p.texto.length).toBeLessThanOrEqual(MAX_TRECHO_REFERENCIA);
            expect(Boolean(p.continua)).toBe(i < paginas.length - 1);
        });
    });
    it('sem espaços nem quebras também não perde nada', () => {
        const texto = `grimorio${'x'.repeat(30000)}FIM`;
        expect(juntar(texto).map(p => p.texto).join('')).toBe(texto);
    });
    it.each([[0, 1], [-5, 1], ['abc', 1], [undefined, 1], [2.9, 2], ['2', 2], [9999, 'ultima']])('pagina %j é ajustada', (pedida, esperada) => {
        const r = lerReferencia(linhas.join('\n'), 'grimorio', pedida);
        expect(r.pagina).toBe(esperada === 'ultima' ? r.paginas : esperada);
    });
});
