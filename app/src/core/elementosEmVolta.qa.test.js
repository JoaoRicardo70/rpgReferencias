import { describe, it, expect, beforeEach } from 'vitest';
import { elementoDaZona, elementosDaCena, elementosEmVolta, emVoltaNaMesa, FONTE_CENA } from './elementosEmVolta';
import useStore from '../stores/useStore';

// QA - elementos em volta (Zonas, auras, Expansões e Cena).
const base = useStore.getState();
beforeEach(() => useStore.setState(base, true));

const pos = (x = 0, y = 0, z = 0, cenaId = 'c1') => ({ x, y, z, cenaId });
const ficha = (extra = {}) => ({ posicao: pos(), poderes: [], inventario: [], ...extra });
const zona = (extra = {}) => ({ id: 1, nome: 'Zona de Heroi (fogo)', elemento: 'fogo', x: 0, y: 0, z: 0, raio: 2, cenaId: 'c1', ...extra });
const cen = (extra = {}, cena = {}) => ({ ativa: 'c1', lista: { c1: { escala: 1.5, ...cena } }, zonas: [], ...extra });
const nomesDe = (r) => r.map(x => x.elemento);
const aura = (cfg = {}, extra = {}) => ({ id: 'a', nome: 'Manto', ativa: true, vertente: 'Elemental', elemento: 'fogo', auraTurno: { raio: 2, efeitos: { dano: { valor: '10' } }, ...cfg }, ...extra });
const expansao = (extra = {}, ativa = {}) => ({ id: 'e', nome: 'Mar de Chamas', categoria: 'expansao', ativa: true, vertente: 'Elemental', elemento: 'fogo', expansaoAtiva: { x: 0, y: 0, z: 0, raio: 3, cenaId: 'c1', em: 1, ...ativa }, ...extra });

describe('elementoDaZona / elementosDaCena', () => {
    it('campo elemento, nome antigo, Neutro e vazios', () => {
        expect(elementoDaZona({ elemento: 'agua', nome: 'Zona de Heroi (fogo)' })).toBe('agua');
        expect(elementoDaZona({ nome: 'Zona de Heroi (fogo)' })).toBe('fogo');
        expect(elementoDaZona({ nome: 'Zona de Heroi (Fogo Verdadeiro)' })).toBe('Fogo Verdadeiro');
        expect(elementoDaZona({ nome: 'Pantano' })).toBe('');
        expect(elementoDaZona(null)).toBe('');
        expect(elementosEmVolta(ficha(), cen({ zonas: [zona({ elemento: 'Neutro' })] })).filter(x => x.elemento !== 'Neutro')).toEqual([]);
    });
    it('Cena: array, objeto do Firebase, cena ativa, default e vazios', () => {
        expect(elementosDaCena(cen({}, { elementos: ['agua', '', null] }))).toEqual(['agua']);
        expect(elementosDaCena(cen({}, { elementos: { 0: 'agua', 1: 'raio' } }))).toEqual(['agua', 'raio']);
        expect(elementosDaCena({ lista: { default: { elementos: ['terra'] } } })).toEqual(['terra']);
        expect(elementosDaCena(null)).toEqual([]);
    });
});

describe('elementosEmVolta: Zonas', () => {
    it('dentro, na borda e fora do raio', () => {
        const c = cen({ zonas: [zona()] });
        expect(elementosEmVolta(ficha(), c)).toEqual([{ elemento: 'fogo', onde: 'volta', fonte: 'Zona de Heroi (fogo)' }]);
        expect(nomesDe(elementosEmVolta(ficha({ posicao: pos(2, 2) }), c))).toEqual(['fogo']);
        expect(elementosEmVolta(ficha({ posicao: pos(3, 0) }), c)).toEqual([]);
    });
    it('outra cena não conta', () => {
        expect(elementosEmVolta(ficha(), cen({ zonas: [zona({ cenaId: 'c2' })] }))).toEqual([]);
        expect(elementosEmVolta(ficha({ posicao: pos(0, 0, 0, 'c2') }), cen({ zonas: [zona()] }))).toEqual([]);
    });
    it('altura z é dividida pela escala da cena', () => {
        const c = cen({ zonas: [zona()] });
        expect(nomesDe(elementosEmVolta(ficha({ posicao: pos(0, 0, 4) }), c))).toEqual(['fogo']); // 4 m / 1,5 = 2 casas
        expect(elementosEmVolta(ficha({ posicao: pos(0, 0, 4.5) }), c)).toEqual([]);
        expect(nomesDe(elementosEmVolta(ficha({ posicao: pos(0, 0, 10) }), cen({ zonas: [zona()] }, { escala: 5 })))).toEqual(['fogo']);
    });
    it('zonas como objeto do Firebase e posições por cena', () => {
        const c = cen({ zonas: { k1: zona(), k2: null } });
        expect(nomesDe(elementosEmVolta(ficha(), c))).toEqual(['fogo']);
        expect(nomesDe(elementosEmVolta({ posicoes: { c1: { x: 1, y: 1 } }, posicao: pos(50, 50) }, c))).toEqual(['fogo']);
    });
    it('ficha ou cenário nulos; sem posição ainda recebe a Cena', () => {
        expect(elementosEmVolta(null, cen())).toEqual([]);
        expect(elementosEmVolta(ficha(), null)).toEqual([]);
        expect(() => elementosEmVolta(ficha(), cen(), null)).not.toThrow();
        const c = cen({ zonas: [zona()] }, { elementos: ['agua'] });
        expect(elementosEmVolta({ poderes: [] }, c)).toEqual([{ elemento: 'agua', onde: 'volta', fonte: FONTE_CENA }]);
    });
});

describe('elementosEmVolta: auras', () => {
    const rodar = (alvo, dono, c = cen()) => elementosEmVolta(alvo, c, { Vilao: dono, Heroi: alvo });
    it('aura de Poder elemental acompanha o token', () => {
        const dono = ficha({ posicao: pos(10, 10), poderes: [aura()] });
        expect(rodar(ficha(), dono)).toEqual([]);
        expect(rodar(ficha({ posicao: pos(11, 11) }), dono)).toEqual([{ elemento: 'fogo', onde: 'volta', fonte: 'Manto', dono: expect.any(String) }]);
    });
    it('área fixa fica no chão e não segue o dono', () => {
        const dono = ficha({ posicao: pos(10, 10), poderes: [aura({ fixa: true }, { auraNoChao: pos(0, 0) })] });
        expect(nomesDe(rodar(ficha(), dono))).toEqual(['fogo']);
        expect(rodar(ficha({ posicao: pos(10, 10) }), dono)).toEqual([]);
        expect(rodar(ficha(), ficha({ poderes: [aura({ fixa: true })] }))).toEqual([]); // ainda não abriu
    });
    it('aura sem Poder elemental usa efeitos.dano.elemento', () => {
        const p = aura({ efeitos: { dano: { valor: '10', elemento: 'agua' } } }, { vertente: 'Fisica', elemento: undefined });
        expect(nomesDe(rodar(ficha(), ficha({ poderes: [p] })))).toEqual(['agua']);
    });
    it('aura desligada, de outra cena ou de fantasma não conta', () => {
        expect(rodar(ficha(), ficha({ poderes: [aura({}, { ativa: false })] }))).toEqual([]);
        expect(rodar(ficha(), ficha({ posicao: pos(0, 0, 0, 'c2'), poderes: [aura()] }))).toEqual([]);
    });
    it('Habilidade secreta vem como oculto', () => {
        expect(rodar(ficha(), ficha({ poderes: [aura({}, { secreta: true })] }))[0].oculto).toBe(true);
    });
});

describe('elementosEmVolta: Expansão e planos', () => {
    const rodar = (alvo, poder, c = cen()) => elementosEmVolta(alvo, c, { Vilao: ficha({ posicao: pos(40, 40), poderes: [poder] }), Heroi: alvo });
    it('contém o alvo / não contém / outra cena', () => {
        expect(rodar(ficha(), expansao())).toEqual([{ elemento: 'fogo', onde: 'volta', fonte: 'Mar de Chamas', dono: expect.any(String) }]);
        expect(rodar(ficha({ posicao: pos(9, 0) }), expansao())).toEqual([]);
        expect(rodar(ficha(), expansao({}, { cenaId: 'c2' }))).toEqual([]);
    });
    it('Domínio Simples do alvo não recebe a Expansão, mas recebe Zona e Cena', () => {
        const alvo = ficha({ poderes: [{ id: 'd', ativa: true, dominioSimples: { ativo: true } }] });
        expect(rodar(alvo, expansao(), cen({}, { elementos: ['agua'] })).map(x => x.fonte)).toEqual([FONTE_CENA]);
    });
    it('alvo no plano da Expansão Especial: só a própria Expansão', () => {
        const alvo = ficha({ combate: { planoExpansao: { chave: 'e|1' } } });
        const c = cen({ zonas: [zona()] }, { elementos: ['agua'] });
        expect(rodar(alvo, expansao({}, { plano: 'e|1' }), c).map(x => x.fonte)).toEqual(['Mar de Chamas']);
        expect(rodar(alvo, expansao({ vertente: 'x' }, { plano: 'e|1' }), c)).toEqual([]);
    });
    it('marca de plano velha (Expansão fechada) não isola o alvo', () => {
        const alvo = ficha({ combate: { planoExpansao: { chave: 'velha|0' } } });
        expect(rodar(alvo, expansao({ ativa: false }), cen({}, { elementos: ['agua'] })).map(x => x.fonte)).toEqual([FONTE_CENA]);
    });
    it('Expansão de Habilidade secreta: vem como oculto (a fonte não pode ser citada)', () => {
        expect(rodar(ficha(), expansao({ secreta: true }))[0].oculto).toBe(true);
    });
});

describe('emVoltaNaMesa', () => {
    it('usa personagens do store e a minha ficha mais nova (nome sanitizado)', () => {
        useStore.setState({ meuNome: 'Heroi.X', minhaFicha: ficha({ poderes: [aura()] }), personagens: { Heroi_X: ficha(), Goblin: ficha() } });
        expect(emVoltaNaMesa(ficha(), cen()).map(x => x.elemento)).toEqual(['fogo']);
    });
    it('cenário ou ficha nulos devolvem []', () => {
        expect(emVoltaNaMesa(null, cen())).toEqual([]);
        expect(emVoltaNaMesa(ficha(), null)).toEqual([]);
    });
});
