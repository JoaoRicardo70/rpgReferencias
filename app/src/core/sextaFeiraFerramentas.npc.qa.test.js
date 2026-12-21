import { describe, it, expect, vi } from 'vitest';
import { executarFerramenta, referenciasDaFicha } from './sextaFeiraFerramentas';

const ficha = (forca, over = {}) => ({
    bio: { raca: 'Humano', classe: 'G' }, forca: { base: forca }, vida: { base: forca * 10, atual: forca * 10 },
    poderes: [], inventario: [], passivas: [], seresSelados: [], ataquesElementais: [], combate: {}, supressaoPoder: 100, ...over,
});
const estado = (over = {}) => ({
    meuNome: 'Mestre', isMestre: true, minhaFicha: ficha(1000000), personagens: { Ana: ficha(100), Bruno: ficha(300), Ogro: ficha(99999, { isNPC: true }) },
    fichaPadrao: { forca: { base: 50 } }, resumoTurnoMapa: { ordem: [], turnoAtualIndex: 0 },
    cenario: { ativa: 'c', lista: { c: { nome: 'X' } } }, feedCombate: [], divisorPoderMesa: 1, capitulosPresente: [], capitulosFuturo: [], ...over,
});
const reg = () => vi.fn(async () => 'prop_1');

describe('propor_npc', () => {
    it('jogador e recusado e nao registra', async () => {
        const registrarProposta = reg();
        const r = await executarFerramenta('propor_npc', { nome: 'X', ameaca: 'forte' }, estado({ isMestre: false, meuNome: 'Ana' }), { registrarProposta });
        expect(r.erro).toMatch(/Só o Mestre/);
        expect(registrarProposta).not.toHaveBeenCalled();
    });
    it('sem registrarProposta: erro', async () => {
        const r = await executarFerramenta('propor_npc', { nome: 'X', ameaca: 'forte' }, estado(), {});
        expect(r.erro).toBeTruthy();
    });
    it('Mestre: media do grupo exclui ficha do Mestre e NPCs; forca = media(100,300)=200 x fator', async () => {
        const registrarProposta = reg();
        const r = await executarFerramenta('propor_npc', { nome: 'Chefão', ameaca: 'chefe' }, estado(), { registrarProposta });
        expect(r.ok).toBe(true);
        expect(r.tipo).toBe('Ficha de NPC');
        const arg = registrarProposta.mock.calls[0][0];
        expect(arg.tipo).toBe('npc');
        expect(arg.alvo).toBeNull();
        expect(arg.objeto.numeros.forca).toBe(600);
        expect(arg.objeto.calculados).toContain('forca');
        expect(r.resumo).toContain('Chefe');
        expect(r.instrucao).toMatch(/NPC/);
    });
    it('Mestre cujo personagem esta tambem em personagens nao entra na media', async () => {
        const registrarProposta = reg();
        await executarFerramenta('propor_npc', { nome: 'A', ameaca: 'forte' }, estado({ personagens: { Mestre: ficha(5000000), Ana: ficha(100), Bruno: ficha(300) } }), { registrarProposta });
        expect(registrarProposta.mock.calls[0][0].objeto.numeros.forca).toBe(200);
    });
    it('Mestre sem outros jogadores: usa o modelo padrao x fator e avisa', async () => {
        const registrarProposta = reg();
        await executarFerramenta('propor_npc', { nome: 'A', ameaca: 'elite' }, estado({ personagens: {} }), { registrarProposta });
        const arg = registrarProposta.mock.calls[0][0];
        expect(arg.objeto.numeros.forca).toBe(80); // 50 x 1.6
        expect(arg.avisos.join(' ')).toContain('Sem fichas de jogadores');
    });
    it('explicitos vencem; vitais x1000', async () => {
        const registrarProposta = reg();
        await executarFerramenta('propor_npc', { nome: 'A', ameaca: 'forte', atributos: { forca: 42 }, vitais: { vida: 7 } }, estado(), { registrarProposta });
        const n = registrarProposta.mock.calls[0][0].objeto.numeros;
        expect(n.forca).toBe(42);
        expect(n.vida).toBe(7000);
    });
    it('aviso de nome repetido (ignora caixa/acento)', async () => {
        const registrarProposta = reg();
        const r = await executarFerramenta('propor_npc', { nome: 'ana', ameaca: 'forte' }, estado(), { registrarProposta });
        expect(r.ajustes.join(' ')).toContain('Já existe um personagem "ana"');
    });
    it('sem nome: Proposta incompleta e nada registrado', async () => {
        const registrarProposta = reg();
        const r = await executarFerramenta('propor_npc', { ameaca: 'forte' }, estado(), { registrarProposta });
        expect(r.erro).toBe('Proposta incompleta.');
        expect(registrarProposta).not.toHaveBeenCalled();
    });
    it('campo revisao presente e sem referencias para npc', async () => {
        const r = await executarFerramenta('propor_npc', { nome: 'Z', ameaca: 'forte' }, estado(), { registrarProposta: reg() });
        expect(r.revisao).toMatch(/revise o cartão/);
        expect(r).not.toHaveProperty('referencias');
    });
    it('falha do registrarProposta vira erro amigavel', async () => {
        const r = await executarFerramenta('propor_npc', { nome: 'Z', ameaca: 'forte' }, estado(), { registrarProposta: vi.fn(async () => { throw new Error('boom'); }) });
        expect(r.erro).toContain('boom');
    });
});

describe('referenciasDaFicha e revisao nos outros propor_*', () => {
    it('lista ate 4 ultimos, ignora Lore e itens sem nome', () => {
        const f = ficha(1, { poderes: [
            { nome: '📖 Linhagem & Lore' }, { nome: 'A', dadosQtd: 2, dadosFaces: 6, custoPercentual: 10 }, { nome: 'B' }, { nome: 'C' }, { nome: 'D' }, { nome: 'E' }, { dadosQtd: 1 }, null,
        ] });
        const r = referenciasDaFicha('poder', f);
        expect(r).toHaveLength(4);
        expect(r).toEqual(['B · sem dados', 'C · sem dados', 'D · sem dados', 'E · sem dados']);
        expect(referenciasDaFicha('poder', ficha(1, { poderes: [{ nome: 'A', dadosQtd: 2, dadosFaces: 6, custoPercentual: 10 }] }))).toEqual(['A · 2d6 · custo 10%']);
    });
    it('magia usa dadosExtra e custoValor; item usa inventario', () => {
        expect(referenciasDaFicha('magia', ficha(1, { ataquesElementais: [{ nome: 'Chama', dadosExtraQtd: 3, dadosExtraFaces: 8, custoValor: 5 }] }))).toEqual(['Chama · 3d8 · custo 5']);
        expect(referenciasDaFicha('item', ficha(1, { inventario: [{ nome: 'Espada', dadosQtd: 1, dadosFaces: 4 }] }))).toEqual(['Espada · 1d4']);
    });
    it('tipos sem campo, ficha nula, lista como objeto', () => {
        expect(referenciasDaFicha('tierlist', ficha(1))).toEqual([]);
        expect(referenciasDaFicha('poder', null)).toEqual([]);
        expect(referenciasDaFicha('poder', { poderes: { a: { nome: 'X' } } })).toEqual(['X · sem dados']);
        expect(referenciasDaFicha('poder', { poderes: 'x' })).toEqual([]);
    });
    it('propor_habilidade devolve referencias + revisao; ajuste (versao 2) devolve mudou', async () => {
        const st = estado({ minhaFicha: ficha(1, { poderes: [{ nome: 'Antigo', dadosQtd: 1, dadosFaces: 6 }] }) });
        const r = await executarFerramenta('propor_habilidade', { nome: 'Novo', categoria: 'habilidade', dadosQtd: 1, dadosFaces: 6, custoPercentual: 5 }, st, { registrarProposta: reg() });
        expect(r.referencias).toEqual(['Antigo · 1d6']);
        expect(r.revisao).toMatch(/substitui = este id/);
        const r2 = await executarFerramenta('propor_habilidade', { nome: 'Novo', categoria: 'habilidade', substitui: 'prop_1' }, st, { registrarProposta: vi.fn(async () => ({ id: 'prop_2', versao: 2, mudancas: ['dano'] })) });
        expect(r2).toMatchObject({ proposta: 'prop_2', versao: 2, mudou: ['dano'] });
        expect(r2.revisao).toBeTruthy();
    });
});
