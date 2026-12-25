import { describe, it, expect } from 'vitest';
import { LIMITE_FORMAS_ARMA, formasDaArma, formaDaArmaEmUso, nomeDaArmaComForma, tipoDaArmaEspiritual, trocarFormaDaArma } from './formasDaArma';
import { danoDaArmaEspiritual, armaVirtualDaArmaEspiritual } from './armaEspiritualDano';
import { armasEquipadas, acharArma } from './requisitosHabilidade';

const ficha = (extra = {}) => ({
    armaEspiritual: {
        nome: 'Espada', acessoArma: true, equipada: true, armaTipo: 'espada', danoBase: '10d6',
        danoAtributos: [{ atributo: 'forca', multiplica: false }],
        formasArma: [{ id: 'io', nome: 'Io-iôs', dano: '250d4', armaTipo: 'chicote', atributos: [{ atributo: 'destreza', multiplica: true }] }],
        ...extra,
    },
});

describe('formasDaArma', () => {
    it('aceita objeto (Firebase), ignora inválidas, completa o nome e limita', () => {
        const f = ficha({ formasArma: { a: { id: 'x' }, b: null, c: { nome: 'sem id' }, d: 'lixo' } });
        expect(formasDaArma(f)).toEqual([{ id: 'x', nome: 'Forma sem nome', dano: '', armaTipo: '', atributos: [] }]);
        const muitas = ficha({ formasArma: Array.from({ length: 20 }, (_, i) => ({ id: `f${i}` })) });
        expect(formasDaArma(muitas)).toHaveLength(LIMITE_FORMAS_ARMA);
        expect(formasDaArma(null)).toEqual([]);
    });
    it('atributos como objeto (Firebase) viram lista', () => {
        const f = ficha({ formaArmaId: 'io', formasArma: { 0: { id: 'io', dano: '2d4', atributos: { 0: { atributo: 'destreza' } } } } });
        expect(danoDaArmaEspiritual(f).atributos.map(a => a.atributo)).toEqual(['destreza']);
    });
});

describe('dado, atributos, tipo e nome', () => {
    it('sem forma é a arma como ela é', () => {
        const f = ficha();
        expect(danoDaArmaEspiritual(f)).toMatchObject({ qtd: 10, faces: 6 });
        expect(tipoDaArmaEspiritual(f)).toBe('espada');
        expect(nomeDaArmaComForma(f)).toBe('Espada');
    });
    it('com forma valem os dela, inclusive na arma virtual e nos requisitos', () => {
        const f = ficha({ formaArmaId: 'io' });
        expect(danoDaArmaEspiritual(f)).toMatchObject({ qtd: 250, faces: 4 });
        expect(danoDaArmaEspiritual(f).atributos.map(a => a.atributo)).toEqual(['destreza']);
        expect(armaVirtualDaArmaEspiritual(f)).toMatchObject({ nome: 'Espada (Io-iôs)', armaTipo: 'chicote', dadosQtd: 250, dadosFaces: 4 });
        expect(armasEquipadas(f)[0].armaTipo).toBe('chicote');
        expect(acharArma(f, 'arma_espiritual').armaTipo).toBe('chicote');
    });
    it('campos vazios caem para a arma', () => {
        const f = ficha({ formaArmaId: 'v', formasArma: [{ id: 'v', nome: 'Vazia', dano: '', armaTipo: '', atributos: [] }] });
        expect(danoDaArmaEspiritual(f)).toMatchObject({ qtd: 10, faces: 6 });
        expect(danoDaArmaEspiritual(f).atributos.map(a => a.atributo)).toEqual(['forca']);
        expect(tipoDaArmaEspiritual(f)).toBe('espada');
    });
    it('dano inválido na forma vale o da arma', () => {
        ['abc', '0d6', 'd', '10x6'].forEach((dano) => {
            const f = ficha({ formaArmaId: 'v', formasArma: [{ id: 'v', dano }] });
            expect(danoDaArmaEspiritual(f)).toMatchObject({ qtd: 10, faces: 6 });
        });
    });
    it('arma sem dado próprio usa o dado da forma', () => {
        const f = ficha({ danoBase: '', formaArmaId: 'io' });
        expect(danoDaArmaEspiritual(f)).toMatchObject({ qtd: 250 });
    });
    it('forma inexistente é ignorada', () => {
        const f = ficha({ formaArmaId: 'nada' });
        expect(formaDaArmaEmUso(f)).toBeNull();
        expect(danoDaArmaEspiritual(f)).toMatchObject({ qtd: 10 });
        expect(nomeDaArmaComForma(f)).toBe('Espada');
    });
    it('Verdadeira e Fantasma sem forma continuam iguais; com forma a forma vem antes', () => {
        const extra = { danoBaseVerdadeira: '20d8', danoBaseFantasma: '30d10', acessoVerdadeira: true, acessoFantasma: true };
        expect(danoDaArmaEspiritual(ficha({ ...extra, estadoAtivo: 'verdadeira' }))).toMatchObject({ qtd: 20, faces: 8 });
        expect(danoDaArmaEspiritual(ficha({ ...extra, estadoAtivo: 'fantasma' }))).toMatchObject({ qtd: 30, faces: 10 });
        expect(danoDaArmaEspiritual(ficha({ ...extra, estadoAtivo: 'fantasma', formaArmaId: 'io' }))).toMatchObject({ qtd: 250, faces: 4 });
    });
});

describe('trocarFormaDaArma', () => {
    it('troca, volta, recusa inexistente e repetida', () => {
        const f = ficha();
        expect(trocarFormaDaArma(f, 'io')).toBe(true);
        expect(f.armaEspiritual.formaArmaId).toBe('io');
        expect(trocarFormaDaArma(f, 'io')).toBe(false);
        expect(trocarFormaDaArma(f, 'nada')).toBe(false);
        expect(trocarFormaDaArma(f, '')).toBe(true);
        expect('formaArmaId' in f.armaEspiritual).toBe(false);
        expect(trocarFormaDaArma(f, '')).toBe(false);
        expect(trocarFormaDaArma({}, 'io')).toBe(false);
    });
});
