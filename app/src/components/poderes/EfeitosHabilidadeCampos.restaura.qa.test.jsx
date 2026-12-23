import React, { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, afterEach } from 'vitest';
import EfeitosHabilidadeCampos, { efeitosParaFormulario } from './EfeitosHabilidadeCampos';
import { normalizarHabilidade } from '../../core/habilidadesPoder';

const Harness = ({ inicial, onForm }) => {
    const [f, setF] = useState(inicial);
    onForm && onForm(f);
    return <EfeitosHabilidadeCampos f={f} mudar={(k, v) => setF(a => ({ ...a, [k]: v }))} />;
};

afterEach(() => cleanup());

describe('efeitosParaFormulario com restaura', () => {
    it('Habilidade sem restaura: formulario traz o vazio com todas as energias marcadas', () => {
        const f = efeitosParaFormulario({});
        expect(f.suporte.restaura).toEqual({ dadosQtd: 0, dadosFaces: 8, fixo: 0, perc: 0, energias: ['mana', 'aura', 'chakra', 'corpo'] });
    });
    it('Habilidade com restaura preserva os valores e a lista de energias', () => {
        const f = efeitosParaFormulario({ suporte: { restaura: { dadosQtd: 1, dadosFaces: 12, fixo: 4, perc: 5, energias: ['aura'] } } });
        expect(f.suporte.restaura).toEqual({ dadosQtd: 1, dadosFaces: 12, fixo: 4, perc: 5, energias: ['aura'] });
    });
    it('compatibilidade: cura e escudo existentes continuam no formulario', () => {
        const f = efeitosParaFormulario({ suporte: { cura: { fixo: 5 }, escudo: { valor: 9 } } });
        expect(f.suporte.cura.fixo).toBe(5);
        expect(f.suporte.escudo.valor).toBe(9);
    });
    it('formulario vazio vira Habilidade sem suporte (restaura vazia descartada)', () => {
        const f = efeitosParaFormulario({});
        expect(normalizarHabilidade({ id: 'h', nome: 'X', tipo: 'acao', suporte: f.suporte }).suporte).toBeUndefined();
    });
});

describe('EfeitosHabilidadeCampos: campos de energia', () => {
    it('abre sozinho e marca configurado quando so a energia esta preenchida', () => {
        render(<Harness inicial={efeitosParaFormulario({ suporte: { restaura: { fixo: 5, energias: ['mana'] } } })} />);
        const titulo = screen.getByRole('button', { name: /Efeitos automáticos/ });
        expect(titulo.textContent).toContain('✔');
        expect(titulo.getAttribute('aria-expanded')).toBe('true');
        expect(screen.getByLabelText('Energia fixa').value).toBe('5');
    });
    it('formulario vazio: fechado e sem marca', () => {
        render(<Harness inicial={efeitosParaFormulario({})} />);
        const titulo = screen.getByRole('button', { name: /Efeitos automáticos/ });
        expect(titulo.textContent).not.toContain('✔');
        expect(titulo.getAttribute('aria-expanded')).toBe('false');
    });
    it('energia sem nenhuma energia marcada nao conta como configurado', () => {
        render(<Harness inicial={efeitosParaFormulario({ suporte: { restaura: { fixo: 5, energias: [] } } })} />);
        expect(screen.getByRole('button', { name: /Efeitos automáticos/ }).textContent).not.toContain('✔');
    });
    it('editar dados, fixo, % e energias atualiza o formulario e normaliza na Habilidade', () => {
        let ultimo;
        render(<Harness inicial={efeitosParaFormulario({})} onForm={(f) => { ultimo = f; }} />);
        fireEvent.click(screen.getByRole('button', { name: /Efeitos automáticos/ }));
        fireEvent.change(screen.getByLabelText('Quantidade de dados da energia'), { target: { value: '2' } });
        fireEvent.change(screen.getByLabelText('Faces dos dados da energia'), { target: { value: '6' } });
        fireEvent.change(screen.getByLabelText('Energia fixa'), { target: { value: '3' } });
        fireEvent.change(screen.getByLabelText('Energia em % do máximo'), { target: { value: '8' } });
        fireEvent.click(screen.getByLabelText('Recupera Corpo'));
        fireEvent.click(screen.getByLabelText('Recupera Chakra'));
        expect(ultimo.suporte.restaura).toEqual({ dadosQtd: 2, dadosFaces: 6, fixo: 3, perc: 8, energias: ['mana', 'aura'] });
        const h = normalizarHabilidade({ id: 'h', nome: 'X', tipo: 'acao', suporte: ultimo.suporte });
        expect(h.suporte.restaura).toEqual({ dadosQtd: 2, dadosFaces: 6, fixo: 3, perc: 8, energias: ['mana', 'aura'] });
        expect(h.suporte.modo).toBe('uso');
    });
    it('marcar e desmarcar a mesma energia volta ao estado anterior', () => {
        let ultimo;
        render(<Harness inicial={efeitosParaFormulario({})} onForm={(f) => { ultimo = f; }} />);
        fireEvent.click(screen.getByRole('button', { name: /Efeitos automáticos/ }));
        fireEvent.click(screen.getByLabelText('Recupera Aura'));
        expect(ultimo.suporte.restaura.energias).toEqual(['mana', 'chakra', 'corpo']);
        fireEvent.click(screen.getByLabelText('Recupera Aura'));
        expect(ultimo.suporte.restaura.energias).toEqual(['mana', 'chakra', 'corpo', 'aura']);
    });
    it('texto invalido nos numeros vira 0 (sem NaN)', () => {
        let ultimo;
        render(<Harness inicial={efeitosParaFormulario({ suporte: { restaura: { fixo: 5, energias: ['mana'] } } })} onForm={(f) => { ultimo = f; }} />);
        fireEvent.change(screen.getByLabelText('Energia fixa'), { target: { value: '' } });
        expect(ultimo.suporte.restaura.fixo).toBe(0);
    });
});
