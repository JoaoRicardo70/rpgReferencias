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

function montar({ estetica = {}, avatar = { base: AVATAR }, bio = { classe: '' }, extra = {} } = {}) {
    const ficha = {
        mana: { base: 100000000 }, aura: { base: 100000000 }, chakra: { base: 100000000 }, corpo: { base: 100000000 },
        vida: { base: 100000000 }, divisores: {}, bio, estetica, labels: {}, avatar, ...extra,
    };
    const state = {
        minhaFicha: ficha, updateFicha: vi.fn((cb) => cb(ficha)),
        meuNome: 'Testador', importarDaAbaStatus: vi.fn(), isMestre: false, personagens: {},
        divisorPoderMesa: 1, setDivisorPoderMesa: vi.fn(), efeitosTempArsenal: [], efeitosTempPassivosArsenal: [],
    };
    useStore.mockImplementation((s) => (s ? s(state) : state));
    useStore.getState = vi.fn(() => state);
    return { ficha, state, ...render(<MarcadosPanel />) };
}
const grimorio = () => { document.body.className = 'theme-grimorio'; };
const CLASSES = ['ficha-scouter', 'ficha-scouter-brilho', 'ficha-scouter-valor', 'ficha-scouter-grau', 'ficha-fadiga', 'ficha-descansar'];
const um = (c, cls) => { const l = c.querySelectorAll(`.${cls}`); expect(l, cls).toHaveLength(1); return l[0]; };

beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); useMinhaVidaFalsa.mockReturnValue(null); localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); document.body.className = ''; });

describe.each([['com Grimório', 'theme-grimorio'], ['sem Grimório', 'theme-cyber']])('classNames da etapa 2 %s', (_, tema) => {
    beforeEach(() => { document.body.className = tema; });

    it('cada caixa existe uma única vez, no elemento esperado', () => {
        const { container } = montar();
        const [scouter, brilho, valor, grau, fadiga, descansar] = CLASSES.map(c => um(container, c));
        expect(scouter.contains(brilho) && scouter.contains(valor) && scouter.contains(grau)).toBe(true);
        expect(brilho.children).toHaveLength(0);
        expect(brilho.textContent).toBe('');
        expect(brilho.style.pointerEvents).toBe('none');
        expect(valor.tagName).toBe('SPAN');
        expect(valor.style.fontSize).toBe('3.2em');
        expect(grau.textContent).toMatch(/^V\d+$/);
        expect(grau.previousElementSibling.textContent).toBe('Grau Vital');
        expect(fadiga.querySelector('h2').textContent).toContain('Fadiga de Combate');
        expect(descansar.tagName).toBe('BUTTON');
        expect(descansar.textContent).toContain('Descansar');
        expect(!!container.querySelector('.ficha-grimorio')).toBe(tema === 'theme-grimorio');
    });

    it('pílulas de Poder: 5 vitais + Força, e nenhum outro "Poder:" sem a classe', () => {
        const { container } = montar();
        const pilulas = [...container.querySelectorAll('.ficha-poder-pilula')];
        expect(pilulas).toHaveLength(6);
        pilulas.forEach(p => expect(p.textContent).toMatch(/^Poder: \S/));
        const soltas = [...container.querySelectorAll('div')].filter(d => d.children.length === 0 && /^Poder: /.test(d.textContent) && !d.classList.contains('ficha-poder-pilula'));
        expect(soltas).toEqual([]);
        expect(pilulas[5].parentElement.querySelector('input').value).toBe('Força');
    });

    it('expandir sub-atributos não cria pílulas extras', () => {
        const { container } = montar();
        screen.getAllByRole('button', { name: /Expandir/ }).forEach(b => fireEvent.click(b));
        expect(container.querySelectorAll('.ficha-poder-pilula')).toHaveLength(6);
    });

    it('Descansar cancelado não altera a ficha; confirmado restaura', () => {
        const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
        const { container, state, ficha } = montar({ extra: { combate: { fadigaTurnos: 4, fadigaExtra: 7 } } });
        fireEvent.click(um(container, 'ficha-descansar'));
        expect(confirmar).toHaveBeenCalledWith('Recuperar toda a Vida, Energias, Pontos e Ações de Turno?');
        expect(state.updateFicha).not.toHaveBeenCalled();
        confirmar.mockReturnValue(true);
        fireEvent.click(um(container, 'ficha-descansar'));
        expect(state.updateFicha).toHaveBeenCalled();
        expect(ficha.combate.fadigaTurnos).toBe(0);
        expect(ficha.combate.fadigaExtra).toBe(0);
    });

    it('os seletores por style inline da Fadiga alcançam o que pretendem (e não o botão Descansar)', () => {
        const { container } = montar();
        const fadiga = um(container, 'ficha-fadiga');
        const comCor = [...fadiga.querySelectorAll('*')].filter(e => e.style.color === 'rgb(255, 136, 0)');
        expect(comCor.length).toBeGreaterThanOrEqual(6);
        const sel = ':is([style^="color: rgb(255, 136, 0)"], [style*="; color: rgb(255, 136, 0)"])';
        comCor.forEach(e => expect(e.matches(sel), e.getAttribute('style')).toBe(true));
        const bordas = [...fadiga.querySelectorAll('*')].filter(e => /border[^;]*rgb\(255, 136, 0\)/.test(e.getAttribute('style') || ''));
        expect(bordas.length).toBeGreaterThan(0);
        bordas.forEach(e => expect(e.matches('[style*="rgb(255, 136, 0)"]')).toBe(true));
        // Filtro pelo atributo: o motor de seletores do jsdom não lida com o "(" sem par dentro do valor.
        const tingidas = [...fadiga.querySelectorAll('*')].filter(e => (e.getAttribute('style') || '').includes('rgba(255, 136, 0'));
        expect(tingidas).toHaveLength(1);
    });
});

describe('o tema não altera conteúdo nem estilo inline das caixas', () => {
    const foto = (tema) => {
        document.body.className = tema;
        const { container } = montar();
        const r = [...CLASSES, 'ficha-poder-pilula'].flatMap(c => [...container.querySelectorAll(`.${c}`)].map(e => ({
            // No Grimório a explicação longa da Fadiga fica dentro de "Como funciona" (recolhível): o texto em si é o mesmo.
            c, texto: e.textContent.replace('Como funciona', ''), style: e.getAttribute('style'),
        })));
        cleanup();
        return r;
    };
    it('mesmos textos e styles com e sem theme-grimorio', () => {
        const sem = foto('theme-cyber');
        const com = foto('theme-grimorio');
        expect(sem).toHaveLength(12);
        // Só a fonte/cores da página podem variar no resto da ficha; estas caixas saem idênticas do React.
        expect(com).toEqual(sem);
    });
});

// Divide a lista de seletores só nas vírgulas de fora de parênteses/colchetes (há :is(a, b) e rgb(...)).
function dividir(lista) {
    const partes = [''];
    let nivel = 0;
    for (const ch of lista) {
        if (ch === '(' || ch === '[') nivel++;
        if (ch === ')' || ch === ']') nivel--;
        if (ch === ',' && nivel === 0) partes.push(''); else partes[partes.length - 1] += ch;
    }
    return partes.map(p => p.trim());
}

describe('CSS da Etapa 2', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../../../css/styles.css'), 'utf8');
    const inicio = css.lastIndexOf('/*', css.indexOf('Etapa 2: as caixas'));
    const aposComentario = css.indexOf('*/', inicio) + 2;
    const bloco = css.slice(aposComentario, css.indexOf('/*', aposComentario));
    const regras = [...bloco.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({ seletores: dividir(m[1]), corpo: m[2] }));

    it('bloco encontrado e com chaves balanceadas', () => {
        expect(inicio).toBeGreaterThan(0);
        expect(regras.length).toBeGreaterThanOrEqual(20);
        expect(bloco.replace(/[^{}]+\{[^{}]*\}/g, '').trim()).toBe('');
    });
    it('todo seletor é escopado em body.theme-grimorio .ficha-grimorio', () => {
        const fora = regras.flatMap(r => r.seletores).filter(s => !s.startsWith('body.theme-grimorio .ficha-grimorio '));
        expect(fora).toEqual([]);
    });
    it.each([...CLASSES, 'ficha-poder-pilula'])('há regra para .%s', (cls) => {
        expect(regras.some(r => r.seletores.some(s => new RegExp(`\\.${cls}(?![\\w-])`).test(s)))).toBe(true);
    });
    it('os seletores são válidos e os principais casam com o DOM renderizado só no Grimório', () => {
        const todos = regras.flatMap(r => r.seletores);
        document.body.className = 'theme-grimorio';
        const { container } = montar();
        todos.forEach(s => expect(() => container.querySelector(s.replace(/:hover/g, '')), s).not.toThrow());
        [...CLASSES, 'ficha-poder-pilula'].forEach(c => expect(container.querySelector(`.${c}`).matches(`body.theme-grimorio .ficha-grimorio .${c}`), c).toBe(true));
        cleanup();
        document.body.className = 'theme-cyber';
        const outro = montar().container;
        todos.forEach(s => expect(outro.ownerDocument.querySelector(s.replace(/:hover/g, '')), s).toBeNull());
    });
});
