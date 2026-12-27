import { describe, it, expect, vi } from 'vitest';
import { ehAlvoSupremo, fichaDoSupremo, planejarCriacaoNoSupremo, planejarEdicaoNoSupremo, podeApagarModeloCriado, modelosVisiveis, ERRO_TIPO_SUPREMO, ERRO_SO_MESTRE_SUPREMO } from './supremoSexta.js';
import { executarFerramenta } from './sextaFeiraFerramentas.js';

const modelos = {
    mod_1: { id: 'mod_1', tipo: 'poder', criadoEm: 10, atualizadoEm: 10, item: { nome: 'Aura Livre', categoria: 'habilidade', custoPercentual: 5, id: 'orig7' } },
    mod_2: { id: 'mod_2', tipo: 'tecnica', criadoEm: 20, atualizadoEm: 20, item: { nome: 'Bola de Fogo', elemento: 'Fogo', dadosExtraQtd: 2, dadosExtraFaces: 10 } },
};

describe('supremoSexta', () => {
    it('ehAlvoSupremo', () => {
        ['Supremo', 'GRIMÓRIO SUPREMO', 'o grimório supremo', 'Registro', 'modelos', ' Modelos Genéricos '].forEach(n => expect(ehAlvoSupremo(n), n).toBe(true));
        ['', undefined, null, 'Ana', 'Supremo Rei', 'grimorio'].forEach(n => expect(ehAlvoSupremo(n), String(n)).toBe(false));
    });
    it('fichaDoSupremo separa por tipo e usa o id do modelo', () => {
        const f = fichaDoSupremo(modelos);
        expect(f.poderes.map(p => p.id)).toEqual(['mod_1']);
        expect(f.ataquesElementais.map(p => p.id)).toEqual(['mod_2']);
        expect(f.ehSupremo).toBe(true);
        expect(fichaDoSupremo(undefined).poderes).toEqual([]);
    });
    it('criação: magia vira tecnica, poder vira poder; tipo errado, vazio e duplicado falham', () => {
        const m = planejarCriacaoNoSupremo({ tipo: 'magia', objeto: { nome: 'Raio', id: 'x' }, modelos, agora: 99, sorteio: () => 0.5 });
        expect(m.modelo).toMatchObject({ tipo: 'tecnica', id: 'mod_99_500000', criadoEm: 99 });
        expect(m.modelo.item.id).toBeUndefined();
        expect(planejarCriacaoNoSupremo({ tipo: 'poder', objeto: { nome: 'Novo' }, modelos }).modelo.tipo).toBe('poder');
        expect(planejarCriacaoNoSupremo({ tipo: 'item', objeto: { nome: 'x' }, modelos }).erro).toBe(ERRO_TIPO_SUPREMO);
        expect(planejarCriacaoNoSupremo({ tipo: 'magia', objeto: null, modelos }).ok).toBe(false);
        expect(planejarCriacaoNoSupremo({ tipo: 'magia', objeto: { nome: ' bola de fogo ' }, modelos }).erro).toMatch(/Já existe/);
    });
    it('edição mantém o id do modelo e o item gravado não leva o id de mentira', () => {
        const r = planejarEdicaoNoSupremo({ campo: 'poderes', id: 'mod_1', valores: { custoPercentual: 9 }, chaves: ['custoPercentual'], modelos, agora: 500 });
        expect(r.modelo).toMatchObject({ id: 'mod_1', criadoEm: 10, atualizadoEm: 500 });
        expect(r.modelo.item.custoPercentual).toBe(9);
        expect(r.modelo.item.id).not.toBe('mod_1');
        const t = planejarEdicaoNoSupremo({ campo: 'ataquesElementais', id: 'mod_2', valores: { dadosExtraQtd: 4 }, chaves: ['dadosExtraQtd'], modelos });
        expect(t.modelo.item.id).toBeUndefined();
        expect(t.anterior.item.dadosExtraQtd).toBe(2);
    });
    it('edição: modelo sumido ou campo errado = null', () => {
        expect(planejarEdicaoNoSupremo({ campo: 'poderes', id: 'mod_9', valores: {}, chaves: [], modelos })).toBeNull();
        expect(planejarEdicaoNoSupremo({ campo: 'ataquesElementais', id: 'mod_1', valores: {}, chaves: [], modelos })).toBeNull();
    });
    it('podeApagarModeloCriado exige o mesmo criadoEm', () => {
        expect(podeApagarModeloCriado(modelos, { modeloId: 'mod_1', criadoEm: 10 })).toBe(true);
        expect(podeApagarModeloCriado(modelos, { modeloId: 'mod_1', criadoEm: 11 })).toBe(false);
        expect(podeApagarModeloCriado(modelos, { modeloId: 'mod_9', criadoEm: 10 })).toBe(false);
        expect(podeApagarModeloCriado(null, { modeloId: 'mod_1', criadoEm: 10 })).toBe(false);
        expect(podeApagarModeloCriado(modelos, null)).toBe(false);
    });
    it('modelosVisiveis', () => {
        const registro = { modelos, liberacoes: { modelo__mod_2: { para: { Ana: true } } } };
        expect(modelosVisiveis(registro, { isMestre: true })).toHaveLength(2);
        expect(modelosVisiveis(registro, { meuNome: 'Ana' }).map(m => m.id)).toEqual(['mod_2']);
        expect(modelosVisiveis(registro, { meuNome: 'Bia' })).toEqual([]);
        expect(modelosVisiveis(null)).toEqual([]);
    });
});

describe('executarFerramenta com alvo Supremo', () => {
    const ficha = { bio: {}, poderes: [], ataquesElementais: [], inventario: [], vida: { base: 5000000, atual: 5000000 } };
    const est = (o = {}) => ({ meuNome: 'Mestre', isMestre: true, minhaFicha: ficha, personagens: {}, ...o });
    const ctx = () => ({ registrarProposta: vi.fn(async () => 'p1'), carregarRegistro: vi.fn(async () => ({ modelos })) });
    const magia = { nome: 'Lança Gélida', elemento: 'Gelo', dadosExtraQtd: 2, dadosExtraFaces: 10, alvo: 'Supremo' };

    it('só o Mestre, sem nem ler o registro', async () => {
        const c = ctx();
        const r = await executarFerramenta('propor_magia', magia, est({ isMestre: false, meuNome: 'Ana' }), c);
        expect(r.erro).toBe(ERRO_SO_MESTRE_SUPREMO);
        expect(c.carregarRegistro).not.toHaveBeenCalled();
        expect((await executarFerramenta('ver_item_da_ficha', { tipo: 'magia', item: 'Bola de Fogo', nome: 'Supremo' }, est({ isMestre: false }), c)).erro).toBe(ERRO_SO_MESTRE_SUPREMO);
    });
    it('sem carregarRegistro ou com falha: erro e nenhuma proposta', async () => {
        const c = ctx();
        expect((await executarFerramenta('propor_magia', magia, est(), { registrarProposta: c.registrarProposta })).erro).toBeTruthy();
        expect((await executarFerramenta('propor_magia', magia, est(), { ...c, carregarRegistro: async () => { throw new Error(); } })).erro).toBeTruthy();
        expect(c.registrarProposta).not.toHaveBeenCalled();
    });
    it('propor_magia cria cartão com destino supremo', async () => {
        const c = ctx();
        const r = await executarFerramenta('propor_magia', magia, est(), c);
        expect(r.erro).toBeUndefined();
        expect(c.registrarProposta.mock.calls[0][0]).toMatchObject({ tipo: 'magia', destino: 'supremo', alvo: 'Grimório Supremo' });
    });
    it('editar acha o modelo', async () => {
        const c = ctx();
        const r = await executarFerramenta('propor_magia', { alvo: 'Supremo', editar: 'Bola de Fogo', dadosExtraQtd: 4 }, est(), c);
        expect(r.erro).toBeUndefined();
        expect(c.registrarProposta.mock.calls[0][0]).toMatchObject({ destino: 'supremo', edicao: { id: 'mod_2', campo: 'ataquesElementais' } });
    });
    it('duplicado, item e habilidades internas são recusados', async () => {
        const c = ctx();
        expect((await executarFerramenta('propor_magia', { ...magia, nome: 'Bola de Fogo' }, est(), c)).erro).toMatch(/Já existe o modelo/);
        expect((await executarFerramenta('propor_item', { nome: 'Espada', tipo: 'arma', alvo: 'Supremo' }, est(), c)).erro).toBe(ERRO_TIPO_SUPREMO);
        const hab = [{ nome: 'Sub', descricao: 'x' }];
        expect((await executarFerramenta('propor_habilidade', { nome: 'Olho', categoria: 'ocular', alvo: 'Supremo', habilidades: hab }, est(), c)).erro).toMatch(/não entram/);
        expect((await executarFerramenta('propor_habilidade', { alvo: 'Supremo', editar: 'Aura Livre', habilidades: hab }, est(), c)).erro).toMatch(/não entram/);
        expect(c.registrarProposta).not.toHaveBeenCalled();
    });
    it('jogador cria um poder chamado "Supremo" para si', async () => {
        const c = ctx();
        const r = await executarFerramenta('propor_habilidade', { nome: 'Supremo', categoria: 'habilidade' }, est({ isMestre: false, meuNome: 'Ana' }), c);
        expect(r.erro).toBeUndefined();
        expect(c.registrarProposta.mock.calls[0][0].destino).toBeUndefined();
        expect(c.carregarRegistro).not.toHaveBeenCalled();
    });
    it('ver_item_da_ficha com nome "Supremo" mostra o modelo', async () => {
        const r = await executarFerramenta('ver_item_da_ficha', { tipo: 'magia', item: 'Bola de Fogo', nome: 'Supremo' }, est(), ctx());
        expect(r.erro).toBeUndefined();
        expect(JSON.stringify(r)).toContain('Bola de Fogo');
    });
});
