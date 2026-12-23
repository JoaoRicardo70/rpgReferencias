import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, act, cleanup, fireEvent } from '@testing-library/react';

const inst = vi.hoisted(() => ({
    podeInstalar: vi.fn(), pedirInstalacao: vi.fn(), acabouDeInstalar: vi.fn(), assinarInstalacao: vi.fn(), ouvinte: null,
}));
vi.mock('../../services/instalarApp', () => inst);

import SecaoCelular from './SecaoCelular';
import { lerConfig, restaurarConfig, PADROES_CONFIG } from '../../core/configuracoes';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';

let permissao; let criadas; let pedir;
const comoAparelho = (ua) => vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua);
const comoApp = () => { window.matchMedia = () => ({ matches: true }); };
const montar = (config = PADROES_CONFIG) => render(<SecaoCelular config={config} />);
const clicar = async (nome) => act(async () => { fireEvent.click(screen.getByRole('button', { name: nome })); });
const botao = (nome) => screen.queryByRole('button', { name: nome });
let matchOriginal;

beforeEach(() => {
    matchOriginal = window.matchMedia;
    window.matchMedia = () => ({ matches: false });
    permissao = 'default'; criadas = [];
    pedir = vi.fn(async () => { permissao = 'granted'; return 'granted'; });
    window.Notification = class {
        static get permission() { return permissao; }
        static requestPermission() { return pedir(); }
        constructor(titulo) { criadas.push(titulo); }
    };
    inst.podeInstalar.mockReset().mockReturnValue(false);
    inst.acabouDeInstalar.mockReset().mockReturnValue(false);
    inst.pedirInstalacao.mockReset().mockResolvedValue('accepted');
    inst.assinarInstalacao.mockReset().mockImplementation((fn) => { inst.ouvinte = fn; return () => { inst.ouvinte = null; }; });
    localStorage.clear(); restaurarConfig();
});
afterEach(() => { cleanup(); window.matchMedia = matchOriginal; delete window.Notification; vi.restoreAllMocks(); });

describe('SecaoCelular', () => {
    it('iPhone sem instalar: passos do Safari e aviso no lugar das notificacoes', () => {
        comoAparelho(IPHONE); montar();
        expect(screen.getByText(/Adicionar à Tela de Início/)).toBeTruthy();
        expect(screen.getByText(/No iPhone, instale o app/)).toBeTruthy();
        expect(botao(/Ativar notificações/)).toBeNull();
        expect(screen.queryByRole('checkbox')).toBeNull();
    });
    it('iPhone aberto como app: sem passos, com botao de ativar', () => {
        comoAparelho(IPHONE); comoApp(); montar();
        expect(screen.getByText(/usando o app instalado/)).toBeTruthy();
        expect(screen.queryByText(/Adicionar à Tela de Início/)).toBeNull();
        expect(botao(/Ativar notificações/)).toBeTruthy();
    });
    it('Android com instalacao disponivel: botao instala e confirma', async () => {
        comoAparelho(ANDROID); inst.podeInstalar.mockReturnValue(true); montar();
        expect(screen.queryByText(/toque no menu/)).toBeNull();
        await clicar('📲 Instalar app');
        expect(inst.pedirInstalacao).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('status').textContent).toContain('Instalado');
    });
    it('instalacao cancelada mostra aviso', async () => {
        comoAparelho(ANDROID); inst.podeInstalar.mockReturnValue(true); inst.pedirInstalacao.mockResolvedValue('dismissed'); montar();
        await clicar('📲 Instalar app');
        expect(screen.getByRole('status').textContent).toContain('cancelada');
    });
    it('Android sem oferta: passos do Chrome; o botao aparece quando o aviso chega e some ao instalar', () => {
        comoAparelho(ANDROID); montar();
        expect(screen.getByText(/toque no menu/)).toBeTruthy();
        expect(botao('📲 Instalar app')).toBeNull();
        inst.podeInstalar.mockReturnValue(true);
        act(() => inst.ouvinte());
        expect(botao('📲 Instalar app')).toBeTruthy();
        inst.podeInstalar.mockReturnValue(false); inst.acabouDeInstalar.mockReturnValue(true);
        act(() => inst.ouvinte());
        expect(botao('📲 Instalar app')).toBeNull();
        expect(screen.getByText(/usando o app instalado/)).toBeTruthy();
    });
    it('ativar chama requestPermission, manda a de teste e troca para "Testar"', async () => {
        comoAparelho(ANDROID); montar();
        await clicar(/Ativar notificações/);
        expect(pedir).toHaveBeenCalledTimes(1);
        expect(criadas).toEqual(['💠 Sexta-Feira']);
        expect(screen.getByRole('status').textContent).toContain('Notificações ligadas');
        await clicar('Testar');
        expect(criadas).toHaveLength(2);
    });
    it('negada: explica como liberar', async () => {
        pedir = vi.fn(async () => { permissao = 'denied'; return 'denied'; });
        comoAparelho(ANDROID); montar();
        await clicar(/Ativar notificações/);
        expect(screen.getByRole('status').textContent).toContain('bloqueou');
        expect(screen.getByText(/Bloqueadas no navegador/)).toBeTruthy();
        expect(criadas).toEqual([]);
    });
    it('sem suporte a notificacoes', () => {
        delete window.Notification; comoAparelho(ANDROID); montar();
        expect(screen.getByText(/não mostra notificações/)).toBeTruthy();
    });
    it('os interruptores refletem e salvam a configuracao', () => {
        comoAparelho(ANDROID); montar();
        const [sexta, recados] = screen.getAllByRole('checkbox');
        expect(sexta.checked && recados.checked).toBe(true);
        fireEvent.click(sexta);
        expect(lerConfig().notificarSexta).toBe(false);
        expect(lerConfig().notificarRecados).toBe(true);
        fireEvent.click(recados);
        expect(lerConfig().notificarRecados).toBe(false);
    });
});
