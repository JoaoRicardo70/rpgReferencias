import React from 'react';
import { render, cleanup, screen } from '@testing-library/react';
import { describe, it, expect, afterEach } from 'vitest';
import FichaTecnica from './FichaTecnica';

afterEach(cleanup);

describe('FichaTecnica', () => {
    it('renderiza blocos como dl/dt/dd com a dica no title', () => {
        const { container } = render(<FichaTecnica blocos={[{ rotulo: 'Dano', valor: '6d8' }, { rotulo: 'Custo', valor: '15%', dica: 'Energia' }]} />);
        const dts = [...container.querySelectorAll('dl dt')].map(n => n.textContent);
        const dds = [...container.querySelectorAll('dl dd')].map(n => n.textContent);
        expect(dts).toEqual(['Dano', 'Custo']);
        expect(dds).toEqual(['6d8', '15%']);
        expect(container.querySelectorAll('.ficha-tecnica-bloco')[1].getAttribute('title')).toBe('Energia');
    });
    it('sem blocos não renderiza o dl', () => {
        const { container } = render(<FichaTecnica />);
        expect(container.querySelector('dl')).toBeNull();
    });
    it('sem efeitos nem passivos mostra o texto vazio padrão e o rótulo Mecânica:', () => {
        render(<FichaTecnica />);
        expect(screen.getByText('Mecânica:')).toBeTruthy();
        expect(screen.getByText('Sem bônus matemático.')).toBeTruthy();
    });
    it('vazio customizado', () => {
        render(<FichaTecnica vazio="Sem efeito extra." />);
        expect(screen.getByText('Sem efeito extra.')).toBeTruthy();
    });
    it('efeitos viram chips e escondem o vazio', () => {
        const { container } = render(<FichaTecnica efeitos={['+10 Força', '+5 Agi']} />);
        expect(container.querySelectorAll('.ficha-tecnica-etiqueta').length).toBe(2);
        expect(container.querySelector('.ficha-tecnica-vazio')).toBeNull();
    });
    it('só passivos: sem vazio, chips com 🛡️ e classe passivo', () => {
        const { container } = render(<FichaTecnica passivos={['+3 Def']} />);
        const chip = container.querySelector('.ficha-tecnica-etiqueta.passivo');
        expect(chip.textContent).toBe('🛡️ +3 Def');
        expect(container.querySelector('.ficha-tecnica-vazio')).toBeNull();
    });
    it('estados aparecem sob "Aplica:" e somem quando vazios', () => {
        const { container, rerender } = render(<FichaTecnica estados={['🩸 Sangrando x2']} />);
        expect(screen.getByText('Aplica:')).toBeTruthy();
        expect(container.querySelector('.ficha-tecnica-etiqueta.estado').textContent).toBe('🩸 Sangrando x2');
        rerender(<FichaTecnica estados={[]} />);
        expect(screen.queryByText('Aplica:')).toBeNull();
    });
    it('regra especial só aparece com texto', () => {
        const { container, rerender } = render(<FichaTecnica regra="Ignora armadura." />);
        expect(container.querySelector('.ficha-tecnica-regra').textContent).toContain('📝 Regra especial: Ignora armadura.');
        rerender(<FichaTecnica regra="" />);
        expect(container.querySelector('.ficha-tecnica-regra')).toBeNull();
    });
});
