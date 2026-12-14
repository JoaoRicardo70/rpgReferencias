import { describe, it, expect } from 'vitest';
import {
    normalizarOrigem, normalizarRequisitos, avaliarRequisitos, comNomesNasReferencias, referenciasParaCopia,
    montarArvore, filhasDe, desligarSemRequisito, descreverNasceDe, chavePoder,
} from './requisitosHabilidade.js';
import { prepararItemEnsinado } from './ensinar.js';

const AE = 'arma_espiritual';

describe('1. normalizarOrigem / normalizarRequisitos com id e/ou nome', () => {
    it('origem aceita so id', () => {
        expect(normalizarOrigem({ tipo: 'poder', id: 5 })).toEqual({ tipo: 'poder', id: '5' });
    });
    it('origem aceita so nome', () => {
        expect(normalizarOrigem({ tipo: 'poder', nome: 'Olho Especial' })).toEqual({ tipo: 'poder', nome: 'Olho Especial' });
    });
    it('origem aceita id e nome', () => {
        expect(normalizarOrigem({ tipo: 'tecnica', id: 'a', nome: 'X' })).toEqual({ tipo: 'tecnica', id: 'a', nome: 'X' });
    });
    it('origem rejeita sem id e sem nome', () => {
        expect(normalizarOrigem({ tipo: 'poder' })).toBeNull();
        expect(normalizarOrigem({ tipo: 'poder', id: '', nome: '   ' })).toBeNull();
        expect(normalizarOrigem({ tipo: 'poder', nome: 5 })).toBeNull();
        expect(normalizarOrigem({ tipo: 'invalido', id: 1 })).toBeNull();
        expect(normalizarOrigem(null)).toBeNull();
    });
    it('origem: nome com trim e cortado em 60', () => {
        expect(normalizarOrigem({ tipo: 'poder', nome: '  Olho  ' }).nome).toBe('Olho');
        expect(normalizarOrigem({ tipo: 'poder', nome: 'a'.repeat(100) }).nome).toHaveLength(60);
    });
    it('origem armaEspiritual sempre vira id fixo', () => {
        expect(normalizarOrigem({ tipo: 'armaEspiritual', nome: 'Qualquer' })).toEqual({ tipo: 'armaEspiritual', id: AE });
    });
    it('requisito ligado aceita id-only, nome-only, ambos; rejeita nenhum', () => {
        expect(normalizarRequisitos([{ tipo: 'ligado', ref: { tipo: 'poder', id: 1 } }])).toEqual([{ tipo: 'ligado', ref: { tipo: 'poder', id: '1' } }]);
        expect(normalizarRequisitos([{ tipo: 'ligado', ref: { tipo: 'poder', nome: 'A' } }])).toEqual([{ tipo: 'ligado', ref: { tipo: 'poder', nome: 'A' } }]);
        expect(normalizarRequisitos([{ tipo: 'ligado', ref: { tipo: 'tecnica', id: 1, nome: 'A' } }])).toEqual([{ tipo: 'ligado', ref: { tipo: 'tecnica', id: '1', nome: 'A' } }]);
        expect(normalizarRequisitos([{ tipo: 'ligado', ref: { tipo: 'poder' } }])).toEqual([]);
        expect(normalizarRequisitos([{ tipo: 'ligado', ref: { tipo: 'arma', id: 1 } }])).toEqual([]);
        expect(normalizarRequisitos([{ tipo: 'ligado' }])).toEqual([]);
    });
    it('requisito arma e pacto aceitam id, nome, ambos; rejeitam nenhum', () => {
        expect(normalizarRequisitos([{ tipo: 'arma', nome: 'Espada' }, { tipo: 'pacto', id: 3 }, { tipo: 'pacto', id: 4, nome: 'P' }]))
            .toEqual([{ tipo: 'arma', nome: 'Espada' }, { tipo: 'pacto', id: '3' }, { tipo: 'pacto', id: '4', nome: 'P' }]);
        expect(normalizarRequisitos([{ tipo: 'arma' }, { tipo: 'pacto', nome: '' }])).toEqual([]);
    });
    it('requisito arma com id da Arma Espiritual descarta nome', () => {
        expect(normalizarRequisitos([{ tipo: 'arma', id: AE, nome: 'x' }])).toEqual([{ tipo: 'arma', id: AE }]);
    });
    it('nome do requisito com trim e corte em 60', () => {
        const r = normalizarRequisitos([{ tipo: 'pacto', nome: '  ' + 'b'.repeat(80) + '  ' }]);
        expect(r[0].nome).toBe('b'.repeat(60));
    });
    it('dedupe por id', () => {
        const r = normalizarRequisitos([
            { tipo: 'ligado', ref: { tipo: 'poder', id: 1 } },
            { tipo: 'ligado', ref: { tipo: 'poder', id: '1', nome: 'Outro' } },
        ]);
        expect(r).toHaveLength(1);
    });
    it('dedupe por nome ignora acento e caixa', () => {
        const r = normalizarRequisitos([
            { tipo: 'ligado', ref: { tipo: 'poder', nome: 'Ilusão' } },
            { tipo: 'ligado', ref: { tipo: 'poder', nome: ' ilusao ' } },
            { tipo: 'pacto', nome: 'Ser' }, { tipo: 'pacto', nome: 'SER' },
        ]);
        expect(r).toHaveLength(2);
    });
    it('mesmo nome em tipos diferentes (poder x tecnica) nao e duplicado', () => {
        const r = normalizarRequisitos([
            { tipo: 'ligado', ref: { tipo: 'poder', nome: 'A' } },
            { tipo: 'ligado', ref: { tipo: 'tecnica', nome: 'A' } },
        ]);
        expect(r).toHaveLength(2);
    });
    it('documenta: ref por id e ref por nome do mesmo item NAO sao duplicados', () => {
        const r = normalizarRequisitos([
            { tipo: 'ligado', ref: { tipo: 'poder', id: 1 } },
            { tipo: 'ligado', ref: { tipo: 'poder', nome: 'Olho Especial' } },
        ]);
        expect(r).toHaveLength(2);
    });
    it('id+nome: duplicado pelo id mesmo com nomes diferentes (chave usa id)', () => {
        const r = normalizarRequisitos([
            { tipo: 'pacto', id: 1, nome: 'A' }, { tipo: 'pacto', id: 1, nome: 'B' },
        ]);
        expect(r).toHaveLength(1);
    });
    it('aceita objeto estilo Firebase e limita a 8', () => {
        const obj = {};
        for (let i = 0; i < 12; i++) obj['k' + i] = { tipo: 'pacto', nome: 'P' + i };
        expect(normalizarRequisitos(obj)).toHaveLength(8);
    });
});

function fichaBase(extra = {}) {
    return {
        poderes: [], ataquesElementais: [], inventario: [], seresSelados: [], ...extra,
    };
}

describe('2. avaliarRequisitos com referencias so por nome', () => {
    const reqPoder = (nome, id) => ({ requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', ...(id !== undefined ? { id } : {}), nome } }] });

    it('poder achado por nome (acento/caixa ignorados), usa ativa', () => {
        const f = fichaBase({ poderes: [{ id: 7, nome: 'Olho Especial', ativa: false }] });
        expect(avaliarRequisitos(f, reqPoder('olho ESPECIAL')).ok).toBe(false);
        f.poderes[0].ativa = true;
        expect(avaliarRequisitos(f, reqPoder('olho ESPECIAL')).ok).toBe(true);
        f.poderes[0].nome = 'Ilusão';
        expect(avaliarRequisitos(f, reqPoder('ILUSAO')).ok).toBe(true);
    });
    it('tecnica achada por nome, usa equipado', () => {
        const f = fichaBase({ ataquesElementais: [{ id: 3, nome: 'Bola de Fogo', equipado: false }] });
        const item = { requisitos: [{ tipo: 'ligado', ref: { tipo: 'tecnica', nome: 'bola de fogo' } }] };
        expect(avaliarRequisitos(f, item).ok).toBe(false);
        f.ataquesElementais[0].equipado = true;
        expect(avaliarRequisitos(f, item).ok).toBe(true);
    });
    it('arma achada por nome, usa equipado', () => {
        const f = fichaBase({ inventario: [{ id: 'a1', tipo: 'arma', nome: 'Espada Curta', equipado: false }] });
        const item = { requisitos: [{ tipo: 'arma', nome: 'espada curta' }] };
        expect(avaliarRequisitos(f, item).ok).toBe(false);
        f.inventario[0].equipado = true;
        expect(avaliarRequisitos(f, item).ok).toBe(true);
    });
    it('arma por nome ignora itens que nao sao arma', () => {
        const f = fichaBase({ inventario: [{ id: 'p1', tipo: 'pocao', nome: 'Espada Curta', equipado: true }] });
        const av = avaliarRequisitos(f, { requisitos: [{ tipo: 'arma', nome: 'Espada Curta' }] });
        expect(av.ok).toBe(false);
        expect(av.faltando[0]).toBe('Espada Curta (não está na ficha)');
    });
    it('pacto achado por nome, usa ativo', () => {
        const f = fichaBase({ seresSelados: [{ id: 'z', nome: 'Espírito', ativo: false }] });
        const item = { requisitos: [{ tipo: 'pacto', nome: 'espirito' }] };
        expect(avaliarRequisitos(f, item).ok).toBe(false);
        f.seresSelados[0].ativo = true;
        expect(avaliarRequisitos(f, item).ok).toBe(true);
    });
    it('id inexistente cai para o nome', () => {
        const f = fichaBase({ poderes: [{ id: 50, nome: 'Olho Especial', ativa: true }] });
        expect(avaliarRequisitos(f, reqPoder('Olho Especial', '999')).ok).toBe(true);
    });
    it('id existente tem prioridade sobre o nome', () => {
        const f = fichaBase({ poderes: [{ id: 1, nome: 'Outro', ativa: false }, { id: 2, nome: 'Olho Especial', ativa: true }] });
        expect(avaliarRequisitos(f, reqPoder('Olho Especial', '1')).ok).toBe(false);
    });
    it('texto "(nao esta na ficha)" quando nada bate', () => {
        const f = fichaBase();
        expect(avaliarRequisitos(f, reqPoder('Fantasma')).faltando).toEqual(['Fantasma (não está na ficha)']);
        expect(avaliarRequisitos(f, { requisitos: [{ tipo: 'pacto', nome: 'Ser' }] }).faltando).toEqual(['Pacto com Ser (não está na ficha)']);
        expect(avaliarRequisitos(f, { requisitos: [{ tipo: 'arma', nome: 'Adaga' }] }).faltando).toEqual(['Adaga (não está na ficha)']);
    });
    it('tecnica sem match com nome: texto "(nao esta na ficha)"', () => {
        const f = fichaBase();
        const av = avaliarRequisitos(f, { requisitos: [{ tipo: 'ligado', ref: { tipo: 'tecnica', nome: 'Raio' } }] });
        expect(av.faltando).toEqual(['Raio (não está na ficha)']);
    });
    it('so id sem match: "nao existe mais"', () => {
        const f = fichaBase();
        expect(avaliarRequisitos(f, { requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: 9 } }] }).faltando).toEqual(['Habilidade que não existe mais']);
        expect(avaliarRequisitos(f, { requisitos: [{ tipo: 'arma', id: 9 }] }).faltando).toEqual(['uma arma que não existe mais']);
        expect(avaliarRequisitos(f, { requisitos: [{ tipo: 'pacto', id: 9 }] }).faltando).toEqual(['um Pacto que não existe mais']);
    });
    it('texto quando achou: usa o nome da ficha', () => {
        const f = fichaBase({ poderes: [{ id: 1, nome: 'Olho Especial', ativa: false }] });
        expect(avaliarRequisitos(f, reqPoder('olho especial')).faltando).toEqual(['Olho Especial ligado(a)']);
    });
    it('requisitosLiberados libera mesmo sem achar', () => {
        const av = avaliarRequisitos(fichaBase(), { ...reqPoder('X'), requisitosLiberados: true });
        expect(av.ok).toBe(true);
        expect(av.liberado).toBe(true);
    });
    it('descreverNasceDe por nome', () => {
        const f = fichaBase({ poderes: [{ id: 1, nome: 'Olho Especial' }] });
        expect(descreverNasceDe(f, { tipo: 'poder', nome: 'olho especial' })).toBe('Olho Especial');
        expect(descreverNasceDe(f, { tipo: 'poder', nome: 'Nada' })).toBe('Nada (não está na ficha)');
        expect(descreverNasceDe(f, { tipo: 'poder', id: 77 })).toBe('(removida)');
    });
});

describe('3. comNomesNasReferencias', () => {
    const f = fichaBase({
        poderes: [{ id: 1, nome: 'Olho Especial' }],
        ataquesElementais: [{ id: 2, nome: 'Raio' }],
        inventario: [{ id: 'a1', tipo: 'arma', nome: 'Espada' }],
        seresSelados: [{ id: 's1', nome: 'Ser' }],
    });
    it('preenche nomes da origem e dos requisitos', () => {
        const r = comNomesNasReferencias(f, {
            nasceDe: { tipo: 'poder', id: 1 },
            requisitos: [
                { tipo: 'ligado', ref: { tipo: 'poder', id: 1 } },
                { tipo: 'ligado', ref: { tipo: 'tecnica', id: 2 } },
                { tipo: 'arma', id: 'a1' },
                { tipo: 'pacto', id: 's1' },
                { tipo: 'desarmado' },
            ],
        });
        expect(r.nasceDe).toEqual({ tipo: 'poder', id: '1', nome: 'Olho Especial' });
        expect(r.requisitos).toEqual([
            { tipo: 'ligado', ref: { tipo: 'poder', id: '1', nome: 'Olho Especial' } },
            { tipo: 'ligado', ref: { tipo: 'tecnica', id: '2', nome: 'Raio' } },
            { tipo: 'arma', id: 'a1', nome: 'Espada' },
            { tipo: 'pacto', id: 's1', nome: 'Ser' },
            { tipo: 'desarmado' },
        ]);
    });
    it('mantem nome existente quando o item nao esta na ficha', () => {
        const r = comNomesNasReferencias(f, {
            nasceDe: { tipo: 'poder', id: 99, nome: 'Antigo' },
            requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: 99, nome: 'Antigo' } }, { tipo: 'pacto', id: 'x', nome: 'Velho' }],
        });
        expect(r.nasceDe).toEqual({ tipo: 'poder', id: '99', nome: 'Antigo' });
        expect(r.requisitos[0].ref.nome).toBe('Antigo');
        expect(r.requisitos[1].nome).toBe('Velho');
    });
    it('item ausente e sem nome: fica so o id', () => {
        const r = comNomesNasReferencias(f, { nasceDe: { tipo: 'poder', id: 99 }, requisitos: [{ tipo: 'arma', id: 'zz' }] });
        expect(r.nasceDe).toEqual({ tipo: 'poder', id: '99' });
        expect(r.requisitos).toEqual([{ tipo: 'arma', id: 'zz' }]);
    });
    it('atualiza nome desatualizado pelo da ficha (achado pelo id)', () => {
        const r = comNomesNasReferencias(f, { nasceDe: { tipo: 'poder', id: 1, nome: 'Renomeado' } });
        expect(r.nasceDe.nome).toBe('Olho Especial');
    });
    it('sem argumentos / vazio', () => {
        expect(comNomesNasReferencias(f)).toEqual({ nasceDe: null, requisitos: [] });
        expect(comNomesNasReferencias(null, { nasceDe: { tipo: 'poder', nome: 'A' } }).nasceDe).toEqual({ tipo: 'poder', nome: 'A' });
    });
    it('armaEspiritual nao recebe nome', () => {
        const r = comNomesNasReferencias(f, { nasceDe: { tipo: 'armaEspiritual' }, requisitos: [{ tipo: 'arma', id: AE }] });
        expect(r.nasceDe).toEqual({ tipo: 'armaEspiritual', id: AE });
        expect(r.requisitos).toEqual([{ tipo: 'arma', id: AE }]);
    });
});

describe('4. referenciasParaCopia', () => {
    it('remove ids, mantem nomes', () => {
        const c = referenciasParaCopia({
            nome: 'X',
            nasceDe: { tipo: 'poder', id: '1', nome: 'Olho Especial' },
            requisitos: [
                { tipo: 'ligado', ref: { tipo: 'poder', id: '1', nome: 'Olho Especial' } },
                { tipo: 'arma', id: 'a1', nome: 'Espada' },
                { tipo: 'pacto', id: 's', nome: 'Ser' },
                { tipo: 'armaTipo', valores: ['espada'] },
                { tipo: 'desarmado' },
            ],
        });
        expect(c.nasceDe).toEqual({ tipo: 'poder', nome: 'Olho Especial' });
        expect(c.requisitos).toEqual([
            { tipo: 'ligado', ref: { tipo: 'poder', nome: 'Olho Especial' } },
            { tipo: 'arma', nome: 'Espada' },
            { tipo: 'pacto', nome: 'Ser' },
            { tipo: 'armaTipo', valores: ['espada'] },
            { tipo: 'desarmado' },
        ]);
    });
    it('mantem id da arma espiritual (origem e requisito)', () => {
        const c = referenciasParaCopia({ nasceDe: { tipo: 'armaEspiritual', id: AE }, requisitos: [{ tipo: 'arma', id: AE }] });
        expect(c.nasceDe).toEqual({ tipo: 'armaEspiritual', id: AE });
        expect(c.requisitos).toEqual([{ tipo: 'arma', id: AE }]);
    });
    it('descarta referencias sem nome e apaga campos vazios', () => {
        const c = referenciasParaCopia({
            nasceDe: { tipo: 'poder', id: '1' },
            requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: '1' } }, { tipo: 'arma', id: 'a' }, { tipo: 'pacto', id: 'p' }],
            requisitosLiberados: true,
        });
        expect('nasceDe' in c).toBe(false);
        expect('requisitos' in c).toBe(false);
        expect('requisitosLiberados' in c).toBe(false);
    });
    it('descarta so as sem nome, mantendo as outras', () => {
        const c = referenciasParaCopia({ requisitos: [{ tipo: 'pacto', id: 'p' }, { tipo: 'pacto', id: 'q', nome: 'Q' }] });
        expect(c.requisitos).toEqual([{ tipo: 'pacto', nome: 'Q' }]);
    });
    it('remove requisitosLiberados mesmo com requisitos validos', () => {
        const c = referenciasParaCopia({ requisitos: [{ tipo: 'desarmado' }], requisitosLiberados: true });
        expect(c.requisitosLiberados).toBeUndefined();
        expect(c.requisitos).toEqual([{ tipo: 'desarmado' }]);
    });
    it('item sem nada e entradas invalidas', () => {
        expect(referenciasParaCopia({ nome: 'A' })).toEqual({ nome: 'A' });
        expect(referenciasParaCopia(null)).toBeNull();
        expect(referenciasParaCopia(undefined)).toBeUndefined();
        expect(referenciasParaCopia('x')).toBe('x');
    });
    it('muda no lugar (mesma referencia)', () => {
        const o = { nasceDe: { tipo: 'poder', id: '1', nome: 'A' } };
        expect(referenciasParaCopia(o)).toBe(o);
    });
    it('origem de tecnica/arma/pacto por nome sobrevive', () => {
        const c = referenciasParaCopia({ nasceDe: { tipo: 'pacto', id: 's', nome: 'Ser' } });
        expect(c.nasceDe).toEqual({ tipo: 'pacto', nome: 'Ser' });
    });
});

describe('5. ponta a ponta: professor -> aluno', () => {
    function professor() {
        const f = fichaBase({
            poderes: [
                { id: 1, nome: 'Olho Especial', categoria: 'habilidade', ativa: true },
                { id: 2, nome: 'Ilusao', categoria: 'habilidade', ativa: true },
            ],
        });
        const refs = comNomesNasReferencias(f, {
            nasceDe: { tipo: 'poder', id: 1 },
            requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: 1 } }],
        });
        f.poderes[1].nasceDe = refs.nasceDe;
        f.poderes[1].requisitos = refs.requisitos;
        f.poderes[1].requisitosLiberados = true;
        return f;
    }
    function aluno(copia) {
        return fichaBase({
            poderes: [
                { id: 99, nome: 'Olho Especial', categoria: 'habilidade', ativa: false },
                { id: 100, ...copia },
            ],
        });
    }

    it('professor guarda nomes nas referencias', () => {
        const p = professor();
        expect(p.poderes[1].nasceDe).toEqual({ tipo: 'poder', id: '1', nome: 'Olho Especial' });
        expect(p.poderes[1].requisitos[0].ref).toEqual({ tipo: 'poder', id: '1', nome: 'Olho Especial' });
    });

    it('copia ensinada nao tem ids, estado nem liberacao', () => {
        const copia = prepararItemEnsinado(professor().poderes[1]);
        expect(copia.id).toBeUndefined();
        expect(copia.ativa).toBe(false);
        expect(copia.requisitosLiberados).toBeUndefined();
        expect(copia.nasceDe).toEqual({ tipo: 'poder', nome: 'Olho Especial' });
        expect(copia.requisitos).toEqual([{ tipo: 'ligado', ref: { tipo: 'poder', nome: 'Olho Especial' } }]);
    });

    it('nao altera o item original do professor', () => {
        const p = professor();
        prepararItemEnsinado(p.poderes[1]);
        expect(p.poderes[1].nasceDe.id).toBe('1');
        expect(p.poderes[1].requisitosLiberados).toBe(true);
    });

    it('avaliarRequisitos: falso com Olho desligado, verdadeiro com ativa', () => {
        const a = aluno(prepararItemEnsinado(professor().poderes[1]));
        const copia = a.poderes[1];
        expect(avaliarRequisitos(a, copia).ok).toBe(false);
        expect(avaliarRequisitos(a, copia).faltando).toEqual(['Olho Especial ligado(a)']);
        a.poderes[0].ativa = true;
        expect(avaliarRequisitos(a, copia).ok).toBe(true);
    });

    it('montarArvore e filhasDe mostram a copia sob o id 99', () => {
        const a = aluno(prepararItemEnsinado(professor().poderes[1]));
        expect(filhasDe(a, chavePoder(99)).map(x => x.item.id)).toEqual([100]);
        const arv = montarArvore(a);
        expect(arv).toHaveLength(1);
        expect(arv[0].chave).toBe('poder:99');
        expect(arv[0].filhos.map(n => n.chave)).toEqual(['poder:100']);
        expect(arv[0].filhos[0].faltando).toEqual(['Olho Especial ligado(a)']);
    });

    it('sem Olho Especial na ficha do aluno: copia vira raiz e requisito nao e atendido', () => {
        const copia = prepararItemEnsinado(professor().poderes[1]);
        const a = fichaBase({ poderes: [{ id: 100, ...copia }] });
        const arv = montarArvore(a);
        expect(arv.map(n => n.chave)).toEqual(['poder:100']);
        expect(avaliarRequisitos(a, a.poderes[0]).faltando).toEqual(['Olho Especial (não está na ficha)']);
        expect(descreverNasceDe(a, a.poderes[0].nasceDe)).toBe('Olho Especial (não está na ficha)');
    });

    it('desligarSemRequisito desliga a copia quando o Olho Especial desliga', () => {
        const a = aluno(prepararItemEnsinado(professor().poderes[1]));
        a.poderes[0].ativa = true;
        a.poderes[1].ativa = true;
        expect(desligarSemRequisito(a)).toEqual([]);
        expect(a.poderes[1].ativa).toBe(true);
        a.poderes[0].ativa = false;
        expect(desligarSemRequisito(a)).toEqual(['Ilusao']);
        expect(a.poderes[1].ativa).toBe(false);
    });

    it('cascata: filha da copia tambem desliga', () => {
        const a = aluno(prepararItemEnsinado(professor().poderes[1]));
        a.poderes.push({ id: 101, nome: 'Neta', ativa: true, nasceDe: { tipo: 'poder', id: '100' }, requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: '100' } }] });
        a.poderes[0].ativa = true;
        a.poderes[1].ativa = true;
        a.poderes[0].ativa = false;
        const nomes = desligarSemRequisito(a);
        expect(nomes.sort()).toEqual(['Ilusao', 'Neta']);
    });
});
