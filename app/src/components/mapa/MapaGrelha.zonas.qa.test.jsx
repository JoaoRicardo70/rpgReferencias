import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ props: [] }));
vi.mock('./Tabuleiro3D', () => ({ default: (p) => { h.props.push(p); return null; } }));
vi.mock('./MapaPalco3D', () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock('./MapaMundi', () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock('./MapaVoz', () => ({ MapaSessaoRP: () => null }));
vi.mock('../../App', async () => { const R = await import('react'); return { VoiceContext: R.createContext(null) }; });
const ctxMock = { valor: null };
vi.mock('./MapaFormContext', () => ({ MAP_SIZE: 2, urlSeguraParaCss: () => '', useMapaForm: () => ctxMock.valor }));

import { MapaVisao } from './MapaGrelha';

afterEach(() => { cleanup(); h.props.length = 0; });

const ZONAS = [
    { id: 'a', nome: 'Névoa', x: 0, y: 0, raio: 1, rgb: '1,2,3', cenaId: 'default' },
    { id: 'b', nome: 'Sem cena', x: 0, y: 0, raio: 1, rgb: '1,2,3' },
    { id: 'c', nome: 'Outra', x: 0, y: 0, raio: 1, rgb: '1,2,3', cenaId: 'cena2' },
];
function montar(extra = {}) {
    ctxMock.valor = {
        modo3D: true, tamanhoCelula: 40, cenaAtual: { img: '' }, cells: [], tokenMap: {}, cenaRenderId: 'default',
        tokens3D: [{ nome: 'Ana', x: 0, y: 0, z: 0, cor: '#0f0' }],
        jogadores: {}, pedirMovimento: vi.fn(), movimentoPendente: null, confirmarMovimento: vi.fn(), cancelarMovimento: vi.fn(),
        getAvatarInfo: () => ({ img: '' }), meuNome: 'Ana', corDoJogador: () => '#fff',
        overridesCompendio: {}, cenario: { zonas: ZONAS }, isMestre: false, inspecionar: vi.fn(), inspecao: null, alvoSelecionado: null,
        ...extra,
    };
    render(<MapaVisao />);
    return h.props.at(-1);
}

describe('MapaGrelha - zonas para o Tabuleiro3D', () => {
    it('vidente: zonas da cena atual (cenaId ausente = default), com nome', () => {
        const p = montar();
        expect(p.zonas.map(z => z.id)).toEqual(['a', 'b']);
        expect(p.zonasSemNome).toBe(false);
    });
    it('filtra pela cena renderizada', () => {
        expect(montar({ cenaRenderId: 'cena2' }).zonas.map(z => z.id)).toEqual(['c']);
    });
    it('cego com vultos (nível 1): zonas e zonasSemNome true', () => {
        const p = montar({ cegueira: 1 });
        expect(p.zonas.map(z => z.id)).toEqual(['a', 'b']);
        expect(p.zonasSemNome).toBe(true);
    });
    it('cego total (nível 0): lista vazia', () => {
        const p = montar({ cegueira: 0 });
        expect(p.zonas).toEqual([]);
        expect(p.zonasSemNome).toBe(true);
    });
    it('cegueira nível 2 (distingue): com nome', () => {
        const p = montar({ cegueira: 2 });
        expect(p.zonas).toHaveLength(2);
        expect(p.zonasSemNome).toBe(false);
    });
    it('sem cenario.zonas: lista vazia', () => {
        expect(montar({ cenario: {} }).zonas).toEqual([]);
    });
});
