import { describe, it, expect } from 'vitest';
import { calcularEficaciaCura } from './engine';
import { PACOTES_PODERES, poderesDoPacote } from './pacotesPoderes';

const novo = (valor, extra = {}) => ({ atributo: 'vida', propriedade: 'cura_percentual', valor, ...extra });
const antigo = (valor, extra = {}) => ({ atributo: 'vida', propriedade: 'efetividade_cura', valor, ...extra });
const cura = calcularEficaciaCura;
const passivo = (valor, extra = {}) => ({ id: 'p1', nome: 'P', efeitos: [], efeitosPassivos: [novo(valor)], ...extra });

describe('calcularEficaciaCura - % direta', () => {
    it('novo e antigo dão o mesmo fator', () => {
        expect(cura({ poderes: [passivo(3100)] })).toBe(32);
        expect(cura({ poderes: [{ id: 'p1', efeitosPassivos: [antigo(31)] }] })).toBe(32);
    });
    it('porcentagens somam', () => {
        expect(cura({ poderes: [passivo(3100)], passivas: [{ efeitos: [antigo(0.5)] }] })).toBe(32.5);
    });
    it('poder desligado: ativos não contam, passivos contam', () => {
        const p = { id: 'p1', ativa: false, efeitos: [novo(100)], efeitosPassivos: [novo(50)] };
        expect(cura({ poderes: [p] })).toBe(1.5);
        expect(cura({ poderes: [{ ...p, ativa: true }] })).toBe(2.5);
    });
    it('poder anulado é ignorado', () => {
        const f = { poderes: [passivo(100)], anulacoes: [{ id: 'a', ref: { campo: 'poderes', id: 'p1', nome: 'P' } }] };
        expect(cura(f)).toBe(1);
    });
    it('item só equipado', () => {
        const item = { id: 'i', efeitos: [novo(100)], efeitosPassivos: [novo(50)] };
        expect(cura({ inventario: [{ ...item, equipado: false }] })).toBe(1);
        expect(cura({ inventario: [{ ...item, equipado: true }] })).toBe(2.5);
        expect(cura({ inventario: [{ ...item, equipado: true, efeitosAtivos: false }] })).toBe(1.5);
    });
    it('Forma de item: acumulaFormaBase false substitui a base; sem isso soma', () => {
        const item = (acumula) => ({
            equipado: true, efeitosPassivos: [novo(100)], formaAtivaId: 'f',
            formas: [{ id: 'f', acumulaFormaBase: acumula, efeitosPassivos: [novo(300)] }],
        });
        expect(cura({ inventario: [item(false)] })).toBe(4);
        expect(cura({ inventario: [item(true)] })).toBe(5);
    });
    it('Forma Mística (config) de um poder', () => {
        const p = { id: 'p1', formaAtivaId: 'f', configAtivaId: 'c2', formas: [{ id: 'f', configs: [{ id: 'c1', efeitosPassivos: [novo(10)] }, { id: 'c2', efeitos: [novo(200)] }] }] };
        expect(cura({ poderes: [p] })).toBe(3);
        expect(cura({ poderes: [{ ...p, formaAtivaId: null }] })).toBe(1);
    });
    it('Pacto ativo conta, inativo não', () => {
        const ser = { id: 's', efeitosPassivos: [novo(100)] };
        expect(cura({ seresSelados: [{ ...ser, ativo: true }] })).toBe(2);
        expect(cura({ seresSelados: [{ ...ser, ativo: false }] })).toBe(1);
    });
    it('Pacto com Forma (sem config) conta o efeito da Forma uma vez só', () => {
        const ser = { id: 's', ativo: true, formaAtivaId: 'f', formas: [{ id: 'f', efeitosPassivos: [novo(100)] }] };
        expect(cura({ seresSelados: [ser] })).toBe(2);
    });
    it('buff temporário de Suporte', () => {
        expect(cura({ buffsTemporarios: [{ id: 'b', nome: 'B', efeitos: [novo(100)], restantes: 2 }] })).toBe(2);
        expect(cura({ buffsTemporarios: [{ id: 'b', nome: 'B', efeitos: [antigo(1)], restantes: 2 }] })).toBe(2);
    });
    it('amplificar 3 nome:Fênix do pacote: Fênix Verde +3100 → 94', () => {
        const pacote = poderesDoPacote(PACOTES_PODERES[0]);
        const verde = { ...pacote.find(p => p.nome === 'Fênix Verde'), id: 'v' };
        const apoc = { ...pacote.find(p => p.nome === 'Fênix do Apocalipse'), id: 'a', ativa: true };
        expect(cura({ poderes: [verde] })).toBe(32);
        expect(cura({ poderes: [verde, apoc] })).toBe(94);
        expect(cura({ poderes: [verde, { ...apoc, ativa: false }] })).toBe(32);
    });
    it('total negativo tem piso 0', () => {
        expect(cura({ poderes: [passivo(-50)] })).toBe(0.5);
        expect(cura({ poderes: [passivo(-500)] })).toBe(0);
    });
    it('combina com penalidade de estado e cura reduzida', () => {
        expect(cura({ poderes: [passivo(100)], condicoes: [{ id: 'sangrando', stacks: 2 }] })).toBe(0.5);
        expect(cura({ poderes: [passivo(100)], buffsTemporarios: [{ id: 'r', efeitos: [{ propriedade: 'cura_reduzida', valor: 0.5 }] }] })).toBe(1);
    });
});
