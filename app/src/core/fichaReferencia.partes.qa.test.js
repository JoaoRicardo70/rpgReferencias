import { describe, it, expect } from 'vitest';
import { lerReferencia, MAX_TRECHO_REFERENCIA } from './fichaReferencia';

const lin = (...l) => l.join('\n');

// [nome, ficha, consulta, encontradas, partes, tambemCitam, aviso]
const CASOS = [
    ['técnicas "Título:" com o elemento no nome',
        lin('Técnicas de Fogo:', 'Bola de Fogo:', 'x', 'Muralha de Fogo:', 'y'), 'fogo',
        ['Técnicas de Fogo', 'Bola de Fogo', 'Muralha de Fogo'], ['Técnicas de Fogo'], undefined, false],
    ['técnicas em CAIXA ALTA com o elemento no nome',
        lin('TÉCNICAS DE FOGO', 'BOLA DE FOGO', 'x', 'MURALHA DE FOGO', 'y'), 'fogo',
        ['TÉCNICAS DE FOGO', 'BOLA DE FOGO', 'MURALHA DE FOGO'], ['TÉCNICAS DE FOGO'], undefined, false],
    ['uma técnica leva só a sua descrição',
        lin('TÉCNICAS DE FOGO', 'Bola Ardente:', 'Descrição:', 'a', 'Muralha de Brasas:', 'b', 'Chuva de Cinzas:', 'c'), 'bola ardente',
        ['Bola Ardente', 'Descrição'], ['TÉCNICAS DE FOGO › Bola Ardente'], undefined, false],
    ['habilidade solta em PASSIVAS',
        lin('PASSIVAS', 'Fogo Interior:', 'f', 'Gelo Eterno:', 'g'), 'fogo',
        ['Fogo Interior'], ['PASSIVAS › Fogo Interior'], undefined, false],
    ['"Forma de Fogo" sob "Técnicas:"',
        lin('Técnicas:', 'Forma de Fogo:', 'a', 'Bola de Fogo:', 'b', 'Dragão de Fogo:', 'c'), 'fogo',
        ['Forma de Fogo', 'Bola de Fogo', 'Dragão de Fogo'],
        ['Técnicas › Forma de Fogo', 'Técnicas › Bola de Fogo', 'Técnicas › Dragão de Fogo'], undefined, false],
    ['markdown com **Custo:**',
        lin('## Fogo', '**Custo:**', '2', '### Bola', 'x', '## Água', 'y'), 'fogo',
        ['Fogo', 'Custo', 'Bola'], ['Fogo'], undefined, false],
    ['dois capítulos de fogo geram aviso',
        lin('TÉCNICAS DE FOGO', 'Bola:', 'x', 'HABILIDADES DE FOGO', 'Aura:', 'y'), 'fogo',
        ['TÉCNICAS DE FOGO', 'Bola', 'HABILIDADES DE FOGO', 'Aura'], ['TÉCNICAS DE FOGO', 'HABILIDADES DE FOGO'], undefined, true],
    ['CAIXA ALTA com DESCRIÇÃO: em cada técnica',
        lin('TÉCNICAS DE FOGO', 'BOLA ARDENTE', 'DESCRIÇÃO:', 'a', 'MURALHA DE BRASAS', 'DESCRIÇÃO:', 'b', 'CHUVA DE CINZAS', 'c'), 'fogo',
        ['TÉCNICAS DE FOGO', 'BOLA ARDENTE', 'DESCRIÇÃO', 'MURALHA DE BRASAS', 'DESCRIÇÃO', 'CHUVA DE CINZAS'], ['TÉCNICAS DE FOGO'], undefined, false],
    ['**Descrição:** decorada',
        lin('TÉCNICAS DE FOGO', 'BOLA DE FOGO', '**Descrição:**', 'a', 'MURALHA DE FOGO', '**Descrição:**', 'b'), 'fogo',
        ['TÉCNICAS DE FOGO', 'BOLA DE FOGO', 'Descrição', 'MURALHA DE FOGO', 'Descrição'], ['TÉCNICAS DE FOGO'], undefined, false],
    ['técnica cujo nome tem palavra de capítulo ("Golpes Gêmeos")',
        lin('TÉCNICAS DE VENTO', 'Golpes Gêmeos:', 'Descrição:', 'g', 'Tornado:', 'Descrição:', 't'), 'golpes gemeos',
        ['Golpes Gêmeos', 'Descrição'], ['TÉCNICAS DE VENTO › Golpes Gêmeos'], undefined, false],
    ['para antes de Água e Passivas',
        lin('Técnicas de Fogo:', 'Bola:', 'x', 'Habilidades de Fogo:', 'Aura:', 'y', 'Técnicas de Água:', 'Jato:', 'z', 'Passivas:', 'P:', 'w'), 'fogo',
        ['Técnicas de Fogo', 'Bola', 'Habilidades de Fogo', 'Aura'], ['Técnicas de Fogo', 'Habilidades de Fogo'], undefined, true],
    ['capítulo que é só o elemento',
        lin('FOGO', 'BOLA', 'DESCRIÇÃO:', 'a', 'MURALHA', 'b', 'ÁGUA', 'JATO', 'c'), 'fogo',
        ['FOGO', 'BOLA', 'DESCRIÇÃO', 'MURALHA'], ['FOGO'], undefined, false],
    ['capítulos com emoji',
        lin('🔥 Técnicas de Fogo', '🔥 Bola Ardente', 'a', '🔥 Muralha', 'b', '💧 Técnicas de Água', 'c'), 'técnicas de fogo',
        ['🔥 Técnicas de Fogo', '🔥 Bola Ardente', '🔥 Muralha'], ['🔥 Técnicas de Fogo'], undefined, false],
    ['técnica "Gelo:" dentro de Água',
        lin('Técnicas de Água:', 'Jato:', 'x', 'Gelo:', 'y', 'Maré:', 'z', 'Técnicas de Fogo:', 'f'), 'água',
        ['Técnicas de Água', 'Jato', 'Gelo', 'Maré'], ['Técnicas de Água'], undefined, false],
    ['"GELO" em CAIXA ALTA dentro de Água',
        lin('TÉCNICAS DE ÁGUA', 'GELO', 'x', 'JATO', 'y'), 'água',
        ['TÉCNICAS DE ÁGUA', 'GELO', 'JATO'], ['TÉCNICAS DE ÁGUA'], undefined, false],
    ['técnica "Fogo:" dentro de Habilidades de Fogo',
        lin('Habilidades de Fogo:', 'Fogo:', 'x', 'Calor:', 'y'), 'fogo',
        ['Habilidades de Fogo', 'Fogo', 'Calor'], ['Habilidades de Fogo'], undefined, false],
    ['técnica "Sombras:" dentro de Fogo',
        lin('Técnicas de Fogo:', 'Bola:', 'x', 'Sombras:', 'y', 'Muralha:', 'z'), 'fogo',
        ['Técnicas de Fogo', 'Bola', 'Sombras', 'Muralha'], ['Técnicas de Fogo'], undefined, false],
    ['capítulo "Técnicas:" inteiro',
        lin('Técnicas:', 'Jato:', 'x', 'Gelo:', 'y', 'Maré:', 'z'), 'técnicas',
        ['Técnicas', 'Jato', 'Gelo', 'Maré'], ['Técnicas'], undefined, false],
    ['"Elemento Fogo" não leva "Elemento Água"',
        lin('Elemento Fogo:', 'Bola:', 'x', 'Elemento Água:', 'Jato:', 'y'), 'fogo',
        ['Elemento Fogo', 'Bola'], ['Elemento Fogo'], undefined, false],
    ['habilidade de outra parte vai só para tambemCitam',
        lin('TÉCNICAS DE FOGO', 'Bola:', 'x', 'PASSIVAS', 'Fogo Interior:', 'f'), 'fogo',
        ['TÉCNICAS DE FOGO', 'Bola'], ['TÉCNICAS DE FOGO'], ['PASSIVAS › Fogo Interior'], false],
];

const rotulos = (texto) => texto.split('\n').filter(l => l.startsWith('▸ ['));

describe('lerReferencia: partes, aviso e tambemCitam (tabela)', () => {
    it.each(CASOS)('%s', (_nome, ficha, consulta, encontradas, partes, tambem, aviso) => {
        const r = lerReferencia(ficha, consulta);
        expect(r.encontradas).toEqual(encontradas);
        expect(r.partes).toEqual(partes);
        expect(r.tambemCitam).toEqual(tambem);
        expect(!!r.aviso).toBe(aviso);
        expect(!!r.dicaTambem).toBe(!!tambem);
        partes.forEach(p => {
            expect(r.texto).toContain(`══ 📂 PARTE: ${p} ══`);
            expect(r.texto).toContain(`▸ [${p}]`);
        });
        expect(r.texto.split('══ 📂 PARTE:').length - 1).toBe(partes.length);
        rotulos(r.texto).forEach(l => expect(l).not.toMatch(/(\[|› )(Descrição|DESCRIÇÃO|Custo)\]/));
    });
});

describe('lerReferencia: rótulos', () => {
    it('o texto de "Fogo Interior" fica fora quando está em tambemCitam, e pode ser lido pelo título', () => {
        const ficha = lin('TÉCNICAS DE FOGO', 'Bola:', 'x', 'PASSIVAS', 'Fogo Interior:', 'chama que aquece');
        expect(lerReferencia(ficha, 'fogo').texto).not.toMatch(/Fogo Interior|chama que aquece/);
        expect(lerReferencia(ficha, 'fogo interior').texto).toContain('chama que aquece');
    });

    it('cada técnica tem o seu rótulo com o caminho', () => {
        const r = lerReferencia(lin('TÉCNICAS DE FOGO', 'Bola:', 'x', 'Muralha:', 'y'), 'fogo');
        expect(rotulos(r.texto)).toEqual(['▸ [TÉCNICAS DE FOGO]', '▸ [TÉCNICAS DE FOGO › Bola]', '▸ [TÉCNICAS DE FOGO › Muralha]']);
    });

    it.each(['Descrição:', 'Custo de Mana:', '**Custo:**'])('campo %s não ganha rótulo e fica com a técnica de cima', (campo) => {
        const r = lerReferencia(lin('TÉCNICAS DE FOGO', 'Bola:', campo, 'valor1', 'Muralha:', 'y'), 'fogo');
        expect(rotulos(r.texto)).toHaveLength(3);
        const bola = r.texto.indexOf('▸ [TÉCNICAS DE FOGO › Bola]');
        const muralha = r.texto.indexOf('▸ [TÉCNICAS DE FOGO › Muralha]');
        expect(r.texto.slice(bola, muralha)).toContain(`${campo}\nvalor1`);
    });

    it.each(['Dano Crítico', 'Defesa Absoluta'])('"%s:" é técnica com rótulo próprio', (nome) => {
        const r = lerReferencia(lin('TÉCNICAS DE FOGO', 'Bola:', 'x', `${nome}:`, 'y'), 'fogo');
        expect(r.texto).toContain(`▸ [TÉCNICAS DE FOGO › ${nome}]`);
    });

    it('caminho longo é cortado pelo começo e mantém o título da técnica', () => {
        const r = lerReferencia(lin(`# ${'N'.repeat(65)}`, `## ${'O'.repeat(65)}`, `### ${'P'.repeat(65)}`, '#### Bola de Fogo', 'z'), 'bola');
        expect(r.partes[0].startsWith('…')).toBe(true);
        expect(r.partes[0].endsWith('› Bola de Fogo')).toBe(true);
        expect(r.partes[0].length).toBeLessThanOrEqual(200);
        expect(r.texto).toContain(`▸ [${r.partes[0]}]`);
    });

    it('ficha sem títulos devolve o texto cru', () => {
        const ficha = 'era uma vez um mago de fogo que andava\n\noutro parágrafo sobre gelo\n\nmais fogo aqui no texto';
        const r = lerReferencia(ficha, 'fogo');
        expect(r.texto).toBe(ficha);
        expect(r.aviso).toBeUndefined();
    });
});

describe('lerReferencia: paginação com rótulos', () => {
    const todasAsPaginas = (ficha, consulta) => {
        const primeira = lerReferencia(ficha, consulta);
        return Array.from({ length: primeira.paginas }, (_, i) => lerReferencia(ficha, consulta, i + 1).texto);
    };

    it('muitas técnicas: várias páginas, todas no limite e abrindo com rótulo', () => {
        const ficha = ['TÉCNICAS DE FOGO', ...Array.from({ length: 50 }, (_, i) =>
            lin(`Golpe ${i}:`, 'arde muito '.repeat(40), 'Descrição:', `fim-${i}. `.repeat(10)))].join('\n');
        const paginas = todasAsPaginas(ficha, 'fogo');
        expect(paginas.length).toBeGreaterThan(1);
        paginas.forEach(p => expect(p.length).toBeLessThanOrEqual(MAX_TRECHO_REFERENCIA));
        paginas.slice(1).forEach(p => expect(p).toMatch(/^(▸ \[|══)/));
        const tudo = paginas.join('\n');
        for (let i = 0; i < 50; i++) expect(tudo).toContain(`fim-${i}.`);
    });

    it('técnica maior que a página continua com "(continuação)"', () => {
        const ficha = lin('TÉCNICAS DE FOGO', 'Golpe:', ...Array.from({ length: 700 }, (_, i) => `linha ${i} ${'z'.repeat(30)}`));
        const paginas = todasAsPaginas(ficha, 'fogo');
        expect(paginas.length).toBeGreaterThan(2);
        paginas.forEach(p => expect(p.length).toBeLessThanOrEqual(MAX_TRECHO_REFERENCIA));
        paginas.slice(1).forEach(p => expect(p.startsWith('▸ [TÉCNICAS DE FOGO › Golpe] (continuação)\n')).toBe(true));
    });

    it('página que começa num campo abre com o caminho da técnica de cima', () => {
        const ficha = lin('TÉCNICAS DE FOGO', 'Golpe:', 'a'.repeat(11000), 'Descrição:', 'b'.repeat(5000));
        const paginas = todasAsPaginas(ficha, 'fogo');
        expect(paginas).toHaveLength(2);
        expect(paginas[1].startsWith('▸ [TÉCNICAS DE FOGO › Golpe] (continuação)\nDescrição:')).toBe(true);
    });
});

describe('lerReferencia: desempenho', () => {
    it('1.000.000 de caracteres de "Ki:" em menos de 10 s', () => {
        const ficha = 'Ki:\n'.repeat(250000);
        const inicio = Date.now();
        const r = lerReferencia(ficha, 'ki');
        expect(Date.now() - inicio).toBeLessThan(10000);
        expect(r.texto.length).toBeLessThanOrEqual(MAX_TRECHO_REFERENCIA);
    }, 30000);
});
