import { describe, it, expect, beforeEach } from 'vitest';
import useStore from '../stores/useStore';
import { efeitosDeAliados } from './efeitosDeAliados';

const ficha = (x, y, extra = {}) => ({ bio: {}, posicoes: { c1: { x, y } }, poderes: [], ...extra });
const ef = (extra = {}) => ({ atributo: 'acerto', propriedade: 'base', valor: '5', valeParaAliados: true, quando: '', ...extra });
const expansao = (efeitos, extra = {}) => ({ id: 'e1', nome: 'Dominio', categoria: 'expansao', ativa: true, expansaoAtiva: { cenaId: 'c1', x: 5, y: 5, z: 0, raio: 3, em: 1, atingidos: [] }, efeitos, efeitosPassivos: [], ...extra });
const mesa = (personagens, cenario = { ativa: 'c1' }) => useStore.setState({ personagens, cenario, isMestre: false, meuNome: 'Logado', minhaFicha: null });

beforeEach(() => mesa({}));

describe('Expansao de Dominio: valeParaAliados', () => {
    it('chega ao aliado dentro da area', () => {
        const p = { Aliado: ficha(6, 6), Heroi: ficha(5, 5, { poderes: [expansao([ef()])] }) };
        mesa(p);
        expect(efeitosDeAliados(p.Aliado, 'Aliado')).toHaveLength(1);
    });
    it('nao chega ao aliado fora da area', () => {
        const p = { Aliado: ficha(30, 30), Heroi: ficha(5, 5, { poderes: [expansao([ef()])] }) };
        mesa(p);
        expect(efeitosDeAliados(p.Aliado, 'Aliado')).toEqual([]);
    });
    it('nao chega sem a Expansao aberta, ou com item desligado', () => {
        const semReg = expansao([ef()]); delete semReg.expansaoAtiva;
        let p = { Aliado: ficha(6, 6), Heroi: ficha(5, 5, { poderes: [semReg] }) };
        mesa(p);
        expect(efeitosDeAliados(p.Aliado, 'Aliado')).toEqual([]);
        p = { Aliado: ficha(6, 6), Heroi: ficha(5, 5, { poderes: [expansao([ef()], { ativa: false })] }) };
        mesa(p);
        expect(efeitosDeAliados(p.Aliado, 'Aliado')).toEqual([]);
    });
    it('area de outra cena nao vale', () => {
        const x = expansao([ef()]); x.expansaoAtiva.cenaId = 'c2';
        const p = { Aliado: ficha(6, 6), Heroi: ficha(5, 5, { poderes: [x] }) };
        mesa(p);
        expect(efeitosDeAliados(p.Aliado, 'Aliado')).toEqual([]);
    });
    it('inimigo do dono nao recebe o bonus', () => {
        const p = { Vilao: ficha(6, 6, { combate: { equipe: 'inimigos' } }), Heroi: ficha(5, 5, { poderes: [expansao([ef()])] }) };
        mesa(p);
        expect(efeitosDeAliados(p.Vilao, 'Vilao')).toEqual([]);
    });
    it('usa a escala da cena do store para o eixo z', () => {
        const p = { Aliado: { ...ficha(5, 5), posicoes: { c1: { x: 5, y: 5, z: 6 } } }, Heroi: ficha(5, 5, { poderes: [expansao([ef()])] }) };
        mesa(p, { ativa: 'c1', lista: { c1: { escala: 1.5 } } });
        expect(efeitosDeAliados(p.Aliado, 'Aliado')).toEqual([]);
        mesa(p, { ativa: 'c1', lista: { c1: { escala: 3 } } });
        expect(efeitosDeAliados(p.Aliado, 'Aliado')).toHaveLength(1);
    });
    it('efeito sem a marca ou atributo fora da lista e ignorado', () => {
        const p = { Aliado: ficha(6, 6), Heroi: ficha(5, 5, { poderes: [expansao([ef({ valeParaAliados: false }), ef({ atributo: 'forca' })])] }) };
        mesa(p);
        expect(efeitosDeAliados(p.Aliado, 'Aliado')).toEqual([]);
    });
});
