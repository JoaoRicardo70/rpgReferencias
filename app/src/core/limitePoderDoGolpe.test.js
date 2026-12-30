import { describe, it, expect } from 'vitest';
import { limitePoderDoGolpe, MECANICA_CLASSE } from './classesMecanicas.js';
import { calcularDisputaPoder, poderLimitadoNoAlvo, resolverAcertoNoAlvo, bonusAcertoPorDisputa } from './disputaPoder.js';
import { normalizarDano, rolarDanoDaHabilidade, normalizarDados } from './habilidadesPoder.js';

const limite = { fator: 10, limite: 1.5 };
// Poder 1000 com o x10 da Classe = 10000 no golpe, contra um alvo com `alvo` de Poder.
const fator = (alvo, l = limite) => Math.round(calcularDisputaPoder(1000 * l.fator, alvo, l).fator * 1000) / 1000;

describe('limite do bônus de Poder das Classes no golpe', () => {
    it('alcança quem é mais forte e para em 1,5x', () => {
        expect(fator(1000)).toBe(1.5);
        expect(fator(2000)).toBe(1.5);
        expect(fator(5000)).toBe(1.5);
        expect(fator(8000)).toBe(1.25);
        expect(fator(10000)).toBe(1);
        expect(fator(15000)).toBe(0.5);
        expect(fator(20000)).toBe(0);
        expect(fator(500)).toBe(3); // 2x o Poder do alvo, com +50%
    });
    it('Candidato e Grand', () => {
        expect(fator(1000, { fator: 50, limite: 1.75 })).toBe(1.75);
        expect(fator(1000, { fator: 100, limite: 2 })).toBe(2);
        expect(fator(100000, { fator: 100, limite: 2 })).toBe(1);
    });
    it('sem limite (ou com um inválido) nada muda', () => {
        [null, undefined, {}, { fator: 1, limite: 1.5 }, { fator: 10 }, { fator: 'x', limite: 'y' }].forEach(l => expect(poderLimitadoNoAlvo(10000, 1000, l)).toBe(10000));
        expect(calcularDisputaPoder(10000, 1000).fator).toBe(10);
        expect(calcularDisputaPoder(null, 1000, limite).ativa).toBe(false);
    });
    it('o Acerto segue o mesmo limite', () => {
        expect(bonusAcertoPorDisputa(calcularDisputaPoder(10000, 1000))).toBe(10);
        expect(bonusAcertoPorDisputa(calcularDisputaPoder(10000, 1000, limite))).toBe(2);
        const golpe = { nome: 'Alvo', defesa: 20, acertoTotal: 12, poderAtacante: 10000, poderAlvo: 1000 };
        expect(resolverAcertoNoAlvo(golpe).acertou).toBe(true);
        expect(resolverAcertoNoAlvo({ ...golpe, limitePoder: limite }).acertou).toBe(false);
    });
    it('vale para Assassin ocultado, Caster em Conjuração e Moon Cancer com o arauto', () => {
        const de = (classe, extra = {}) => ({ bio: { classe, ...(extra.bio || {}) }, ...extra.ficha });
        expect(limitePoderDoGolpe(de('assassin', { ficha: { ocultacaoPoder: 50 } }))).toEqual(limite);
        expect(limitePoderDoGolpe(de('assassin'))).toBeNull();
        expect(limitePoderDoGolpe(de('caster', { ficha: { ataquesElementais: [{ nome: 'x', equipado: true }] } }))).toEqual(limite);
        expect(limitePoderDoGolpe(de('caster'))).toBeNull();
        expect(limitePoderDoGolpe(de('mooncancer', { ficha: { combate: { arautoAtivo: true } } }))).toEqual(limite);
        expect(limitePoderDoGolpe(de('avenger'))).toBeNull();
        expect(limitePoderDoGolpe(null)).toBeNull();
        expect(MECANICA_CLASSE.assassin).toContain('x1,5');
    });
});

describe('dano do uso direto', () => {
    it('a caixa proporcional só é gravada com dado, e aceita até 999 dados', () => {
        expect(normalizarDano({ valor: '4d10', proporcional: true })).toEqual({ valor: '4d10', proporcional: true });
        expect(normalizarDano({ valor: '300', proporcional: true })).toEqual({ valor: '300' });
        expect(normalizarDano({ valor: '500d6' })).toEqual({ valor: '500d6' });
        expect(rolarDanoDaHabilidade({ valor: '500d6' }, () => 0)).toMatchObject({ total: 500, ehDado: false });
        expect(normalizarDados('100d6')).toBe(''); // os dados de teste continuam até 99
    });
});
