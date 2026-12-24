import { describe, it, expect } from 'vitest';
import { escolherModeloSubstituto } from './modelosGemini';
import { MODELO_GEMINI_PADRAO } from './sextaFeira';

describe('🔁 modelo que saiu do ar', () => {
    it('prefere o padrão do app quando a chave enxerga ele', () => {
        expect(escolherModeloSubstituto(['gemini-2.5-pro', MODELO_GEMINI_PADRAO, 'gemini-3.5-flash-lite'], 'gemini-3-flash-preview')).toBe(MODELO_GEMINI_PADRAO);
    });
    it('quem usava lite continua no lite estável mais novo', () => {
        expect(escolherModeloSubstituto(['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', MODELO_GEMINI_PADRAO, 'gemini-3.6-flash-lite-preview'], 'gemini-2.0-flash-lite')).toBe('gemini-3.5-flash-lite');
    });
    it('sem o padrão: flash estável mais novo, antes de preview e de pro', () => {
        expect(escolherModeloSubstituto(['gemini-9-pro', 'gemini-4.2-flash-preview', 'gemini-4.1-flash', 'gemini-3.9-flash'], 'gemini-x')).toBe('gemini-4.1-flash');
        expect(escolherModeloSubstituto(['gemini-9-pro', 'gemini-4.2-flash-preview'], 'gemini-x')).toBe('gemini-4.2-flash-preview');
    });
    it('nunca devolve o próprio modelo que sumiu; lista vazia = nada', () => {
        expect(escolherModeloSubstituto(['gemini-x'], 'gemini-x')).toBe('');
        expect(escolherModeloSubstituto([], 'a')).toBe('');
        expect(escolherModeloSubstituto(null)).toBe('');
    });
});
