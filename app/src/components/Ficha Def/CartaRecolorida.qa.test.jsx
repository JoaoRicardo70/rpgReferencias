import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { CamadasCarta, EditorCoresCarta, EditorCoresBarras, ehMolduraCarta, URL_CARTA_PRATA } from './CartaRecolorida';
import { PADRAO_CARTA } from '../../core/aparenciaGrimorio';

afterEach(cleanup);

describe('ehMolduraCarta', () => {
    it('só a url da Carta (prata)', () => {
        expect(URL_CARTA_PRATA).toBeTruthy();
        expect(ehMolduraCarta(URL_CARTA_PRATA)).toBe(true);
        [undefined, null, '', '/molduras/outra.webp'].forEach(u => expect(ehMolduraCarta(u)).toBe(false));
    });
});

describe('CamadasCarta', () => {
    it.each([null, undefined, {}, { ...PADRAO_CARTA }])('sem personalização não desenha nada (%j)', (carta) => {
        const { container } = render(<CamadasCarta carta={carta} />);
        expect(container.innerHTML).toBe('');
    });
    it('metal trocado: metal, estrelas e letras, sem painel', () => {
        const { container } = render(<CamadasCarta carta={{ metal: 'ouro' }} />);
        expect(container.querySelector('.carta-camada-metal')).toBeTruthy();
        expect(container.querySelector('.carta-camada-estrelas')).toBeTruthy();
        expect(container.querySelector('.carta-camada-letras')).toBeTruthy();
        expect(container.querySelector('.carta-camada-painel')).toBeNull();
    });
    it('moldura própria adiciona o painel e todos os arquivos referenciados existem em public/', () => {
        const { container } = render(<CamadasCarta carta={{ moldura: 'propria' }} />);
        expect(container.querySelector('.carta-camada-painel')).toBeTruthy();
        const imgs = [...container.querySelectorAll('img')];
        expect(imgs).toHaveLength(4);
        imgs.forEach(i => expect(fs.existsSync(path.join(process.cwd(), 'public', i.getAttribute('src')))).toBe(true));
    });
});

describe('EditorCoresCarta', () => {
    const montar = (carta = null) => { const onChange = vi.fn(); render(<EditorCoresCarta carta={carta} onChange={onChange} />); return onChange; };
    const ultimo = (fn) => fn.mock.calls.at(-1)[0];

    it('padrão marcado: Clássica, Prata e estrelas Metal', () => {
        montar();
        ['Clássica', 'Prata', 'Metal'].forEach(n => expect(screen.getByRole('button', { name: n }).getAttribute('aria-pressed')).toBe('true'));
    });
    it('cada controle envia a carta completa com só o campo mudado', () => {
        const fn = montar({ metal: 'ouro' });
        const base = { ...PADRAO_CARTA, metal: 'ouro' };
        fireEvent.click(screen.getByRole('button', { name: 'Moldura Carmesim' }));
        expect(ultimo(fn)).toEqual({ ...base, moldura: 'propria', corPropria: '#D9534F' });
        fireEvent.click(screen.getByRole('button', { name: 'Ônix' }));
        expect(ultimo(fn)).toEqual({ ...base, metal: 'onix' });
        fireEvent.click(screen.getByRole('button', { name: 'Brancas' }));
        expect(ultimo(fn)).toEqual({ ...base, estrelas: 'brancas' });
        fireEvent.change(screen.getByLabelText('Cor livre da moldura'), { target: { value: '#102030' } });
        expect(ultimo(fn)).toEqual({ ...base, moldura: 'propria', corPropria: '#102030' });
        fireEvent.change(screen.getByLabelText('Cor livre do metal'), { target: { value: '#405060' } });
        expect(ultimo(fn)).toEqual({ ...base, metal: 'livre', metalLivre: '#405060' });
        fireEvent.change(screen.getByLabelText('Cor livre das estrelas'), { target: { value: '#708090' } });
        expect(ultimo(fn)).toEqual({ ...base, estrelas: 'propria', estrelaLivre: '#708090' });
    });
    it('avisa quando as estrelas foram clareadas', () => {
        montar({ estrelas: 'propria', estrelaLivre: '#000000' });
        expect(screen.getByText('Estrelas · clareadas para aparecer')).toBeTruthy();
    });
});

describe('EditorCoresBarras', () => {
    it('muda uma barra preservando as outras e restaurar envia {}', () => {
        const onChange = vi.fn();
        render(<EditorCoresBarras coresBarras={{ vida: '#111111' }} onChange={onChange} />);
        const grupo = screen.getByRole('group', { name: 'Cores das barras' });
        expect(grupo.querySelectorAll('input[type="color"]')).toHaveLength(5);
        fireEvent.change(within(grupo).getByLabelText('Cor da barra de Mana'), { target: { value: '#222222' } });
        expect(onChange).toHaveBeenLastCalledWith({ vida: '#111111', mana: '#222222' });
        fireEvent.click(screen.getByRole('button', { name: 'Voltar às cores originais' }));
        expect(onChange).toHaveBeenLastCalledWith({});
    });
    it('sem coresBarras mostra os padrões', () => {
        render(<EditorCoresBarras coresBarras={null} onChange={() => {}} />);
        expect(screen.getByLabelText('Cor da barra de Vida').value).toBe('#ff0000');
    });
});
