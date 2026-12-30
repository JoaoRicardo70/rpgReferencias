import { describe, it, expect, vi } from 'vitest';
import { executarFerramenta } from './sextaFeiraFerramentas.js';
import { normalizarPoder, descreverExtrasProposta } from './sextaFeiraCriacao.js';
import { normalizarAura } from './auraTurno.js';
import { normalizarExpansao } from './expansaoDominio.js';

const direto = (dano) => normalizarPoder({ nome: 'Rajada', categoria: 'habilidade', uso: 'direto', direto: { dano } }).objeto;
const fichaBase = (poderes) => ({
    bio: {}, vida: { base: 5000000, atual: 5000000 }, mana: { base: 5e7, atual: 5e7 }, aura: { base: 5e7, atual: 5e7 }, chakra: { base: 5e7, atual: 5e7 }, corpo: { base: 5e7, atual: 5e7 },
    poderes, inventario: [], passivas: [], seresSelados: [], ataquesElementais: [], combos: [], followUps: [], combate: {}, supressaoPoder: 100,
});
async function editar(danoAtual, danoNovo) {
    const estado = { meuNome: 'Heroi', isMestre: true, minhaFicha: fichaBase([{ ...direto(danoAtual), id: 1 }]), personagens: {}, resumoTurnoMapa: { ordem: [], turnoAtualIndex: 0 }, cenario: {}, feedCombate: [], divisorPoderMesa: 1, capitulosPresente: [], capitulosFuturo: [] };
    const feitos = [];
    const r = await executarFerramenta('propor_habilidade', { editar: 'Rajada', direto: { dano: danoNovo } }, estado, { registrarProposta: vi.fn(async (p) => { feitos.push(p); return 'p0'; }), cartoesDaConversa: () => [] });
    expect(r.ok, JSON.stringify(r)).toBe(true);
    return feitos[0].edicao.depois.direto.dano;
}

describe('Sexta-Feira: dano.proporcional', () => {
    it('cria com true, false e sem o campo', () => {
        expect(direto({ valor: '4d10', proporcional: true }).direto.dano).toEqual({ valor: '4d10', proporcional: true });
        expect(direto({ valor: '4d10', proporcional: false }).direto.dano).toEqual({ valor: '4d10' });
        expect(direto({ valor: '4d10' }).direto.dano).toEqual({ valor: '4d10' });
        expect(descreverExtrasProposta(direto({ valor: '4d10', proporcional: true })).join()).toContain('4d10');
    });
    it('edita: liga a caixa', async () => {
        expect(await editar({ valor: '4d10' }, { valor: '4d10', proporcional: true })).toEqual({ valor: '4d10', proporcional: true });
    });
    it('edita: desliga a caixa', async () => {
        expect(await editar({ valor: '4d10', proporcional: true }, { valor: '4d10', proporcional: false })).toEqual({ valor: '4d10' });
    });
    it('edita so o valor: a caixa marcada fica', async () => {
        expect(await editar({ valor: '4d10', proporcional: true }, { valor: '5d10' })).toEqual({ valor: '5d10', proporcional: true });
    });
    it('edita so a caixa (desliga) sem repetir o valor', async () => {
        expect(await editar({ valor: '4d10', proporcional: true }, { proporcional: false })).toEqual({ valor: '4d10' });
    });
    it('aura por turno e "ao entrar" da Expansao preservam a marca', () => {
        const efeitos = { dano: { valor: '4d10', proporcional: true } };
        expect(normalizarAura({ efeitos }).efeitos.dano.proporcional).toBe(true);
        expect(normalizarExpansao({ tipo: 'fechada', efeitosInimigos: efeitos }).efeitosInimigos.dano.proporcional).toBe(true);
    });
});
