import { renderHook, cleanup } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import useStore from '../../stores/useStore';
import useVisiveisNoMapa from './useVisiveisNoMapa';

const ficha = (over = {}) => ({ poderes: [], passivas: [], inventario: [], ...over });
const cenario = (over = {}) => ({ ativa: 'default', tokensOcultos: [], ...over });

function preparar(over = {}) {
    useStore.setState({
        meuNome: 'Heroi', isMestre: false, cenario: cenario(), alvoSelecionado: null,
        minhaFicha: ficha(),
        personagens: { Heroi: ficha(), Aliado: ficha(), Amigo: ficha(), Vilao: ficha({ isNPC: true }) },
        ...over,
    });
}
const visivel = () => renderHook(() => useVisiveisNoMapa()).result.current;

beforeEach(() => preparar());
afterEach(() => cleanup());

describe('useVisiveisNoMapa', () => {
    it('eu sempre me vejo, mesmo cego ou fora da lista', () => {
        preparar({ personagens: {}, minhaFicha: ficha({ condicoes: [{ id: 'cego', stacks: 1 }] }), cenario: cenario({ percepcaoCegos: { Heroi: 'nada' } }) });
        expect(visivel()('Heroi', ficha())).toBe(true);
    });
    it('jogador ve quem esta na lista e nao esta oculto', () => {
        expect(visivel()('Aliado', ficha())).toBe(true);
    });
    it('nome que nao esta nos personagens nao aparece', () => {
        expect(visivel()('Desconhecido', ficha())).toBe(false);
    });
    it('nome fantasma (ilusao) nunca e listado', () => {
        expect(visivel()('Aliado\u200b', ficha())).toBe(false);
    });
    it('token oculto: o jogador nao ve, o Mestre ve', () => {
        preparar({ cenario: cenario({ tokensOcultos: ['Aliado'] }) });
        expect(visivel()('Aliado', ficha())).toBe(false);
        expect(visivel()('Amigo', ficha())).toBe(true);
        preparar({ isMestre: true, meuNome: 'Mestre', cenario: cenario({ tokensOcultos: ['Aliado'] }) });
        expect(visivel()('Aliado', ficha())).toBe(true);
    });
    it('token oculto tambem vale quando tokensOcultos vem como objeto do Firebase', () => {
        preparar({ cenario: cenario({ tokensOcultos: { a: 'Aliado' } }) });
        expect(visivel()('Aliado', ficha())).toBe(false);
    });
    it('o dono da invocacao oculta ainda a ve', () => {
        preparar({ cenario: cenario({ tokensOcultos: ['Clone'] }), personagens: { Heroi: ficha(), Clone: ficha({ invocacao: { dono: 'Heroi' } }) } });
        expect(visivel()('Clone', { invocacao: { dono: 'Heroi' } })).toBe(true);
        expect(visivel()('Clone', ficha())).toBe(false);
    });
    it('cego sem perceber nada nao ve ninguem; vultos so o mirado; distingue ve todos', () => {
        const cego = ficha({ condicoes: [{ id: 'cego', stacks: 1 }] });
        preparar({ minhaFicha: cego, cenario: cenario({ percepcaoCegos: { Heroi: 'nada' } }), alvoSelecionado: 'pj:Aliado' });
        expect(visivel()('Aliado', ficha())).toBe(false);
        preparar({ minhaFicha: cego, cenario: cenario({ percepcaoCegos: { Heroi: 'vultos' } }), alvoSelecionado: 'pj:Aliado' });
        expect(visivel()('Aliado', ficha())).toBe(true);
        expect(visivel()('Amigo', ficha())).toBe(false);
        preparar({ minhaFicha: cego, cenario: cenario({ percepcaoCegos: { Heroi: 'distingue' } }) });
        expect(visivel()('Amigo', ficha())).toBe(true);
    });
    it('Mestre nunca e afetado por cegueira', () => {
        preparar({ isMestre: true, meuNome: 'Mestre', minhaFicha: ficha({ condicoes: [{ id: 'cego', stacks: 1 }] }), cenario: cenario({ percepcaoCegos: { Mestre: 'nada' } }) });
        expect(visivel()('Aliado', ficha())).toBe(true);
    });
});
