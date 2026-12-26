import { describe, it, expect } from 'vitest';
import {
    conexaoDaForca, maximoForca, atualForca, custoDaTecnica, motivoSemUsar, usarTecnicaDaForca, maestriaDe,
    definirAcessoForca, definirLadoForca, ensinarTecnica, esquecerTecnica, definirMaestria, ajustarCustoTecnica, restaurarForca,
} from './forca';

const FAIXA = 'luz-limpar-a-mente';          // 10..50
const FIXO = 'luz-julgamento-eletrico';      // 40
const MAE = 'neutro-telecinese';             // sem número, neutro
const MAE_LUZ = 'luz-iluminacao-da-forca';
const SOMBRIA = 'sombrio-estrangulamento-da-forca'; // 15

const mk = (lado = 'luz', ids = [FAIXA, FIXO, MAE, SOMBRIA], extra = {}) => ({
    energiaForca: { max: 200 },
    forcaConexao: { acesso: true, lado, tecnicas: Object.fromEntries(ids.map(i => [i, { maestria: 0, usos: 0 }])) },
    ...extra,
});

describe('QA conexão e barra', () => {
    it('padrão: sem acesso, neutro, vazios', () => {
        [null, undefined, {}, { forcaConexao: { acesso: 'true', lado: 'zzz', tecnicas: 5 } }].forEach(f =>
            expect(conexaoDaForca(f)).toEqual({ acesso: false, lado: 'neutro', tecnicas: {}, custos: {} }));
    });
    it('máximo: usa energiaForca.max; sem ele, média das bases', () => {
        const bases = { mana: { base: 100 }, aura: { base: 200 }, chakra: { base: '300' }, corpo: { base: 402 } };
        expect(maximoForca({ ...bases, energiaForca: { max: 999 } })).toBe(999);
        expect(maximoForca(bases)).toBe(250);
        expect(maximoForca({ ...bases, energiaForca: { max: 0 } })).toBe(250);
        expect(maximoForca({})).toBe(0);
        expect(maximoForca(null)).toBe(0);
    });
    it('atual vazio = cheia; negativo vira 0; 0 continua 0', () => {
        [undefined, null, ''].forEach(atual => expect(atualForca({ energiaForca: { max: 80, atual } })).toBe(80));
        expect(atualForca({ energiaForca: { max: 80, atual: -5 } })).toBe(0);
        expect(atualForca({ energiaForca: { max: 80, atual: 0 } })).toBe(0);
    });
});

describe('QA custos', () => {
    it('faixa, fixo, próprio e Lado oposto (1,5x inclusive na faixa)', () => {
        expect(custoDaTecnica(mk('luz'), FAIXA)).toMatchObject({ min: 10, max: 50, oposto: false });
        expect(custoDaTecnica(mk('sombrio'), FAIXA)).toMatchObject({ min: 15, max: 75, oposto: true });
        expect(custoDaTecnica(mk('sombrio'), FIXO)).toMatchObject({ min: 60, max: 60, oposto: true });
        expect(custoDaTecnica(mk('luz'), SOMBRIA)).toMatchObject({ min: 22.5, max: 22.5, oposto: true });
    });
    it('técnica neutra e personagem neutro pagam o normal', () => {
        ['luz', 'sombrio', 'neutro'].forEach(l => expect(custoDaTecnica(mk(l), MAE)).toMatchObject({ min: 25, oposto: false }));
        expect(custoDaTecnica(mk('neutro'), FIXO)).toMatchObject({ min: 40, oposto: false });
        expect(custoDaTecnica(mk('neutro'), SOMBRIA)).toMatchObject({ min: 15, oposto: false });
    });
    it.each([[0, 25], [1, 20], [2, 15], [3, 10], [4, 5], [5, 0]])('maestria %i custa %i%%', (m, pct) => {
        const f = mk();
        definirMaestria(f, MAE, m);
        expect(custoDaTecnica(f, MAE)).toMatchObject({ min: pct, max: pct, deMaestria: true, passiva: m === 5 });
    });
    it('maestria de técnica com número não muda o custo nem vira passiva; Lado oposto em técnica de maestria', () => {
        const f = mk('sombrio', [FIXO, MAE_LUZ]);
        definirMaestria(f, FIXO, 5);
        expect(custoDaTecnica(f, FIXO)).toMatchObject({ min: 60, passiva: false });
        expect(custoDaTecnica(f, MAE_LUZ)).toMatchObject({ min: 37.5, max: 37.5, oposto: true });
    });
    it('ajuste fixo do Mestre (faixa vira fixo, mantém 1,5x); vazio/negativo volta; limite 100', () => {
        const f = mk('sombrio');
        ajustarCustoTecnica(f, FAIXA, '20');
        expect(custoDaTecnica(f, FAIXA)).toMatchObject({ min: 30, max: 30 });
        ajustarCustoTecnica(f, FAIXA, '0');
        expect(custoDaTecnica(f, FAIXA)).toMatchObject({ min: 0, max: 0, passiva: false });
        ['', null, -3, 'abc'].forEach(v => {
            ajustarCustoTecnica(f, FAIXA, 5);
            ajustarCustoTecnica(f, FAIXA, v);
            expect(f.forcaConexao.custos[FAIXA]).toBeUndefined();
        });
        ajustarCustoTecnica(f, FAIXA, 500);
        expect(f.forcaConexao.custos[FAIXA]).toBe(100);
    });
    it('id desconhecido devolve null', () => expect(custoDaTecnica(mk(), 'toString')).toBeNull());
});

describe('QA motivoSemUsar', () => {
    it('cada motivo', () => {
        const semAcesso = mk(); semAcesso.forcaConexao.acesso = false;
        expect(motivoSemUsar(semAcesso, FIXO)).toMatch(/Sem conexão/);
        expect(motivoSemUsar(mk(), 'xyz')).toMatch(/desconhecida/);
        expect(motivoSemUsar(mk('luz', []), FIXO)).toMatch(/não ensinada/);
        const p = mk(); definirMaestria(p, MAE, 5);
        expect(motivoSemUsar(p, MAE)).toMatch(/passiva/);
        expect(motivoSemUsar(mk(), FAIXA, 9)).toMatch(/entre 10% e 50%/);
        expect(motivoSemUsar(mk(), FAIXA, 51)).toMatch(/entre 10% e 50%/);
        const pobre = mk(); pobre.energiaForca.atual = 79;
        expect(motivoSemUsar(pobre, FIXO)).toBe('Força insuficiente.');
        pobre.energiaForca.atual = 80;
        expect(motivoSemUsar(pobre, FIXO)).toBe('');
        expect(motivoSemUsar(mk(), FAIXA)).toBe('');
        expect(motivoSemUsar(mk(), FAIXA, 50)).toBe('');
    });
});

describe('QA usarTecnicaDaForca', () => {
    it('desconta pct x max do atual e soma usos', () => {
        const f = mk();
        const r = usarTecnicaDaForca(f, FAIXA, 30);
        expect(r).toMatchObject({ ok: true, gasto: 60, pct: 30 });
        expect(r.texto).toContain('Limpar a Mente');
        expect(f.energiaForca.atual).toBe(140);
        usarTecnicaDaForca(f, FAIXA);
        expect(f.energiaForca.atual).toBe(120);
        expect(f.forcaConexao.tecnicas[FAIXA]).toEqual({ maestria: 0, usos: 2 });
    });
    it('Lado oposto avisa no texto e gasta 1,5x', () => {
        const f = mk('luz');
        const r = usarTecnicaDaForca(f, SOMBRIA);
        expect(r.gasto).toBe(45);
        expect(r.texto).toContain('1,5x');
    });
    it('recusa não muta a ficha', () => {
        const f = mk(); f.energiaForca.atual = 10;
        const antes = JSON.stringify(f);
        expect(usarTecnicaDaForca(f, FIXO)).toMatchObject({ ok: false, gasto: 0, texto: '' });
        expect(usarTecnicaDaForca(f, 'xyz')).toMatchObject({ ok: false });
        expect(JSON.stringify(f)).toBe(antes);
    });
    it('gasta até zerar exatamente', () => {
        const f = mk();
        usarTecnicaDaForca(f, FAIXA, 50); usarTecnicaDaForca(f, FAIXA, 50);
        expect(f.energiaForca.atual).toBe(0);
        expect(usarTecnicaDaForca(f, FAIXA).ok).toBe(false);
    });
});

describe('QA ações do Mestre e restaurar', () => {
    it('acesso, Lado (ignora inválido), ensinar (não zera), esquecer (leva o custo), maestria limitada', () => {
        const f = {};
        definirAcessoForca(f, 1); definirLadoForca(f, 'sombrio'); definirLadoForca(f, 'cinza');
        expect(f.forcaConexao).toMatchObject({ acesso: true, lado: 'sombrio' });
        expect(ensinarTecnica(f, 'toString')).toBe(false);
        expect(ensinarTecnica(f, FIXO)).toBe(true);
        expect(definirMaestria(f, FIXO, 99)).toBe(true);
        expect(maestriaDe(f, FIXO)).toBe(5);
        ensinarTecnica(f, FIXO);
        expect(maestriaDe(f, FIXO)).toBe(5);
        definirMaestria(f, FIXO, -2);
        expect(maestriaDe(f, FIXO)).toBe(0);
        expect(definirMaestria(f, MAE, 2)).toBe(false);
        ajustarCustoTecnica(f, FIXO, 7);
        esquecerTecnica(f, FIXO);
        expect(f.forcaConexao.tecnicas).toEqual({});
        expect(f.forcaConexao.custos).toEqual({});
        definirAcessoForca(f, false);
        expect(conexaoDaForca(f).acesso).toBe(false);
    });
    it('restaurar enche, é idempotente e não mexe se nunca gastou', () => {
        const f = { energiaForca: { max: 100, atual: 12 } };
        expect(restaurarForca(f)).toBe(true);
        expect(f.energiaForca.atual).toBe(100);
        expect(restaurarForca(f)).toBe(false);
        const nunca = { energiaForca: { max: 100 } };
        expect(restaurarForca(nunca)).toBe(false);
        expect(nunca).toEqual({ energiaForca: { max: 100 } });
        const semBarra = { mana: { base: 100 } };
        expect(restaurarForca(semBarra)).toBe(false);
        expect(semBarra.energiaForca).toBeUndefined();
        expect(restaurarForca(null)).toBe(false);
        expect(restaurarForca({})).toBe(false);
    });
});
