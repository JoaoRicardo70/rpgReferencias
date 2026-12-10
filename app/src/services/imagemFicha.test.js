// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { imagemParaFicha, LIMITE_IMAGEM_FICHA, LIMITE_GIF_BYTES } from './imagemFicha';
import { reduzirImagem } from './midia-sync';

vi.mock('./midia-sync', () => ({ reduzirImagem: vi.fn(async (a) => a) }));

const arquivo = (tipo, bytes = 10) => new File([new Uint8Array(bytes)], 'x', { type: tipo });

beforeEach(() => { vi.clearAllMocks(); reduzirImagem.mockImplementation(async (a) => a); });

describe('imagemParaFicha', () => {
    it.each(['image/png', 'image/jpeg', 'image/webp'])('aceita %s e devolve data URL', async (tipo) => {
        await expect(imagemParaFicha(arquivo(tipo))).resolves.toMatch(new RegExp(`^data:${tipo};base64,`));
    });
    it.each(['image/svg+xml', 'text/plain', 'video/mp4', ''])('recusa o tipo "%s"', async (tipo) => {
        await expect(imagemParaFicha(arquivo(tipo))).rejects.toThrow('PNG, JPG, GIF ou WEBP');
        expect(reduzirImagem).not.toHaveBeenCalled();
    });
    it('recusa arquivo ausente', async () => {
        await expect(imagemParaFicha(undefined)).rejects.toThrow('PNG');
    });
    it('GIF pequeno vai inteiro, sem reduzir', async () => {
        await expect(imagemParaFicha(arquivo('image/gif'))).resolves.toMatch(/^data:image\/gif/);
        expect(reduzirImagem).not.toHaveBeenCalled();
    });
    it('GIF no limite passa; acima e recusado', async () => {
        await expect(imagemParaFicha(arquivo('image/gif', LIMITE_GIF_BYTES))).resolves.toMatch(/^data:image\/gif/);
        await expect(imagemParaFicha(arquivo('image/gif', LIMITE_GIF_BYTES + 1))).rejects.toThrow('GIF muito grande');
    });
    it('tenta tamanhos menores ate caber', async () => {
        reduzirImagem
            .mockResolvedValueOnce(arquivo('image/webp', LIMITE_IMAGEM_FICHA))
            .mockResolvedValueOnce(arquivo('image/webp', 100));
        const url = await imagemParaFicha(arquivo('image/png'));
        expect(url.length).toBeLessThanOrEqual(LIMITE_IMAGEM_FICHA);
        expect(reduzirImagem.mock.calls.map(c => c[1].ladoMax)).toEqual([640, 480]);
    });
    it('se nunca couber, lanca erro apos 3 tentativas', async () => {
        await expect(imagemParaFicha(arquivo('image/png', LIMITE_IMAGEM_FICHA))).rejects.toThrow('pesada demais');
        expect(reduzirImagem).toHaveBeenCalledTimes(3);
    });
});
