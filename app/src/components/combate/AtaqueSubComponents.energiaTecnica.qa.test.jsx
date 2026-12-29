import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

// QA — aba Ataque, Magias Preparadas: seletor de energia pela regra (⇄ flexível escolhe, 🔒 Kekkei travado).

let ctxMock;
vi.mock('./AtaqueFormContext', () => ({
    useAtaqueForm: () => ctxMock,
    STATS_LIST: [{ value: 'inteligencia', label: 'Int' }],
    ENERGIA_LIST: [{ value: 'mana', label: 'Mana' }]
}));
vi.mock('./DisputaPoderResumo', () => ({ default: () => null }));

import { AtaqueMagiasPreparadas } from './AtaqueSubComponents';

const updateSkillConfig = vi.fn();
const montar = (magia, cfg = {}) => {
    ctxMock = {
        poderesAtivos: [], magiasOfensivas: [magia],
        skillConfigs: { [magia.id]: { statusUsados: ['inteligencia'], energiaCombustao: 'mana', ...cfg } },
        updateSkillConfig, toggleSkillStat: vi.fn(), armaEquipada: null,
        minhaFicha: { combate: {}, mana: { base: 1 }, aura: { base: 1 }, chakra: { base: 1 } }
    };
    const r = render(<AtaqueMagiasPreparadas />);
    return { ...r, select: r.container.querySelector('select') };
};
const mag = (extra = {}) => ({ id: 'm1', nome: 'Bola', elemento: 'Fogo', energiaCombustao: 'flexivel', custoValor: 5, ...extra });
const valores = (s) => [...s.options].map(o => o.value);

beforeEach(() => updateSkillConfig.mockClear());
afterEach(() => cleanup());

describe('AtaqueMagiasPreparadas — energia da técnica', () => {
    it('flexível: "⇄ flexível", habilitado, opções Mana/Aura/Chakra/Livre e valor do skillCfg', () => {
        const { select } = montar(mag(), { energiaCombustao: 'aura' });
        expect(screen.getByText(/⇄ flexível/)).toBeTruthy();
        expect(select.disabled).toBe(false);
        expect(valores(select)).toEqual(['mana', 'aura', 'chakra', 'livre']);
        expect(select.value).toBe('aura');
    });
    it('flexível: skillCfg "flexivel" (não é energia) mostra a padrão', () => {
        const { select } = montar(mag(), { energiaCombustao: 'flexivel' });
        expect(select.value).toBe('mana');
        expect(valores(select)).not.toContain('flexivel');
    });
    it('trocar chama updateSkillConfig com a energia', () => {
        const { select } = montar(mag());
        fireEvent.change(select, { target: { value: 'chakra' } });
        expect(updateSkillConfig).toHaveBeenCalledWith('m1', 'energiaCombustao', 'chakra');
    });
    it('Kekkei: "🔒 fixa", desabilitado, só a gravada mesmo com outra energia no skillCfg', () => {
        const { select } = montar(mag({ elemento: 'Elemento Madeira', energiaCombustao: 'chakra' }), { energiaCombustao: 'mana' });
        expect(screen.getByText(/🔒 fixa/)).toBeTruthy();
        expect(select.disabled).toBe(true);
        expect(valores(select)).toEqual(['chakra']);
        expect(select.value).toBe('chakra');
    });
    it('demais categorias: sem selo, a escolha do skillCfg vale', () => {
        const { select } = montar(mag({ elemento: 'Ki', energiaCombustao: 'aura' }), { energiaCombustao: 'chakra' });
        expect(screen.queryByText(/⇄ flexível|🔒 fixa/)).toBeNull();
        expect(select.disabled).toBe(false);
        expect(select.value).toBe('chakra');
    });
    it('Corpo (fora da base) aparece como opção extra', () => {
        const { select } = montar(mag({ elemento: 'Ki', energiaCombustao: 'corpo' }), { energiaCombustao: 'corpo' });
        expect(valores(select)).toEqual(['mana', 'aura', 'chakra', 'livre', 'corpo']);
        expect(select.value).toBe('corpo');
    });
});
