import { describe, it, expect, vi, beforeEach } from 'vitest';

const toJpeg = vi.hoisted(() => vi.fn());
vi.mock('html-to-image', () => ({ toJpeg }));

import { capturarTela, ID_ESTILO_FOTO } from './capturaTela';
import { ficaForaDaFoto } from '../core/visaoSexta';

const URL_OK = 'data:image/jpeg;base64,AAAAAAAAAAAAAAAAAAAAAAAA';

describe('📸 foto da tela com animações de entrada (caderno "folhear", .fade-in)', () => {
    beforeEach(() => { toJpeg.mockReset(); document.getElementById(ID_ESTILO_FOTO)?.remove(); });

    it('antes da foto, põe DENTRO do body a regra que desliga animações só na cópia (foreignObject)', async () => {
        let estiloDurante = null;
        toJpeg.mockImplementation(async (raiz) => { estiloDurante = raiz.querySelector(`#${ID_ESTILO_FOTO}`); return URL_OK; });
        const r = await capturarTela();
        expect(r.imagens).toHaveLength(1);
        expect(estiloDurante).not.toBeNull();
        expect(estiloDurante.textContent).toMatch(/foreignObject \*/);
        expect(estiloDurante.textContent).toMatch(/animation: none !important/);
    });
    it('a regra entra na cópia: o filtro da foto não a tira', async () => {
        toJpeg.mockResolvedValue(URL_OK);
        await capturarTela();
        expect(ficaForaDaFoto(document.getElementById(ID_ESTILO_FOTO))).toBe(false);
    });
    it('várias fotos usam uma regra só', async () => {
        toJpeg.mockResolvedValue(URL_OK);
        await capturarTela();
        await capturarTela();
        await capturarTela();
        expect(document.querySelectorAll(`#${ID_ESTILO_FOTO}`)).toHaveLength(1);
    });
});
