import { describe, it, expect } from 'vitest';
import { chaveDominio, nomeDoDominio, getNivelDominio, consertarDominiosAninhados } from './dominios';
import { calcularDiffFirebase } from './utils';

describe('chave segura de Domínio (Firebase não aceita / . # $ [ ])', () => {
    it('troca os caracteres proibidos por sósias e desfaz na volta', () => {
        const chave = chaveDominio(' Truques Arcanos/Negros ');
        expect(chave).not.toMatch(/[/.#$[\]]/);
        expect(chave).toBe('Truques Arcanos\u2215Negros');
        expect(nomeDoDominio(chave)).toBe('Truques Arcanos/Negros');
        expect(chaveDominio('A.b#c$d[e]')).not.toMatch(/[/.#$[\]]/);
        expect(nomeDoDominio(chaveDominio('A.b#c$d[e]'))).toBe('A.b#c$d[e]');
        expect(chaveDominio('Fogo')).toBe('Fogo');
    });
    it('getNivelDominio acha pelo nome com "/" a chave salva com a sósia', () => {
        const ficha = { dominios: { [chaveDominio('Magias Arcanas/Negra de 1º a 10º Ciclo')]: { nivel: 4, categoria: 'mana' } } };
        expect(getNivelDominio(ficha, 'Magias Arcanas/Negra de 1º a 10º Ciclo')).toBe(4);
        expect(getNivelDominio(ficha, 'magias arcanas/negra de 1º a 10º ciclo')).toBe(4);
    });
    it('o caminho salvo no Firebase tem uma barra só (o nome não vira pasta)', () => {
        const diff = calcularDiffFirebase({ dominios: {} }, { dominios: { [chaveDominio('Truques Arcanos/Negros')]: { nivel: 1 } } });
        const caminhos = Object.keys(diff);
        expect(caminhos).toHaveLength(1);
        expect(caminhos[0].split('/')).toHaveLength(2);
    });
});

describe('consertarDominiosAninhados', () => {
    it('achata o Domínio que voltou aninhado do Firebase', () => {
        const { dominios, mudou } = consertarDominiosAninhados({
            'Truques Arcanos': { Negros: { nivel: 3, categoria: 'mana' } },
            Fogo: { nivel: 2, categoria: 'elementos_basicos' },
        });
        expect(mudou).toBe(true);
        expect(dominios['Truques Arcanos']).toBeUndefined();
        expect(dominios[chaveDominio('Truques Arcanos/Negros')]).toEqual({ nivel: 3, categoria: 'mana' });
        expect(dominios.Fogo).toEqual({ nivel: 2, categoria: 'elementos_basicos' });
    });
    it('não mexe nas gavetas legadas nem em quem já está certo', () => {
        const entrada = { mana: {}, elementos: { Fogo: { nivel: 1 } }, Raio: { nivel: 1 } };
        const { dominios, mudou } = consertarDominiosAninhados(entrada);
        expect(mudou).toBe(false);
        expect(dominios).toEqual(entrada);
    });
    it('quando a versão consertada coincide com uma existente, fica a de nível maior', () => {
        const chave = chaveDominio('A/B');
        expect(consertarDominiosAninhados({ A: { B: { nivel: 1 } }, [chave]: { nivel: 5 } }).dominios[chave]).toEqual({ nivel: 5 });
        expect(consertarDominiosAninhados({ A: { B: { nivel: 7 } }, [chave]: { nivel: 1 } }).dominios[chave]).toEqual({ nivel: 7 });
        expect(consertarDominiosAninhados({ A: { B: { nivel: 1 } } }).dominios.A).toBeUndefined();
    });
    it('Domínio plano com caractere proibido na chave (backup antigo) vai para a chave segura', () => {
        const { dominios, mudou } = consertarDominiosAninhados({ 'Truques Arcanos/Negros': { nivel: 2 }, 'Sr. Fogo': { nivel: 1 } });
        expect(mudou).toBe(true);
        expect(Object.keys(dominios).sort()).toEqual([chaveDominio('Sr. Fogo'), chaveDominio('Truques Arcanos/Negros')].sort());
        Object.keys(dominios).forEach(k => expect(k).not.toMatch(/[/.#$[\]]/));
    });
    it('aceita vazio/inválido', () => {
        expect(consertarDominiosAninhados(undefined).mudou).toBe(false);
        expect(consertarDominiosAninhados(null).dominios).toBe(null);
    });
});
