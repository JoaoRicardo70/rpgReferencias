import { describe, it, expect } from 'vitest';
import { CATALOGO_FORCA, tecnicaDaForca } from './forcaCatalogo';

describe('QA catálogo da Força v2', () => {
    it('309 técnicas, ids únicos', () => {
        expect(CATALOGO_FORCA).toHaveLength(309);
        expect(new Set(CATALOGO_FORCA.map(t => t.id)).size).toBe(309);
    });
    it('Relâmpago da Força Vermelho existe', () => {
        expect(tecnicaDaForca('sombrio-relampago-da-forca-vermelho')).toMatchObject({ lado: 'sombrio', custo: { min: 60, max: 60 } });
    });
    it.each([
        ['luz-ruptura-da-forca', 'Ruptura/Corte da Força'],
        ['sombrio-turbilhao-da-forca', 'Turbilhão/Maelstrom da Força'],
        ['neutro-duplicata', 'Doppelgänger / Duplicata'],
    ])('o id antigo %s continua com o nome %s', (id, nome) => {
        expect(tecnicaDaForca(id)?.nome).toBe(nome);
    });
});
