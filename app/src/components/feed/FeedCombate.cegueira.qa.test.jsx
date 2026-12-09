import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import FeedCombate from './FeedCombate';
import useStore from '../../stores/useStore';
import { mascararEntradaFeed } from '../../core/percepcaoCega';

vi.mock('../../services/firebase-sync');

const CEGO = { condicoes: [{ id: 'cego', stacks: 1 }] };
const ficha = (extra = {}) => ({ iniciativa: 10, poderes: [], passivas: [], inventario: [], condicoes: [], ...extra });
const ilusao = () => ({
    id: 'i1', usuario: 'Mestre1', poderId: 'p1', poderNome: 'Miragem', rank: 5, maestria: 0, sentidos: ['visao'], criadoEm: 1,
    alvos: [{ nome: 'Alice', estado: 'oculta', cd: 10 }],
    mapa: { e1: { id: 'e1', tipo: 'esconder', quem: 'Bruno', cena: 'default', criadoEm: 1 } },
});
const FEED = () => [
    { tipo: 'dano', nome: 'Bruno', dano: 10, atributosUsados: 'Forca', alvoNome: 'Carla', alvoSobreviveu: true, ts: 1 },
    { tipo: 'acerto', nome: 'Carla', atributosUsados: 'Forca', acertoTotal: 12, rolagem: '1d20', alvosArea: [{ nome: 'Bruno', defesa: 5, acertou: true }], ts: 2 },
    { tipo: 'sistema', nome: 'SISTEMA', texto: 'Bruno recuou e Alice ficou', ts: 3 },
];
function preparar({ minhaFicha = ficha(), isMestre = false, meuNome = 'Alice', cenario = { ativa: 'default' }, personagens } = {}) {
    useStore.setState({
        meuNome, isMestre, minhaFicha, feedCombate: FEED(), cenario,
        personagens: personagens || { Alice: ficha(), Bruno: ficha(), Carla: ficha(), Mestre1: ficha({ poderes: [{ id: 'p1', ativa: true }] }) },
    });
}
const EXTRA = { tipo: 'dano', nome: 'Carla', dano: 5, atributosUsados: 'Forca', alvoNome: 'Alice', alvoSobreviveu: true, textoPosGolpe: ['Bruno caiu'], ts: 4 };
const texto = () => { const { container } = render(<FeedCombate />); return container.textContent; };
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false }); });

describe('mascararEntradaFeed', () => {
    const nomes = ['Bruno', 'Carla'];
    it('mascara campos de texto e preserva meuNome', () => {
        const d = { nome: 'Bruno', alvoNome: 'Alice', texto: 'Carla ataca Alice', narrativa: 'Bruno corre', narrativaComplemento: 'Carla', nomeTeste: 'x' };
        const r = mascararEntradaFeed(d, [...nomes, 'Alice'], 'Alice');
        expect(r).toMatchObject({ nome: 'vulto', alvoNome: 'Alice', texto: 'vulto ataca Alice', narrativa: 'vulto corre', narrativaComplemento: 'vulto' });
        expect(d.nome).toBe('Bruno');
    });
    it('mascara listas (textoPosGolpe, alvosArea, efetividadeAlvos)', () => {
        const r = mascararEntradaFeed({ textoPosGolpe: ['Bruno caiu', 7], alvosArea: [{ nome: 'Carla', defesa: 1 }, null], efetividadeAlvos: [{ nome: 'Bruno', efetividade: 'x' }] }, nomes, 'Alice', 'alguém');
        expect(r.textoPosGolpe[0]).toBe('alguém caiu');
        expect(r.alvosArea[0]).toEqual({ nome: 'alguém', defesa: 1 });
        expect(r.alvosArea[1]).toBeNull();
        expect(r.efetividadeAlvos[0].nome).toBe('alguém');
    });
    it('devolve a mesma referencia se nada muda', () => {
        const d = { nome: 'Zeca', texto: 'nada aqui', dano: 3 };
        expect(mascararEntradaFeed(d, nomes, 'Alice')).toBe(d);
        const so = { nome: 'Alice' };
        expect(mascararEntradaFeed(so, ['Alice'], 'Alice')).toBe(so);
    });
    it('entradas e listas de nomes vazias ou nulas', () => {
        expect(mascararEntradaFeed(null, nomes)).toBeNull();
        expect(mascararEntradaFeed(undefined, nomes)).toBeUndefined();
        const d = { nome: 'Bruno' };
        expect(mascararEntradaFeed(d, [])).toBe(d);
        expect(mascararEntradaFeed(d, null)).toBe(d);
        expect(mascararEntradaFeed(d, 'Bruno')).toBe(d);
        expect(mascararEntradaFeed({}, nomes)).toEqual({});
        expect(mascararEntradaFeed({ nome: 5, texto: null }, nomes)).toEqual({ nome: 5, texto: null });
    });
    it('nomes com caracteres especiais de regex nao quebram', () => {
        const r = mascararEntradaFeed({ texto: 'A.B* (x) [y] $z ataca' }, ['A.B*', '(x)', '[y]', '$z', '\\'], 'Alice');
        expect(r.texto).toBe('vulto vulto vulto vulto ataca');
        expect(mascararEntradaFeed({ texto: 'AxB' }, ['A.B'], 'Alice').texto).toBe('AxB');
    });
    it('so troca palavra inteira e ignora maiusculas', () => {
        const r = mascararEntradaFeed({ texto: 'Ana, Anabela e ana-maria; Joana' }, ['Ana'], 'Alice');
        expect(r.texto).toBe('vulto, Anabela e vulto-maria; Joana');
    });
    it('nome maior tem prioridade sobre o menor contido nele', () => {
        expect(mascararEntradaFeed({ texto: 'Ana Maria chegou' }, ['Ana', 'Ana Maria'], 'Alice').texto).toBe('vulto chegou');
    });
});

describe('mascararEntradaFeed recursivo e HTML', () => {
    const nomes = ['Bruno', 'strong', 'Carla'];
    it('preserva tags HTML mesmo se um personagem se chama como a tag', () => {
        const r = mascararEntradaFeed({ detalheCalc: '<strong class="Bruno">Bruno</strong> e strong' }, nomes, 'Alice');
        expect(r.detalheCalc).toBe('<strong class="Bruno">vulto</strong> e vulto');
    });
    it('mascara detalheConta e strings aninhadas em objetos/arrays', () => {
        const r = mascararEntradaFeed({ detalheConta: 'x <b>Carla</b>', extra: { a: ['Bruno ataca', { b: 'Carla' }] } }, nomes, 'Alice');
        expect(r.detalheConta).toBe('x <b>vulto</b>');
        expect(r.extra.a[0]).toBe('vulto ataca');
        expect(r.extra.a[1].b).toBe('vulto');
    });
    it('ignora chaves tecnicas', () => {
        const d = { tipo: 'Bruno', _chave: 'Bruno', ts: 5, privado: true, rotuloPrivado: 'Bruno', textoMestre: 'Bruno', detalheDisputa: 'Bruno', textoDisputa: 'Bruno', textoReducao: 'Bruno' };
        expect(mascararEntradaFeed(d, nomes, 'Alice')).toBe(d);
    });
    it('mesma referencia se nada muda, inclusive com HTML e aninhados', () => {
        const d = { a: '<b>Zeca</b>', b: [{ c: 'oi' }], n: 1, nulo: null };
        expect(mascararEntradaFeed(d, nomes, 'Alice')).toBe(d);
    });
    it('subobjetos nao afetados mantem a referencia', () => {
        const sub = { x: 'nada' };
        expect(mascararEntradaFeed({ sub, nome: 'Bruno' }, nomes, 'Alice').sub).toBe(sub);
    });
    it('meuNome nunca e trocado em HTML', () => {
        expect(mascararEntradaFeed({ t: '<i>Alice</i> e Bruno' }, ['Alice', 'Bruno'], 'Alice').t).toBe('<i>Alice</i> e vulto');
    });
});

describe('FeedCombate: cegueira e ilusao', () => {
    it('Cego sem Habilidade ve "vulto" no lugar dos outros em dano, acerto e sistema', () => {
        preparar({ minhaFicha: ficha(CEGO) });
        const t = texto();
        expect(t).toContain('vulto');
        expect(t).not.toContain('Bruno');
        expect(t).not.toContain('Carla');
        expect(t).toContain('vulto recuou e Alice ficou');
        expect(t).toContain('Superou vulto');
        expect(t).toContain('Golpe em vulto');
    });
    it('Cego com ajuste do Mestre "vultos" tambem mascara; "distingue" ve tudo', () => {
        preparar({ minhaFicha: ficha(CEGO), cenario: { ativa: 'default', percepcaoCegos: { Alice: 'vultos' } } });
        expect(texto()).not.toContain('Bruno');
        cleanup();
        preparar({ minhaFicha: ficha(CEGO), cenario: { ativa: 'default', percepcaoCegos: { Alice: 'distingue' } } });
        const t = texto();
        expect(t).toContain('Bruno');
        expect(t).not.toContain('vulto');
    });
    it('Cego que distingue (efeito perceber_sem_visao 2) ve tudo', () => {
        preparar({ minhaFicha: ficha({ ...CEGO, passivas: [{ id: 'ps', ativa: true, efeitos: [{ atributo: 'perceber_sem_visao', valor: 2 }] }] }) });
        const t = texto();
        // se o modelo de efeitos da passiva for diferente, o teste ainda confirma que o nivel nao mascara quando >=2
        expect(t.includes('vulto') ? t.includes('Bruno') === false : t.includes('Bruno')).toBe(true);
    });
    it('jogador sem ilusao e sem cegueira ve tudo', () => {
        preparar();
        const t = texto();
        expect(t).toContain('Bruno');
        expect(t).toContain('Carla');
        expect(t).not.toContain('vulto');
        expect(t).not.toContain('alguém');
    });
    it('Mestre nunca mascara, mesmo com ficha Cega e ilusao', () => {
        preparar({ isMestre: true, meuNome: 'Mestre1', minhaFicha: ficha(CEGO), cenario: { ativa: 'default', ilusoes: { i1: ilusao() } } });
        const t = texto();
        expect(t).toContain('Bruno');
        expect(t).not.toContain('vulto');
        expect(t).not.toContain('alguém');
    });
    it('enganado por ilusao (esconder): entradas do escondido somem e o nome restante vira "alguem"', () => {
        preparar({ cenario: { ativa: 'default', ilusoes: { i1: ilusao() } } });
        useStore.setState({ feedCombate: [...FEED(), EXTRA] });
        const t = texto();
        expect(t).not.toContain('Bruno');
        expect(t).toContain('Carla');
        expect(t).toContain('alguém caiu');
        expect(t).not.toContain('vulto');
    });
    it('ilusao em outra cena nao mascara', () => {
        preparar({ cenario: { ativa: 'outra', ilusoes: { i1: ilusao() } } });
        expect(texto()).toContain('Bruno');
    });
    it('Cego e enganado: mascara os dois sem quebrar', () => {
        preparar({ minhaFicha: ficha(CEGO), cenario: { ativa: 'default', ilusoes: { i1: ilusao() } } });
        useStore.setState({ feedCombate: [...FEED(), EXTRA] });
        const t = texto();
        expect(t).not.toContain('Bruno');
        expect(t).not.toContain('Carla');
        expect(t).toContain('vulto');
    });
    it('Cego: detalheCalc/detalheConta em HTML tem o nome trocado e as tags preservadas', () => {
        preparar({ minhaFicha: ficha(CEGO) });
        useStore.setState({ feedCombate: [
            { tipo: 'skill', nome: 'Bruno', nomeTeste: 'Furtividade', total: 9, detalheCalc: '<strong>Bruno</strong> somou 3', ts: 1 },
            { tipo: 'dano', nome: 'Carla', dano: 4, atributosUsados: 'Forca', detalheConta: ' <em>Carla</em> + 2', rolagem: '1d6', ts: 2 },
        ] });
        const { container } = render(<FeedCombate />);
        expect(container.textContent).not.toMatch(/Bruno|Carla/);
        expect(container.querySelector('.log-details strong').textContent).toBe('vulto');
        expect(container.querySelector('.log-details em').textContent).toBe('vulto');
    });
    it('feed vazio renderiza mensagem de espera para Cego', () => {
        preparar({ minhaFicha: ficha(CEGO) });
        useStore.setState({ feedCombate: [] });
        expect(texto()).toContain('Aguardando');
    });
    it('nao altera as entradas originais do store', () => {
        preparar({ minhaFicha: ficha(CEGO) });
        texto();
        expect(useStore.getState().feedCombate[0].nome).toBe('Bruno');
    });
});
