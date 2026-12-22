import { describe, it, expect, vi } from 'vitest';
import { executarFerramenta } from './sextaFeiraFerramentas';

const estado = (over = {}) => ({ meuNome: 'Ana', isMestre: false, minhaFicha: {}, personagens: { Bruno: {} }, ...over });
const carregar = () => vi.fn().mockResolvedValue({ texto: '# A\nx\n# B\ny\n# C\nz' });
const ler = (args, e, carregarFichaReferencia) => executarFerramenta('ler_ficha_referencia', args, e, { carregarFichaReferencia });

describe('ler_ficha_referencia', () => {
    it.each([{}, { alvo: '' }, { alvo: 'ana' }, { alvo: '  ANA ' }])('própria ficha (%j)', async (args) => {
        const c = carregar();
        const r = await ler(args, estado(), c);
        expect(c).toHaveBeenCalledWith('Ana');
        expect(r).toMatchObject({ alvo: 'Ana', total: 3 });
    });
    it('outra caixa sem ficha carregada ainda mapeia para meuNome', async () => {
        const c = carregar();
        await ler({ alvo: 'aNa' }, estado({ minhaFicha: null }), c);
        expect(c).toHaveBeenCalledWith('Ana');
    });
    it.each(['Bruno', 'bru', 'Desconhecido'])('jogador não lê %s', async (alvo) => {
        const c = carregar();
        expect((await ler({ alvo }, estado(), c)).erro).toMatch(/própria/);
        expect(c).not.toHaveBeenCalled();
    });
    it('Mestre lê de outro, e repassa secao', async () => {
        const c = carregar();
        const r = await ler({ alvo: 'bruno', secao: 'B' }, estado({ isMestre: true }), c);
        expect(c).toHaveBeenCalledWith('Bruno');
        expect(r.alvo).toBe('Bruno');
    });
    it.each([null, {}, { texto: '' }])('sem ficha (%j) diz onde guardar', async (reg) => {
        const r = await ler({}, estado(), vi.fn().mockResolvedValue(reg));
        expect(r.erro).toContain('Ficha de referência');
        expect(r.erro).toContain('Config');
    });
    it('sem carregador e carregador que falha devolvem erro', async () => {
        expect((await ler({}, estado())).erro).toMatch(/indisponível/);
        expect((await ler({}, estado(), vi.fn().mockRejectedValue(new Error('rede')))).erro).toBeTruthy();
    });
});

describe('memorizar_fato longo', () => {
    const gravar = async (n) => {
        const memorizar = vi.fn().mockResolvedValue(true);
        const r = await executarFerramenta('memorizar_fato', { texto: 'a'.repeat(n) }, estado({ isMestre: true }), { memorizar });
        return { r, texto: memorizar.mock.calls[0][0].texto };
    };
    it('501: guarda 500 e avisa', async () => {
        const { r, texto } = await gravar(501);
        expect(texto).toHaveLength(500);
        expect(r.aviso).toContain('500');
    });
    it('500: sem aviso', async () => {
        expect((await gravar(500)).r.aviso).toBeUndefined();
    });
});
