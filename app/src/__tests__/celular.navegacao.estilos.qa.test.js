import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const css = fs.readFileSync(path.join(process.cwd(), 'css/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const regra = (seletor) => {
    const esc = seletor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return [...css.matchAll(new RegExp(`(?:^|\\})\\s*${esc}\\s*\\{([^}]*)\\}`, 'gm'))].map(m => m[1]).join(' ');
};

describe('CSS da navegação do celular', () => {
    it.each([
        ['.app-layout.nav-celular .mapa-panel', 'flex-direction: column'],
        ['.app-layout.nav-celular .mapa-moldura-coluna', 'min-width: 0'],
        ['.app-layout.nav-celular .mapa-moldura-coluna', 'width: 100%'],
        ['body.tela-celular .sexta-gaveta-botao', 'display: none'],
        ['body.tela-celular .sexta-gaveta', 'bottom: var(--altura-barra-celular)'],
        ['.barra-celular', 'position: fixed'],
        ['.barra-celular', 'grid-template-columns: repeat(5, 1fr)'],
    ])('%s tem %s', (sel, decl) => { expect(regra(sel)).toContain(decl); });

    it('toda classe barra-celular-* usada no JSX tem regra', () => {
        const jsx = fs.readFileSync(path.join(process.cwd(), 'src/components/layout/BarraCelular.jsx'), 'utf8');
        const classes = new Set(jsx.match(/barra-celular(-[a-z]+)*/g));
        classes.forEach(c => expect(css, c).toMatch(new RegExp(`\\.${c}(?![\\w-])`)));
    });
    it('chaves balanceadas e o último bloco de 600px continua com regras', () => {
        expect(css.split('{').length).toBe(css.split('}').length);
        const ini = css.lastIndexOf('@media (max-width: 600px) {');
        expect(ini).toBeGreaterThan(0);
        expect(css.slice(ini)).toContain('.glass-panel:not(#aba-mapa)');
    });
});
