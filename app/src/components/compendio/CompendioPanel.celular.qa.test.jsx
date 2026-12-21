import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, afterEach } from 'vitest';
import CompendioPanel from './CompendioPanel';

afterEach(cleanup);

describe('CompendioPanel: ganchos de layout para celular', () => {
    it('renderiza menu, lista e conteudo', () => {
        const { container } = render(<CompendioPanel />);
        expect(container.querySelector('.compendio-panel')).not.toBeNull();
        expect(container.querySelector('.compendio-menu')).not.toBeNull();
        expect(container.querySelector('.compendio-menu-lista')).not.toBeNull();
        expect(container.querySelector('.compendio-conteudo')).not.toBeNull();
    });
    it('os seis botoes do menu ficam dentro de .compendio-menu-lista', () => {
        const { container } = render(<CompendioPanel />);
        const lista = container.querySelector('.compendio-menu-lista');
        expect(lista.querySelectorAll('button')).toHaveLength(6);
        expect(container.querySelectorAll('.compendio-menu button')).toHaveLength(6);
    });
    it('o conteudo fica fora do menu', () => {
        const { container } = render(<CompendioPanel />);
        expect(container.querySelector('.compendio-menu .compendio-conteudo')).toBeNull();
    });
    it('className extra e preservado junto de compendio-panel', () => {
        const { container } = render(<CompendioPanel className="extra" />);
        expect(container.querySelector('.compendio-panel.extra')).not.toBeNull();
    });
    it('com filhos, nao renderiza menu nem conteudo padrao', () => {
        const { container } = render(<CompendioPanel><span>x</span></CompendioPanel>);
        expect(container.querySelector('.compendio-menu')).toBeNull();
    });
});
