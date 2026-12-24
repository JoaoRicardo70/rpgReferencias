import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import useStore from '../stores/useStore';
import useSentirPresenca from './useSentirPresenca';

const ef = (valor) => ({ atributo: 'sentir_presenca', propriedade: 'base', valor });
const cond = (...ids) => ids.map(id => ({ id, stacks: 1 }));
const ficha = (x, y, extra = {}) => ({ bio: {}, posicao: { x, y, z: 0, cenaId: 'c1' }, vida: { atual: 10 }, poderes: [], ...extra });
const sensor = (x = 0, y = 0, extra = {}) => ficha(x, y, { passivas: [{ nome: 'En', efeitos: [ef(5)] }], ...extra });
const goblin = (x = 1, extra = {}) => ficha(x, 0, { isNPC: true, condicoes: cond('escondido'), ...extra });
const cenario = (extra = {}) => ({ ativa: 'c1', lista: { c1: { escala: 1.5 } }, ...extra });
const avisos = () => useStore.getState().avisosAcao.map(a => a.texto);
const preparar = ({ minha = sensor(), personagens = {}, isMestre = false, cena = cenario() } = {}) =>
    useStore.setState({ meuNome: 'Heroi', minhaFicha: minha, personagens, cenario: cena, isMestre, avisosAcao: [], cegueira: null });
const usar = () => renderHook(() => useSentirPresenca(), { wrapper: React.StrictMode });
const mudar = (s) => act(() => { useStore.setState(s); });

beforeEach(() => preparar());
afterEach(() => cleanup());

describe('useSentirPresenca', () => {
    it('um aviso por entrada: sair e voltar avisa de novo', () => {
        preparar({ personagens: { Goblin: goblin(1) } });
        usar();
        expect(avisos()).toEqual(['📡 Você sente a presença de Goblin, mesmo escondido.']);
        mudar({ personagens: { Goblin: goblin(2) } });
        expect(avisos()).toHaveLength(1);
        mudar({ personagens: { Goblin: goblin(20) } });
        mudar({ personagens: { Goblin: goblin(1) } });
        expect(avisos()).toHaveLength(2);
    });
    it('jogador NUNCA recebe aviso de token oculto, mesmo escondido', () => {
        preparar({ personagens: { Goblin: goblin(1), Vilao: ficha(1, 1, { isNPC: true }) }, cena: cenario({ tokensOcultos: ['Goblin', 'Vilao'] }) });
        usar();
        expect(avisos()).toEqual([]);
    });
    it('Mestre recebe o aviso do oculto, marcado como so dele', () => {
        preparar({ isMestre: true, personagens: { Vilao: ficha(1, 1, { isNPC: true }) }, cena: cenario({ tokensOcultos: ['Vilao'] }) });
        usar();
        expect(avisos()).toEqual(['📡 Você sente a presença de Vilao, que está oculto no Mapa. Só você vê este aviso.']);
    });
    it('Mestre recebe pelo NPC dele, mas nao o aviso comum de outro jogador', () => {
        preparar({ isMestre: true, minha: ficha(0, 0), personagens: { Orc: sensor(0, 0, { isNPC: true }), Aliado: sensor(0, 1), Goblin: goblin(1, { isNPC: false }) } });
        usar();
        expect(avisos()).toEqual(['📡 Orc sente a presença de Goblin, mesmo escondido.']);
    });
    it('sem Sentir Presenca nada acontece', () => {
        preparar({ minha: ficha(0, 0), personagens: { Goblin: goblin(1) } });
        usar();
        expect(avisos()).toEqual([]);
    });
    it('Cego que nao distingue recebe o nome mascarado', () => {
        preparar({ minha: sensor(0, 0, { condicoes: cond('cego') }), personagens: { Goblin: goblin(1) } });
        usar();
        expect(avisos()).toHaveLength(1);
        expect(avisos()[0]).not.toContain('Goblin');
    });
});
