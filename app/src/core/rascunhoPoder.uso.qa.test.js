import { describe, it, expect } from 'vitest';
import { rascunhoVazio, rascunhoDoPoder, resumirSecoes, rascunhoDifere, completarRascunho } from './rascunhoPoder';

describe('rascunhoPoder > uso', () => {
    it('rascunhoVazio comeca em ligar', () => {
        expect(rascunhoVazio().uso).toBe('ligar');
        expect(completarRascunho({}).uso).toBe('ligar');
    });
    it('rascunhoDoPoder: ataque/infusao passam; ausente ou invalido vira ligar', () => {
        expect(rascunhoDoPoder({ id: 1, nome: 'Heroi', uso: 'ataque' }, {}).uso).toBe('ataque');
        expect(rascunhoDoPoder({ id: 1, nome: 'Heroi', uso: 'infusao' }, {}).uso).toBe('infusao');
        expect(rascunhoDoPoder({ id: 1, nome: 'Heroi' }, {}).uso).toBe('ligar');
        expect(rascunhoDoPoder({ id: 1, nome: 'Heroi', uso: 'ligar' }, {}).uso).toBe('ligar');
        expect(rascunhoDoPoder({ id: 1, nome: 'Heroi', uso: 'lixo' }, {}).uso).toBe('ligar');
        expect(rascunhoDoPoder({ id: 1, nome: 'Heroi', uso: null }, {}).uso).toBe('ligar');
    });
    it('resumirSecoes.basico.resumo mostra o rotulo so para ataque/infusao', () => {
        const base = { ...rascunhoVazio(), vertente: 'Fisica' };
        expect(resumirSecoes({ ...base, uso: 'ataque' }).basico.resumo).toMatch(/Ataque/);
        expect(resumirSecoes({ ...base, uso: 'infusao' }).basico.resumo).toMatch(/Infusão/);
        const lig = resumirSecoes({ ...base, uso: 'ligar' }).basico.resumo;
        expect(lig).toBe('Fisica');
        expect(resumirSecoes({ ...base, uso: undefined }).basico.resumo).toBe('Fisica');
    });
    it('rotulo vem antes da vertente', () => {
        const b = resumirSecoes({ ...rascunhoVazio(), vertente: 'Fisica', uso: 'ataque' }).basico.resumo;
        expect(b.indexOf('Ataque')).toBeLessThan(b.indexOf('Fisica'));
    });
    it('rascunhoDifere detecta mudanca de uso', () => {
        const a = rascunhoDoPoder({ id: 1, nome: 'Heroi', uso: 'ataque' }, {});
        const b = { ...a, uso: 'infusao' };
        expect(rascunhoDifere(b, a)).toBe(true);
        expect(rascunhoDifere(a, a)).toBe(false);
        expect(rascunhoDifere({ ...a, uso: 'ligar' }, rascunhoDoPoder({ id: 1, nome: 'Heroi' }, {}))).toBe(false);
    });
});
