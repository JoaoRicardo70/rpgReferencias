import { describe, it, expect, vi } from 'vitest';
import { executarFerramenta } from './sextaFeiraFerramentas';
import { DECLARACOES_CRIACAO, FERRAMENTA_DO_LOTE } from './sextaFeiraCriacao';
import { aplicarMudancas } from './edicaoSexta';
import { prepararTecnicaImportada } from './importadorTecnicas';
import { prepararItemImportado, montarPoderFinal, montarPromptImportacao } from './importadorIA';

const fichaBase = (over = {}) => ({
    bio: { raca: 'Humano', classe: 'Guerreiro' }, vida: { base: 5000000, atual: 5000000 }, mana: { base: 50000000, atual: 50000000 },
    aura: { base: 50000000, atual: 50000000 }, chakra: { base: 50000000, atual: 50000000 }, corpo: { base: 50000000, atual: 50000000 },
    forca: { base: 1000000 }, poderes: [], inventario: [], passivas: [], seresSelados: [], combate: {}, supressaoPoder: 100, ...over,
});
const estado = (ficha) => ({ meuNome: 'Heroi', isMestre: false, podeVerFuturo: false, minhaFicha: ficha, personagens: {}, resumoTurnoMapa: { ordem: [], turnoAtualIndex: 0 }, cenario: { ativa: 'c1', lista: { c1: { nome: 'F' } } }, feedCombate: [], divisorPoderMesa: 1, capitulosPresente: [], capitulosFuturo: [] });
const ALVOS = [
    ['propor_habilidade', 'poderes', { id: 'p1', nome: 'Golpe', categoria: 'habilidade', dadosQtd: 1, dadosFaces: 8 }],
    ['propor_magia', 'ataquesElementais', { id: 'm1', nome: 'Raio', elemento: 'Raio' }],
    ['propor_item', 'inventario', { id: 'i1', nome: 'Espada', tipo: 'arma', dadosQtd: 1, dadosFaces: 6 }],
];

describe.each(ALVOS)('%s: editar as marcas', (ferramenta, campo, base) => {
    const rodar = async (original, args) => {
        const reg = vi.fn(async () => 'c1');
        const r = await executarFerramenta(ferramenta, { editar: original.nome, ...args }, estado(fichaBase({ [campo]: [original] })), { registrarProposta: reg });
        return { r, arg: reg.mock.calls[0]?.[0] };
    };
    it('indesviavel: false tira a marca ao aplicar e mantém a outra', async () => {
        const original = { ...base, indesviavel: true, imbloqueavel: true };
        const { r, arg } = await rodar(original, { indesviavel: false });
        expect(r.ok).toBe(true);
        expect(arg.edicao.chaves).toContain('indesviavel');
        const final = aplicarMudancas(original, arg.edicao.depois, arg.edicao.chaves);
        expect('indesviavel' in final).toBe(false);
        expect(final.imbloqueavel).toBe(true);
    });
    it('true liga a marca', async () => {
        const { r, arg } = await rodar(base, { imbloqueavel: true });
        expect(r.ok).toBe(true);
        expect(arg.objeto.imbloqueavel).toBe(true);
    });
    it('editar outra coisa preserva a marca', async () => {
        const { arg } = await rodar({ ...base, indesviavel: true }, (campo === 'ataquesElementais' ? { alcanceQuad: 3 } : { dadosQtd: 3 }));
        expect(arg.edicao.chaves).not.toContain('indesviavel');
        expect(arg.objeto.indesviavel).toBe(true);
    });
});

describe('lote e importadores', () => {
    it.each(Object.keys(FERRAMENTA_DO_LOTE))('lote %s continua abaixo de 8000 caracteres', (nome) => {
        const d = DECLARACOES_CRIACAO.find(x => x.name === nome);
        expect(JSON.stringify(d).length).toBeLessThan(8000);
        expect(d.parameters.properties.itens.items.properties.indesviavel).toBeUndefined();
    });
    it.each(['propor_habilidade', 'propor_magia', 'propor_item'])('%s declara as duas marcas', (nome) => {
        const p = DECLARACOES_CRIACAO.find(x => x.name === nome).parameters.properties;
        expect(p.indesviavel.type).toBe('BOOLEAN');
        expect(p.imbloqueavel.type).toBe('BOOLEAN');
    });
    it('importadorTecnicas aceita as marcas e ignora false/lixo', () => {
        expect(prepararTecnicaImportada({ nome: 'A', indesviavel: true, imbloqueavel: true }).objeto).toMatchObject({ indesviavel: true, imbloqueavel: true });
        const limpo = prepararTecnicaImportada({ nome: 'A', indesviavel: false, imbloqueavel: 'talvez' }).objeto;
        expect('indesviavel' in limpo || 'imbloqueavel' in limpo).toBe(false);
    });
    it('importadorIA aceita as marcas até o Poder final', () => {
        const { objeto } = prepararItemImportado({ nome: 'A', indesviavel: true, imbloqueavel: 'true' });
        expect(montarPoderFinal(objeto, 1)).toMatchObject({ indesviavel: true, imbloqueavel: true });
        expect(montarPromptImportacao('x')).toContain('imbloqueavel');
    });
});
