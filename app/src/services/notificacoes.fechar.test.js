import { describe, it, expect, afterEach, vi } from 'vitest';
import { fecharNotificacoes } from './notificacoes';

afterEach(() => { delete navigator.serviceWorker; });

describe('🔕 fecharNotificacoes', () => {
    it('fecha só as notificações com a tag pedida', async () => {
        const a = { close: vi.fn() }; const b = { close: vi.fn() };
        const getNotifications = vi.fn(async () => [a, b]);
        Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve({ getNotifications }) } });
        await fecharNotificacoes('rpg-vez');
        expect(getNotifications).toHaveBeenCalledWith({ tag: 'rpg-vez' });
        expect(a.close).toHaveBeenCalled();
        expect(b.close).toHaveBeenCalled();
    });
    it('sem service worker (ou se ele falhar) não quebra', async () => {
        await expect(fecharNotificacoes('x')).resolves.toBeUndefined();
        Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve({ getNotifications: async () => { throw new Error('x'); } }) } });
        await expect(fecharNotificacoes('x')).resolves.toBeUndefined();
    });
});
