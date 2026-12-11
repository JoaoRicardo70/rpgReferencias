import { describe, it, expect, vi, beforeEach } from 'vitest';
import { sugerirObstaculos } from './detectarObstaculos';
import { lerImagensComIA } from './lerImagemIA';
import { PROMPT_DETECTAR_OBSTACULOS } from '../core/obstaculos';

vi.mock('./lerImagemIA', () => ({ lerImagensComIA: vi.fn() }));

const IMG = { nome: 'mapa', mimeType: 'image/jpeg', data: 'QUJD' };

describe('sugerirObstaculos', () => {
    beforeEach(() => vi.clearAllMocks());

    it('prepara a imagem, manda para a IA e devolve as marcas', async () => {
        const prepararImagem = vi.fn(async () => IMG);
        lerImagensComIA.mockResolvedValue('ok {"obstaculos":[{"tipo":"duro","nome":"Torre","altura":30,"caixa":[0,0,34,34]}]}');
        const r = await sugerirObstaculos({ url: 'u.png', chave: 'K', modelo: 'm', prepararImagem });
        expect(prepararImagem).toHaveBeenCalledWith('u.png');
        expect(lerImagensComIA).toHaveBeenCalledWith({ chave: 'K', modelo: 'm', prompt: PROMPT_DETECTAR_OBSTACULOS, imagens: [IMG] });
        expect(r).toEqual({ '0_0': { t: 'duro', h: 30, n: 'Torre' } });
    });
    it('imagem que nao abre: propaga o erro e nao chama a IA', async () => {
        await expect(sugerirObstaculos({ url: 'x', chave: 'K', prepararImagem: async () => { throw new Error('não abriu'); } })).rejects.toThrow('não abriu');
        expect(lerImagensComIA).not.toHaveBeenCalled();
    });
    it('falha da IA e propagada', async () => {
        lerImagensComIA.mockRejectedValue(new Error('cota estourada'));
        await expect(sugerirObstaculos({ url: 'x', chave: 'K', prepararImagem: async () => IMG })).rejects.toThrow('cota estourada');
    });
    it('resposta fora do formato vira Error legivel', async () => {
        lerImagensComIA.mockResolvedValue('desculpe, não consegui');
        await expect(sugerirObstaculos({ url: 'x', chave: 'K', prepararImagem: async () => IMG })).rejects.toThrow(/formato esperado/);
    });
});
