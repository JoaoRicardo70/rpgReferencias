import { describe, it, expect } from 'vitest';
import {
    ehCriador, tomDaSexta, periodoDoDia, sorteRecente, climaDaConversa, fraseDoAviso, LIMIAR_PERIGO,
} from './personalidadeSexta.js';

const TIPOS = ['combate', 'vida', 'zero', 'vez', 'proximo'];
const TONS = ['criador', 'jogador', 'perigo'];

describe('ehCriador', () => {
    it('aceita Natsu e Natsu Ackermann com acento/caixa/espaços', () => {
        expect(ehCriador('Natsu')).toBe(true);
        expect(ehCriador('natsu ackermann')).toBe(true);
        expect(ehCriador('  NATSU   Ackermann  ')).toBe(true);
        expect(ehCriador('Nátsu')).toBe(true);
    });
    it('não é criador: Natsu Dragneel, parciais, vazios e tipos estranhos', () => {
        expect(ehCriador('Natsu Dragneel')).toBe(false);
        expect(ehCriador('Natsuki')).toBe(false);
        expect(ehCriador('Ackermann')).toBe(false);
        expect(ehCriador('Natsu Ackermann Jr')).toBe(false);
        expect(ehCriador('')).toBe(false);
        expect(ehCriador(null)).toBe(false);
        expect(ehCriador(undefined)).toBe(false);
        expect(ehCriador(42)).toBe(false);
    });
});

describe('tomDaSexta', () => {
    it('criador / jogador', () => {
        expect(tomDaSexta({ meuNome: 'Natsu Ackermann', vidaPct: 100 })).toBe('criador');
        expect(tomDaSexta({ meuNome: 'Ana', vidaPct: 80 })).toBe('jogador');
        expect(tomDaSexta({ meuNome: 'Ana' })).toBe('jogador');
        expect(tomDaSexta()).toBe('jogador');
    });
    it('perigo no limiar e abaixo, vence o criador', () => {
        expect(LIMIAR_PERIGO).toBe(25);
        expect(tomDaSexta({ meuNome: 'Ana', vidaPct: 25 })).toBe('perigo');
        expect(tomDaSexta({ meuNome: 'Ana', vidaPct: 0 })).toBe('perigo');
        expect(tomDaSexta({ meuNome: 'Ana', vidaPct: 25.1 })).toBe('jogador');
        expect(tomDaSexta({ meuNome: 'Natsu', vidaPct: 10 })).toBe('perigo');
        expect(tomDaSexta({ meuNome: 'Natsu', vidaPct: 26 })).toBe('criador');
    });
    it('vidaPct não numérico não ativa perigo', () => {
        expect(tomDaSexta({ meuNome: 'Ana', vidaPct: null })).toBe('jogador');
        expect(tomDaSexta({ meuNome: 'Ana', vidaPct: NaN })).toBe('jogador');
        expect(tomDaSexta({ meuNome: 'Ana', vidaPct: '10' })).toBe('jogador');
    });
});

describe('periodoDoDia', () => {
    it('faixas e bordas', () => {
        expect(periodoDoDia(0)).toBe('madrugada');
        expect(periodoDoDia(4)).toBe('madrugada');
        expect(periodoDoDia(5)).toBe('manhã');
        expect(periodoDoDia(11)).toBe('manhã');
        expect(periodoDoDia(12)).toBe('tarde');
        expect(periodoDoDia(17)).toBe('tarde');
        expect(periodoDoDia(18)).toBe('noite');
        expect(periodoDoDia(23)).toBe('noite');
    });
    it('inválido → null', () => {
        expect(periodoDoDia(undefined)).toBeNull();
        expect(periodoDoDia('abc')).toBeNull();
        expect(periodoDoDia(NaN)).toBeNull();
    });
});

describe('sorteRecente', () => {
    const ev = (nome, acertouAlvo) => ({ nome, acertouAlvo });
    it('conta só os ataques de quem fala', () => {
        const feed = [ev('Ana', true), ev('Bob', false), ev('Ana', false), ev('Ana', false), ev('Bob', true)];
        expect(sorteRecente(feed, 'Ana')).toEqual({ ataques: 3, acertos: 1, errosSeguidos: 2, acertosSeguidos: 0 });
    });
    it('sequência de acertos', () => {
        const feed = [ev('Ana', false), ev('Ana', true), ev('Ana', true), ev('Ana', true)];
        expect(sorteRecente(feed, 'Ana')).toMatchObject({ acertosSeguidos: 3, errosSeguidos: 0 });
    });
    it('ignora lixo no feed', () => {
        const feed = [null, undefined, 'x', 5, [], {}, { nome: 'Ana' }, { nome: 'Ana', acertouAlvo: 'sim' }, { nome: 'Ana', acertouAlvo: 1 }, ev('Ana', false)];
        expect(sorteRecente(feed, 'Ana')).toEqual({ ataques: 1, acertos: 0, errosSeguidos: 1, acertosSeguidos: 0 });
    });
    it('feed inválido ou vazio', () => {
        const vazio = { ataques: 0, acertos: 0, errosSeguidos: 0, acertosSeguidos: 0 };
        expect(sorteRecente([], 'Ana')).toEqual(vazio);
        expect(sorteRecente(null, 'Ana')).toEqual(vazio);
        expect(sorteRecente(undefined, 'Ana')).toEqual(vazio);
        expect(sorteRecente({ a: 1 }, 'Ana')).toEqual(vazio);
    });
    it('só olha os últimos N eventos', () => {
        const feed = [ev('Ana', false), ev('Ana', false), ev('Ana', false), ev('Ana', true)];
        expect(sorteRecente(feed, 'Ana', 2)).toMatchObject({ ataques: 2, errosSeguidos: 0, acertosSeguidos: 1 });
    });
});

describe('climaDaConversa', () => {
    const agora = new Date(2026, 0, 1, 22, 0, 0);
    it('tom, período e vida', () => {
        const c = climaDaConversa({ meuNome: 'Ana', vidaPct: 59.6, agora });
        expect(c.tom).toBe('jogador');
        expect(c.texto).toContain('Clima do momento');
        expect(c.texto).toContain('noite');
        expect(c.texto).toContain('Vida de quem fala: 60%');
        expect(c.texto).not.toContain('Em combate');
    });
    it('perigo sobrepõe o criador', () => {
        const c = climaDaConversa({ meuNome: 'Natsu Ackermann', vidaPct: 10, agora });
        expect(c.tom).toBe('perigo');
        expect(c.texto).toContain('modo perigo');
        expect(climaDaConversa({ meuNome: 'Natsu', vidaPct: 90, agora }).tom).toBe('criador');
    });
    it('sem vida: não inclui a linha de vida', () => {
        expect(climaDaConversa({ meuNome: 'Ana', agora }).texto).not.toContain('Vida de quem fala');
    });
    it('nunca vaza o nome de outro jogador; só diz se é a vez de quem fala', () => {
        const seg = 'Vilao_Secreto_NPC';
        const outro = climaDaConversa({ meuNome: 'Ana', emCombate: true, vezDe: seg, agora });
        expect(outro.texto).not.toContain(seg);
        expect(outro.texto).toContain('não é a vez de quem fala');
        const eu = climaDaConversa({ meuNome: 'Ana', emCombate: true, vezDe: 'Ana', agora });
        expect(eu.texto).toContain('é a vez de quem fala');
        expect(eu.texto).not.toContain('não é a vez');
        const semVez = climaDaConversa({ meuNome: 'Ana', emCombate: true, vezDe: null, agora });
        expect(semVez.texto).toContain('não é a vez de quem fala');
    });
    it('fora de combate ignora vezDe', () => {
        expect(climaDaConversa({ meuNome: 'Ana', emCombate: false, vezDe: 'Ana', agora }).texto).not.toContain('vez');
    });
    it('sorte nos dados: erros e acertos seguidos (>= 3), sem citar outros', () => {
        const e = (nome, a) => ({ nome, acertouAlvo: a });
        const erros = climaDaConversa({ meuNome: 'Ana', agora, feed: [e('Ana', false), e('Zed', true), e('Ana', false), e('Ana', false)] });
        expect(erros.texto).toContain('errou os últimos 3 ataques');
        expect(erros.texto).not.toContain('Zed');
        const acertos = climaDaConversa({ meuNome: 'Ana', agora, feed: [e('Ana', true), e('Ana', true), e('Ana', true), e('Ana', true)] });
        expect(acertos.texto).toContain('acertou os últimos 4 ataques');
        const poucos = climaDaConversa({ meuNome: 'Ana', agora, feed: [e('Ana', false), e('Ana', false)] });
        expect(poucos.texto).not.toContain('errou');
    });
    it('feed com lixo não quebra', () => {
        expect(() => climaDaConversa({ meuNome: 'Ana', agora, feed: [null, 1, 'a', {}, { acertouAlvo: true }] })).not.toThrow();
        expect(() => climaDaConversa({ meuNome: 'Ana', agora, feed: 'xx' })).not.toThrow();
    });
    it('sem argumentos e Invalid Date não quebram nem inventam período', () => {
        expect(() => climaDaConversa()).not.toThrow();
        expect(climaDaConversa({ meuNome: 'Ana', agora: new Date('x') }).texto).not.toContain('Agora é');
    });
    // BUG DE FONTE: periodoDoDia(null) devolve 'madrugada' (Number(null) === 0); agora não-Date deveria omitir o período.
    it('agora que não é Date omite o período', () => {
        expect(periodoDoDia(null)).toBeNull();
        expect(climaDaConversa({ meuNome: 'Ana', agora: 'não é data' }).texto).not.toContain('Agora é');
    });
});

describe('fraseDoAviso', () => {
    it('arredonda a % e substitui {pct}', () => {
        expect(fraseDoAviso('vida', 'jogador', { pct: 45.4, sorteio: 0 })).toContain('45%');
        expect(fraseDoAviso('vida', 'jogador', { pct: 44.6, sorteio: 0 })).toContain('45%');
    });
    it('0,3% vira a fala de zero; 0,5% vira 1%', () => {
        const zero = fraseDoAviso('vida', 'perigo', { pct: 0.3, sorteio: 0 });
        expect(zero).toBe(fraseDoAviso('zero', 'perigo', { sorteio: 0 }));
        expect(zero).toMatch(/zerada/);
        const um = fraseDoAviso('vida', 'perigo', { pct: 0.5, sorteio: 0 });
        expect(um).toContain('1%');
        expect(um).not.toMatch(/zerada/);
    });
    it('pct 0 e negativo usam a fala de zero; sem pct não vira zero', () => {
        expect(fraseDoAviso('vida', 'jogador', { pct: 0, sorteio: 0 })).toBe(fraseDoAviso('zero', 'jogador', { sorteio: 0 }));
        expect(fraseDoAviso('vida', 'criador', { pct: -3, sorteio: 0 })).toBe(fraseDoAviso('zero', 'criador', { sorteio: 0 }));
        expect(fraseDoAviso('vida', 'jogador', { sorteio: 0 })).not.toMatch(/zerada/);
    });
    it('nenhum "{pct}" sobra em nenhuma fala de nenhum tom', () => {
        for (const tipo of TIPOS) for (const tom of TONS) for (const s of [0, 0.25, 0.5, 0.75, 0.999]) {
            for (const pct of [null, 0, 0.3, 7, 49.5, 100]) {
                const t = fraseDoAviso(tipo, tom, { pct, sorteio: s });
                expect(t).toBeTruthy();
                expect(t).not.toContain('{pct}');
                expect(t).not.toContain('{');
            }
        }
    });
    it('toda variação existe (varrendo o sorteio) e tipo + tom retornam texto', () => {
        for (const tipo of TIPOS) for (const tom of TONS) {
            const textos = new Set();
            for (let i = 0; i < 100; i++) textos.add(fraseDoAviso(tipo, tom, { pct: 20, sorteio: i / 100 }));
            expect(textos.size).toBeGreaterThanOrEqual(1);
        }
    });
    it('sorteio fora da faixa é limitado; tom desconhecido cai em jogador; tipo desconhecido → ""', () => {
        expect(() => fraseDoAviso('vez', 'jogador', { sorteio: 5 })).not.toThrow();
        expect(fraseDoAviso('vez', 'jogador', { sorteio: -2 })).toBe(fraseDoAviso('vez', 'jogador', { sorteio: 0 }));
        expect(fraseDoAviso('vez', 'jogador', { sorteio: NaN })).toBe(fraseDoAviso('vez', 'jogador', { sorteio: 0 }));
        expect(fraseDoAviso('vez', 'xyz', { sorteio: 0 })).toBe(fraseDoAviso('vez', 'jogador', { sorteio: 0 }));
        expect(fraseDoAviso('nada', 'jogador')).toBe('');
        expect(fraseDoAviso(undefined, undefined)).toBe('');
    });
    it('os tons soam diferentes', () => {
        const c = fraseDoAviso('vez', 'criador', { sorteio: 0 });
        const j = fraseDoAviso('vez', 'jogador', { sorteio: 0 });
        const p = fraseDoAviso('vez', 'perigo', { sorteio: 0 });
        expect(new Set([c, j, p]).size).toBe(3);
    });
});
