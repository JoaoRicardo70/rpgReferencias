import { describe, it, expect, beforeEach } from 'vitest';
import useStore, { fichaPadrao } from './useStore';
import { temHabilidadesAntigas } from '../core/migrarHabilidadesDoPoder';

const carregar = (dados, dono = 'Heroi') => { useStore.getState().carregarDadosFicha(dados, dono); return useStore.getState().minhaFicha; };
const clone = (x) => JSON.parse(JSON.stringify(x));
const hab = (extra = {}) => ({ id: 'h1', nome: 'Limbo', descricao: '', tipo: 'acao', ...extra });
const dadosLegado = (extra = {}) => ({
    poderes: [{ id: 7, nome: 'Olho Rubro', categoria: 'ocular', ativa: true, habilidades: [hab({ usosMax: 2, recargaTurnos: 3 }), hab({ id: 'h2', nome: 'Eco', semPoderLigado: true })] }],
    combate: { usosPoderes: { hab_7_h1: { n: 1, cena: 'c1' } }, recargasHab: { hab_7_h1: 2 } },
    ...extra,
});
// Congela fundo: qualquer mutacao nos dados do servidor lanca erro (modo estrito dos modulos ES).
const congelar = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(congelar); } return o; };

describe('carregarDadosFicha: migra as Habilidades de dentro dos Poderes', () => {
    beforeEach(() => { useStore.getState().setMinhaFicha(clone(fichaPadrao)); });

    it('vira itens de uso direto no fim da lista e o Poder perde habilidades', () => {
        const f = carregar(dadosLegado());
        expect(f.poderes.map(p => p.id)).toEqual([7, 'hbm_7_h1', 'hbm_7_h2']);
        expect(f.poderes[0]).not.toHaveProperty('habilidades');
        expect(f.poderes[1]).toMatchObject({ uso: 'direto', categoria: 'habilidade', nasceDe: { tipo: 'poder', id: 7 } });
        expect(f.poderes[1].requisitos).toHaveLength(1);
        expect(f.poderes[2]).not.toHaveProperty('requisitos');
        expect(temHabilidadesAntigas(f)).toBe(false);
    });
    it('os contadores vao junto', () => {
        const f = carregar(dadosLegado());
        expect(f.combate.usosPoderes).toEqual({ hbm_7_h1: { n: 1, cena: 'c1' } });
        expect(f.poderes[1].recargaRestante).toBe(2);
        expect(f.combate).not.toHaveProperty('recargasHab');
    });
    it('NAO muta o objeto dados recebido (mesmo congelado)', () => {
        const dados = dadosLegado();
        const antes = JSON.stringify(dados);
        congelar(dados);
        expect(() => carregar(dados)).not.toThrow();
        expect(JSON.stringify(dados)).toBe(antes);
        expect(temHabilidadesAntigas(dados)).toBe(true);
        expect(dados.poderes[0].habilidades).toHaveLength(2);
        expect(dados.combate.recargasHab).toEqual({ hab_7_h1: 2 });
    });
    it('e idempotente: carregar o resultado de novo nao muda nada', () => {
        const f1 = carregar(dadosLegado());
        const f2 = carregar(clone({ poderes: f1.poderes, combate: f1.combate }));
        expect(f2.poderes).toEqual(f1.poderes);
        expect(f2.combate.usosPoderes).toEqual(f1.combate.usosPoderes);
    });
    it('ficha sem legado fica como esta (mesmos ids, sem itens novos)', () => {
        const f = carregar({ poderes: [{ id: 1, nome: 'A' }, { id: 2, nome: 'B' }] });
        expect(f.poderes.map(p => p.id)).toEqual([1, 2]);
    });
    it('legado em formato de objeto do Firebase tambem migra', () => {
        const f = carregar({ poderes: [{ id: 7, nome: 'Olho', habilidades: { a: hab(), b: hab({ id: 'h2', nome: 'Eco' }) } }] });
        expect(f.poderes).toHaveLength(3);
    });
    it('sem combate nos dados: nao quebra e cria o necessario', () => {
        const f = carregar({ poderes: [{ id: 7, nome: 'Olho', habilidades: [hab()] }] });
        expect(f.poderes).toHaveLength(2);
        expect(f.combate).toBeTruthy();
    });
    it('passivas antigas (ficha.passivas) e habilidades legadas migram juntas', () => {
        const f = carregar({ ...dadosLegado(), passivas: [{ id: 'ps1', nome: 'Passiva Velha', efeitos: [] }] });
        expect(f.passivas).toEqual([]);
        expect(f.poderes.some(p => p.nome === 'Passiva Velha')).toBe(true);
        expect(f.poderes.some(p => p.id === 'hbm_7_h1')).toBe(true);
    });
    it('nao vaza para o proximo personagem carregado', () => {
        carregar(dadosLegado());
        const outro = carregar({ poderes: [{ id: 1, nome: 'A' }], combate: {} }, 'Aliado');
        expect(outro.poderes.map(p => p.id)).toEqual([1]);
        expect(outro.combate.usosPoderes).toBeUndefined();
    });
    it('ficha carregada sem combate volta ao combate padrao (nao herda usos nem recargas da anterior)', () => {
        const primeira = carregar(dadosLegado());
        expect(primeira.combate.usosPoderes).toBeTruthy();
        const outro = carregar({ poderes: [{ id: 1, nome: 'A' }] }, 'Aliado');
        expect(outro.combate.usosPoderes).toBeUndefined();
        expect(outro.combate.recargasHab).toBeUndefined();
        expect(outro.combate.fadigaPorTurno).toBe(5);
        expect(outro.combate.leis).toEqual([]);
    });
});
