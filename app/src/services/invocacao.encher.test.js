import { describe, it, expect, vi } from 'vitest';
vi.mock('./firebase-config', () => ({ db: null }));
import { encherVitais } from './invocacao';
import { fichaPadrao } from '../stores/useStore';
import { getTetoExibidoComFator } from '../core/vitals';

describe('encherVitais', () => {
    it('põe Vida e energias no máximo da ficha (com o teto)', () => {
        const f = JSON.parse(JSON.stringify(fichaPadrao));
        f.vida.atual = 0; f.mana.atual = 0;
        encherVitais(f);
        expect(f.vida.atual).toBeGreaterThan(0);
        expect(f.vida.atual).toBeCloseTo(getTetoExibidoComFator('vida', f), 0);
        expect(f.mana.atual).toBeGreaterThan(0);
        expect(Number.isFinite(f.aura.atual)).toBe(true);
    });
});
