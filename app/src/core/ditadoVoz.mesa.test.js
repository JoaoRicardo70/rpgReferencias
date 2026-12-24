import { describe, it, expect } from 'vitest';
import { modoDoDitado } from './ditadoVoz';

describe('🎙️ escuta da Sexta durante a chamada da mesa', () => {
    it('na chamada da mesa, com a IA configurada, escuta pelo Gemini (não toma o microfone como o reconhecimento do navegador)', () => {
        const base = { temReconhecimento: true, temGravacao: true, iaConfigurada: true, desktop: false, falhouAntes: false };
        expect(modoDoDitado(base)).toBe('navegador');
        expect(modoDoDitado({ ...base, naChamadaDaMesa: true })).toBe('gemini');
    });
    it('sem IA configurada continua no navegador mesmo na chamada (melhor que não ouvir)', () => {
        expect(modoDoDitado({ temReconhecimento: true, temGravacao: true, iaConfigurada: false, desktop: false, falhouAntes: false, naChamadaDaMesa: true })).toBe('navegador');
        expect(modoDoDitado({ temReconhecimento: false, temGravacao: false, iaConfigurada: false, naChamadaDaMesa: true })).toBeNull();
    });
});
