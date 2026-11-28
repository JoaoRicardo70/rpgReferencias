import React from 'react';
import { render, cleanup, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import MapaOpcoesGolpe from './MapaOpcoesGolpe';

const fichaCom = { combate: { conjuraComoPoder: true } };
const hab = { id: 1, nome: 'H', custoPercentual: 10, custoPercentualMax: 30 };

afterEach(() => cleanup());

describe('MapaOpcoesGolpe - ataque salvo', () => {
    it('sem mexer em nada, rola com o padrão', () => {
        const aoConfirmar = vi.fn();
        render(<MapaOpcoesGolpe tipo="salvo" nome="Combo" ficha={{ combate: {} }} habilidades={[hab]} aoConfirmar={aoConfirmar} aoCancelar={vi.fn()} />);
        fireEvent.click(screen.getByText(/ROLAR/));
        expect(aoConfirmar).toHaveBeenCalledWith({ energia: 'padrao', debitar: true, comoPoder: 'padrao', percComoPoder: undefined });
    });

    it('escolhe a energia e desliga o débito', () => {
        const aoConfirmar = vi.fn();
        render(<MapaOpcoesGolpe tipo="salvo" nome="Combo" ficha={{ combate: {} }} habilidades={[hab]} aoConfirmar={aoConfirmar} aoCancelar={vi.fn()} />);
        fireEvent.change(screen.getByLabelText(/Energia/), { target: { value: 'aura' } });
        fireEvent.click(screen.getByLabelText(/Debitar a energia/));
        fireEvent.click(screen.getByText(/ROLAR/));
        expect(aoConfirmar).toHaveBeenCalledWith(expect.objectContaining({ energia: 'aura', debitar: false }));
    });

    it('a opção "como Poder" só aparece se a ficha tem a capacidade e a habilidade aceita', () => {
        render(<MapaOpcoesGolpe tipo="salvo" nome="Combo" ficha={{ combate: {} }} habilidades={[hab]} aoConfirmar={vi.fn()} aoCancelar={vi.fn()} />);
        expect(screen.queryByText(/Conjurar como Poder/)).toBeNull();
        cleanup();
        render(<MapaOpcoesGolpe tipo="salvo" nome="Combo" ficha={fichaCom} habilidades={[hab]} aoConfirmar={vi.fn()} aoCancelar={vi.fn()} />);
        expect(screen.getByText(/Conjurar como Poder/)).toBeTruthy();
    });

    it('como Poder "Sim" com % próprio vai nas opções', () => {
        const aoConfirmar = vi.fn();
        render(<MapaOpcoesGolpe tipo="salvo" nome="Combo" ficha={fichaCom} habilidades={[hab]} aoConfirmar={aoConfirmar} aoCancelar={vi.fn()} />);
        fireEvent.change(screen.getByDisplayValue('Como está salvo'), { target: { value: 'sim' } });
        fireEvent.change(screen.getByPlaceholderText('máximo'), { target: { value: '15' } });
        fireEvent.click(screen.getByText(/ROLAR/));
        expect(aoConfirmar).toHaveBeenCalledWith(expect.objectContaining({ comoPoder: 'sim', percComoPoder: 15 }));
    });

    it('Cancelar não rola', () => {
        const aoConfirmar = vi.fn(); const aoCancelar = vi.fn();
        render(<MapaOpcoesGolpe tipo="salvo" nome="Combo" ficha={fichaCom} habilidades={[hab]} aoConfirmar={aoConfirmar} aoCancelar={aoCancelar} />);
        fireEvent.click(screen.getByText('Cancelar'));
        expect(aoCancelar).toHaveBeenCalled();
        expect(aoConfirmar).not.toHaveBeenCalled();
    });
});

describe('MapaOpcoesGolpe - fórmula do Modo Deus', () => {
    it('vem preenchida com a energia e o custo salvos; não oferece como Poder', () => {
        const aoConfirmar = vi.fn();
        render(<MapaOpcoesGolpe tipo="formula" nome="Soco" ficha={fichaCom} padraoFormula={{ energiaTipo: 'chakra', energiaCusto: 12 }} aoConfirmar={aoConfirmar} aoCancelar={vi.fn()} />);
        expect(screen.queryByText(/Conjurar como Poder/)).toBeNull();
        fireEvent.click(screen.getByText(/ROLAR/));
        expect(aoConfirmar).toHaveBeenCalledWith({ energiaTipo: 'chakra', energiaCusto: 12 });
    });

    it('sem débito vira energia "nenhum"', () => {
        const aoConfirmar = vi.fn();
        render(<MapaOpcoesGolpe tipo="formula" nome="Soco" ficha={{ combate: {} }} padraoFormula={{ energiaTipo: 'mana', energiaCusto: 5 }} aoConfirmar={aoConfirmar} aoCancelar={vi.fn()} />);
        fireEvent.click(screen.getByLabelText(/Debitar a energia/));
        fireEvent.click(screen.getByText(/ROLAR/));
        expect(aoConfirmar).toHaveBeenCalledWith({ energiaTipo: 'nenhum', energiaCusto: 5 });
    });
});
