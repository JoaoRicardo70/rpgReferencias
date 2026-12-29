import { describe, it, expect } from 'vitest';
import { prepararItemImportado, montarPoderFinal } from './importadorIA.js';

const semUndefined = (v, c = 'o') => { expect(v, c).not.toBeUndefined(); if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => semUndefined(x, `${c}.${k}`)); };
const imp = (d) => prepararItemImportado({ nome: 'Golpe do Mago', ...d });

describe('importador com os campos de uso e origem', () => {
    it('uso, origem e requisitos sobrevivem até o poder final, sem liberar', () => {
        const r = imp({ uso: 'infusao', nasceDe: { tipo: 'poder', nome: 'Aura', id: '3' }, requisitosLiberados: true, requisitos: [{ tipo: 'armaTipo', valores: ['besta'] }] });
        const f = montarPoderFinal(r.objeto, 10);
        expect(f).toMatchObject({ uso: 'infusao', tipoAcao: 'bonus', nasceDe: { tipo: 'poder', nome: 'Aura' }, requisitos: [{ tipo: 'armaTipo', valores: ['besta'] }] });
        expect(f.nasceDe.id).toBeUndefined();
        expect(f.requisitosLiberados).toBeUndefined();
        semUndefined(f);
    });
    it('sem os campos nada aparece', () => {
        const o = imp({}).objeto;
        ['uso', 'direto', 'nasceDe', 'requisitos', 'expansao', 'dominioSimples'].forEach(k => expect(o).not.toHaveProperty(k));
    });
    it('uso direto com efeitos é preservado', () => {
        expect(imp({ uso: 'direto', direto: { dano: { valor: '1d6' } } }).objeto).toMatchObject({ uso: 'direto', direto: { dano: { valor: '1d6' } } });
    });
    // Possível defeito: o aviso diz que o uso foi ignorado, mas o importador o grava mesmo assim.
    it('Domínio Simples não fica com uso diferente de ligar', () => {
        const r = imp({ uso: 'ataque', dominioSimples: { raio: 2 } });
        expect(r.objeto.uso).toBeUndefined();
    });
});
