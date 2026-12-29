import { describe, it, expect, vi } from 'vitest';
import { normalizarPoder, normalizarItem, normalizarProposta, descreverExtrasProposta, DECLARACOES_CRIACAO, TIPOS_ARMA } from './sextaFeiraCriacao.js';
import { AREA_BASE_MAX } from './expansaoDominio.js';
import { RAIO_DOMINIO_SIMPLES_MAX } from './dominioSimples.js';
import { executarFerramenta } from './sextaFeiraFerramentas.js';

const criar = (d) => normalizarPoder({ nome: 'Golpe do Heroi', categoria: 'habilidade', ...d });
const semUndefined = (v, caminho = 'objeto') => {
    expect(v, caminho).not.toBeUndefined();
    if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => semUndefined(x, `${caminho}.${k}`));
};
const limpo = (r) => { semUndefined(r.objeto); expect(JSON.parse(JSON.stringify(r.objeto))).toStrictEqual(r.objeto); return r; };
const cartao = (o) => { const t = descreverExtrasProposta(o).join('\n'); expect(t).not.toMatch(/undefined|NaN|\[object/); return t; };

describe('uso', () => {
    it.each(['ataque', 'infusao', 'direto'])('%s é gravado e aparece no cartão', (uso) => {
        const r = limpo(criar({ uso }));
        expect(r.objeto.uso).toBe(uso);
        expect(cartao(r.objeto)).toContain('Como se usa');
    });
    it.each(['ligar', 'xyz', '', null, undefined, 42, {}])('%j não grava nada', (uso) => {
        const r = limpo(criar({ uso, direto: { dano: { valor: '1d6' } } }));
        expect(r.objeto).not.toHaveProperty('uso');
        expect(r.objeto).not.toHaveProperty('direto');
    });
    it('Domínio Simples e Expansão ignoram o uso com aviso', () => {
        for (const d of [{ dominioSimples: { raio: 2 }, uso: 'direto' }, { categoria: 'expansao', uso: 'ataque' }]) {
            const r = limpo(criar(d));
            expect(r.objeto).not.toHaveProperty('uso');
            expect(r.avisos.join()).toContain('ligar e desligar');
        }
    });
});

describe('direto', () => {
    const d = (direto) => limpo(criar({ uso: 'direto', direto }));
    it('dano', () => { const r = d({ dano: { valor: '4d10+20' } }); expect(r.objeto.direto.dano.valor).toBe('4d10+20'); expect(cartao(r.objeto)).toContain('4d10+20'); });
    it('estados', () => { const r = d({ estados: [{ id: 'sangrando', stacks: 2 }] }); expect(r.objeto.direto.estados[0]).toMatchObject({ id: 'sangrando', stacks: 2 }); cartao(r.objeto); });
    it('suporte', () => { const r = d({ suporte: { cura: { modo: 'fixo', valor: 100 } } }); cartao(r.objeto); expect(typeof r.objeto.direto).toBe('object'); });
    it('invoca', () => { const r = d({ invoca: { nome: 'Goblin', quantidade: 3, vida: 10 } }); expect(r.objeto.direto.invoca).toMatchObject({ nome: 'Goblin' }); cartao(r.objeto); });
    it.each([undefined, null, {}, [], 'lixo', 7, { xyz: 1 }, { estados: [{ id: 'nao_existe' }] }, { dano: { valor: 'abc' } }])('vazio ou lixo %j não quebra', (direto) => {
        const r = d(direto);
        expect(r.objeto.direto).not.toHaveProperty('xyz');
        expect(r.objeto.direto).not.toHaveProperty('dano');
        expect(r.objeto.direto).not.toHaveProperty('estados');
        cartao(r.objeto);
    });
    it('normalizar de novo não muda o resultado', () => {
        const a = d({ dano: { valor: '2d8' }, alvo: 'varios', maxAlvos: 3, empurrao: 2, estados: [{ id: 'sangrando', stacks: 1, teste: { atributo: 'sabedoria', cd: 15 } }] }).objeto;
        expect(criar({ ...a }).objeto.direto).toEqual(a.direto);
    });
});

describe('nasceDe', () => {
    it.each(['poder', 'tecnica', 'arma', 'pacto'])('%s por nome, sem id', (tipo) => {
        const r = limpo(criar({ nasceDe: { tipo, nome: 'Fonte do Mago', id: '99' } }));
        expect(r.objeto.nasceDe).toEqual({ tipo, nome: 'Fonte do Mago' });
        expect(cartao(r.objeto)).toContain('Fonte do Mago');
    });
    it('armaEspiritual dispensa nome', () => {
        const r = limpo(criar({ nasceDe: { tipo: 'armaEspiritual' } }));
        expect(r.objeto.nasceDe.tipo).toBe('armaEspiritual');
        expect(cartao(r.objeto)).toContain('Nasce de');
    });
    it.each([{ tipo: 'poder' }, { tipo: 'poder', nome: '   ' }, { tipo: 'x', nome: 'a' }, { nome: 'a' }, 'texto'])('%j é ignorado com aviso', (nasceDe) => {
        const r = limpo(criar({ nasceDe }));
        expect(r.objeto).not.toHaveProperty('nasceDe');
        expect(r.avisos.join()).toContain('Origem ignorada');
    });
});

describe('requisitos', () => {
    const todos = [
        { tipo: 'ligado', ref: { tipo: 'poder', nome: 'Aura' } },
        { tipo: 'ligado', ref: { tipo: 'tecnica', nome: 'Raio' } },
        { tipo: 'armaTipo', valores: ['espada', 'foice dupla'] },
        { tipo: 'desarmado' },
        { tipo: 'arma', nome: 'Lamina' },
        { tipo: 'pacto', nome: 'Goblin' },
        { tipo: 'contador', nome: 'Cargas', minimo: 3 },
    ];
    it.each(todos.map(r => [r.tipo, r]))('%s', (tipo, req) => {
        const r = limpo(criar({ requisitos: [req] }));
        expect(r.objeto.requisitos).toHaveLength(1);
        expect(r.objeto.requisitos[0].tipo).toBe(tipo);
        expect(cartao(r.objeto)).toContain('Precisa de');
    });
    it('inválidos saem, com aviso', () => {
        const r = limpo(criar({ requisitos: [null, 'x', {}, { tipo: 'ligado' }, { tipo: 'ligado', ref: { tipo: 'arma', nome: 'a' } }, { tipo: 'armaTipo', valores: [] }, { tipo: 'arma' }, { tipo: 'contador' }] }));
        expect(r.objeto).not.toHaveProperty('requisitos');
        expect(r.avisos.join()).toContain('requisito');
    });
    it.each(['x', {}, null, 3])('requisitos não lista (%j) não quebra', (requisitos) => {
        expect(limpo(criar({ requisitos })).objeto).not.toHaveProperty('requisitos');
    });
    it('requisitosLiberados é ignorado', () => {
        expect(limpo(criar({ requisitosLiberados: true, requisitos: [{ tipo: 'desarmado' }] })).objeto).not.toHaveProperty('requisitosLiberados');
    });
});

describe('expansao', () => {
    const e = (expansao) => limpo(criar({ categoria: 'expansao', expansao }));
    it.each(['fechada', 'aberta', 'especial'])('tipo %s', (tipo) => {
        const r = e({ tipo, areaBase: 15, levarAliados: true, efeitosInimigos: { dano: { valor: '3d6' } } });
        expect(r.objeto.expansao).toMatchObject({ tipo, areaBase: 15 });
        expect(r.objeto.expansao.efeitosInimigos.dano.valor).toBe('3d6');
        expect('levarAliados' in r.objeto.expansao).toBe(tipo === 'especial');
        expect(cartao(r.objeto)).toContain('Quem entra');
    });
    it('área acima do máximo, negativa e tipo inválido', () => {
        expect(e({ areaBase: 99999 }).objeto.expansao.areaBase).toBe(AREA_BASE_MAX);
        expect(e({ areaBase: -5 }).objeto.expansao.areaBase).toBeGreaterThan(0);
        expect(e({ tipo: 'qualquer' }).objeto.expansao.tipo).toBe('fechada');
    });
    it.each([{}, null, [], { xyz: 1 }])('efeitosInimigos vazio %j vira null', (efeitosInimigos) => {
        expect(e({ efeitosInimigos }).objeto.expansao.efeitosInimigos).toBeNull();
    });
    it('fora da categoria é ignorada com aviso', () => {
        const r = limpo(criar({ expansao: { tipo: 'aberta' } }));
        expect(r.objeto).not.toHaveProperty('expansao');
        expect(r.avisos.join()).toContain('categoria "expansao"');
    });
});

describe('dominioSimples', () => {
    it('limites', () => {
        expect(criar({ dominioSimples: { raio: 999 } }).objeto.dominioSimples.raio).toBe(RAIO_DOMINIO_SIMPLES_MAX);
        expect(criar({ dominioSimples: { raio: -1 } }).objeto.dominioSimples.raio).toBeGreaterThan(0);
        expect(criar({ dominioSimples: {} }).objeto.dominioSimples.raio).toBeGreaterThan(0);
        for (const x of [null, 'x', 5, { ativo: false }]) expect(criar({ dominioSimples: x }).objeto).not.toHaveProperty('dominioSimples');
    });
    it('cartão e ignorado em Expansão', () => {
        const r = limpo(criar({ dominioSimples: { raio: 3, absorve: true } }));
        expect(cartao(r.objeto)).toContain('raio 3');
        expect(limpo(criar({ categoria: 'expansao', dominioSimples: { raio: 3 } })).objeto).not.toHaveProperty('dominioSimples');
    });
});

describe('montar proposta pela ferramenta', () => {
    it('propor_habilidade entrega o objeto com os campos ao cartão', async () => {
        const feitos = [];
        const est = { meuNome: 'Heroi', isMestre: true, minhaFicha: { poderes: [] }, personagens: {}, cenario: {}, feedCombate: [] };
        const r = await executarFerramenta('propor_habilidade', { nome: 'Corte', uso: 'direto', direto: { dano: { valor: '2d6' } }, nasceDe: { tipo: 'arma', nome: 'Lamina' }, requisitos: [{ tipo: 'desarmado' }] }, est, { registrarProposta: async (p) => { feitos.push(p); return 'p0'; } });
        expect(r.ok).toBe(true);
        expect(feitos[0].objeto).toMatchObject({ uso: 'direto', nasceDe: { tipo: 'arma', nome: 'Lamina' }, requisitos: [{ tipo: 'desarmado' }] });
        semUndefined(feitos[0].objeto);
    });
    it('o lote não leva uso, direto, origem, requisitos nem dominioSimples', () => {
        const lote = DECLARACOES_CRIACAO.find(x => x.name === 'propor_varias_habilidades');
        const texto = JSON.stringify(lote.parameters.properties.itens.items.properties);
        const chaves = Object.keys(lote.parameters.properties.itens.items.properties);
        ['uso', 'nasceDe', 'requisitos', 'dominioSimples', 'direto'].forEach(k => expect(chaves, texto.slice(0, 0)).not.toContain(k));
    });
});

describe('propor_item: armaTipo', () => {
    it.each(TIPOS_ARMA)('%s é aceito', (armaTipo) => {
        const r = normalizarItem({ nome: 'Arma', tipo: 'arma', armaTipo });
        expect(r.objeto.armaTipo).toBe(armaTipo);
        expect(r.avisos).toEqual([]);
    });
    it('inválido cai em espada com aviso; não arma fica vazio; proposta idem', () => {
        const r = normalizarItem({ nome: 'A', tipo: 'arma', armaTipo: 'canhao' });
        expect(r.objeto.armaTipo).toBe('espada');
        expect(r.avisos.join()).toContain('Tipo de arma');
        expect(normalizarItem({ nome: 'A', tipo: 'armadura', armaTipo: 'besta' }).objeto.armaTipo).toBe('');
        expect(normalizarProposta('item', { nome: 'A', tipo: 'arma', armaTipo: 'besta' }).objeto.armaTipo).toBe('besta');
    });
});
