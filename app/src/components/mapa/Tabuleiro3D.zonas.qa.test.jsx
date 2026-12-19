import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import Tabuleiro3D from './Tabuleiro3D';

const h = vi.hoisted(() => ({ zonas: [] }));
vi.mock('./Zonas3D', () => ({ default: (p) => { h.zonas.push(p); return <div data-testid="zonas3d" />; } }));
vi.mock('./Relevo3D', () => ({ default: () => null }));
vi.mock('./TokenAnimado3D', () => ({ default: () => null }));
vi.mock('./ControleDeCamera3D', () => ({ default: () => null }));
vi.mock('./EfeitosArremesso3D', () => ({ default: () => null }));
vi.mock('./MovimentoPorTeclado3D', () => ({ default: () => null }));
vi.mock('@react-three/fiber', () => ({ Canvas: ({ children }) => <div>{children}</div>, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, Grid: () => null, Sky: () => null, Html: ({ children }) => <div>{children}</div>, Line: () => null }));

afterEach(() => { cleanup(); h.zonas.length = 0; vi.restoreAllMocks(); });

const montar = (props = {}) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    return render(<Tabuleiro3D mapSize={30} moverJogador={() => {}} mapUrl="" inspecionarToken={() => {}} tokens={[]} {...props} />);
};
const ZS = [{ id: 'a', nome: 'Névoa', x: 5, y: 5, z: 0, raio: 2, rgb: '0,255,0', duracao: 3 }, { id: 'f', nome: 'Fora', x: 99, y: 99, raio: 1 }];

describe('Tabuleiro3D - zonas', () => {
    it('sem zonas (ou lista vazia / toda fora) não renderiza Zonas3D', () => {
        for (const zonas of [undefined, null, [], [ZS[1]]]) {
            const { queryByTestId, unmount } = montar({ zonas });
            expect(queryByTestId('zonas3d')).toBeNull();
            unmount();
        }
    });
    it('com zonas renderiza Zonas3D com a lista calculada (volume, cor, nome)', () => {
        const { getByTestId } = montar({ zonas: ZS });
        expect(getByTestId('zonas3d')).toBeTruthy();
        const lista = h.zonas.at(-1).zonas;
        expect(lista).toHaveLength(1);
        expect(lista[0]).toMatchObject({ id: 'a', nome: 'Névoa', cor: '#00ff00', semNome: false, volume: { x0: 3, x1: 8, z0: 3, z1: 8 } });
    });
    it('zonasSemNome troca o nome por "?"', () => {
        montar({ zonas: ZS, zonasSemNome: true });
        expect(h.zonas.at(-1).zonas[0]).toMatchObject({ nome: '?', semNome: true });
    });
    it('não filtra por cena (a lista já vem filtrada)', () => {
        montar({ zonas: [{ ...ZS[0], cenaId: 'outra' }] });
        expect(h.zonas.at(-1).zonas).toHaveLength(1);
    });
});
