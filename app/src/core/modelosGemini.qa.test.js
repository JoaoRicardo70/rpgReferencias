import { describe, it, expect } from 'vitest';
import { escolherModeloSubstituto as escolher } from './modelosGemini';
import { MODELO_GEMINI_PADRAO as PADRAO } from './sextaFeira';

describe('escolherModeloSubstituto (qa)', () => {
    it.each([undefined, null, 'gemini-a', {}, 42])('entrada que não é lista (%s) devolve vazio', (ids) => {
        expect(escolher(ids, 'x')).toBe('');
    });
    it('ignora itens vazios e repetidos', () => {
        expect(escolher(['', 'gemini-4-flash', 'gemini-4-flash'], 'x')).toBe('gemini-4-flash');
    });
    it('não devolve o padrão quando é ele que sumiu', () => {
        expect(escolher([PADRAO, 'gemini-3.5-flash'], PADRAO)).toBe('gemini-3.5-flash');
    });
    it('quem usava lite cai no padrão se só há lite instável', () => {
        expect(escolher([PADRAO, 'gemini-4-flash-lite-preview'], 'gemini-2-flash-lite')).toBe(PADRAO);
    });
    it('quem não usava lite prefere flash comum ao lite mais novo', () => {
        expect(escolher(['gemini-5-flash-lite', 'gemini-4-flash'], 'x')).toBe('gemini-4-flash');
    });
    it('pro só quando não há outro', () => {
        expect(escolher(['gemini-9-pro', 'gemini-2-flash-lite-preview'], 'x')).toBe('gemini-2-flash-lite-preview');
        expect(escolher(['gemini-9-pro'], 'x')).toBe('gemini-9-pro');
    });
    it('não altera a lista recebida', () => {
        const ids = ['gemini-1-flash', 'gemini-4-flash'];
        escolher(ids, 'x');
        expect(ids).toEqual(['gemini-1-flash', 'gemini-4-flash']);
    });
    it('experimental com data no nome não passa na frente de um flash estável', () => {
        expect(escolher(['gemini-exp-1206', 'gemini-3.5-flash'], 'x')).toBe('gemini-3.5-flash');
    });
});
