import { describe, it, expect } from 'vitest';
import {
    conexaoDaForca, maximoForca, atualForca, custoDaTecnica, motivoSemUsar, usarTecnicaDaForca, maestriaDe,
    definirAcessoForca, definirAfinidade, afinidadesDaForca, fatorDeAfinidade, nomeMaestria, ensinarTecnica, esquecerTecnica, definirMaestria, ajustarCustoTecnica, restaurarForca,
} from './forca';

const FAIXA = 'luz-limpar-a-mente';          // 10..50
const FIXO = 'luz-julgamento-eletrico';      // 40
const MAE = 'neutro-telecinese';             // sem número, neutro
const MAE_LUZ = 'luz-iluminacao-da-forca';
const SOMBRIA = 'sombrio-estrangulamento-da-forca'; // 15

const PALAVRAS = 'luz-palavras-de-banimento';  // 100
const TUDO = { luz: 100, sombrio: 100, neutro: 100 };
const mk = (afinidades = TUDO, ids = [FAIXA, FIXO, MAE, SOMBRIA], extra = {}) => ({
    energiaForca: { max: 200 },
    forcaConexao: { acesso: true, afinidades: { ...afinidades }, tecnicas: Object.fromEntries(ids.map(i => [i, { maestriaPct: 0, usos: 0 }])) },
    ...extra,
});

describe('QA conexão e barra', () => {
    it('padrão: sem acesso, afinidades 0, vazios', () => {
        [null, undefined, {}, { forcaConexao: { acesso: 'true', lado: 'zzz', tecnicas: 5, afinidades: 'x' } }].forEach(f =>
            expect(conexaoDaForca(f)).toEqual({ acesso: false, afinidades: { luz: 0, sombrio: 0, neutro: 0 }, tecnicas: {}, custos: {} }));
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

describe('QA afinidade', () => {
    it('lê limitando a 0-100; faltando ou lixo vira 0', () => {
        expect(afinidadesDaForca({ forcaConexao: { afinidades: { luz: 140, sombrio: -3 } } })).toEqual({ luz: 100, sombrio: 0, neutro: 0 });
        expect(afinidadesDaForca(null)).toEqual({ luz: 0, sombrio: 0, neutro: 0 });
    });
    it('definirAfinidade limita, arredonda e recusa Lado inválido sem mutar', () => {
        const f = {};
        expect(definirAfinidade(f, 'cinza', 50)).toBe(false);
        expect(f).toEqual({});
        expect(definirAfinidade(f, 'luz', 150)).toBe(true);
        definirAfinidade(f, 'sombrio', '33.6');
        definirAfinidade(f, 'neutro', -10);
        expect(f.forcaConexao.afinidades).toEqual({ luz: 100, sombrio: 34, neutro: 0 });
        definirAfinidade(f, 'luz', '');
        expect(f.forcaConexao.afinidades.luz).toBe(0);
    });
    it('v1: lado "luz" sem afinidades mantém o que pagava (Luz e Neutras 100, Sombrio 0); o primeiro ajuste preserva e apaga `lado`', () => {
        const f = { forcaConexao: { acesso: true, lado: 'luz' } };
        expect(afinidadesDaForca(f)).toEqual({ luz: 100, sombrio: 0, neutro: 100 });
        expect(afinidadesDaForca({ forcaConexao: { acesso: true, lado: 'neutro' } })).toEqual({ luz: 100, sombrio: 100, neutro: 100 });
        expect(afinidadesDaForca({ forcaConexao: { acesso: true } })).toEqual({ luz: 100, sombrio: 100, neutro: 100 });
        definirAfinidade(f, 'sombrio', 40);
        expect(f.forcaConexao.afinidades).toEqual({ luz: 100, sombrio: 40, neutro: 100 });
        expect('lado' in f.forcaConexao).toBe(false);
    });
    it.each([[100, 1], [50, 1.25], [0, 1.5], [80, 1.1]])('afinidade %i%% dá fator %f', (a, fator) => {
        const f = mk({ luz: a, sombrio: 100, neutro: 100 });
        expect(fatorDeAfinidade(f, { lado: 'luz' })).toBeCloseTo(fator);
    });
});

describe('QA custos', () => {
    it('faixa e fixo: fator do Lado DA TÉCNICA em min e max', () => {
        expect(custoDaTecnica(mk(), FAIXA)).toMatchObject({ min: 10, max: 50, fator: 1, afinidade: 100 });
        expect(custoDaTecnica(mk({ luz: 0, sombrio: 100, neutro: 100 }), FAIXA)).toMatchObject({ min: 15, max: 75 });
        expect(custoDaTecnica(mk({ luz: 50, sombrio: 100, neutro: 100 }), FIXO)).toMatchObject({ min: 50, max: 50 });
        expect(custoDaTecnica(mk({ luz: 100, sombrio: 0, neutro: 0 }), SOMBRIA)).toMatchObject({ min: 22.5, max: 22.5 });
        expect(custoDaTecnica(mk({ luz: 0, sombrio: 100, neutro: 0 }), SOMBRIA)).toMatchObject({ min: 15 });
    });
    it('nunca passa de 100%', () => {
        expect(custoDaTecnica(mk({ luz: 0, sombrio: 0, neutro: 0 }), PALAVRAS)).toMatchObject({ min: 100, max: 100 });
    });
    it('técnica de maestria também leva o fator', () => {
        expect(custoDaTecnica(mk({ luz: 0, sombrio: 0, neutro: 0 }), MAE)).toMatchObject({ min: 37.5, max: 37.5, deMaestria: true });
        expect(custoDaTecnica(mk({ luz: 50, sombrio: 0, neutro: 0 }), MAE_LUZ)).toMatchObject({ min: 31.25 });
    });
    it.each([[0, 25], [20, 20], [50, 12.5], [99, 0.25], [100, 0]])('maestria %i%% custa %f%%', (m, pct) => {
        const f = mk();
        definirMaestria(f, MAE, m);
        expect(custoDaTecnica(f, MAE)).toMatchObject({ min: pct, max: pct, deMaestria: true, passiva: m === 100 });
    });
    it('100% é passiva mesmo com custo fixo do Mestre; técnica com número não vira passiva', () => {
        const f = mk();
        definirMaestria(f, MAE, 100); ajustarCustoTecnica(f, MAE, 30);
        expect(custoDaTecnica(f, MAE)).toMatchObject({ min: 0, max: 0, passiva: true });
        definirMaestria(f, FIXO, 100);
        expect(custoDaTecnica(f, FIXO)).toMatchObject({ min: 40, passiva: false });
    });
    it('ajuste fixo do Mestre (faixa vira fixo, mantém o fator); vazio/negativo volta; limite 100', () => {
        const f = mk({ luz: 0, sombrio: 100, neutro: 100 });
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
        expect(motivoSemUsar(mk(TUDO, []), FIXO)).toMatch(/não ensinada/);
        const p = mk(); definirMaestria(p, MAE, 100);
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
        expect(r.texto).not.toMatch(/afinidade/);
        expect(r).toMatchObject({ ok: true, gasto: 60, pct: 30 });
        expect(r.texto).toContain('Limpar a Mente');
        expect(f.energiaForca.atual).toBe(140);
        usarTecnicaDaForca(f, FAIXA);
        expect(f.energiaForca.atual).toBe(120);
        expect(f.forcaConexao.tecnicas[FAIXA]).toEqual({ maestriaPct: 0, usos: 2 });
    });
    it('afinidade baixa avisa no texto (afinidade e fator) e gasta mais', () => {
        const f = mk({ luz: 100, sombrio: 0, neutro: 0 });
        const r = usarTecnicaDaForca(f, SOMBRIA);
        expect(r.gasto).toBe(45);
        expect(r.texto).toContain('afinidade 0%');
        expect(r.texto).toContain('x1,5');
        expect(r.texto).toContain('22,5%');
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
    it('acesso, ensinar (0%, não zera), esquecer (leva o custo), maestria limitada e sem o campo antigo', () => {
        const f = {};
        definirAcessoForca(f, 1);
        expect(f.forcaConexao.acesso).toBe(true);
        expect(ensinarTecnica(f, 'toString')).toBe(false);
        expect(ensinarTecnica(f, FIXO)).toBe(true);
        expect(f.forcaConexao.tecnicas[FIXO]).toEqual({ maestriaPct: 0, usos: 0 });
        expect(definirMaestria(f, FIXO, 250)).toBe(true);
        expect(maestriaDe(f, FIXO)).toBe(100);
        ensinarTecnica(f, FIXO);
        expect(maestriaDe(f, FIXO)).toBe(100);
        definirMaestria(f, FIXO, -2);
        expect(maestriaDe(f, FIXO)).toBe(0);
        definirMaestria(f, FIXO, '41.7');
        expect(maestriaDe(f, FIXO)).toBe(42);
        expect(definirMaestria(f, MAE, 20)).toBe(false);
        ajustarCustoTecnica(f, FIXO, 7);
        esquecerTecnica(f, FIXO);
        expect(f.forcaConexao.tecnicas).toEqual({});
        expect(f.forcaConexao.custos).toEqual({});
        definirAcessoForca(f, false);
        expect(conexaoDaForca(f).acesso).toBe(false);
    });
    it('v1: `maestria: 3` vale 60%; definirMaestria tira o campo antigo e mantém usos', () => {
        const f = { forcaConexao: { tecnicas: { [MAE]: { maestria: 3, usos: 4 } } } };
        expect(maestriaDe(f, MAE)).toBe(60);
        definirMaestria(f, MAE, 70);
        expect(f.forcaConexao.tecnicas[MAE]).toEqual({ maestriaPct: 70, usos: 4 });
        expect(maestriaDe({ forcaConexao: { tecnicas: { [MAE]: { maestria: 5 } } } }, MAE)).toBe(100);
    });
    it.each([[0, 'Iniciante'], [19, 'Iniciante'], [20, 'Aprendiz'], [40, 'Adepto'], [60, 'Perito'], [80, 'Mestre'], [99, 'Mestre'], [100, 'Grão-Mestre']])('nomeMaestria(%i) = %s', (pct, nome) => {
        expect(nomeMaestria(pct)).toBe(nome);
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
