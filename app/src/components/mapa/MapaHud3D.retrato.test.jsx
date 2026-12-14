import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const ctxMock = { valor: null };
vi.mock('./MapaFormContext', () => ({ useMapaForm: () => ctxMock.valor, urlSeguraParaCss: (u) => (u && String(u).startsWith('http') ? `url("${u}")` : null) }));
vi.mock('../shared/useCegueira', () => ({ useNomeNaTela: () => (n) => n, useNomesEscondidos: () => [] }));
vi.mock('../shared/useVidaFalsa', () => ({ default: () => null }));
vi.mock('../feed/FeedCombate', () => ({ default: () => <div /> }));
const props = { ultimas: null };
vi.mock('../shared/RetratoComMoldura', () => ({ default: (p) => { props.ultimas = p; return <div data-testid="retrato" />; } }));

import useStore from '../../stores/useStore';
import { CartaoPersonagem3D } from './MapaHud3D';

const P = { x: 0, y: 0, z: 0 };
const montar = (fichaExtra = {}, info = {}) => {
    const ficha = { ...JSON.parse(JSON.stringify(useStore.getState().minhaFicha)), posicoes: { c1: P }, ...fichaExtra };
    ctxMock.valor = { isMestre: false, meuNome: 'Ana', nomeMovimento: 'Ana', cenaRenderId: 'c1', cenaAtual: { escala: 1.5 }, cenario: {}, jogadores: { Ana: ficha }, minhaFicha: ficha, getAvatarInfo: () => info, cegueira: null };
    return ficha;
};
beforeEach(() => { props.ultimas = null; });
afterEach(() => cleanup());

describe('CartaoPersonagem3D: retrato com moldura', () => {
    it('renderiza RetratoComMoldura com a ficha, info.img, inicial e escala 112/320', () => {
        const ficha = montar({ avatar: { base: 'http://base.png' } }, { img: 'http://info.png' });
        const { getByTestId } = render(<CartaoPersonagem3D />);
        expect(getByTestId('retrato')).toBeTruthy();
        expect(props.ultimas.img).toBe('http://info.png');
        expect(props.ultimas.letra).toBe('A');
        expect(props.ultimas.className).toBe('mapa-3d-cartao-rosto');
        expect(props.ultimas.escala).toBeCloseTo(112 / 320);
        expect(props.ultimas.ficha.posicoes).toEqual(ficha.posicoes);
    });
    it('sem info.img usa ficha.avatar.base', () => {
        montar({ avatar: { base: 'http://base.png' } }, {});
        render(<CartaoPersonagem3D />);
        expect(props.ultimas.img).toBe('http://base.png');
    });
    it('sem nenhuma imagem: string vazia', () => {
        montar({ avatar: undefined }, {});
        render(<CartaoPersonagem3D />);
        expect(props.ultimas.img).toBe('');
    });
});
