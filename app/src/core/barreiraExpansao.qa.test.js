import { describe, it, expect } from 'vitest';
import {
    barreiraInicial, vidaDoTotem, ladoForte, travessia, barraTravessia, resolverTesteDaBarreira, descreverTeste,
    golpearBarreira, barreiraQuebrada, casaDaTravessia, fichaDoTotem, nomeDoTotem, barreiraNoCaminho,
} from './barreiraExpansao';

const ficha = (forca = 0, constituicao = 0, extra = {}) => ({ forca: { base: forca }, constituicao: { base: constituicao }, ...extra });
const seq = (...v) => { let i = 0; return () => v[Math.min(i++, v.length - 1)]; };
const ativa = (extra = {}) => ({ cenaId: 'c1', x: 10, y: 10, z: 0, raio: 5, ...extra });

describe('barreiraInicial', () => {
    it('dentro = vida maxima, fora = metade', () => {
        expect(barreiraInicial(100)).toEqual({ dentro: { max: 100, atual: 100 }, fora: { max: 50, atual: 50 }, invertida: false });
    });
    it('invertida troca os lados', () => {
        expect(barreiraInicial(100, true)).toEqual({ dentro: { max: 50, atual: 50 }, fora: { max: 100, atual: 100 }, invertida: true });
    });
    it('arredonda e respeita o minimo de 1', () => {
        expect(barreiraInicial(101).fora.max).toBe(51);
        expect(barreiraInicial(100.4).dentro.max).toBe(100);
        expect(barreiraInicial(1)).toMatchObject({ dentro: { max: 1 }, fora: { max: 1 } });
        expect(barreiraInicial(0).dentro.max).toBe(1);
        expect(barreiraInicial(-5).dentro.max).toBe(1);
        expect(barreiraInicial(NaN).fora.max).toBe(1);
        expect(barreiraInicial(undefined).dentro.max).toBe(1);
        expect(barreiraInicial('abc').dentro.max).toBe(1);
    });
    it('valor invertido truthy vira boolean', () => {
        expect(barreiraInicial(10, 1).invertida).toBe(true);
        expect(barreiraInicial(10, 0).invertida).toBe(false);
    });
});

describe('vidaDoTotem', () => {
    it('metade arredondada, minimo 1', () => {
        expect(vidaDoTotem(100)).toBe(50);
        expect(vidaDoTotem(101)).toBe(51);
        expect(vidaDoTotem(1)).toBe(1);
        expect(vidaDoTotem(0)).toBe(1);
        expect(vidaDoTotem(null)).toBe(1);
        expect(vidaDoTotem(NaN)).toBe(1);
    });
});

describe('ladoForte', () => {
    it('normal: dentro forte', () => {
        const b = barreiraInicial(100);
        expect(ladoForte(b, 'dentro')).toBe(true);
        expect(ladoForte(b, 'fora')).toBe(false);
    });
    it('invertida: fora forte', () => {
        const b = barreiraInicial(100, true);
        expect(ladoForte(b, 'dentro')).toBe(false);
        expect(ladoForte(b, 'fora')).toBe(true);
    });
    it('lados iguais: ambos fortes', () => {
        const b = barreiraInicial(1);
        expect(ladoForte(b, 'dentro')).toBe(true);
        expect(ladoForte(b, 'fora')).toBe(true);
    });
    it('sem barreira: so dentro e forte', () => {
        expect(ladoForte(null, 'dentro')).toBe(true);
        expect(ladoForte(undefined, 'fora')).toBe(false);
        expect(ladoForte({}, 'dentro')).toBe(true);
    });
});

describe('travessia', () => {
    const a = ativa();
    it('sair / entrar / null', () => {
        expect(travessia(a, { x: 10, y: 10, z: 0 }, { x: 16, y: 10, z: 0 })).toBe('sair');
        expect(travessia(a, { x: 16, y: 10, z: 0 }, { x: 15, y: 10, z: 0 })).toBe('entrar');
        expect(travessia(a, { x: 10, y: 10, z: 0 }, { x: 12, y: 12, z: 0 })).toBeNull();
        expect(travessia(a, { x: 30, y: 30, z: 0 }, { x: 31, y: 31, z: 0 })).toBeNull();
    });
    it('a borda (raio exato) conta como dentro; distancia e Chebyshev (diagonal)', () => {
        expect(travessia(a, { x: 15, y: 15, z: 0 }, { x: 16, y: 16, z: 0 })).toBe('sair');
        expect(travessia(a, { x: 15, y: 10, z: 0 }, { x: 15, y: 15, z: 0 })).toBeNull();
    });
    it('entradas ausentes dao null', () => {
        expect(travessia(null, { x: 1, y: 1 }, { x: 2, y: 2 })).toBeNull();
        expect(travessia(a, null, { x: 2, y: 2 })).toBeNull();
        expect(travessia(a, { x: 1, y: 1 }, null)).toBeNull();
    });
    it('altitude tambem sai da area (escala)', () => {
        expect(travessia(a, { x: 10, y: 10, z: 0 }, { x: 10, y: 10, z: 100 }, 1.5)).toBe('sair');
    });
});

describe('barraTravessia', () => {
    const base = { ativa: ativa(), nomeMover: 'Vilao', dono: 'Heroi', sentido: 'sair' };
    it('Fechada barra os dois sentidos', () => {
        expect(barraTravessia({ ...base, tipo: 'fechada', sentido: 'sair' })).toBe(true);
        expect(barraTravessia({ ...base, tipo: 'fechada', sentido: 'entrar' })).toBe(true);
    });
    it('Aberta so barra sair', () => {
        expect(barraTravessia({ ...base, tipo: 'aberta', sentido: 'sair' })).toBe(true);
        expect(barraTravessia({ ...base, tipo: 'aberta', sentido: 'entrar' })).toBe(false);
    });
    it('Especial nao barra', () => {
        expect(barraTravessia({ ...base, tipo: 'especial', sentido: 'sair' })).toBe(false);
        expect(barraTravessia({ ...base, tipo: 'especial', sentido: 'entrar' })).toBe(false);
    });
    it('dono passa (com espacos) e liberados passam', () => {
        expect(barraTravessia({ ...base, tipo: 'fechada', nomeMover: ' Heroi ' })).toBe(false);
        expect(barraTravessia({ ...base, tipo: 'fechada', ativa: ativa({ liberados: ['Vilao'] }) })).toBe(false);
        expect(barraTravessia({ ...base, tipo: 'fechada', ativa: ativa({ liberados: ['Aliado'] }) })).toBe(true);
    });
    it('sem sentido ou sem ativa nao barra', () => {
        expect(barraTravessia({ ...base, tipo: 'fechada', sentido: null })).toBe(false);
        expect(barraTravessia({ ...base, tipo: 'fechada', ativa: null })).toBe(false);
    });
});

describe('resolverTesteDaBarreira', () => {
    const mover = ficha(10, 20); // melhor = constituicao 20
    const dono = ficha(30, 5); // melhor = forca 30
    const normal = barreiraInicial(100);
    const invertida = barreiraInicial(100, true);
    const base = { fichaMover: mover, fichaDono: dono, barreira: normal, poderMover: 1, poderDono: 1 };

    it('sair da Fechada normal: dificuldade 8 (lado forte) e valores corretos', () => {
        const r = resolverTesteDaBarreira({ ...base, sentido: 'sair', rolar: seq(10, 5) });
        expect(r.valores).toMatchObject({ lado: 'dentro', dificuldade: 8, atributoMover: 'constituicao', modMover: 20, modBarreira: 30, dadoMover: 10, dadoBarreira: 5, totalMover: 30, totalBarreira: 43 });
        expect(r.sucesso).toBe(false);
    });
    it('entrar na Fechada normal: dificuldade 3 (lado fraco)', () => {
        const r = resolverTesteDaBarreira({ ...base, sentido: 'entrar', rolar: seq(10, 5) });
        expect(r.valores.dificuldade).toBe(3);
        expect(r.valores.lado).toBe('fora');
    });
    it('invertida: sair 3, entrar 8', () => {
        expect(resolverTesteDaBarreira({ ...base, barreira: invertida, sentido: 'sair', rolar: seq(1, 1) }).valores.dificuldade).toBe(3);
        expect(resolverTesteDaBarreira({ ...base, barreira: invertida, sentido: 'entrar', rolar: seq(1, 1) }).valores.dificuldade).toBe(8);
    });
    it('Aberta: dificuldade 5 ao sair', () => {
        expect(resolverTesteDaBarreira({ ...base, tipo: 'aberta', sentido: 'sair', rolar: seq(1, 1) }).valores.dificuldade).toBe(5);
    });
    it('vantagem de Poder do dono: +3 por degrau', () => {
        const um = resolverTesteDaBarreira({ ...base, poderDono: 1.5, sentido: 'sair', rolar: seq(1, 1) });
        const dois = resolverTesteDaBarreira({ ...base, poderDono: 2, sentido: 'sair', rolar: seq(1, 1) });
        const zero = resolverTesteDaBarreira({ ...base, poderDono: 1.4, sentido: 'sair', rolar: seq(1, 1) });
        expect(zero.valores.dificuldade).toBe(8);
        expect(um.valores.dificuldade).toBe(11);
        expect(dois.valores.dificuldade).toBe(14);
    });
    it('Poder do mover maior que o do dono nao reduz a dificuldade', () => {
        const r = resolverTesteDaBarreira({ ...base, poderMover: 100, poderDono: 1, sentido: 'sair', rolar: seq(1, 1) });
        expect(r.valores.dificuldade).toBe(8);
    });
    it('empate falha: mover precisa ser estritamente maior', () => {
        // mover 20 + d ; barreira 30 + d2 + 8 = 38 + d2. d=19,d2=1 -> 39 vs 39
        const empate = resolverTesteDaBarreira({ ...base, sentido: 'sair', rolar: seq(19, 1) });
        expect(empate.valores.totalMover).toBe(empate.valores.totalBarreira);
        expect(empate.sucesso).toBe(false);
        const ganha = resolverTesteDaBarreira({ ...base, sentido: 'sair', rolar: seq(20, 1) });
        expect(ganha.sucesso).toBe(true);
    });
    it('vantagem: rola duas vezes e fica com o melhor; barreira rola em terceiro', () => {
        const r = resolverTesteDaBarreira({ ...base, sentido: 'sair', ajuda: 'vantagem', rolar: seq(3, 17, 2) });
        expect(r.valores.dadoMover).toBe(17);
        expect(r.valores.dadoBarreira).toBe(2);
        const r2 = resolverTesteDaBarreira({ ...base, sentido: 'sair', ajuda: 'vantagem', rolar: seq(17, 3, 2) });
        expect(r2.valores.dadoMover).toBe(17);
    });
    it('facilitar reduz 8 da dificuldade (pode ficar negativa)', () => {
        expect(resolverTesteDaBarreira({ ...base, sentido: 'sair', ajuda: 'facilitar', rolar: seq(1, 1) }).valores.dificuldade).toBe(0);
        expect(resolverTesteDaBarreira({ ...base, sentido: 'entrar', ajuda: 'facilitar', rolar: seq(1, 1) }).valores.dificuldade).toBe(-5);
    });
    it('sucesso: automatico sem rolar', () => {
        const rolar = () => { throw new Error('nao devia rolar'); };
        const r = resolverTesteDaBarreira({ ...base, ajuda: 'sucesso', rolar });
        expect(r).toEqual({ sucesso: true, automatico: 'Sucesso dado pelo Mestre', valores: null });
    });
    it('Forca vence quando maior ou igual; atributos ausentes valem 0', () => {
        const r = resolverTesteDaBarreira({ ...base, fichaMover: ficha(20, 20), sentido: 'sair', rolar: seq(1, 1) });
        expect(r.valores.atributoMover).toBe('forca');
        const vazio = resolverTesteDaBarreira({ ...base, fichaMover: {}, fichaDono: {}, sentido: 'sair', rolar: seq(1, 1) });
        expect(vazio.valores).toMatchObject({ modMover: 0, modBarreira: 0 });
    });
    it('sem argumentos nao quebra', () => {
        expect(() => resolverTesteDaBarreira()).not.toThrow();
    });
    it('poder ausente (undefined) = sem vantagem', () => {
        const r = resolverTesteDaBarreira({ fichaMover: mover, fichaDono: dono, barreira: normal, sentido: 'sair', rolar: seq(1, 1) });
        expect(r.valores.dificuldade).toBe(8);
    });
    it('rolar padrao (d20 aleatorio) fica entre 1 e 20', () => {
        for (let i = 0; i < 50; i += 1) {
            const r = resolverTesteDaBarreira({ ...base, sentido: 'sair' });
            expect(r.valores.dadoMover).toBeGreaterThanOrEqual(1);
            expect(r.valores.dadoMover).toBeLessThanOrEqual(20);
        }
    });
});

describe('descreverTeste', () => {
    it('vazio sem resultado', () => { expect(descreverTeste('Heroi', null)).toBe(''); });
    it('automatico', () => {
        expect(descreverTeste('Vilao', { automatico: 'Sucesso dado pelo Mestre' })).toBe('Vilao: Sucesso dado pelo Mestre');
    });
    it('com numeros', () => {
        const r = resolverTesteDaBarreira({ fichaMover: ficha(10), fichaDono: ficha(10), barreira: barreiraInicial(10), sentido: 'sair', rolar: seq(20, 1) });
        const t = descreverTeste('Vilao', r);
        expect(t).toContain('Vilao: 30 (d20 20 + 10)');
        expect(t).toContain('dificuldade 8');
        expect(t).toContain('de dentro');
        expect(t).toContain('passou');
        expect(t).not.toContain('não passou');
        const f = descreverTeste('Vilao', { ...r, sucesso: false, valores: { ...r.valores, lado: 'fora' } });
        expect(f).toContain('de fora');
        expect(f).toContain('não passou');
    });
});

describe('golpearBarreira / barreiraQuebrada', () => {
    const b = barreiraInicial(100); // dentro 100, fora 50
    it('tira do lado correto sem mutar o original', () => {
        const r = golpearBarreira(b, 'dentro', 30);
        expect(r.barreira.dentro.atual).toBe(70);
        expect(r.barreira.fora.atual).toBe(50);
        expect(b.dentro.atual).toBe(100);
        expect(r.quebrou).toBe(false);
        expect(r.rachou).toBe(false);
    });
    it('piso em 0 e quebrou', () => {
        const r = golpearBarreira(b, 'fora', 9999);
        expect(r.barreira.fora.atual).toBe(0);
        expect(r.quebrou).toBe(true);
        expect(barreiraQuebrada(r.barreira)).toBe(true);
    });
    it('rachou ao passar da metade (e so uma vez)', () => {
        const r1 = golpearBarreira(b, 'dentro', 60);
        expect(r1.rachou).toBe(true);
        const r2 = golpearBarreira(r1.barreira, 'dentro', 10);
        expect(r2.rachou).toBe(false);
    });
    it('chegar exatamente na metade racha; chegar a 0 nao racha, quebra', () => {
        expect(golpearBarreira(b, 'dentro', 50).rachou).toBe(true);
        const z = golpearBarreira(b, 'dentro', 100);
        expect(z.rachou).toBe(false);
        expect(z.quebrou).toBe(true);
    });
    it('golpe em barreira ja quebrada nao quebra de novo', () => {
        const z = golpearBarreira(b, 'dentro', 100).barreira;
        expect(golpearBarreira(z, 'dentro', 10).quebrou).toBe(false);
    });
    it('dano negativo, zero, NaN e fracionario', () => {
        expect(golpearBarreira(b, 'dentro', -20).barreira.dentro.atual).toBe(100);
        expect(golpearBarreira(b, 'dentro', 0).barreira.dentro.atual).toBe(100);
        expect(golpearBarreira(b, 'dentro', NaN).barreira.dentro.atual).toBe(100);
        expect(golpearBarreira(b, 'dentro', 10.6).barreira.dentro.atual).toBe(89);
    });
    it('lado inexistente ou barreira nula devolve igual', () => {
        expect(golpearBarreira(b, 'meio', 10)).toEqual({ barreira: b, quebrou: false, rachou: false });
        expect(golpearBarreira(null, 'dentro', 10)).toEqual({ barreira: null, quebrou: false, rachou: false });
    });
    it('barreiraQuebrada: nula, inteira, qualquer lado em 0', () => {
        expect(barreiraQuebrada(null)).toBe(false);
        expect(barreiraQuebrada(b)).toBe(false);
        expect(barreiraQuebrada({ dentro: { max: 5, atual: 0 }, fora: { max: 5, atual: 5 } })).toBe(true);
        expect(barreiraQuebrada({ dentro: { max: 5, atual: 5 }, fora: { max: 5, atual: -1 } })).toBe(true);
    });
});

describe('casaDaTravessia', () => {
    const a = ativa(); // centro 10,10 raio 5
    it('sair: logo depois da borda', () => {
        expect(casaDaTravessia(a, { x: 15, y: 10, z: 0 }, 'sair')).toEqual({ x: 16, y: 10, z: 0 });
        expect(casaDaTravessia(a, { x: 5, y: 10, z: 0 }, 'sair')).toEqual({ x: 4, y: 10, z: 0 });
        expect(casaDaTravessia(a, { x: 15, y: 15, z: 0 }, 'sair')).toEqual({ x: 16, y: 16, z: 0 });
    });
    it('entrar: na borda, na direcao de quem esta fora', () => {
        expect(casaDaTravessia(a, { x: 16, y: 10, z: 0 }, 'entrar')).toEqual({ x: 15, y: 10, z: 0 });
        expect(casaDaTravessia(a, { x: 20, y: 5, z: 0 }, 'entrar')).toEqual({ x: 15, y: 8, z: 0 });
    });
    it('no centro: direcao x+1', () => {
        expect(casaDaTravessia(a, { x: 10, y: 10, z: 0 }, 'sair')).toEqual({ x: 16, y: 10, z: 0 });
        expect(casaDaTravessia(a, { x: 10, y: 10, z: 0 }, 'entrar')).toEqual({ x: 15, y: 10, z: 0 });
    });
    it('mantem z de quem anda', () => {
        expect(casaDaTravessia(a, { x: 15, y: 10, z: 7 }, 'sair').z).toBe(7);
    });
    it('a casa de sair realmente fica fora da area (varias direcoes)', () => {
        for (const p of [{ x: 12, y: 6 }, { x: 14, y: 14 }, { x: 8, y: 11 }, { x: 10, y: 5 }, { x: 13, y: 7 }]) {
            const c = casaDaTravessia(a, { ...p, z: 0 }, 'sair');
            expect(travessia(a, { ...p, z: 0 }, c)).toBe('sair');
        }
    });
    it('raio 0 e z ausente', () => {
        expect(casaDaTravessia({ x: 0, y: 0, raio: 0 }, { x: 0, y: 0 }, 'entrar')).toEqual({ x: 0, y: 0, z: 0 });
    });
});

describe('fichaDoTotem / nomeDoTotem', () => {
    it('monta a ficha do Totem', () => {
        const f = fichaDoTotem({ dono: 'Heroi', nomePoder: 'Dominio', poderId: 7, vida: 50, equipe: 'e1', cenaId: 'c1', pos: { x: 3.9, y: 4.2, z: 1 } });
        expect(f).toMatchObject({
            isNPC: true, bio: { mesa: 'npc', classe: 'Totem', afiliacao: 'Expansão de Heroi' },
            totemDe: { dono: 'Heroi', poderId: '7', nomePoder: 'Dominio' },
            vida: { atual: 50, base: 50 }, combate: { equipe: 'e1' },
            posicoes: { c1: { x: 3, y: 4, z: 1, cenaId: 'c1' } }, posicao: { x: 3, y: 4, z: 1, cenaId: 'c1' },
        });
        expect(typeof f.dataCriacao).toBe('number');
    });
    it('sem equipe nao cria combate; sem cena usa default', () => {
        const f = fichaDoTotem({ dono: 'Heroi', poderId: 'a', vida: 1, pos: { x: 0, y: 0, z: 0 } });
        expect(f.combate).toBeUndefined();
        expect(f.posicoes.default).toBeTruthy();
        expect(f.totemDe.nomePoder).toBe('');
    });
    it('posicoes e posicao sao objetos distintos', () => {
        const f = fichaDoTotem({ dono: 'H', poderId: 1, vida: 1, cenaId: 'c', pos: { x: 1, y: 1, z: 1 } });
        expect(f.posicao).not.toBe(f.posicoes.c);
    });
    it('nomeDoTotem: formato, padrao e limite de 50', () => {
        expect(nomeDoTotem('Heroi', 'Dominio')).toBe('Totem de Heroi (Dominio)');
        expect(nomeDoTotem('Heroi', '')).toBe('Totem de Heroi (Expansão)');
        expect(nomeDoTotem('Heroi', undefined)).toBe('Totem de Heroi (Expansão)');
        expect(nomeDoTotem('H'.repeat(80), 'X').length).toBe(50);
        expect(nomeDoTotem('Heroi', 'N'.repeat(100)).length).toBe(50);
    });
});

describe('barreiraNoCaminho', () => {
    const exp = (tipo, extra = {}) => ({
        categoria: 'expansao', id: 'e1', nome: 'Dominio', ativa: true, expansao: { tipo },
        expansaoAtiva: ativa({ ...extra }),
    });
    const mundo = (tipo, extra) => ({
        Heroi: { poderes: [exp(tipo, extra)] },
        Vilao: { poderes: [] },
    });
    const cen = { lista: { c1: { escala: 1.5 } } };
    const dentro = { x: 12, y: 10, z: 0 };
    const fora = { x: 30, y: 10, z: 0 };
    const naBorda = { x: 16, y: 10, z: 0 };

    it('Fechada: sair e entrar sao barrados para outro personagem', () => {
        const a = barreiraNoCaminho(mundo('fechada'), 'Vilao', dentro, naBorda, cen, 'c1');
        expect(a).toMatchObject({ sentido: 'sair', exp: { dono: 'Heroi' } });
        const b = barreiraNoCaminho(mundo('fechada'), 'Vilao', fora, { x: 15, y: 10, z: 0 }, cen, 'c1');
        expect(b.sentido).toBe('entrar');
    });
    it('Aberta: entrar livre, sair barrado', () => {
        expect(barreiraNoCaminho(mundo('aberta'), 'Vilao', fora, { x: 15, y: 10, z: 0 }, cen, 'c1')).toBeNull();
        expect(barreiraNoCaminho(mundo('aberta'), 'Vilao', dentro, naBorda, cen, 'c1').sentido).toBe('sair');
    });
    it('movimento que nao cruza a borda passa', () => {
        expect(barreiraNoCaminho(mundo('fechada'), 'Vilao', dentro, { x: 13, y: 10, z: 0 }, cen, 'c1')).toBeNull();
        expect(barreiraNoCaminho(mundo('fechada'), 'Vilao', fora, { x: 31, y: 10, z: 0 }, cen, 'c1')).toBeNull();
    });
    it('dono e liberado passam', () => {
        expect(barreiraNoCaminho(mundo('fechada'), 'Heroi', dentro, naBorda, cen, 'c1')).toBeNull();
        expect(barreiraNoCaminho(mundo('fechada', { liberados: ['Vilao'] }), 'Vilao', dentro, naBorda, cen, 'c1')).toBeNull();
    });
    it('outra cena ou Expansao desligada nao barram', () => {
        expect(barreiraNoCaminho(mundo('fechada'), 'Vilao', dentro, naBorda, cen, 'c2')).toBeNull();
        const m = mundo('fechada'); m.Heroi.poderes[0].ativa = false;
        expect(barreiraNoCaminho(m, 'Vilao', dentro, naBorda, cen, 'c1')).toBeNull();
    });
    it('entradas invalidas devolvem null', () => {
        expect(barreiraNoCaminho(mundo('fechada'), 'Vilao', null, naBorda, cen, 'c1')).toBeNull();
        expect(barreiraNoCaminho(mundo('fechada'), 'Vilao', dentro, null, cen, 'c1')).toBeNull();
        expect(barreiraNoCaminho(mundo('fechada'), 'Vilao', {}, naBorda, cen, 'c1')).toBeNull();
        expect(barreiraNoCaminho(null, 'Vilao', dentro, naBorda, cen, 'c1')).toBeNull();
        expect(barreiraNoCaminho({}, 'Vilao', dentro, naBorda, cen, 'c1')).toBeNull();
    });
    it('nome com caracteres invalidos do dono e sanitizado', () => {
        const m = { 'He.roi': { poderes: [exp('fechada')] } };
        expect(barreiraNoCaminho(m, 'He.roi', dentro, naBorda, cen, 'c1')).toBeNull();
        expect(barreiraNoCaminho(m, 'Vilao', dentro, naBorda, cen, 'c1')).not.toBeNull();
    });
    it('Especial nunca barra', () => {
        expect(barreiraNoCaminho(mundo('especial'), 'Vilao', dentro, naBorda, cen, 'c1')).toBeNull();
    });
});
