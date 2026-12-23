import { describe, it, expect } from 'vitest';
import { lerReferencia } from './fichaReferencia';

const FICHA = '# Elementos Avançados Verdadeiros\nX:\nx\n# Elementos Básicos Verdadeiros\nFogo Verdadeiro:\nfv\n# Elementos Básicos\nBola de Fogo:\nDescrição:\nb\nJato de Água:\nj';
const ABAS = ['Elementos Avançados Verdadeiros', 'Elementos Básicos Verdadeiros', 'Elementos Básicos'];
const ler = (consulta, texto = FICHA, abas = ABAS) => lerReferencia(texto, consulta, 1, { abas });

describe('título exato ganha dos que só o contêm (abas)', () => {
    it.each(['Elementos Básicos', 'elementos basicos', '  ELEMENTOS   BÁSICOS  ', 'Elementos Básicos:', '# Elementos Básicos'])('%s → só essa aba', (q) => {
        const r = ler(q);
        expect(r.partes).toEqual(['Elementos Básicos']);
        expect(r.aviso).toBeUndefined();
        expect(r.texto).toContain('Bola de Fogo');
        expect(r.texto).toContain('Jato de Água');
        expect(r.texto).not.toContain('Fogo Verdadeiro');
    });
    it('nome completo da aba "Verdadeiros" → só ela', () => {
        const r = ler('elementos básicos verdadeiros');
        expect(r.partes).toEqual(['Elementos Básicos Verdadeiros']);
        expect(r.aviso).toBeUndefined();
        expect(r.texto).toContain('Fogo Verdadeiro');
        expect(r.texto).not.toContain('Bola de Fogo');
    });
    it('consulta parcial → as três, com aviso', () => {
        const r = ler('elementos');
        expect(r.partes).toEqual(ABAS);
        expect(r.aviso).toMatch(/abas diferentes/);
    });
    it('sem abas marcadas, os capítulos "#" também valem', () => {
        const r = ler('elementos basicos', FICHA, []);
        expect(r.partes).toEqual(['Elementos Básicos']);
        expect(r.texto).not.toContain('Fogo Verdadeiro');
    });
});

describe('título exato em capítulos e técnicas', () => {
    const CAPS = 'TÉCNICAS DE ÁGUA\nOnda:\nmolha\nTÉCNICAS DE ÁGUA PROFUNDA\nAbismo:\nafunda';
    it('CAIXA ALTA: só o primeiro', () => {
        const r = ler('técnicas de água', CAPS, []);
        expect(r.partes).toEqual(['TÉCNICAS DE ÁGUA']);
        expect(r.aviso).toBeUndefined();
        expect(r.texto).toContain('Onda');
        expect(r.texto).not.toContain('Abismo');
    });
    it('CAIXA ALTA: o nome longo pega só o segundo', () => {
        expect(ler('tecnicas de agua profunda', CAPS, []).partes).toEqual(['TÉCNICAS DE ÁGUA PROFUNDA']);
    });
    it('técnica "Fogo:" não tira o lugar do capítulo dela', () => {
        const r = ler('fogo', 'Habilidades de Fogo:\nFogo:\nqueima\nBrasa:\narde', []);
        expect(r.partes).toEqual(['Habilidades de Fogo']);
        expect(r.texto).toContain('arde');
    });
});
