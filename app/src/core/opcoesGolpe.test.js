import { describe, it, expect } from 'vitest';
import {
    normalizarOpcoesGolpe, opcoesMudamGolpe, aplicarOpcoesNasHabilidades, energiaDaArmaNoGolpe,
    algumaAceitaComoPoder, getMargemMaximaComoPoder, descreverOpcoesGolpe, habilidadeAceitaComoPoder,
} from './opcoesGolpe';

const fichaCom = { combate: { conjuraComoPoder: true } };
const fichaSem = { combate: {} };
const hab = (over = {}) => ({ id: 1, nome: 'H', custoPercentual: 10, custoPercentualMax: 30, ...over });

describe('opcoesGolpe - normalização', () => {
    it('sem opções vale o padrão (nada muda)', () => {
        expect(normalizarOpcoesGolpe()).toEqual({ energia: 'padrao', debitar: true, comoPoder: 'padrao', percComoPoder: undefined });
        expect(opcoesMudamGolpe()).toBe(false);
        expect(opcoesMudamGolpe({ energia: 'padrao', debitar: true, comoPoder: 'padrao' })).toBe(false);
    });

    it('valores inválidos caem no padrão', () => {
        const n = normalizarOpcoesGolpe({ energia: 'lixo', comoPoder: 'talvez', percComoPoder: 'abc' });
        expect(n).toMatchObject({ energia: 'padrao', comoPoder: 'padrao', percComoPoder: undefined });
    });

    it('qualquer mudança é detectada', () => {
        expect(opcoesMudamGolpe({ energia: 'aura' })).toBe(true);
        expect(opcoesMudamGolpe({ debitar: false })).toBe(true);
        expect(opcoesMudamGolpe({ comoPoder: 'sim' })).toBe(true);
    });
});

describe('opcoesGolpe - como Poder só onde cabe', () => {
    it('exige a capacidade na ficha, habilidade não vetada e margem de custo', () => {
        expect(habilidadeAceitaComoPoder(fichaCom, hab())).toBe(true);
        expect(habilidadeAceitaComoPoder(fichaSem, hab())).toBe(false);
        expect(habilidadeAceitaComoPoder(fichaCom, hab({ semComoPoder: true }))).toBe(false);
        expect(habilidadeAceitaComoPoder(fichaCom, hab({ custoPercentual: 0, custoPercentualMax: 0 }))).toBe(false);
        expect(algumaAceitaComoPoder(fichaCom, [hab({ semComoPoder: true }), hab({ id: 2 })])).toBe(true);
        expect(algumaAceitaComoPoder(fichaCom, [])).toBe(false);
    });

    it('maior margem entre as que aceitam', () => {
        expect(getMargemMaximaComoPoder(fichaCom, [hab(), hab({ id: 2, custoPercentualMax: 50 }), hab({ id: 3, custoPercentualMax: 90, semComoPoder: true })])).toBe(50);
        expect(getMargemMaximaComoPoder(fichaSem, [hab()])).toBe(0);
    });
});

describe('opcoesGolpe - aplicar nas habilidades', () => {
    const base = { 1: { energiaCombustao: 'mana', comoPoder: false, statusUsados: ['forca'] }, 2: { energiaCombustao: 'chakra', comoPoder: true, percComoPoder: 20 } };

    it('não altera o mapa original', () => {
        const copia = JSON.parse(JSON.stringify(base));
        aplicarOpcoesNasHabilidades(base, [hab(), hab({ id: 2 })], fichaCom, { energia: 'aura', comoPoder: 'sim' });
        expect(base).toEqual(copia);
    });

    it('troca a energia de todas as habilidades do golpe', () => {
        const r = aplicarOpcoesNasHabilidades(base, [hab(), hab({ id: 2 })], fichaSem, { energia: 'aura' });
        expect(r[1].energiaCombustao).toBe('aura');
        expect(r[2].energiaCombustao).toBe('aura');
        expect(r[1].statusUsados).toEqual(['forca']);
    });

    it('energia padrão mantém a salva', () => {
        const r = aplicarOpcoesNasHabilidades(base, [hab(), hab({ id: 2 })], fichaSem, {});
        expect(r[1].energiaCombustao).toBe('mana');
        expect(r[2].energiaCombustao).toBe('chakra');
    });

    it('como Poder "sim" liga só onde cabe e limita o % à margem', () => {
        const r = aplicarOpcoesNasHabilidades(base, [hab(), hab({ id: 2, semComoPoder: true })], fichaCom, { comoPoder: 'sim', percComoPoder: 999 });
        expect(r[1].comoPoder).toBe(true);
        expect(r[1].percComoPoder).toBe(30);
        expect(r[2].comoPoder).toBe(true);
        expect(r[2].percComoPoder).toBe(20);
    });

    it('como Poder "nao" desliga onde cabe', () => {
        const r = aplicarOpcoesNasHabilidades(base, [hab(), hab({ id: 2 })], fichaCom, { comoPoder: 'nao' });
        expect(r[2].comoPoder).toBe(false);
    });

    it('sem a capacidade na ficha, "sim" não liga nada', () => {
        const r = aplicarOpcoesNasHabilidades(base, [hab()], fichaSem, { comoPoder: 'sim' });
        expect(r[1].comoPoder).toBe(false);
    });
});

describe('opcoesGolpe - arma e texto', () => {
    it('a energia da arma segue a escolha', () => {
        expect(energiaDaArmaNoGolpe('mana', {})).toBe('mana');
        expect(energiaDaArmaNoGolpe('mana', { energia: 'corpo' })).toBe('corpo');
    });

    it('descreve só o que mudou', () => {
        expect(descreverOpcoesGolpe({})).toBe('');
        expect(descreverOpcoesGolpe({ energia: 'aura', debitar: false, comoPoder: 'sim' })).toBe('Energia: Aura · sem débito de energia · conjurado como Poder');
    });
});
