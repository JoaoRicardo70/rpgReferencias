import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { ElementosMagiaCard } from './ElementosSubComponents';
import { useElementosForm } from './ElementosFormContext';

// QA — cartão da Técnica no Grimório: custo mostra a energia que paga agora e "· ⇄ flexível" na técnica flexível.

vi.mock('./ElementosFormContext', async () => {
    const real = await vi.importActual('./ElementosFormContext');
    return { ...real, useElementosForm: vi.fn() };
});

afterEach(() => { cleanup(); vi.clearAllMocks(); });

function montar(magia, minhaFicha = { mana: { base: 1 }, aura: { base: 1 }, chakra: { base: 1 } }) {
    useElementosForm.mockReturnValue({
        toggleEquiparElem: vi.fn(), editarElem: vi.fn(), deletarElem: vi.fn(), profGlobal: 2,
        getModificadorDoisDigitos: () => 3, minhaFicha, elementosInatos: [],
    });
    return render(<ElementosMagiaCard magia={{ id: 1, nome: 'Bola', custoValor: 5, tipoMecanica: 'ataque', ...magia }} />);
}

describe('ElementosMagiaCard — energia', () => {
    it('flexível sem escolha: "(MANA) · ⇄ flexível", nunca "(FLEXIVEL)"', () => {
        const { container } = montar({ elemento: 'Fogo', energiaCombustao: 'flexivel' });
        expect(screen.getAllByText(/5% \(MANA\) · ⇄ flexível/).length).toBeGreaterThan(0);
        expect(container.textContent).not.toMatch(/\(FLEXIVEL\)/);
    });
    it('flexível com escolha: mostra a escolhida', () => {
        montar({ elemento: 'Fogo', energiaCombustao: 'flexivel', energiaEscolhida: 'chakra' });
        expect(screen.getAllByText(/\(CHAKRA\) · ⇄ flexível/).length).toBeGreaterThan(0);
    });
    it('Kekkei e demais categorias: sem "⇄ flexível"', () => {
        const k = montar({ elemento: 'Elemento Madeira', energiaCombustao: 'chakra', custoValor: 25 });
        expect(k.container.textContent).toMatch(/\(CHAKRA\)/);
        expect(k.container.textContent).not.toMatch(/⇄ flexível/);
        cleanup();
        const ki = montar({ elemento: 'Ki', energiaCombustao: 'aura' });
        expect(ki.container.textContent).toMatch(/\(AURA\)/);
        expect(ki.container.textContent).not.toMatch(/⇄ flexível/);
    });
    it('custo 0: "Livre" sem selo', () => {
        const { container } = montar({ elemento: 'Fogo', energiaCombustao: 'flexivel', custoValor: 0 });
        expect(container.textContent).not.toMatch(/⇄ flexível/);
    });
});
