import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import TokenAnimado3D from './TokenAnimado3D';
import { estadosDoStandee } from '../../core/estadosNoStandee';

vi.mock('@react-three/fiber', () => ({ useFrame: () => {} }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }) => <div>{children}</div> }));

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const montar = (tk, props = {}) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    return render(<TokenAnimado3D tk={tk} altitude={tk.z || 0} alturas={new Map()} mapSize={20} {...props} />);
};
const base = { nome: 'Alice', x: 2, y: 3, z: 0, cor: '#0f0' };
const estados = (...c) => estadosDoStandee({ condicoes: c });

describe('TokenAnimado3D - estados no standee', () => {
    it('renderiza ícone, stacks (sup) e aria-label; fica acima do rótulo no mesmo .token3d-topo', () => {
        const { container } = montar({ ...base, estados: estados({ id: 'queimado', stacks: 3 }, { id: 'lento', stacks: 1 }) });
        const topo = container.querySelector('.token3d-topo');
        expect(topo).toBeTruthy();
        const lista = topo.querySelector('.token3d-estados');
        expect(lista.getAttribute('aria-label')).toBe('Estados: Queimado ×3, Lento');
        const itens = lista.querySelectorAll('.token3d-estado');
        expect(itens).toHaveLength(2);
        expect(itens[0].textContent).toBe('🔥3');
        expect(itens[0].querySelector('sup').textContent).toBe('3');
        expect(itens[0].getAttribute('title')).toBe('Queimado');
        expect(itens[1].textContent).toBe('🐢');
        expect(itens[1].querySelector('sup')).toBeNull(); // 1 stack não mostra número
        const filhos = [...topo.children];
        expect(filhos.indexOf(lista)).toBeLessThan(filhos.indexOf(topo.querySelector('.token3d-rotulo')));
        expect(topo.querySelector('.token3d-rotulo').textContent).toBe('Alice');
    });
    it('+N aparece quando há resto e entra no aria-label', () => {
        const { container } = montar({ ...base, estados: { itens: [{ id: 'queimado', icone: '🔥', nome: 'Queimado', stacks: 2 }], resto: 4 } });
        const resto = container.querySelector('.token3d-estado-resto');
        expect(resto.textContent).toBe('+4');
        expect(container.querySelector('.token3d-estados').getAttribute('aria-label')).toBe('Estados: Queimado ×2, mais 4');
    });
    it('só resto (itens vazios, resto > 0) ainda renderiza a linha', () => {
        const { container } = montar({ ...base, estados: { itens: [], resto: 2 } });
        expect(container.querySelector('.token3d-estado-resto').textContent).toBe('+2');
    });
    it('sem estados, estados vazios ou malformados: nenhuma linha, rótulo intacto', () => {
        [undefined, null, { itens: [], resto: 0 }, { itens: 'x', resto: 3 }, { resto: 0 }, {}].forEach(e => {
            const { container, unmount } = montar({ ...base, estados: e });
            expect(container.querySelector('.token3d-estados')).toBeNull();
            expect(container.querySelector('.token3d-rotulo').textContent).toBe('Alice');
            unmount();
        });
    });
    it('vulto nunca mostra estados, mesmo que venham no tk', () => {
        const { container } = montar({ ...base, vulto: true, estados: estados({ id: 'queimado', stacks: 3 }) });
        expect(container.querySelector('.token3d-estados')).toBeNull();
        expect(container.textContent).not.toContain('🔥');
        expect(container.querySelector('.token3d-rotulo').textContent).toBe('?');
    });
    it('escondido (1ª pessoa): nada do topo é desenhado', () => {
        const { container } = montar({ ...base, estados: estados({ id: 'queimado', stacks: 3 }) }, { escondido: true });
        expect(container.querySelector('.token3d-topo')).toBeNull();
        expect(container.querySelector('.token3d-estados')).toBeNull();
    });
    it('rerender atualiza stacks e remove a linha quando os estados somem', () => {
        const el = (tk) => <TokenAnimado3D tk={tk} altitude={0} alturas={new Map()} mapSize={20} />;
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const { container, rerender } = render(el({ ...base, estados: estados({ id: 'queimado', stacks: 1 }) }));
        expect(container.querySelector('sup')).toBeNull();
        rerender(el({ ...base, estados: estados({ id: 'queimado', stacks: 5 }) }));
        expect(container.querySelector('sup').textContent).toBe('5');
        rerender(el({ ...base }));
        expect(container.querySelector('.token3d-estados')).toBeNull();
    });
    it('mirado continua marcando o rótulo com estados presentes', () => {
        const { container } = montar({ ...base, estados: estados({ id: 'lento', stacks: 1 }) }, { mirado: true });
        expect(container.querySelector('.token3d-rotulo.mirado').textContent).toBe('🎯 Alice');
    });
});
