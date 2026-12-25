import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import MarcadosPanel from './Marcados';
import useStore from '../../stores/useStore';
import useMinhaVidaFalsa from '../shared/useVidaFalsa';

vi.mock('../../stores/useStore');
vi.mock('../shared/useVidaFalsa', () => ({ default: vi.fn(() => null) }));
vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarDivisorPoderMesa: vi.fn(() => Promise.resolve(true)),
}));

// Páginas 3-6 e 8 têm testes próprios; aqui só interessa a moldura do livro em volta delas.
vi.mock('./RelicarioPanel', () => ({ default: () => null }));
vi.mock('./ClassificacaoPanel', () => ({ default: () => null }));
vi.mock('./PactosPanel', () => ({ default: () => null }));
vi.mock('./CombateFichaPanel', () => ({ default: () => null }));
vi.mock('./AjustesPanel', () => ({ default: () => null }));

const AVATAR = 'data:image/png;base64,AA==';

function montar({ isMestre = false, pagina = 2, extra = {} } = {}) {
    const ficha = {
        mana: { base: 100000000 }, aura: { base: 100000000 }, chakra: { base: 100000000 }, corpo: { base: 100000000 },
        vida: { base: 100000000 }, divisores: {}, bio: { classe: '' }, estetica: {}, labels: {}, avatar: { base: AVATAR }, ...extra,
    };
    const state = {
        minhaFicha: ficha, updateFicha: vi.fn((cb) => cb(ficha)),
        meuNome: 'Testador', importarDaAbaStatus: vi.fn(), isMestre, personagens: {},
        divisorPoderMesa: 1, setDivisorPoderMesa: vi.fn(), efeitosTempArsenal: [], efeitosTempPassivosArsenal: [],
        fichaPaginaPedida: { pagina, capitulo: null },
    };
    useStore.mockImplementation((s) => (s ? s(state) : state));
    useStore.getState = vi.fn(() => state);
    return { ficha, state, ...render(<MarcadosPanel />) };
}

beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); useMinhaVidaFalsa.mockReturnValue(null); localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); document.body.className = ''; });

const TITULO = 'Mecânicas de Ascensão e Divisores';
// Linha de atributo = div com a borda pontilhada (contada sem depender da classe nova).
// Tabela única da Análise de Poder: uma linha por atributo (Base e Atual juntos), sem contar o cabeçalho.
const linhas = (c) => [...c.querySelectorAll('.analise-linha:not(.analise-linha--cabecalho)')];

describe.each([['com Grimório', 'theme-grimorio'], ['sem Grimório', 'theme-cyber']])('página 2 %s', (_, tema) => {
    beforeEach(() => { document.body.className = tema; });

    it.each([['jogador', false], ['mestre', true]])('uma pílula "Poder:" por linha de atributo (%s)', (_n, isMestre) => {
        const { container } = montar({ isMestre });
        const rows = linhas(container);
        const pilulas = [...container.querySelectorAll('.ficha-poder-pilula')];
        expect(rows).toHaveLength(8); // 8 atributos, Base e Atual na mesma linha
        expect(pilulas).toHaveLength(rows.length);
        rows.forEach(r => expect(r.querySelectorAll('.ficha-poder-pilula')).toHaveLength(1));
        pilulas.forEach(p => expect(p.textContent).toMatch(/^Poder: \S/));
    });

    it('exatamente um .ficha-ascensao, com o título dentro', () => {
        const { container } = montar();
        const caixas = container.querySelectorAll('.ficha-ascensao');
        expect(caixas).toHaveLength(1);
        expect(caixas[0].querySelector('h2').textContent).toBe(TITULO);
        expect([...container.querySelectorAll('h2')].filter(h => h.textContent === TITULO)).toHaveLength(1);
        expect(caixas[0].querySelector('.ficha-poder-pilula')).toBeNull();
    });

    it('os trechos de style inline usados pelo CSS alcançam as caixas certas', () => {
        const { container } = montar();
        const els = [...container.querySelectorAll('.ficha-ascensao [style]')];
        const com = (t) => els.filter(e => e.getAttribute('style').includes(t));
        expect(com('background: rgba(0, 0, 0, 0.8')).toHaveLength(15); // 3 do topo + 2 por categoria
        expect(com('background: rgba(0, 0, 0, 0.05)')).toHaveLength(6);
    });
});

it('outras páginas não têm pílulas de atributo nem .ficha-ascensao', () => {
    const { container } = montar({ pagina: 3 });
    expect(container.querySelector('.ficha-ascensao')).toBeNull();
    expect(container.querySelector('.ficha-poder-pilula')).toBeNull();
});

it('mesmos textos e styles inline com e sem theme-grimorio', () => {
    const foto = (tema) => {
        document.body.className = tema;
        const { container } = montar();
        const r = [...container.querySelectorAll('.ficha-poder-pilula, .ficha-ascensao, .ficha-ascensao *')]
            .map(e => ({ tag: e.tagName, cls: e.getAttribute('class'), texto: e.textContent, style: e.getAttribute('style') }));
        cleanup();
        return r;
    };
    const sem = foto('theme-cyber');
    expect(sem.length).toBeGreaterThan(17);
    expect(foto('theme-grimorio')).toEqual(sem);
});

const css = fs.readFileSync(path.resolve(__dirname, '../../../css/styles.css'), 'utf8');
const regrasDe = (bloco) => [...bloco.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map(m => ({ seletores: m[1].split(',').map(s => s.trim()), corpo: m[2] }));

describe('CSS da Etapa 3', () => {
    const inicio = css.indexOf('/* Etapa 3: Análise de Poder');
    const apos = css.indexOf('*/', inicio) + 2;
    const bloco = css.slice(apos, css.indexOf('/*', apos));
    // Os valores com "(" têm vírgulas: aqui cada regra tem um seletor só, então não se divide por vírgula.
    const seletores = [...bloco.matchAll(/([^{}]+)\{[^{}]*\}/g)].map(m => m[1].trim());

    it('todo seletor começa com body.theme-grimorio .ficha-grimorio', () => {
        expect(inicio).toBeGreaterThan(0);
        expect(seletores).toHaveLength(5);
        seletores.forEach(s => expect(s.startsWith('body.theme-grimorio .ficha-grimorio '), s).toBe(true));
        expect(bloco.replace(/[^{}]+\{[^{}]*\}/g, '').trim()).toBe('');
    });
});

describe('CSS do celular (max-width: 700px)', () => {
    const blocos = [];
    for (let i = css.indexOf('@media (max-width: 700px)'); i >= 0; i = css.indexOf('@media (max-width: 700px)', i + 1)) {
        let j = css.indexOf('{', i) + 1;
        const ini = j;
        for (let nivel = 1; nivel; j++) { if (css[j] === '{') nivel++; if (css[j] === '}') nivel--; }
        blocos.push(css.slice(ini, j - 1));
    }
    const bloco = blocos.find(b => b.includes('.ficha-botoes-topo'));
    const sel = regrasDe(bloco).flatMap(r => r.seletores).filter(s => s.includes('.ficha-botoes-topo') && /\bbutton\b/.test(s));

    it('a regra de botão mira só "> div > button"', () => {
        // Grimório e os outros estilos (ficha-layout-tema): as duas regras só pegam Guardar/Estilo, nunca o modal.
        expect(sel).toEqual(['body.theme-grimorio .ficha-grimorio .ficha-botoes-topo > div > button', '.ficha-layout-tema .ficha-botoes-topo > div > button']);
        sel.forEach(s => expect(s.endsWith('.ficha-botoes-topo > div > button')).toBe(true));
    });

    it('com o modal Estilo aberto, casa só com Guardar e Estilo', () => {
        document.body.className = 'theme-grimorio';
        const { container } = montar();
        fireEvent.click(screen.getByRole('button', { name: /Estilo/ }));
        const modal = container.querySelector('.ficha-modal-estilo');
        expect(modal.querySelectorAll('button').length).toBeGreaterThan(0);
        const casados = [...document.querySelectorAll(sel[0])];
        expect(casados.map(b => b.textContent)).toEqual(['💾 Guardar Ficha', '🎨 Estilo']);
        casados.forEach(b => expect(modal.contains(b)).toBe(false));
    });
});
