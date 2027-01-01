import { describe, it, expect } from 'vitest';
import { efeitosQueFaltam, adicionarPoderesNaFicha } from './pacotesPoderes';

const novos = [
    { nome: 'VG', atributo: 'vantagem_garantida', propriedade: 'base', valor: 1, escopo: 'ataque' },
    { nome: 'KM', atributo: 'movimento_km', propriedade: 'base', valor: 5 },
    { nome: 'Amp', atributo: 'amplificar', propriedade: 'base', valor: 3, escopo: 'nome:Fênix' },
    { nome: 'AmpS', atributo: 'amplificar_status', propriedade: 'base', valor: 4, escopo: 'poder:Fênix Negra' },
    { nome: 'Cura', atributo: 'vida', propriedade: 'efetividade_cura', valor: 31 },
    { nome: 'Desv', atributo: 'desvantagem_resistencia_inimigos', propriedade: 'base', valor: 2 },
];
const pacote = { nome: 'P', efeitosPassivos: novos };
const ficha = (extra = {}) => ({ poderes: [{ id: 1, nome: 'P', descricao: 'meu', efeitos: [], efeitosPassivos: [], ...extra }] });

describe('atualizar: mecânicas novas', () => {
    it('acrescenta todas ao poder existente, uma única vez', () => {
        const f = ficha();
        expect(adicionarPoderesNaFicha(f, [pacote]).atualizados).toBe(1);
        expect(f.poderes).toHaveLength(1);
        expect(f.poderes[0].efeitosPassivos.map(e => e.nome)).toEqual(novos.map(e => e.nome));
        expect(adicionarPoderesNaFicha(f, [pacote]).atualizados).toBe(0);
        expect(f.poderes[0].efeitosPassivos).toHaveLength(novos.length);
    });
    it('não duplica pelo nome, em qualquer lista', () => {
        const meus = novos.map(e => ({ nome: e.nome.toUpperCase(), atributo: 'outro', propriedade: 'base', valor: 1 }));
        expect(efeitosQueFaltam(ficha({ efeitos: meus }).poderes[0], pacote)).toEqual({});
    });
    it('não duplica pelo lugar (atributo + propriedade + escopo) com outro nome', () => {
        const meus = novos.map((e, i) => ({ ...e, nome: `meu ${i}`, valor: 9 }));
        expect(efeitosQueFaltam(ficha({ efeitos: meus }).poderes[0], pacote)).toEqual({});
    });
    it('escopo diferente é outro lugar', () => {
        const meu = { ...novos[2], nome: 'meu', escopo: 'nome:Dragão' };
        const faltam = efeitosQueFaltam(ficha({ efeitosPassivos: [meu] }).poderes[0], { nome: 'P', efeitosPassivos: [novos[2]] });
        expect(faltam.efeitosPassivos.map(e => e.nome)).toEqual(['Amp']);
    });
});
