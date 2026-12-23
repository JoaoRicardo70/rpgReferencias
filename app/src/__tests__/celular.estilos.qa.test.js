import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const raiz = process.cwd();
const ler = (rel) => fs.readFileSync(path.join(raiz, rel), 'utf8');
const css = ler('css/styles.css');

function ultimoBlocoMedia(texto) {
    const marca = '@media (max-width: 600px) {';
    const ini = texto.lastIndexOf(marca);
    if (ini < 0) return '';
    const abre = texto.indexOf('{', ini);
    let nivel = 0;
    for (let i = abre; i < texto.length; i++) {
        if (texto[i] === '{') nivel++;
        else if (texto[i] === '}') { nivel--; if (nivel === 0) return texto.slice(abre + 1, i); }
    }
    return texto.slice(abre + 1);
}

const bloco = ultimoBlocoMedia(css);

// minmax com px puro >= 280 antes de ", 1fr)" sem min(
const padrao = /minmax\(\s*(?!min\()(\d+)px\s*,\s*1fr\s*\)/g;
const achados = (texto) => [...texto.matchAll(padrao)].filter((m) => Number(m[1]) >= 280).map((m) => m[0]);

describe('celular: CSS (ultimo bloco so de @media max-width 600px)', () => {
    it('o bloco existe e nao esta vazio', () => {
        expect(bloco.length).toBeGreaterThan(100);
    });
    it.each([
        '.app-layout:not(.nav-mesa) .main-content:not(.modo-mapa)',
        '.app-layout.nav-orbe .main-content:not(.modo-mapa)',
        '.glass-panel:not(#aba-mapa)',
        '.orbe-anel { --orbe-escala: 0.7',
        '.compendio-panel',
        '.compendio-menu-lista',
        '.compendio-conteudo',
        '.sexta-campo',
        '.ficha-diario-nome',
    ])('contem a regra %s', (trecho) => {
        expect(bloco).toContain(trecho);
    });
    it('mantem .nav-mesa .main-content { padding: 0; } fora do bloco celular', () => {
        expect(css).toContain('.nav-mesa .main-content { padding: 0; }');
    });
    it('o modo Mesa nao recebe padding do bloco celular', () => {
        expect(bloco).not.toMatch(/\.nav-mesa \.main-content\s*\{/);
    });
    it('@keyframes orbe-abre usa var(--orbe-escala', () => {
        const m = css.match(/@keyframes orbe-abre[^\n]*/);
        expect(m).not.toBeNull();
        expect(m[0]).toContain('var(--orbe-escala');
    });
    it('.orbe-anel base define --orbe-escala e usa scale(var(--orbe-escala))', () => {
        const m = css.match(/^\.orbe-anel \{[^}]*\}/m);
        expect(m[0]).toContain('--orbe-escala: 1');
        expect(m[0]).toContain('scale(var(--orbe-escala))');
    });
    it('chaves do CSS estao balanceadas', () => {
        const sem = css.replace(/\/\*[\s\S]*?\*\//g, '');
        expect((sem.match(/\{/g) || []).length).toBe((sem.match(/\}/g) || []).length);
    });
});

describe('celular: grades sem minmax(px>=280, 1fr) rigido', () => {
    it('o detector pega o padrao ruim e aceita o bom', () => {
        expect(achados('grid-template-columns: repeat(auto-fill, minmax(300px, 1fr))')).toHaveLength(1);
        expect(achados('minmax(min(300px, 100%), 1fr)')).toHaveLength(0);
        expect(achados('minmax(200px, 1fr)')).toHaveLength(0);
    });
    it('styles.css nao tem ocorrencias', () => {
        expect(achados(css)).toEqual([]);
    });
    it.each([
        'src/components/compendio/CompendioSubComponents.jsx',
        'src/components/ficha/AbaDominios.jsx',
        'src/components/Ficha Def/ClassificacaoPanel.jsx',
        'src/components/Ficha Def/Marcados.jsx',
        'src/components/Ficha Def/RelicarioPanel.jsx',
        'src/components/mestre/MestreSubComponents.jsx',
    ])('%s nao tem ocorrencias', (arq) => {
        expect(achados(ler(arq))).toEqual([]);
    });
});

describe('celular: ganchos de classe no JSX', () => {
    const marc = ler('src/components/Ficha Def/Marcados.jsx');
    it.each(['ficha-diario-coluna', 'ficha-diario-nome-linha', 'ficha-diario-nome', 'ficha-diario-titulo', 'ficha-scouter', 'ficha-scouter-restringir'])('Marcados.jsx usa a classe %s', (c) => {
        expect(marc).toContain(c);
    });
    it('CampoMagico recebe className e repassa ao campo (nao exportado, checado no texto)', () => {
        expect(marc).toMatch(/const CampoMagico = \(\{[^\n]*soAoSair = false, className \}\)/);
        expect(marc).toMatch(/className=\{className\}/);
    });
});
