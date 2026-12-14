import { describe, it, expect } from 'vitest';
import { ligarPoderNoRascunho, desligarPoderNoRascunho, desligarOQuePerdeuRequisito, camposDeTecnicasAlteradas } from './custoPorTurno';

const lig = (tipo, id) => ({ tipo: 'ligado', ref: { tipo, id } });
const fichaBase = () => ({
    poderes: [
        { id: 1, nome: 'Forma', ativa: false },
        { id: 2, nome: 'Golpe', ativa: false, requisitos: [lig('poder', '1')] },
        { id: 3, nome: 'Livre', ativa: false },
    ],
    ataquesElementais: [],
    inventario: [],
});

describe('ligarPoderNoRascunho com requisitos', () => {
    it('recusa com motivo quando falta requisito e nao liga', () => {
        const f = fichaBase();
        const r = ligarPoderNoRascunho(f, 2);
        expect(r.ok).toBe(false);
        expect(r.motivo).toBe('falta Forma ligado(a)');
        expect(f.poderes[1].ativa).toBe(false);
    });
    it('junta varios faltando com " e "', () => {
        const f = fichaBase();
        f.inventario = [{ id: 9, tipo: 'arma', equipado: true }];
        f.poderes[1].requisitos = [lig('poder', '1'), { tipo: 'desarmado' }];
        expect(ligarPoderNoRascunho(f, 2).motivo).toBe('falta Forma ligado(a) e estar desarmado');
    });
    it('liga quando o requisito vale', () => {
        const f = fichaBase();
        f.poderes[0].ativa = true;
        expect(ligarPoderNoRascunho(f, 2).ok).toBe(true);
        expect(f.poderes[1].ativa).toBe(true);
    });
    it('liga quando o Mestre liberou', () => {
        const f = fichaBase();
        f.poderes[1].requisitosLiberados = true;
        expect(ligarPoderNoRascunho(f, 2).ok).toBe(true);
    });
    it('sem requisitos continua ligando; inexistente e ja ligado seguem recusando', () => {
        const f = fichaBase();
        expect(ligarPoderNoRascunho(f, 3).ok).toBe(true);
        expect(ligarPoderNoRascunho(f, 3).motivo).toBe('já está ligado');
        expect(ligarPoderNoRascunho(f, 99).ok).toBe(false);
    });
    it('requisito de arma especifica / tipo de arma', () => {
        const f = fichaBase();
        f.poderes[1].requisitos = [{ tipo: 'armaTipo', valores: ['lanca'] }];
        expect(ligarPoderNoRascunho(f, 2).ok).toBe(false);
        f.inventario = [{ id: 1, tipo: 'arma', armaTipo: 'lança', equipado: true }];
        expect(ligarPoderNoRascunho(f, 2).ok).toBe(true);
    });
});

describe('desligarPoderNoRascunho em cascata', () => {
    it('desliga as dependentes (Forma -> Habilidade -> Tecnica)', () => {
        const f = fichaBase();
        f.poderes[0].ativa = true; f.poderes[1].ativa = true;
        f.ataquesElementais = [{ id: 't', nome: 'Tec', equipado: true, requisitos: [lig('poder', '2')] }];
        expect(desligarPoderNoRascunho(f, 1)).toBe(true);
        expect(f.poderes[0].ativa).toBe(false);
        expect(f.poderes[1].ativa).toBe(false);
        expect(f.ataquesElementais[0].equipado).toBe(false);
    });
    it('nao mexe em poderes sem requisito', () => {
        const f = fichaBase();
        f.poderes[0].ativa = true; f.poderes[2].ativa = true;
        desligarPoderNoRascunho(f, 1);
        expect(f.poderes[2].ativa).toBe(true);
    });
    it('retorna false se ja desligado ou inexistente, sem cascata', () => {
        const f = fichaBase();
        f.poderes[1].ativa = true; // dependente ligada com a mae desligada (estado incoerente)
        expect(desligarPoderNoRascunho(f, 1)).toBe(false);
        expect(f.poderes[1].ativa).toBe(true);
        expect(desligarPoderNoRascunho(f, 404)).toBe(false);
    });
    it('aceita id como texto', () => {
        const f = fichaBase();
        f.poderes[0].ativa = true;
        expect(desligarPoderNoRascunho(f, '1')).toBe(true);
    });
});

describe('desligarOQuePerdeuRequisito', () => {
    it('devolve nomes desligados apos desequipar a arma', () => {
        const f = fichaBase();
        f.poderes[1].ativa = true;
        f.poderes[1].requisitos = [{ tipo: 'armaTipo', valores: ['espada'] }];
        f.inventario = [{ id: 1, tipo: 'arma', armaTipo: 'espada', equipado: false }];
        expect(desligarOQuePerdeuRequisito(f)).toEqual(['Golpe']);
        expect(f.poderes[1].ativa).toBe(false);
    });
    it('nada a desligar', () => {
        expect(desligarOQuePerdeuRequisito(fichaBase())).toEqual([]);
    });
});

describe('camposDeTecnicasAlteradas', () => {
    const antes = [{ id: 'a', equipado: true }, { id: 'b', equipado: false }, { id: 'c', equipado: true }];
    it('so as que mudaram, com indice da lista fresca', () => {
        const depois = [{ id: 'a', equipado: false }, { id: 'b', equipado: false }, { id: 'c', equipado: true }];
        const frescas = [{ id: 'z' }, { id: 'a' }, { id: 'b' }, { id: 'c' }];
        expect(camposDeTecnicasAlteradas(antes, depois, frescas)).toEqual({ 'ataquesElementais/1/equipado': false });
    });
    it('mudanca para equipado true tambem aparece', () => {
        const depois = [{ id: 'a', equipado: true }, { id: 'b', equipado: true }, { id: 'c', equipado: true }];
        expect(camposDeTecnicasAlteradas(antes, depois, antes)).toEqual({ 'ataquesElementais/1/equipado': true });
    });
    it('ids numericos vs texto casam', () => {
        expect(camposDeTecnicasAlteradas([{ id: 1, equipado: true }], [{ id: '1', equipado: false }], [{ id: 1 }])).toEqual({ 'ataquesElementais/0/equipado': false });
    });
    it('ignora tecnica nova (sem antes), removida da lista fresca, ou id indefinido', () => {
        expect(camposDeTecnicasAlteradas([], [{ id: 'n', equipado: true }], [{ id: 'n' }])).toEqual({});
        expect(camposDeTecnicasAlteradas([{ id: 'a', equipado: true }], [{ id: 'a', equipado: false }], [])).toEqual({});
        expect(camposDeTecnicasAlteradas([{ equipado: true }], [{ equipado: false }], [{}])).toEqual({});
        expect(camposDeTecnicasAlteradas([{ id: 'a', equipado: true }], [null], [{ id: 'a' }])).toEqual({});
    });
    it('entradas nao-array', () => {
        expect(camposDeTecnicasAlteradas(null, undefined, 'x')).toEqual({});
        expect(camposDeTecnicasAlteradas({}, {}, {})).toEqual({});
    });
    it('equipado undefined vs false nao conta como mudanca', () => {
        expect(camposDeTecnicasAlteradas([{ id: 'a' }], [{ id: 'a', equipado: false }], [{ id: 'a' }])).toEqual({});
    });
});
