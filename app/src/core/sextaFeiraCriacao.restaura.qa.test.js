import { describe, it, expect } from 'vitest';
import { normalizarPoder, normalizarMagia, normalizarItem, descreverExtrasProposta, DECLARACOES_CRIACAO } from './sextaFeiraCriacao';

const RESTAURA = { dadosQtd: 1, dadosFaces: 12, fixo: 4, perc: 10, energias: ['aura', 'mana'] };

describe('Sexta-Feira: restaura no suporte', () => {
    it('poder, tecnica e item aceitam suporte so com restaura', () => {
        [normalizarPoder({ nome: 'Fonte', suporte: { restaura: RESTAURA } }), normalizarMagia({ nome: 'Fonte', elemento: 'Fogo', suporte: { restaura: RESTAURA } }), normalizarItem({ nome: 'Fonte', tipo: 'artefato', suporte: { restaura: RESTAURA } })]
            .forEach(({ objeto, avisos }) => {
                expect(objeto.suporte.restaura).toEqual({ dadosQtd: 1, dadosFaces: 12, fixo: 4, perc: 10, energias: ['mana', 'aura'] });
                expect(avisos.filter(a => /Suporte/.test(a))).toEqual([]);
            });
    });
    it('restaura invalida sozinha: suporte descartado com aviso que cita energia', () => {
        const { objeto, avisos } = normalizarPoder({ nome: 'Fonte', suporte: { restaura: { fixo: 5, energias: [] } } });
        expect(objeto).not.toHaveProperty('suporte');
        expect(avisos.join(' ')).toMatch(/energia/);
    });
    it('suporte sem restaura nao ganha a chave', () => {
        const { objeto } = normalizarPoder({ nome: 'Cura', suporte: { cura: { fixo: 5 } } });
        expect(objeto.suporte).not.toHaveProperty('restaura');
    });
    it('resumo mostra "Recupera ..." com dados, fixo, % e energias', () => {
        const { objeto } = normalizarPoder({ nome: 'Fonte', suporte: { restaura: RESTAURA } });
        const t = descreverExtrasProposta(objeto);
        expect(JSON.stringify(t)).toContain('Recupera 1d12+4+10% de mana, aura');
    });
    it('resumo so com fixo e so com % nao deixa sobras', () => {
        const a = JSON.stringify(descreverExtrasProposta(normalizarPoder({ nome: 'A', suporte: { restaura: { fixo: 50, energias: ['corpo'] } } }).objeto));
        const b = JSON.stringify(descreverExtrasProposta(normalizarPoder({ nome: 'B', suporte: { restaura: { perc: 25, energias: ['chakra'] } } }).objeto));
        expect(a).toContain('Recupera 50 de corpo');
        expect(b).toContain('Recupera 25% de chakra');
        expect(a + b).not.toMatch(/\+\+|\+"|undefined|NaN/);
    });
    it('resumo sem restaura nao fala em Recupera', () => {
        const t = JSON.stringify(descreverExtrasProposta(normalizarPoder({ nome: 'Cura', suporte: { cura: { fixo: 5 } } }).objeto));
        expect(t).not.toContain('Recupera');
    });
    it('declaracoes de criacao documentam restaura no schema de suporte', () => {
        expect(JSON.stringify(DECLARACOES_CRIACAO)).toContain('restaura');
    });
});
