import { describe, it, expect } from 'vitest';
import {
    registrarExpansaoVista, expansoesQueVejo, entradaEhExpansao, podeDesbloquear, desbloquearEntrada, registrarVisto, confirmarEntrada,
    adicionarEntradaLivre, resumoDespertares, descartarEntrada, arquivoDaSingularidade, LIMITE_ARQUIVO, TIPO_ENTRADA_TECNICA,
} from './singularidade';

const natsu = (extra = {}) => ({ hierarquia: { singularidade: '0', singularidadeAcesso: 0 }, poderes: [], ...extra });
const vista = { dono: 'Gojo', id: 'e1', nome: 'Vazio Infinito' };
const item = (extra = {}) => ({ id: 'e1', nome: 'Vazio Infinito', categoria: 'expansao', expansao: { raio: 3 }, ativa: true, expansaoAtiva: { cenaId: 'c1', x: 0, y: 0, raio: 3 }, ...extra });

describe('registrarExpansaoVista', () => {
    it('entra conhecida com vistaAberta e não duplica', () => {
        const f = natsu();
        const e = registrarExpansaoVista(f, vista, 10);
        expect(e).toMatchObject({ origem: 'visto', estado: 'conhecido', vistaAberta: true, categoria: 'expansao', tipo: 'poder', dono: 'Gojo', itemId: 'e1' });
        expect(registrarExpansaoVista(f, vista, 20)).toBeNull();
        expect(arquivoDaSingularidade(f)).toHaveLength(1);
    });
    it('promove a pendente existente sem duplicar', () => {
        const f = natsu();
        const p = registrarVisto(f, { ...vista, tipo: 'poder', categoria: 'habilidade' });
        const e = registrarExpansaoVista(f, vista);
        expect(e.id).toBe(p.id);
        expect(arquivoDaSingularidade(f)).toEqual([expect.objectContaining({ id: p.id, estado: 'conhecido', categoria: 'expansao', vistaAberta: true })]);
    });
    it('só Grau 0, com nome e dono', () => {
        for (const f of [null, { poderes: [] }, natsu({ hierarquia: { singularidade: '1' } })]) expect(registrarExpansaoVista(f, vista)).toBeNull();
        expect(registrarExpansaoVista(natsu(), { dono: '', nome: 'x' })).toBeNull();
        expect(registrarExpansaoVista(natsu(), { dono: 'a', nome: ' ' })).toBeNull();
    });
    it('Arquivo cheio: não entra', () => {
        const f = natsu({ singularidade: { arquivo: Array.from({ length: LIMITE_ARQUIVO }, (_, i) => ({ id: `a${i}`, nome: `n${i}`, origem: 'livre' })) } });
        expect(registrarExpansaoVista(f, vista)).toBeNull();
    });
});

describe('expansoesQueVejo', () => {
    const eu = (extra = {}) => ({ posicao: { x: 9, y: 9, cenaId: 'c1' }, poderes: [], ...extra });
    const outro = (p = item()) => ({ poderes: [p] });
    it('expansão de outro na minha cena, mesmo fora da área', () => {
        expect(expansoesQueVejo({ Natsu: eu(), Gojo: outro() }, 'Natsu', 'c1')).toEqual([{ dono: 'Gojo', id: 'e1', nome: 'Vazio Infinito' }]);
    });
    it('ignora a minha, as desligadas e as de outra cena', () => {
        expect(expansoesQueVejo({ Natsu: eu({ poderes: [item()] }) }, 'Natsu', 'c1')).toEqual([]);
        expect(expansoesQueVejo({ Natsu: eu(), Gojo: outro(item({ ativa: false })) }, 'Natsu', 'c1')).toEqual([]);
        expect(expansoesQueVejo({ Natsu: eu(), Gojo: outro() }, 'Natsu', 'c2')).toEqual([]);
    });
    it('sem meu token na cena (ou sem cena/ficha) não vejo', () => {
        expect(expansoesQueVejo({ Natsu: { poderes: [] }, Gojo: outro() }, 'Natsu', 'c1')).toEqual([]);
        expect(expansoesQueVejo({ Natsu: eu({ posicao: { x: 0, y: 0, cenaId: 'c2' } }), Gojo: outro() }, 'Natsu', 'c1')).toEqual([]);
        expect(expansoesQueVejo({ Gojo: outro() }, 'Natsu', 'c1')).toEqual([]);
        expect(expansoesQueVejo({ Natsu: eu(), Gojo: outro() }, 'Natsu', '')).toEqual([]);
    });
    it('expansão de plano isolado: só se eu estiver dentro do plano', () => {
        const plano = outro(item({ expansaoAtiva: { cenaId: 'c1', plano: 'alma1' } }));
        expect(expansoesQueVejo({ Natsu: eu(), Gojo: plano }, 'Natsu', 'c1')).toEqual([]);
        const dentro = eu({ combate: { planoExpansao: { chave: 'alma1' } } });
        expect(expansoesQueVejo({ Natsu: dentro, Gojo: plano }, 'Natsu', 'c1')).toHaveLength(1);
    });
});

describe('desbloquear Expansão vista', () => {
    it('grátis com 0 Despertares; item desligado, sem expansaoAtiva, gratis=true e não conta como usado', () => {
        const f = natsu();
        const e = registrarExpansaoVista(f, vista);
        expect(resumoDespertares(f).livres).toBe(0);
        expect(podeDesbloquear(f, e, item())).toEqual({ ok: true, motivo: '', gratis: true });
        const novo = desbloquearEntrada(f, e, item(), 'novo1');
        expect(novo.despertarSingularidade).toMatchObject({ entradaId: e.id, de: 'Gojo', gratis: true });
        expect(novo.ativa).toBe(false);
        expect(novo.expansaoAtiva).toBeUndefined();
        expect(resumoDespertares(f)).toMatchObject({ usados: 0, livres: 0 });
        expect(podeDesbloquear(f, e, item()).ok).toBe(false);
        expect(desbloquearEntrada(f, e, item(), 'novo2')).toBeNull();
        expect(descartarEntrada(f, e.id)).toBe(false);
        expect(f.poderes).toHaveLength(1);
    });
    it('gratis não gasta os Despertares que o portador tem', () => {
        const f = natsu({ hierarquia: { singularidade: '0', singularidadeAcesso: 10 } });
        desbloquearEntrada(f, registrarExpansaoVista(f, vista), item(), 'n');
        expect(resumoDespertares(f)).toMatchObject({ total: 2, usados: 0, livres: 2 });
    });
    it('Expansão escrita pelo Mestre ou capturada de um golpe exige Despertar', () => {
        const f = natsu();
        const livre = adicionarEntradaLivre(f, { nome: 'Domínio X', categoria: 'expansao' });
        const golpe = registrarVisto(f, { ...vista, tipo: 'poder', categoria: 'expansao' });
        confirmarEntrada(f, golpe.id);
        const golpeConfirmado = arquivoDaSingularidade(f).find(x => x.id === golpe.id);
        for (const [e, i] of [[livre, null], [golpeConfirmado, item()]]) {
            expect(entradaEhExpansao(e, i)).toBe(false);
            expect(podeDesbloquear(f, e, i)).toMatchObject({ ok: false, motivo: expect.stringContaining('Sem Despertar') });
        }
        f.hierarquia.singularidadeAcesso = 5;
        const novo = desbloquearEntrada(f, golpeConfirmado, item(), 'n');
        expect(novo.despertarSingularidade.gratis).toBeUndefined();
        expect(resumoDespertares(f)).toMatchObject({ usados: 1, livres: 0 });
    });
    it('vistaAberta não dá de graça se o item de origem não é Expansão, nem técnica', () => {
        const f = natsu();
        const e = registrarExpansaoVista(f, vista);
        expect(entradaEhExpansao(e, item({ categoria: 'habilidade' }))).toBe(false);
        expect(entradaEhExpansao({ ...e, tipo: TIPO_ENTRADA_TECNICA }, null)).toBe(false);
        expect(entradaEhExpansao(null)).toBe(false);
    });
    it('sem o item de origem não desbloqueia', () => {
        const f = natsu();
        expect(podeDesbloquear(f, registrarExpansaoVista(f, vista), null).ok).toBe(false);
    });
});
