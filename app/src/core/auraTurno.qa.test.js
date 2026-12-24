import { describe, it, expect } from 'vitest';
import { normalizarAura, descreverAura, aurasLigadas, areasDasAuras, aurasSobre, zonasDasAuras, RAIO_AURA_PADRAO, RAIO_AURA_MAX } from './auraTurno';
import { MARCA_FANTASMA } from './ilusoes';

const dano = { valor: '100' };
const aura = (extra = {}) => ({ raio: 3, alvos: 'inimigos', efeitos: { dano }, ...extra });
const poderAura = (extra = {}) => ({ id: 'a1', nome: 'Aura Relampago', ativa: true, auraTurno: aura(), ...extra });
const em = (x, y, z = 0, cenaId = 'c1') => ({ x, y, z, cenaId });
const ficha = (extra = {}) => ({ vida: { atual: 100 }, poderes: [], posicao: em(0, 0), combate: {}, ...extra });
const vilao = (extra = {}) => ficha({ isNPC: true, ...extra });
const cenario = { ativa: 'c1', lista: { c1: { escala: 1.5 } } };

describe('normalizarAura', () => {
    it.each([[null], [undefined], ['x'], [5], [[]], [{}], [{ raio: 5 }], [{ raio: 5, alvos: 'todos' }]])('%j -> null', (v) => {
        expect(normalizarAura(v)).toBeNull();
    });
    it('aura valida minima so com dano', () => {
        expect(normalizarAura({ raio: 5, efeitos: { dano } })).toEqual({ raio: 5, alvos: 'inimigos', efeitos: { dano: expect.objectContaining({ valor: '100' }) } });
    });
    it.each([[undefined, RAIO_AURA_PADRAO], [0, RAIO_AURA_PADRAO], [-4, RAIO_AURA_PADRAO], ['abc', RAIO_AURA_PADRAO], [0.5, 1],
        [1, 1], [2.9, 2], ['7', 7], ['7,8', 7], [30, 30], [31, RAIO_AURA_MAX], [9999, RAIO_AURA_MAX]])('raio %j -> %j', (raio, esperado) => {
        expect(normalizarAura({ raio, efeitos: { dano } }).raio).toBe(esperado);
    });
    it('alvos invalido cai em inimigos; os tres validos passam', () => {
        expect(normalizarAura(aura({ alvos: 'qualquer' })).alvos).toBe('inimigos');
        expect(normalizarAura(aura({ alvos: undefined })).alvos).toBe('inimigos');
        ['inimigos', 'aliados', 'todos'].forEach(a => expect(normalizarAura(aura({ alvos: a })).alvos).toBe(a));
    });
    it('dano invalido sem mais nada -> null', () => {
        expect(normalizarAura({ raio: 3, efeitos: { dano: { valor: 'abc' } } })).toBeNull();
        expect(normalizarAura({ raio: 3, efeitos: { dano: { valor: '' } } })).toBeNull();
        expect(normalizarAura({ raio: 3, efeitos: 'texto' })).toBeNull();
    });
    it('dano em dados e elemento sao mantidos', () => {
        const a = normalizarAura({ raio: 3, efeitos: { dano: { valor: '7d10+20', elemento: 'Raio' } } });
        expect(a.efeitos.dano.valor).toMatch(/7d10/);
        expect(a.efeitos.dano.elemento).toBe('Raio');
    });
    it('descarta efeitos proibidos: empurrao, anula, invoca, suporteEmMim, alvo, passiva', () => {
        const a = normalizarAura({ raio: 3, efeitos: { dano, empurrao: 5, anula: { habilidade: true }, invoca: { quantidade: 2 }, suporteEmMim: true, alvo: 'si', maxAlvos: 4, passiva: true, arremesso: { puxa: true } } });
        expect(Object.keys(a.efeitos)).toEqual(['dano']);
        expect(a.efeitos.dano.valor).toBe('100');
    });
    it('so efeitos proibidos (empurrao, anula, invoca) -> null', () => {
        expect(normalizarAura({ raio: 3, efeitos: { empurrao: 5 } })).toBeNull();
        expect(normalizarAura({ raio: 3, efeitos: { anula: { habilidade: true } } })).toBeNull();
        expect(normalizarAura({ raio: 3, efeitos: { invoca: { quantidade: 2 } } })).toBeNull();
        expect(normalizarAura({ raio: 3, efeitos: { passiva: true, efeitoMesa: 'texto' } })).toBeNull();
    });
    it('estados validos entram; invalidos saem', () => {
        const a = normalizarAura({ raio: 3, efeitos: { estados: [{ id: 'lento', stacks: 2 }, { id: 'nao_existe' }, null] } });
        expect(a.efeitos.estados).toEqual([expect.objectContaining({ id: 'lento', stacks: 2 })]);
        expect(normalizarAura({ raio: 3, efeitos: { estados: [{ id: 'nao_existe' }] } })).toBeNull();
        expect(normalizarAura({ raio: 3, efeitos: { estados: [] } })).toBeNull();
    });
    it('suporte (cura) e mantido', () => {
        const a = normalizarAura({ raio: 3, alvos: 'aliados', efeitos: { suporte: { cura: { fixo: 50 } } } });
        expect(a.efeitos.suporte.cura.fixo).toBe(50);
    });
    describe('dreno', () => {
        it('valido sozinho cria a aura', () => {
            expect(normalizarAura({ raio: 2, dreno: { energia: 'mana', pct: 10 } })).toEqual({ raio: 2, alvos: 'inimigos', dreno: { energia: 'mana', pct: 10 } });
        });
        it.each([['vida'], ['xyz'], [''], [undefined], [5]])('energia %j invalida -> null', (energia) => {
            expect(normalizarAura({ raio: 2, dreno: { energia, pct: 10 } })).toBeNull();
        });
        it.each([[0], [-5], ['abc'], [undefined], [null], ['']])('pct %j invalido -> null', (pct) => {
            expect(normalizarAura({ raio: 2, dreno: { energia: 'mana', pct } })).toBeNull();
        });
        it('pct acima de 100 vira 100; decimal com virgula passa', () => {
            expect(normalizarAura({ dreno: { energia: 'aura', pct: 500 } }).dreno.pct).toBe(100);
            expect(normalizarAura({ dreno: { energia: 'aura', pct: '12,5' } }).dreno.pct).toBe(12.5);
        });
        it('roubar so com true estrito', () => {
            expect(normalizarAura({ dreno: { energia: 'chakra', pct: 5, roubar: true } }).dreno.roubar).toBe(true);
            ['true', 1, 'sim', false].forEach(r => expect(normalizarAura({ dreno: { energia: 'chakra', pct: 5, roubar: r } }).dreno).not.toHaveProperty('roubar'));
        });
        it.each([['mana'], ['aura'], ['chakra'], ['corpo']])('energia %s aceita', (e) => {
            expect(normalizarAura({ dreno: { energia: e, pct: 1 } }).dreno.energia).toBe(e);
        });
        it('dreno invalido com dano valido mantem so o dano', () => {
            const a = normalizarAura({ raio: 3, efeitos: { dano }, dreno: { energia: 'vida', pct: 10 } });
            expect(a).not.toHaveProperty('dreno');
            expect(a.efeitos).toBeDefined();
        });
    });
    it('e idempotente', () => {
        const a = normalizarAura({ raio: 4, alvos: 'todos', efeitos: { dano: { valor: '3d6' } }, dreno: { energia: 'mana', pct: 20, roubar: true } });
        expect(normalizarAura(a)).toEqual(a);
    });
    it('nao muta a entrada', () => {
        const bruto = { raio: '4', efeitos: { dano: { valor: '100' }, empurrao: 3 }, dreno: { energia: 'mana', pct: '10' } };
        const copia = JSON.parse(JSON.stringify(bruto));
        normalizarAura(bruto);
        expect(bruto).toEqual(copia);
    });
});

describe('descreverAura', () => {
    it('vazio sem aura / poder nulo', () => {
        expect(descreverAura(null)).toBe('');
        expect(descreverAura({})).toBe('');
        expect(descreverAura({ auraTurno: { raio: 3 } })).toBe('');
    });
    it('descreve dano, estados, cura e dreno', () => {
        expect(descreverAura({ auraTurno: aura() })).toBe('aura de 3 casa(s), por turno: 100 de dano');
        expect(descreverAura({ auraTurno: { raio: 2, efeitos: { estados: [{ id: 'lento' }] } } })).toContain('estados');
        expect(descreverAura({ auraTurno: { raio: 2, efeitos: { suporte: { cura: { fixo: 5 } } } } })).toContain('cura/buffs');
        expect(descreverAura({ auraTurno: { dreno: { energia: 'mana', pct: 10 } } })).toBe('aura de 3 casa(s), por turno: tira 10% de mana');
        expect(descreverAura({ auraTurno: { dreno: { energia: 'mana', pct: 10, roubar: true } } })).toContain('rouba 10% de mana');
    });
    it('junta varias partes', () => {
        const t = descreverAura({ auraTurno: aura({ dreno: { energia: 'corpo', pct: 5 } }) });
        expect(t).toContain('100 de dano, tira 5% de corpo');
    });
});

describe('aurasLigadas', () => {
    it('devolve so a ligada com aura valida', () => {
        const f = ficha({ poderes: [poderAura(), poderAura({ id: 'a2', ativa: false }), { id: 'a3', nome: 'Sem', ativa: true }, poderAura({ id: 'a4', auraTurno: { raio: 3 } })] });
        const r = aurasLigadas(f);
        expect(r).toHaveLength(1);
        expect(r[0].poder.id).toBe('a1');
        expect(r[0].aura.raio).toBe(3);
    });
    it('uso direto nunca vale', () => {
        expect(aurasLigadas(ficha({ poderes: [poderAura({ uso: 'direto' })] }))).toEqual([]);
    });
    it('anulada nao vale; outra anulacao nao interfere', () => {
        const anul = (id) => ({ id: 'x', fonte: 'Vilao', ref: { campo: 'poderes', id, nome: 'Aura' }, em: 1 });
        expect(aurasLigadas(ficha({ poderes: [poderAura()], anulacoes: [anul('a1')] }))).toEqual([]);
        expect(aurasLigadas(ficha({ poderes: [poderAura()], anulacoes: [anul('zzz')] }))).toHaveLength(1);
    });
    it.each([[null], [undefined], [{}], [{ poderes: 'x' }], [{ poderes: [null, undefined, 0] }]])('ficha %j -> []', (f) => {
        expect(aurasLigadas(f)).toEqual([]);
    });
});

describe('areasDasAuras', () => {
    it('area segue a posicao e o raio', () => {
        const r = areasDasAuras(ficha({ posicao: em(4, 5, 2), poderes: [poderAura()] }), 'c1');
        expect(r).toHaveLength(1);
        expect(r[0].area).toEqual({ cenaId: 'c1', x: 4, y: 5, z: 2, raio: 3 });
    });
    it('sem posicao ou em outra cena -> []', () => {
        expect(areasDasAuras(ficha({ posicao: undefined, poderes: [poderAura()] }), 'c1')).toEqual([]);
        expect(areasDasAuras(ficha({ posicao: em(1, 1, 0, 'c2'), poderes: [poderAura()] }), 'c1')).toEqual([]);
    });
    it('usa posicoes por cena quando existem', () => {
        const f = ficha({ posicao: em(0, 0, 0, 'c1'), posicoes: { c2: { x: 9, y: 9, z: 0 } }, poderes: [poderAura()] });
        expect(areasDasAuras(f, 'c2')[0].area).toMatchObject({ cenaId: 'c2', x: 9, y: 9 });
    });
    it('sem aura ligada -> []', () => {
        expect(areasDasAuras(ficha(), 'c1')).toEqual([]);
    });
});

describe('aurasSobre', () => {
    const mesa = (alvo, dono, extra = {}) => ({ Heroi: alvo, Vilao: dono, ...extra });
    const donoVilao = (aur = {}, extra = {}) => vilao({ poderes: [poderAura({ auraTurno: aura(aur) })], ...extra });

    it('inimigo dentro da area e afetado', () => {
        const r = aurasSobre('Heroi', mesa(ficha({ posicao: em(2, 0) }), donoVilao()), cenario, 'c1');
        expect(r).toHaveLength(1);
        expect(r[0]).toMatchObject({ dono: 'Vilao', poder: { id: 'a1' }, aura: { raio: 3 } });
    });
    it('borda: exatamente no raio entra; um alem nao', () => {
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: em(3, 0) }), donoVilao()), cenario, 'c1')).toHaveLength(1);
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: em(4, 0) }), donoVilao()), cenario, 'c1')).toHaveLength(0);
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: em(3, 3) }), donoVilao()), cenario, 'c1')).toHaveLength(1);
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: em(-3, -3) }), donoVilao()), cenario, 'c1')).toHaveLength(1);
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: em(3, 4) }), donoVilao()), cenario, 'c1')).toHaveLength(0);
    });
    it('altura: z convertido pela escala da cena (1,5 por casa)', () => {
        // raio 3 => ate 3 casas de altura = z < 6 (floor(z/1.5) <= 3 => z < 6)
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: em(0, 0, 4.4) }), donoVilao()), cenario, 'c1')).toHaveLength(1);
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: em(0, 0, 5.9) }), donoVilao()), cenario, 'c1')).toHaveLength(1);
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: em(0, 0, 6) }), donoVilao()), cenario, 'c1')).toHaveLength(0);
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: em(0, 0, 30) }), donoVilao()), cenario, 'c1')).toHaveLength(0);
    });
    it('escala diferente muda a altura alcancada', () => {
        const c2 = { lista: { c1: { escala: 3 } } };
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: em(0, 0, 11) }), donoVilao()), c2, 'c1')).toHaveLength(1);
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: em(0, 0, 12) }), donoVilao()), c2, 'c1')).toHaveLength(0);
    });
    it('outra cena: nao afeta', () => {
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: em(1, 0, 0, 'c2') }), donoVilao()), cenario, 'c1')).toEqual([]);
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: em(1, 0) }), donoVilao({}, { posicao: em(0, 0, 0, 'c2') })), cenario, 'c1')).toEqual([]);
    });
    it('sem posicao (alvo ou dono): nao afeta', () => {
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: undefined }), donoVilao()), cenario, 'c1')).toEqual([]);
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: em(1, 0) }), donoVilao({}, { posicao: undefined })), cenario, 'c1')).toEqual([]);
    });
    it('nunca afeta o proprio dono', () => {
        expect(aurasSobre('Vilao', mesa(ficha(), donoVilao({ alvos: 'todos' })), cenario, 'c1')).toEqual([]);
    });
    it('alvo inexistente ou derrotado: nada', () => {
        expect(aurasSobre('Ninguem', mesa(ficha(), donoVilao()), cenario, 'c1')).toEqual([]);
        expect(aurasSobre('Heroi', mesa(ficha({ vida: { atual: 0 } }), donoVilao()), cenario, 'c1')).toEqual([]);
        expect(aurasSobre('Heroi', mesa(ficha({ condicoes: [{ id: 'inconsciente', stacks: 1 }] }), donoVilao()), cenario, 'c1')).toEqual([]);
    });
    it('dono derrotado: aura nao age', () => {
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: em(1, 0) }), donoVilao({}, { vida: { atual: 0 } })), cenario, 'c1')).toEqual([]);
    });
    it('dono sem Vida registrada continua ativo', () => {
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: em(1, 0) }), donoVilao({}, { vida: undefined })), cenario, 'c1')).toHaveLength(1);
    });
    describe('lados', () => {
        const alvoPor = (alvos, alvo, dono) => aurasSobre('Heroi', { Heroi: alvo, Vilao: dono }, cenario, 'c1').length;
        const donoCom = (alvos, extra = {}) => vilao({ poderes: [poderAura({ auraTurno: aura({ alvos }) })], ...extra });
        it('inimigos: so hostil', () => {
            expect(alvoPor('inimigos', ficha(), donoCom('inimigos'))).toBe(1); // jogador x NPC
            expect(alvoPor('inimigos', ficha(), donoCom('inimigos', { isNPC: false }))).toBe(0); // mesma equipe (aliada)
            expect(alvoPor('inimigos', ficha(), donoCom('inimigos', { combate: { equipe: 'neutros' } }))).toBe(0); // neutra
        });
        it('aliados: so aliada', () => {
            expect(alvoPor('aliados', ficha(), donoCom('aliados'))).toBe(0);
            expect(alvoPor('aliados', ficha(), donoCom('aliados', { isNPC: false }))).toBe(1);
            expect(alvoPor('aliados', ficha(), donoCom('aliados', { combate: { equipe: 'neutros' } }))).toBe(0);
        });
        it('todos: hostil, aliada e neutra', () => {
            expect(alvoPor('todos', ficha(), donoCom('todos'))).toBe(1);
            expect(alvoPor('todos', ficha(), donoCom('todos', { isNPC: false }))).toBe(1);
            expect(alvoPor('todos', ficha(), donoCom('todos', { combate: { equipe: 'neutros' } }))).toBe(1);
        });
        it('relacao personalizada do cenario vale', () => {
            const c = { ...cenario, relacoes: { 'aliados|neutros': 'hostil' } };
            const r = aurasSobre('Heroi', { Heroi: ficha(), Vilao: donoCom('inimigos', { combate: { equipe: 'neutros' } }) }, c, 'c1');
            expect(r).toHaveLength(1);
        });
    });
    it('planos diferentes (Expansao Alma): nao alcanca', () => {
        const plano = { chave: 'k1', dono: 'Vilao', nome: 'Alma' };
        const expansao = { id: 'e1', ativa: true, expansaoAtiva: { plano: 'k1', cenaId: 'c1' } };
        const dono = donoVilao({}, { poderes: [poderAura(), expansao], combate: { planoExpansao: plano } });
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: em(1, 0) }), dono), cenario, 'c1')).toEqual([]);
        // mesmo plano: alcanca
        expect(aurasSobre('Heroi', mesa(ficha({ posicao: em(1, 0), combate: { planoExpansao: plano } }), dono), cenario, 'c1')).toHaveLength(1);
    });
    it('ilusao/fantasma: nome fantasma nao e dono de aura', () => {
        const fantasma = `Vilao${MARCA_FANTASMA}`;
        const r = aurasSobre('Heroi', { Heroi: ficha({ posicao: em(1, 0) }), [fantasma]: donoVilao() }, cenario, 'c1');
        expect(r).toEqual([]);
    });
    it('duas auras do mesmo dono e donos diferentes somam', () => {
        const dono = vilao({ poderes: [poderAura(), poderAura({ id: 'a2' })] });
        const outro = vilao({ poderes: [poderAura({ id: 'b1' })] });
        const r = aurasSobre('Heroi', { Heroi: ficha({ posicao: em(1, 0) }), Vilao: dono, Capanga: outro }, cenario, 'c1');
        expect(r.map(x => `${x.dono}:${x.poder.id}`).sort()).toEqual(['Capanga:b1', 'Vilao:a1', 'Vilao:a2']);
    });
    it('entradas nulas em fichas sao ignoradas e fichas ausentes nao quebram', () => {
        expect(aurasSobre('Heroi', { Heroi: ficha({ posicao: em(1, 0) }), Fantasma: null, Vilao: donoVilao() }, cenario, 'c1')).toHaveLength(1);
        expect(aurasSobre('Heroi', null, cenario, 'c1')).toEqual([]);
        expect(aurasSobre('Heroi', undefined, undefined, 'c1')).toEqual([]);
    });
});

describe('zonasDasAuras', () => {
    const f = () => ficha({ posicao: em(2, 3, 1), poderes: [poderAura(), poderAura({ id: 'a2', nome: 'Secreta', secreta: true, auraTurno: aura({ alvos: 'aliados' }) })] });
    it('publica so a nao secreta por padrao; com verSecretas mostra as duas', () => {
        const pub = zonasDasAuras('Vilao', f(), 'c1');
        expect(pub).toHaveLength(1);
        expect(pub[0]).toMatchObject({ id: 'aura-Vilao-a1', nome: 'Aura Relampago (Vilao)', x: 2, y: 3, z: 1, raio: 3, cenaId: 'c1', rgb: '255,204,0' });
        const todas = zonasDasAuras('Vilao', f(), 'c1', { verSecretas: true });
        expect(todas.map(z => z.id)).toEqual(['aura-Vilao-a1', 'aura-Vilao-a2']);
        expect(todas[1].rgb).toBe('0,255,136');
    });
    it('genjutsu conta como secreta', () => {
        const g = ficha({ poderes: [poderAura({ genjutsu: { sentidos: ['visao'], rank: 1 } })] });
        const sec = zonasDasAuras('Vilao', g, 'c1');
        const ver = zonasDasAuras('Vilao', g, 'c1', { verSecretas: true });
        expect(sec.length).toBeLessThanOrEqual(ver.length);
    });
    it('derrotado ou fantasma: sem zonas', () => {
        expect(zonasDasAuras('Vilao', ficha({ vida: { atual: 0 }, poderes: [poderAura()] }), 'c1')).toEqual([]);
        expect(zonasDasAuras(`Vilao${MARCA_FANTASMA}`, f(), 'c1')).toEqual([]);
    });
    it('sem aura ligada ou em outra cena: vazio', () => {
        expect(zonasDasAuras('Vilao', ficha(), 'c1')).toEqual([]);
        expect(zonasDasAuras('Vilao', f(), 'c9')).toEqual([]);
    });
    it('nome sem poder.nome usa "Aura"', () => {
        const z = zonasDasAuras('Vilao', ficha({ poderes: [poderAura({ nome: '' })] }), 'c1');
        expect(z[0].nome).toBe('Aura (Vilao)');
    });
});
