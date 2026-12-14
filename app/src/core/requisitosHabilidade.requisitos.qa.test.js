import { describe, it, expect, vi } from 'vitest';
import {
    normalizarRequisitos, normalizarOrigem, avaliarRequisitos, desligarSemRequisito, descendentesDe, opcoesDeOrigem,
    montarArvore, tiposArmaExtra, tiposArmaDaMesa, caminhosDaCascata, LIMITE_REQUISITOS, TIPOS_ARMA, semAcento,
    requisitoDaOrigem, filhasDe, descreverRequisito,
} from './requisitosHabilidade';

const lig = (tipo, id) => ({ tipo: 'ligado', ref: { tipo, id } });

describe('normalizarRequisitos', () => {
    it('descarta invalidos e nao-arrays', () => {
        expect(normalizarRequisitos(null)).toEqual([]);
        expect(normalizarRequisitos(undefined)).toEqual([]);
        expect(normalizarRequisitos('x')).toEqual([]);
        expect(normalizarRequisitos(42)).toEqual([]);
        expect(normalizarRequisitos([null, 1, 'a', {}, { tipo: 'zzz' }, { tipo: 'ligado' }, { tipo: 'ligado', ref: { tipo: 'arma', id: 1 } },
            { tipo: 'ligado', ref: { tipo: 'poder', id: '' } }, { tipo: 'armaTipo', valores: [] }, { tipo: 'armaTipo' }, { tipo: 'arma' }, { tipo: 'pacto', id: '' }])).toEqual([]);
    });
    it('aceita ids numericos e converte para texto', () => {
        expect(normalizarRequisitos([lig('poder', 5)])).toEqual([lig('poder', '5')]);
    });
    it('remove duplicados (incluindo armaTipo com acento/ordem diferentes)', () => {
        const r = normalizarRequisitos([lig('poder', '1'), lig('poder', 1), { tipo: 'desarmado' }, { tipo: 'desarmado' },
            { tipo: 'armaTipo', valores: ['lança', 'espada'] }, { tipo: 'armaTipo', valores: ['ESPADA', 'lanca'] }]);
        expect(r).toHaveLength(3);
    });
    it('armaTipo: dedupe de valores, limpa caracteres perigosos', () => {
        const [r] = normalizarRequisitos([{ tipo: 'armaTipo', valores: ['Espada', 'espada', ' a.b/c ', ''] }]);
        expect(r.valores).toEqual(['espada', 'abc']);
    });
    it('limita a 8', () => {
        const muitos = Array.from({ length: 20 }, (_, i) => lig('poder', String(i)));
        expect(normalizarRequisitos(muitos)).toHaveLength(LIMITE_REQUISITOS);
        expect(LIMITE_REQUISITOS).toBe(8);
    });
    it('aceita objeto (forma do Firebase)', () => {
        const r = normalizarRequisitos({ 0: { tipo: 'desarmado' }, 1: lig('tecnica', 'a') });
        expect(r).toEqual([{ tipo: 'desarmado' }, lig('tecnica', 'a')]);
    });
    it('ids muito longos sao cortados em 60', () => {
        const [r] = normalizarRequisitos([{ tipo: 'arma', id: 'x'.repeat(100) }]);
        expect(r.id).toHaveLength(60);
    });
});

describe('normalizarOrigem', () => {
    it('invalidos viram null', () => {
        expect(normalizarOrigem(null)).toBeNull();
        expect(normalizarOrigem('poder')).toBeNull();
        expect(normalizarOrigem({ tipo: 'x', id: 1 })).toBeNull();
        expect(normalizarOrigem({ tipo: 'poder' })).toBeNull();
        expect(normalizarOrigem({ tipo: 'poder', id: '' })).toBeNull();
    });
    it('validos', () => {
        expect(normalizarOrigem({ tipo: 'poder', id: 3 })).toEqual({ tipo: 'poder', id: '3' });
        expect(normalizarOrigem({ tipo: 'tecnica', id: 'a' })).toEqual({ tipo: 'tecnica', id: 'a' });
        expect(normalizarOrigem({ tipo: 'pacto', id: 'p' })).toEqual({ tipo: 'pacto', id: 'p' });
        expect(normalizarOrigem({ tipo: 'armaEspiritual' })).toEqual({ tipo: 'armaEspiritual', id: 'arma_espiritual' });
    });
});

describe('avaliarRequisitos', () => {
    const av = (ficha, requisitos, extra = {}) => avaliarRequisitos(ficha, { nome: 'Item', requisitos, ...extra });

    it('sem requisitos: ok, total 0', () => {
        expect(avaliarRequisitos({}, { requisitos: [] })).toEqual({ ok: true, liberado: false, faltando: [], total: 0 });
        expect(avaliarRequisitos({}, null)).toMatchObject({ ok: true, total: 0 });
        expect(avaliarRequisitos(null, { requisitos: undefined })).toMatchObject({ ok: true });
    });
    it('ligado poder: ativo ok, inativo falta, inexistente falta', () => {
        const f = { poderes: [{ id: 1, nome: 'Forma X', ativa: true }, { id: 2, nome: 'Forma Y', ativa: false }] };
        expect(av(f, [lig('poder', '1')]).ok).toBe(true);
        const r = av(f, [lig('poder', '2')]);
        expect(r.ok).toBe(false);
        expect(r.faltando).toEqual(['Forma Y ligado(a)']);
        const r2 = av(f, [lig('poder', '99')]);
        expect(r2.ok).toBe(false);
        expect(r2.faltando[0]).toMatch(/não existe mais/);
    });
    it('ligado tecnica: equipada ok', () => {
        const f = { ataquesElementais: [{ id: 'a', nome: 'Bola', equipado: true }, { id: 'b', nome: 'Raio', equipado: false }] };
        expect(av(f, [lig('tecnica', 'a')]).ok).toBe(true);
        expect(av(f, [lig('tecnica', 'b')]).faltando).toEqual(['Raio equipada']);
        expect(av(f, [lig('tecnica', 'z')]).faltando[0]).toMatch(/Técnica que não existe mais/);
    });
    it('armaTipo: equipada do tipo, ignora acento e caixa', () => {
        const f = { inventario: [{ id: 1, tipo: 'arma', nome: 'Lanca', armaTipo: 'lança', equipado: true }] };
        expect(av(f, [{ tipo: 'armaTipo', valores: ['lanca'] }]).ok).toBe(true);
        expect(av(f, [{ tipo: 'armaTipo', valores: ['LANÇA'] }]).ok).toBe(true);
        expect(av(f, [{ tipo: 'armaTipo', valores: ['espada', 'lanca'] }]).ok).toBe(true);
        expect(av(f, [{ tipo: 'armaTipo', valores: ['espada'] }]).ok).toBe(false);
    });
    it('armaTipo: arma nao equipada nao conta; artefato com armaTipo conta; item comum nao', () => {
        const f = { inventario: [
            { id: 1, tipo: 'arma', armaTipo: 'espada', equipado: false },
            { id: 2, tipo: 'artefato', armaTipo: 'arco', equipado: true },
            { id: 3, tipo: 'consumivel', armaTipo: 'machado', equipado: true },
        ] };
        expect(av(f, [{ tipo: 'armaTipo', valores: ['espada'] }]).ok).toBe(false);
        expect(av(f, [{ tipo: 'armaTipo', valores: ['arco'] }]).ok).toBe(true);
        expect(av(f, [{ tipo: 'armaTipo', valores: ['machado'] }]).ok).toBe(false);
    });
    it('armaTipo: faltando lista tipos com "ou"', () => {
        const r = av({}, [{ tipo: 'armaTipo', valores: ['espada', 'lança'] }]);
        expect(r.faltando).toEqual(['Espada ou Lança na mão']);
    });
    it('desarmado: ok sem arma equipada, falha com arma equipada', () => {
        expect(av({}, [{ tipo: 'desarmado' }]).ok).toBe(true);
        expect(av({ inventario: [{ id: 1, tipo: 'arma', equipado: false }] }, [{ tipo: 'desarmado' }]).ok).toBe(true);
        const r = av({ inventario: [{ id: 1, tipo: 'arma', equipado: true }] }, [{ tipo: 'desarmado' }]);
        expect(r.ok).toBe(false);
        expect(r.faltando).toEqual(['estar desarmado']);
    });
    it('arma especifica do inventario', () => {
        const f = { inventario: [{ id: 7, tipo: 'arma', nome: 'Katana', equipado: true }, { id: 8, tipo: 'arma', nome: 'Maça', equipado: false }] };
        expect(av(f, [{ tipo: 'arma', id: '7' }]).ok).toBe(true);
        expect(av(f, [{ tipo: 'arma', id: '8' }]).faltando).toEqual(['Maça equipada']);
        expect(av(f, [{ tipo: 'arma', id: '404' }]).faltando[0]).toMatch(/não existe mais/);
    });
    describe('arma_espiritual', () => {
        const base = (extra = {}) => ({ armaEspiritual: { nome: 'Lamina', armaTipo: 'espada', acessoArma: true, ...extra } });
        it('equipada (default) com acesso conta', () => {
            expect(av(base(), [{ tipo: 'arma', id: 'arma_espiritual' }]).ok).toBe(true);
            expect(av(base(), [{ tipo: 'armaTipo', valores: ['espada'] }]).ok).toBe(true);
            expect(av(base(), [{ tipo: 'desarmado' }]).ok).toBe(false);
        });
        it('equipada === false nao conta (desarmado vale)', () => {
            const f = base({ equipada: false });
            expect(av(f, [{ tipo: 'arma', id: 'arma_espiritual' }]).ok).toBe(false);
            expect(av(f, [{ tipo: 'desarmado' }]).ok).toBe(true);
        });
        it('sem acesso nao conta', () => {
            const f = base({ acessoArma: false });
            expect(av(f, [{ tipo: 'arma', id: 'arma_espiritual' }]).ok).toBe(false);
            expect(av(f, [{ tipo: 'desarmado' }]).ok).toBe(true);
        });
        it('ficha antiga sem flag: acesso deriva do conteudo', () => {
            expect(av({ armaEspiritual: { nome: 'Velha', armaTipo: 'lança' } }, [{ tipo: 'arma', id: 'arma_espiritual' }]).ok).toBe(true);
            expect(av({ armaEspiritual: {} }, [{ tipo: 'arma', id: 'arma_espiritual' }]).ok).toBe(false);
        });
        it('descricao usa nome da arma ou padrao', () => {
            expect(av(base(), [{ tipo: 'arma', id: 'arma_espiritual' }]).faltando).toEqual([]);
            expect(descreverRequisito(base({ nome: '' }), { tipo: 'arma', id: 'arma_espiritual' })).toBe('Arma Espiritual equipada');
            expect(descreverRequisito({}, { tipo: 'arma', id: 'arma_espiritual' })).toMatch(/não existe mais/);
        });
    });
    it('pacto: ativo ok; inativo/inexistente falta', () => {
        const f = { seresSelados: [{ id: 'p1', nome: 'Fenix', ativo: true }, { id: 'p2', nome: 'Lobo', ativo: false }] };
        expect(av(f, [{ tipo: 'pacto', id: 'p1' }]).ok).toBe(true);
        expect(av(f, [{ tipo: 'pacto', id: 'p2' }]).faltando).toEqual(['Pacto com Lobo sincronizado']);
        expect(av(f, [{ tipo: 'pacto', id: 'zz' }]).faltando[0]).toMatch(/não existe mais/);
    });
    it('multiplos: todos precisam valer; faltando lista so os que faltam', () => {
        const f = { poderes: [{ id: 1, nome: 'A', ativa: true }, { id: 2, nome: 'B', ativa: false }] };
        const r = av(f, [lig('poder', '1'), lig('poder', '2'), { tipo: 'desarmado' }]);
        expect(r.ok).toBe(false);
        expect(r.total).toBe(3);
        expect(r.faltando).toEqual(['B ligado(a)']);
    });
    it('liberado pelo Mestre: ok=true, liberado=true, so quando havia falta', () => {
        const r = av({}, [{ tipo: 'arma', id: 'x' }], { requisitosLiberados: true });
        expect(r.ok).toBe(true);
        expect(r.liberado).toBe(true);
        expect(r.faltando.length).toBe(1);
        const ok = av({}, [{ tipo: 'desarmado' }], { requisitosLiberados: true });
        expect(ok).toMatchObject({ ok: true, liberado: false, faltando: [] });
    });
    it('requisitos invalidos sao ignorados (nao travam)', () => {
        expect(av({}, [{ tipo: 'lixo' }, null]).ok).toBe(true);
    });
});

describe('desligarSemRequisito', () => {
    it('ficha nula/sem nada devolve []', () => {
        expect(desligarSemRequisito(null)).toEqual([]);
        expect(desligarSemRequisito({})).toEqual([]);
    });
    it('desliga o que perdeu requisito e devolve nomes; deixa o que ainda vale', () => {
        const f = { poderes: [
            { id: 1, nome: 'Espadada', ativa: true, requisitos: [{ tipo: 'armaTipo', valores: ['espada'] }] },
            { id: 2, nome: 'Livre', ativa: true },
            { id: 3, nome: 'Punho', ativa: true, requisitos: [{ tipo: 'desarmado' }] },
        ] };
        expect(desligarSemRequisito(f)).toEqual(['Espadada']);
        expect(f.poderes.map(p => p.ativa)).toEqual([false, true, true]);
    });
    it('nao liga nem mexe em itens ja desligados', () => {
        const f = { poderes: [{ id: 1, nome: 'A', ativa: false, requisitos: [{ tipo: 'desarmado' }] }] };
        expect(desligarSemRequisito(f)).toEqual([]);
        expect(f.poderes[0].ativa).toBe(false);
    });
    it('cascata Forma -> Habilidade -> Tecnica', () => {
        const f = {
            poderes: [
                { id: 'forma', nome: 'Forma', ativa: false },
                { id: 'hab', nome: 'Habilidade', ativa: true, requisitos: [lig('poder', 'forma')] },
            ],
            ataquesElementais: [{ id: 't', nome: 'Tecnica', equipado: true, requisitos: [lig('poder', 'hab')] }],
        };
        const nomes = desligarSemRequisito(f);
        expect(nomes).toEqual(expect.arrayContaining(['Habilidade', 'Tecnica']));
        expect(nomes).toHaveLength(2);
        expect(f.poderes[1].ativa).toBe(false);
        expect(f.ataquesElementais[0].equipado).toBe(false);
    });
    it('cascata com ordem invertida (neta listada antes da mae) ainda resolve', () => {
        const f = {
            poderes: [
                { id: 'neta', nome: 'Neta', ativa: true, requisitos: [lig('poder', 'filha')] },
                { id: 'filha', nome: 'Filha', ativa: true, requisitos: [lig('poder', 'mae')] },
                { id: 'mae', nome: 'Mae', ativa: false },
            ],
        };
        expect(desligarSemRequisito(f).sort()).toEqual(['Filha', 'Neta']);
    });
    it('Tecnica desequipada derruba Poder que a exige', () => {
        const f = { poderes: [{ id: 1, nome: 'P', ativa: true, requisitos: [lig('tecnica', 't')] }], ataquesElementais: [{ id: 't', nome: 'T', equipado: false }] };
        expect(desligarSemRequisito(f)).toEqual(['P']);
    });
    it('usa o callback desligarPoder quando fornecido', () => {
        const f = { poderes: [{ id: 1, nome: 'A', ativa: true, requisitos: [{ tipo: 'desarmado' }] }], inventario: [{ id: 9, tipo: 'arma', equipado: true }] };
        const cb = vi.fn((fi, id) => { fi.poderes.find(p => p.id === id).ativa = false; });
        expect(desligarSemRequisito(f, cb)).toEqual(['A']);
        expect(cb).toHaveBeenCalledWith(f, 1);
    });
    it('se o callback nao desliga, nao entra em loop infinito nem reporta', () => {
        const f = { poderes: [{ id: 1, nome: 'A', ativa: true, requisitos: [{ tipo: 'desarmado' }] }], inventario: [{ id: 9, tipo: 'arma', equipado: true }] };
        const cb = vi.fn();
        expect(desligarSemRequisito(f, cb)).toEqual([]);
        expect(cb.mock.calls.length).toBeLessThanOrEqual(20);
    });
    it('ciclo A<->B: termina', () => {
        const f = { poderes: [
            { id: 'a', nome: 'A', ativa: true, requisitos: [lig('poder', 'b'), { tipo: 'desarmado' }] },
            { id: 'b', nome: 'B', ativa: true, requisitos: [lig('poder', 'a')] },
        ], inventario: [{ id: 1, tipo: 'arma', equipado: true }] };
        const nomes = desligarSemRequisito(f);
        expect(nomes.sort()).toEqual(['A', 'B']);
        expect(f.poderes.every(p => !p.ativa)).toBe(true);
    });
    it('requisitos em forma de objeto tambem sao respeitados', () => {
        const f = { poderes: [{ id: 1, nome: 'A', ativa: true, requisitos: { 0: { tipo: 'pacto', id: 'x' } } }] };
        expect(desligarSemRequisito(f)).toEqual(['A']);
    });
    it('liberado pelo Mestre nao e desligado', () => {
        const f = { poderes: [{ id: 1, nome: 'A', ativa: true, requisitosLiberados: true, requisitos: [{ tipo: 'pacto', id: 'x' }] }] };
        expect(desligarSemRequisito(f)).toEqual([]);
        expect(f.poderes[0].ativa).toBe(true);
    });
});

describe('arvore e origem', () => {
    const ficha = () => ({
        poderes: [
            { id: 1, nome: 'Raiz', categoria: 'habilidade', ativa: true },
            { id: 2, nome: 'Filha', ativa: false, nasceDe: { tipo: 'poder', id: 1 }, requisitos: [lig('poder', '1')] },
            { id: 3, nome: 'Neta', nasceDe: { tipo: 'poder', id: 2 } },
            { id: 4, nome: 'Outra' },
        ],
        ataquesElementais: [{ id: 'a', nome: 'Tec', equipado: true, nasceDe: { tipo: 'poder', id: 3 } }],
    });
    it('descendentesDe acha filhas, netas e tecnicas', () => {
        expect([...descendentesDe(ficha(), 'poder:1')].sort()).toEqual(['poder:2', 'poder:3', 'tecnica:a']);
        expect(descendentesDe(ficha(), 'poder:4').size).toBe(0);
    });
    it('descendentesDe com ciclo termina', () => {
        const f = { poderes: [{ id: 1, nasceDe: { tipo: 'poder', id: 2 } }, { id: 2, nasceDe: { tipo: 'poder', id: 1 } }] };
        const d = descendentesDe(f, 'poder:1');
        expect(d.has('poder:2')).toBe(true);
    });
    it('opcoesDeOrigem exclui o proprio item e descendentes', () => {
        const valores = opcoesDeOrigem(ficha(), 'poder:1').map(o => o.valor);
        expect(valores).toEqual(['poder:4']);
        const v2 = opcoesDeOrigem(ficha(), 'poder:2').map(o => o.valor);
        expect(v2).toEqual(expect.arrayContaining(['poder:1', 'poder:4']));
        expect(v2).not.toContain('poder:2');
        expect(v2).not.toContain('poder:3');
        expect(v2).not.toContain('tecnica:a');
    });
    it('opcoesDeOrigem sem chaveAtual lista tudo, incluindo armas, arma espiritual e pactos', () => {
        const f = { ...ficha(), inventario: [{ id: 5, tipo: 'arma', nome: 'Espada' }, { id: 6, tipo: 'item', nome: 'Pocao' }], armaEspiritual: { nome: 'Alma' }, seresSelados: [{ id: 's', nome: 'Fenix' }] };
        const o = opcoesDeOrigem(f);
        const valores = o.map(x => x.valor);
        expect(valores).toEqual(expect.arrayContaining(['poder:1', 'tecnica:a', 'arma:5', 'armaEspiritual:arma_espiritual', 'pacto:s']));
        expect(valores).not.toContain('arma:6');
        expect(o.find(x => x.valor === 'pacto:s').nome).toBe('Pacto com Fenix');
    });
    it('opcoesDeOrigem em ficha vazia', () => {
        expect(opcoesDeOrigem(null)).toEqual([]);
        expect(opcoesDeOrigem({})).toEqual([]);
    });
    it('requisitoDaOrigem por tipo', () => {
        expect(requisitoDaOrigem({ tipo: 'poder', id: '1' })).toEqual(lig('poder', '1'));
        expect(requisitoDaOrigem({ tipo: 'tecnica', id: 'a' })).toEqual(lig('tecnica', 'a'));
        expect(requisitoDaOrigem({ tipo: 'arma', id: '1' })).toEqual({ tipo: 'arma', id: '1' });
        expect(requisitoDaOrigem({ tipo: 'armaEspiritual' })).toEqual({ tipo: 'arma', id: 'arma_espiritual' });
        expect(requisitoDaOrigem({ tipo: 'pacto', id: 'p' })).toEqual({ tipo: 'pacto', id: 'p' });
        expect(requisitoDaOrigem(null)).toBeNull();
    });
    it('filhasDe', () => {
        expect(filhasDe(ficha(), 'poder:1').map(x => x.item.nome)).toEqual(['Filha']);
    });
    it('montarArvore: raizes, aninhamento, e dados do no', () => {
        const arv = montarArvore(ficha());
        expect(arv.map(r => r.nome)).toEqual(['Raiz', 'Outra']);
        const filha = arv[0].filhos[0];
        expect(filha.nome).toBe('Filha');
        expect(filha.filhos[0].nome).toBe('Neta');
        expect(filha.filhos[0].filhos[0]).toMatchObject({ tipo: 'tecnica', nome: 'Tec', ligado: true });
        expect(arv[0].ligado).toBe(true);
        expect(filha.ligado).toBe(false);
        expect(filha.faltando).toEqual([]);
    });
    it('montarArvore: no mostra faltando; liberado esconde faltando', () => {
        const f = ficha();
        f.poderes[1].requisitos = [{ tipo: 'desarmado' }, { tipo: 'pacto', id: 'x' }];
        f.inventario = [{ id: 1, tipo: 'arma', equipado: true }];
        let filha = montarArvore(f)[0].filhos[0];
        expect(filha.faltando.length).toBe(2);
        f.poderes[1].requisitosLiberados = true;
        filha = montarArvore(f)[0].filhos[0];
        expect(filha.faltando).toEqual([]);
        expect(filha.liberado).toBe(true);
    });
    it('montarArvore: ancoras (arma/pacto) so com filhas', () => {
        const f = {
            poderes: [{ id: 1, nome: 'Golpe', nasceDe: { tipo: 'arma', id: '5' } }],
            inventario: [{ id: 5, tipo: 'arma', nome: 'Espada' }, { id: 6, tipo: 'arma', nome: 'Sem filhas' }],
            seresSelados: [{ id: 's', nome: 'Fenix' }, { id: 't', nome: 'Lobo' }],
            ataquesElementais: [{ id: 'x', nome: 'Chama', nasceDe: { tipo: 'pacto', id: 's' } }],
        };
        const arv = montarArvore(f);
        const nomes = arv.map(r => r.nome);
        expect(nomes).toEqual(expect.arrayContaining(['Espada', 'Pacto com Fenix']));
        expect(nomes).not.toContain('Sem filhas');
        expect(nomes).not.toContain('Pacto com Lobo');
        expect(nomes).not.toContain('Golpe');
        expect(arv.find(r => r.nome === 'Espada')).toMatchObject({ tipo: 'ancora', filhos: [expect.objectContaining({ nome: 'Golpe' })] });
    });
    it('montarArvore: origem inexistente vira raiz', () => {
        const f = { poderes: [{ id: 1, nome: 'Orfa', nasceDe: { tipo: 'poder', id: 999 } }, { id: 2, nome: 'Orfa2', nasceDe: { tipo: 'arma', id: '999' } }] };
        expect(montarArvore(f).map(r => r.nome).sort()).toEqual(['Orfa', 'Orfa2']);
    });
    it('montarArvore: ciclo nao perde itens nem entra em loop', () => {
        const f = { poderes: [{ id: 1, nome: 'A', nasceDe: { tipo: 'poder', id: 2 } }, { id: 2, nome: 'B', nasceDe: { tipo: 'poder', id: 1 } }, { id: 3, nome: 'C' }] };
        const arv = montarArvore(f);
        const coletar = (ns) => ns.flatMap(n => [n.nome, ...coletar(n.filhos)]);
        const todos = coletar(arv);
        expect(todos.sort()).toEqual(['A', 'B', 'C']);
    });
    it('montarArvore: auto-referencia (A nasce de A) nao some', () => {
        const f = { poderes: [{ id: 1, nome: 'A', nasceDe: { tipo: 'poder', id: 1 } }] };
        const coletar = (ns) => ns.flatMap(n => [n.nome, ...coletar(n.filhos)]);
        expect(coletar(montarArvore(f))).toEqual(['A']);
    });
    it('montarArvore: ficha vazia', () => {
        expect(montarArvore(null)).toEqual([]);
        expect(montarArvore({})).toEqual([]);
    });
});

describe('tipos de arma da mesa', () => {
    it('tiposArmaExtra: dedupe, ignora fixos (com acento), vazio e invalidos', () => {
        const r = tiposArmaExtra({ tiposArmaExtra: ['Tridente', 'tridente', 'LANCA', 'lança', '', '  ', 'Mangual.', 'a/b'] });
        expect(r.map(t => t.id)).toEqual(['tridente', 'mangual', 'ab']);
        expect(r[0]).toEqual({ id: 'tridente', rotulo: 'Tridente', extra: true });
    });
    it('tiposArmaExtra aceita objeto e entradas nulas', () => {
        expect(tiposArmaExtra({ tiposArmaExtra: { a: 'Rede', b: 'rede' } }).map(t => t.id)).toEqual(['rede']);
        expect(tiposArmaExtra(null)).toEqual([]);
        expect(tiposArmaExtra({})).toEqual([]);
        expect(tiposArmaExtra({ tiposArmaExtra: 'x' })).toEqual([]);
    });
    it('tiposArmaExtra limita a 40 e corta nomes em 30', () => {
        const muitos = Array.from({ length: 60 }, (_, i) => `tipo${i}`);
        expect(tiposArmaExtra({ tiposArmaExtra: muitos })).toHaveLength(40);
        expect(tiposArmaExtra({ tiposArmaExtra: ['x'.repeat(50)] })[0].id).toHaveLength(30);
    });
    it('tiposArmaDaMesa = fixos + extras', () => {
        const r = tiposArmaDaMesa({ tiposArmaExtra: ['rede'] });
        expect(r).toHaveLength(TIPOS_ARMA.length + 1);
        expect(r[r.length - 1].id).toBe('rede');
    });
    it('tiposArmaDaMesa mantem valor atual desconhecido (sem duplicar conhecido, mesmo sem acento)', () => {
        const r = tiposArmaDaMesa(null, 'Zarabatana');
        expect(r[r.length - 1]).toEqual({ id: 'Zarabatana', rotulo: 'Zarabatana', extra: true });
        expect(tiposArmaDaMesa(null, 'lanca')).toHaveLength(TIPOS_ARMA.length);
        expect(tiposArmaDaMesa(null, 'LANÇA')).toHaveLength(TIPOS_ARMA.length);
        expect(tiposArmaDaMesa(null, '')).toHaveLength(TIPOS_ARMA.length);
        expect(tiposArmaDaMesa(null, undefined)).toHaveLength(TIPOS_ARMA.length);
    });
    it('semAcento', () => {
        expect(semAcento('LANÇA')).toBe('lanca');
        expect(semAcento(null)).toBe('');
    });
});

describe('caminhosDaCascata', () => {
    it('lista so itens com requisitos, com o indice certo', () => {
        const f = { poderes: [{ id: 1 }, { id: 2, requisitos: [] }, null, { id: 3, requisitos: [{ tipo: 'desarmado' }] }], ataquesElementais: [{ id: 'a', requisitos: [{ tipo: 'desarmado' }] }, { id: 'b' }] };
        expect(caminhosDaCascata(f)).toEqual(['poderes/1/ativa', 'poderes/3/ativa', 'ataquesElementais/0/equipado']);
    });
    it('vazio', () => {
        expect(caminhosDaCascata(null)).toEqual([]);
        expect(caminhosDaCascata({})).toEqual([]);
    });
});
