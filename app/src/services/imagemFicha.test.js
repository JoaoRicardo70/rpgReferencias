// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { imagemParaFicha, imagemParaCenario, LIMITE_IMAGEM_FICHA, LIMITE_GIF_BYTES, LIMITE_IMAGEM_CENARIO } from './imagemFicha';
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

describe('imagemParaCenario', () => {
    const GIF_MAX = 500000;
    // Maior quantidade de bytes cujo data URL WEBP (23 caracteres de prefixo + 4 a cada 3 bytes) cabe no teto.
    const CABE = Math.floor((LIMITE_IMAGEM_CENARIO - 23) / 4) * 3;
    const erroDe = (promessa) => promessa.then(() => { throw new Error('deveria ter recusado'); }, (e) => e);

    it('o teto do cenario e 700000 caracteres, maior que o da ficha', () => {
        expect(LIMITE_IMAGEM_CENARIO).toBe(700000);
        expect(LIMITE_IMAGEM_CENARIO).toBeGreaterThan(LIMITE_IMAGEM_FICHA);
    });
    it.each(['image/png', 'image/jpeg', 'image/webp', 'IMAGE/PNG'])('aceita %s e devolve data URL', async (tipo) => {
        await expect(imagemParaCenario(arquivo(tipo))).resolves.toMatch(/^data:image\/(png|jpeg|webp);base64,/i);
        expect(reduzirImagem).toHaveBeenCalledTimes(1);
    });
    it.each(['image/svg+xml', 'image/bmp', 'text/plain', 'video/mp4', ''])('recusa o tipo "%s" com mensagem para o jogador', async (tipo) => {
        const erro = await erroDe(imagemParaCenario(arquivo(tipo)));
        expect(erro).toBeInstanceOf(Error);
        expect(erro.paraJogador).toBe(true);
        expect(erro.message).toBe('Escolha uma imagem PNG, JPG, GIF ou WEBP.');
        expect(reduzirImagem).not.toHaveBeenCalled();
    });
    it.each([undefined, null])('recusa arquivo ausente (%s) com mensagem para o jogador', async (ausente) => {
        const erro = await erroDe(imagemParaCenario(ausente));
        expect(erro.paraJogador).toBe(true);
        expect(erro.message).toContain('PNG');
    });
    it('GIF de 500 KB vai inteiro, sem reduzir, mesmo acima do limite de GIF da ficha', async () => {
        const url = await imagemParaCenario(arquivo('image/gif', GIF_MAX));
        expect(url).toMatch(/^data:image\/gif;base64,/);
        expect(url.length).toBeLessThanOrEqual(LIMITE_IMAGEM_CENARIO);
        expect(reduzirImagem).not.toHaveBeenCalled();
    });
    it('GIF acima de 500 KB e recusado com mensagem para o jogador', async () => {
        const erro = await erroDe(imagemParaCenario(arquivo('image/gif', GIF_MAX + 1)));
        expect(erro.paraJogador).toBe(true);
        expect(erro.message).toBe('GIF muito grande: o máximo é 500 KB.');
        expect(reduzirImagem).not.toHaveBeenCalled();
    });
    it('a ficha continua informando o proprio limite de GIF (220 KB)', async () => {
        const erro = await erroDe(imagemParaFicha(arquivo('image/gif', LIMITE_GIF_BYTES + 1)));
        expect(erro.paraJogador).toBe(true);
        expect(erro.message).toBe('GIF muito grande: o máximo é 220 KB.');
    });
    it('para na primeira tentativa quando ja cabe', async () => {
        const original = arquivo('image/png');
        await imagemParaCenario(original);
        expect(reduzirImagem.mock.calls).toEqual([[original, { ladoMax: 1600, qualidade: 0.82 }]]);
    });
    it('reduz em quatro passos, sempre a partir do original, ate caber', async () => {
        const pesado = arquivo('image/webp', CABE + 1);
        reduzirImagem
            .mockResolvedValueOnce(pesado)
            .mockResolvedValueOnce(pesado)
            .mockResolvedValueOnce(pesado)
            .mockResolvedValueOnce(arquivo('image/webp', 100));
        const original = arquivo('image/png');
        const url = await imagemParaCenario(original);
        expect(url.length).toBeLessThan(200);
        expect(reduzirImagem.mock.calls.map(c => c[1])).toEqual([
            { ladoMax: 1600, qualidade: 0.82 },
            { ladoMax: 1600, qualidade: 0.65 },
            { ladoMax: 1200, qualidade: 0.65 },
            { ladoMax: 900, qualidade: 0.6 },
        ]);
        expect(reduzirImagem.mock.calls.every(c => c[0] === original)).toBe(true);
    });
    it('data URL encostado no teto e aceito na primeira tentativa', async () => {
        const url = await imagemParaCenario(arquivo('image/webp', CABE));
        expect(url.length).toBeLessThanOrEqual(LIMITE_IMAGEM_CENARIO);
        expect(url.length).toBeGreaterThan(LIMITE_IMAGEM_CENARIO - 4);
        expect(reduzirImagem).toHaveBeenCalledTimes(1);
    });
    it('se nunca couber, recusa por peso depois das quatro tentativas', async () => {
        const erro = await erroDe(imagemParaCenario(arquivo('image/webp', CABE + 1)));
        expect(erro.paraJogador).toBe(true);
        expect(erro.message).toBe('Essa imagem é pesada demais. Tente uma menor.');
        expect(reduzirImagem).toHaveBeenCalledTimes(4);
    });
    it('falha inesperada na reducao nao e marcada como mensagem para o jogador', async () => {
        reduzirImagem.mockRejectedValueOnce(new Error('canvas quebrou'));
        const erro = await erroDe(imagemParaCenario(arquivo('image/png')));
        expect(erro.message).toBe('canvas quebrou');
        expect(erro.paraJogador).toBeUndefined();
    });
});
