import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import EfeitosPoder3D from './EfeitosPoder3D';

vi.mock('@react-three/fiber', () => ({ Canvas: ({ children }) => <div>{children}</div>, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }) => <div>{children}</div> }));

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const posicoes = { current: new Map([['Alice', [0, 0, 0]], ['Bruno', [3, 0, 3]]]) };
const efeito = (extra = {}) => ({
    id: 'dano|k1', tipo: 'dano', atacante: 'Alice', alvos: [{ nome: 'Bruno', acertou: true }],
    cor: '#ff5500', nivel: 'normal', forma: '', numero: 5, morreu: false, area: 0, ...extra,
});
const faiscas = (container) => {
    const el = container.querySelector('instancedMesh');
    return el ? Number(el.getAttribute('args').split(',')[2]) : null;
};
const montar = (ef, qualidade) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    return render(<EfeitosPoder3D efeitos={[ef]} posicoes={posicoes} qualidade={qualidade} />);
};

describe('EfeitosPoder3D - faíscas por qualidade', () => {
    it.each([
        ['normal', 10, 6, 4], ['critico', 16, 10, 6], ['fatal', 24, 14, 8],
    ])('dano %s: Alta %i, Média %i, Baixa %i', (nivel, alta, media, baixa) => {
        expect(faiscas(montar(efeito({ nivel }), 'alta').container)).toBe(alta);
        cleanup();
        expect(faiscas(montar(efeito({ nivel }), 'media').container)).toBe(media);
        cleanup();
        expect(faiscas(montar(efeito({ nivel }), 'baixa').container)).toBe(baixa);
    });
    it('sem qualidade (undefined) ou inválida: como Alta', () => {
        expect(faiscas(montar(efeito(), undefined).container)).toBe(10);
        cleanup();
        expect(faiscas(montar(efeito(), 'lixo').container)).toBe(10);
    });
    it('acerto (sem dano): 6 faíscas na Alta, menos na Baixa, nunca 0', () => {
        const ac = efeito({ tipo: 'acerto', nivel: 'normal' });
        expect(faiscas(montar(ac, 'alta').container)).toBe(6);
        cleanup();
        const b = faiscas(montar(ac, 'baixa').container);
        expect(b).toBeGreaterThanOrEqual(1);
        expect(b).toBeLessThan(6);
    });
    it('golpe que erra não desenha faíscas em nenhum nível', () => {
        ['alta', 'media', 'baixa'].forEach(q => {
            expect(faiscas(montar(efeito({ alvos: [{ nome: 'Bruno', acertou: false }] }), q).container)).toBeNull();
            cleanup();
        });
    });
});
