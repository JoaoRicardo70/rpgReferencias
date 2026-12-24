import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import AdaptacaoPorTipo from './AdaptacaoPorTipo';
import { listarAdaptacoes } from '../../core/adaptacaoTipo';

// QA - painel "Adaptacao por tipo de ataque" (Marcadores & Adaptacao).

const EFEITO = { atributo: 'adaptacao_tipo', propriedade: 'base', valor: 10, nome: 'Conversao' };
const TETO = { atributo: 'adaptacao_tipo_teto', propriedade: 'base', valor: 80 };
const fichaCom = (adaptacao, { efeitos = [EFEITO], ativa = true } = {}) => ({
    poderes: efeitos.length ? [{ id: 1, nome: 'Adapt', ativa, efeitos }] : [],
    combate: adaptacao ? { adaptacaoTipos: adaptacao } : {},
});

function montar(f) {
    const updateFicha = vi.fn((cb) => cb(f));
    const salvar = vi.fn();
    const r = render(<AdaptacaoPorTipo ficha={f} updateFicha={updateFicha} salvar={salvar} />);
    return { f, updateFicha, salvar, ...r };
}
afterEach(() => cleanup());

describe('AdaptacaoPorTipo: visibilidade', () => {
    it('some sem efeito e sem acumulo', () => {
        const { container } = montar(fichaCom(null, { efeitos: [] }));
        expect(container.innerHTML).toBe('');
        expect(document.querySelector('.adaptacao-tipo')).toBeNull();
    });
    it('some com o efeito desligado e sem acumulo', () => {
        const { container } = montar(fichaCom(null, { ativa: false }));
        expect(container.innerHTML).toBe('');
    });
    it('some com acumulo vazio ({ marco } so) e sem efeito', () => {
        const { container } = montar(fichaCom({ marco: 'k1' }, { efeitos: [] }));
        expect(container.innerHTML).toBe('');
    });
    it('aparece com o efeito mesmo sem golpes: "Nenhum golpe contado ainda" e sem botao Zerar', () => {
        montar(fichaCom(null));
        expect(screen.getByText(/Nenhum golpe contado ainda/)).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Zerar' })).toBeNull();
    });
    it('aparece so com acumulo (efeito desligado) e avisa que o efeito esta desligado', () => {
        montar(fichaCom({ marco: 'k1', golpes: { raio: 2 } }, { ativa: false }));
        expect(document.querySelector('.adaptacao-tipo')).not.toBeNull();
        expect(screen.getByText(/O efeito está desligado agora/)).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Zerar' })).toBeTruthy();
    });
    it('com o efeito ligado nao mostra o aviso de desligado', () => {
        montar(fichaCom({ marco: 'k1', golpes: { raio: 2 } }));
        expect(screen.queryByText(/O efeito está desligado agora/)).toBeNull();
    });
    it('ficha nula ou sem combate nao quebra', () => {
        expect(() => montar({})).not.toThrow();
        cleanup();
        expect(() => montar(null)).not.toThrow();
    });
});

describe('AdaptacaoPorTipo: conteudo', () => {
    it('mostra a % e o numero de golpes por tipo, com singular/plural', () => {
        montar(fichaCom({ marco: 'k1', golpes: { raio: 3, fogo: 1, 'dano:cortante': 2 } }));
        const itens = [...document.querySelectorAll('.adaptacao-tipo-lista li')].map(li => li.textContent);
        expect(itens).toEqual(['Raio: 30% (3 golpes)', 'Cortante: 20% (2 golpes)', 'Fogo: 10% (1 golpe)']);
    });
    it('a % para no teto padrao (50) e no teto proprio', () => {
        montar(fichaCom({ marco: 'k1', golpes: { raio: 20 } }));
        expect(screen.getByText(/Raio:/).textContent).toContain('50%');
        cleanup();
        montar(fichaCom({ marco: 'k1', golpes: { raio: 20 } }, { efeitos: [EFEITO, TETO] }));
        expect(screen.getByText(/Raio:/).textContent).toContain('80%');
    });
    it('explica a regra: % por golpe, teto e que zera no fim da luta', () => {
        montar(fichaCom(null, { efeitos: [EFEITO, TETO] }));
        const texto = document.querySelector('.adaptacao-estado').textContent;
        expect(texto).toContain('Conversao');
        expect(texto).toContain('+10%');
        expect(texto).toContain('até 80%');
        expect(texto).toContain('Zera quando a luta acaba');
    });
    it('golpe Fisico aparece com o rotulo Físico', () => {
        montar(fichaCom({ marco: 'k1', golpes: { fisico: 2 } }));
        expect(screen.getByText(/Físico:/).textContent).toContain('20%');
    });
    it('nao mostra tipos com zero golpes', () => {
        montar(fichaCom({ marco: 'k1', golpes: { raio: 0, fogo: 1 } }));
        expect(document.querySelectorAll('.adaptacao-tipo-lista li')).toHaveLength(1);
    });
});

describe('AdaptacaoPorTipo: Zerar', () => {
    it('limpa os golpes mas MANTEM o marco (para nao recontar o que passou) e salva', () => {
        const { f, updateFicha, salvar } = montar(fichaCom({ marco: 'k0150', golpes: { raio: 3 }, ultimo: { ts: 9, tipos: ['raio'] } }));
        fireEvent.click(screen.getByRole('button', { name: 'Zerar' }));
        expect(updateFicha).toHaveBeenCalledTimes(1);
        expect(f.combate.adaptacaoTipos).toEqual({ marco: 'k0150' });
        expect(listarAdaptacoes(f)).toEqual([]);
        expect(salvar).toHaveBeenCalledTimes(1);
    });
    it('sem marco guardado: apaga tudo e nao cria objeto vazio', () => {
        const { f } = montar(fichaCom({ golpes: { raio: 1 } }));
        fireEvent.click(screen.getByRole('button', { name: 'Zerar' }));
        expect(f.combate.adaptacaoTipos).toBeUndefined();
    });
    it('depois de zerar e re-renderizar, a lista some e o botao tambem', () => {
        const f = fichaCom({ marco: 'k1', golpes: { raio: 3 } });
        const { rerender, updateFicha, salvar } = montar(f);
        fireEvent.click(screen.getByRole('button', { name: 'Zerar' }));
        rerender(<AdaptacaoPorTipo ficha={{ ...f }} updateFicha={updateFicha} salvar={salvar} />);
        expect(screen.getByText(/Nenhum golpe contado ainda/)).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Zerar' })).toBeNull();
    });
    it('o botao e type=button (nao envia formulario)', () => {
        montar(fichaCom({ marco: 'k1', golpes: { raio: 3 } }));
        expect(screen.getByRole('button', { name: 'Zerar' }).getAttribute('type')).toBe('button');
    });
});
