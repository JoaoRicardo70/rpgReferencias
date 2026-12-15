import { describe, it, expect } from 'vitest';
import { ehUsoDireto, normalizarDireto, habilidadeDoItem, motivoNaoPodeUsarDireto, usarDireto, descreverDireto } from './usoDireto';
import { FATOR_EXIBICAO_VITAIS } from './vitals';

const F = FATOR_EXIBICAO_VITAIS;
const stat = (atual) => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
const item = (extra = {}) => ({ id: 'i1', nome: 'Rajada', categoria: 'habilidade', uso: 'direto', ativa: false, direto: { dano: { valor: '300' }, alvo: 'um' }, ...extra });
const ficha = (poderes = [item()], extra = {}) => ({
    vida: stat(100 * F), mana: stat(100 * F), aura: stat(100 * F), chakra: stat(100 * F), corpo: stat(100 * F),
    poderes, combate: {}, ...extra,
});

describe('ehUsoDireto', () => {
    it('so e verdadeiro para uso === "direto"', () => {
        expect(ehUsoDireto({ uso: 'direto' })).toBe(true);
        expect(ehUsoDireto({ uso: 'ligar' })).toBe(false);
        expect(ehUsoDireto({})).toBe(false);
        expect(ehUsoDireto(null)).toBe(false);
        expect(ehUsoDireto(undefined)).toBe(false);
    });
});

describe('normalizarDireto', () => {
    it('entrada invalida vira objeto vazio', () => {
        expect(normalizarDireto(null)).toEqual({});
        expect(normalizarDireto(undefined)).toEqual({});
        expect(normalizarDireto('texto')).toEqual({});
        expect(normalizarDireto(42)).toEqual({});
    });
    it('passiva guarda so passiva e efeitoMesa (cortado em 300)', () => {
        expect(normalizarDireto({ passiva: true, dano: { valor: '5' }, dados: '1d4' })).toEqual({ passiva: true });
        const r = normalizarDireto({ passiva: true, efeitoMesa: `  ${'x'.repeat(500)}  ` });
        expect(r.passiva).toBe(true);
        expect(r.efeitoMesa.length).toBe(300);
    });
    it('mantem dano, alvo e dados e nunca grava undefined', () => {
        const r = normalizarDireto({ dados: 'D8+2', dano: { valor: '1.000' }, alvo: 'varios', maxAlvos: 50, secreta: true, efeitoMesa: 'cega' });
        expect(r).toMatchObject({ dados: '1d8+2', dano: { valor: '1000' }, alvo: 'varios', maxAlvos: 10, secreta: true, efeitoMesa: 'cega' });
        expect(JSON.stringify(r)).not.toContain('undefined');
        expect(Object.values(r).every(v => v !== undefined)).toBe(true);
    });
    it('descarta campos que nao sao do bloco (nome, custo, id)', () => {
        const r = normalizarDireto({ nome: 'X', id: 'a', custo: { valor: 5 }, usosMax: 3, dano: { valor: '5' } });
        ['nome', 'id', 'custo', 'usosMax', 'tipo'].forEach(k => expect(r).not.toHaveProperty(k));
    });
    it('dano invalido e descartado em silencio', () => {
        expect(normalizarDireto({ dano: { valor: 'muito' } })).not.toHaveProperty('dano');
    });
    it('suporteEmMim so vale com suporte', () => {
        expect(normalizarDireto({ suporteEmMim: true })).not.toHaveProperty('suporteEmMim');
        const r = normalizarDireto({ suporteEmMim: true, suporte: { cura: { fixo: 100 }, buffs: [], alvos: 'aliados' } });
        expect(r.suporteEmMim).toBe(true);
    });
    it('e idempotente', () => {
        const a = normalizarDireto({ dados: '2d6', dano: { valor: '300' }, alvo: 'varios', maxAlvos: 4 });
        expect(normalizarDireto(a)).toEqual(a);
    });
});

describe('habilidadeDoItem', () => {
    it('null sem item', () => { expect(habilidadeDoItem(null)).toBeNull(); });
    it('converte para o formato antigo (id string, tipo da Acao)', () => {
        const h = habilidadeDoItem(item({ id: 5, tipoAcao: 'bonus', descricao: 'd' }));
        expect(h).toMatchObject({ id: '5', nome: 'Rajada', descricao: 'd', tipo: 'bonus', alvo: 'um', dano: { valor: '300' } });
    });
    it('tipoAcao vazio ou desconhecido vira acao', () => {
        expect(habilidadeDoItem(item({ tipoAcao: '' })).tipo).toBe('acao');
        expect(habilidadeDoItem(item({ tipoAcao: 'zzz' })).tipo).toBe('acao');
        expect(habilidadeDoItem(item({ tipoAcao: undefined })).tipo).toBe('acao');
    });
    it('passiva vira tipo passiva', () => {
        expect(habilidadeDoItem(item({ direto: { passiva: true } })).tipo).toBe('passiva');
    });
    it('nome ausente usa "Habilidade"; genjutsu so entra se existir', () => {
        const h = habilidadeDoItem(item({ nome: '' }));
        expect(h.nome).toBe('Habilidade');
        expect(h).not.toHaveProperty('genjutsu');
        expect(habilidadeDoItem(item({ genjutsu: { rank: 2 } })).genjutsu).toEqual({ rank: 2 });
    });
});

describe('motivoNaoPodeUsarDireto', () => {
    it('sem ficha ou item', () => {
        expect(motivoNaoPodeUsarDireto(null, item())).toContain('não encontrada');
        expect(motivoNaoPodeUsarDireto(ficha(), null)).toContain('não encontrada');
    });
    it('item que nao e direto', () => {
        expect(motivoNaoPodeUsarDireto(ficha(), item({ uso: 'ligar' }))).toContain('não é de uso direto');
    });
    it('passiva nao se usa', () => {
        expect(motivoNaoPodeUsarDireto(ficha(), item({ direto: { passiva: true } }))).toContain('passiva');
    });
    it('livre quando nada barra', () => {
        expect(motivoNaoPodeUsarDireto(ficha(), item())).toBe('');
    });
    it('bloqueio de Raca (manual)', () => {
        const p = item({ categoria: 'habilidadeRaca', bloqueio: { ativo: true, motivo: 'Ainda nao despertou' } });
        expect(motivoNaoPodeUsarDireto(ficha([p]), p)).toContain('bloqueada');
    });
    it('requisito de Poder ligado nao atendido, e atendido quando ligado', () => {
        const mae = { id: 'm', nome: 'Olho Rubro', ativa: false };
        const p = item({ requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: 'm', nome: 'Olho Rubro' } }] });
        const f = ficha([mae, p]);
        const motivo = motivoNaoPodeUsarDireto(f, p);
        expect(motivo).toContain('precisa de');
        expect(motivo).toContain('Olho Rubro');
        mae.ativa = true;
        expect(motivoNaoPodeUsarDireto(f, p)).toBe('');
    });
    it('requisito liberado pelo Mestre deixa usar', () => {
        const mae = { id: 'm', nome: 'Olho Rubro', ativa: false };
        const p = item({ requisitosLiberados: true, requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: 'm', nome: 'Olho Rubro' } }] });
        expect(motivoNaoPodeUsarDireto(ficha([mae, p]), p)).toBe('');
    });
    it('recarga em andamento (singular e plural)', () => {
        expect(motivoNaoPodeUsarDireto(ficha(), item({ recargaRestante: 2 }))).toBe('Rajada em recarga: faltam 2 turnos');
        expect(motivoNaoPodeUsarDireto(ficha(), item({ recargaRestante: 1 }))).toBe('Rajada em recarga: faltam 1 turno');
    });
    it('usos esgotados: por cena e por descanso', () => {
        const f = ficha([item({ usosMax: 1, usosPor: 'cena' })], { combate: { usosPoderes: { i1: { n: 1, cena: 'c1' } } } });
        expect(motivoNaoPodeUsarDireto(f, f.poderes[0], { cenaId: 'c1' })).toContain('trocar de cena ou descansar');
        // em outra cena o uso por cena nao conta
        expect(motivoNaoPodeUsarDireto(f, f.poderes[0], { cenaId: 'c2' })).toBe('');
        const g = ficha([item({ usosMax: 1, usosPor: 'descanso' })], { combate: { usosPoderes: { i1: { n: 1, cena: 'c1' } } } });
        const m = motivoNaoPodeUsarDireto(g, g.poderes[0], { cenaId: 'c9' });
        expect(m).toContain('descansar');
        expect(m).not.toContain('trocar de cena');
    });
    it('sem energia para o custo', () => {
        const p = item({ custoPorTurno: { valor: 5000, modo: 'fixo', energia: 'mana' } });
        expect(motivoNaoPodeUsarDireto(ficha([p]), p)).toBe('Sem mana para o custo.');
    });
    it('verificar nao altera a ficha', () => {
        const p = item({ custoPorTurno: { valor: 10, modo: 'fixo', energia: 'mana' }, usosMax: 2, usosPor: 'cena' });
        const f = ficha([p]);
        const antes = JSON.stringify(f);
        expect(motivoNaoPodeUsarDireto(f, p)).toBe('');
        expect(JSON.stringify(f)).toBe(antes);
    });
});

describe('usarDireto', () => {
    it('poder inexistente: ok=false, nada muda', () => {
        const f = ficha();
        const antes = JSON.stringify(f);
        const r = usarDireto(f, 'nao-existe');
        expect(r.ok).toBe(false);
        expect(r.motivo).toContain('não encontrada');
        expect(r.gastos).toEqual([]);
        expect(JSON.stringify(f)).toBe(antes);
    });
    it('ficha nula nao quebra', () => {
        expect(usarDireto(null, 'x').ok).toBe(false);
    });
    it('encontra o item por id numerico ou string', () => {
        const f = ficha([item({ id: 7 })]);
        expect(usarDireto(f, '7').ok).toBe(true);
        expect(usarDireto(ficha([item({ id: '7' })]), 7).ok).toBe(true);
    });
    it('ignora entradas nulas na lista de poderes', () => {
        const f = ficha([null, item()]);
        expect(usarDireto(f, 'i1').ok).toBe(true);
    });
    it('cobra o custo AO USAR, grava usos e recarga', () => {
        const f = ficha([item({ custoPorTurno: { valor: 10, modo: 'fixo', energia: 'mana' }, usosMax: 3, usosPor: 'descanso', recargaTurnos: 2 })]);
        const r = usarDireto(f, 'i1', { cenaId: 'c1' });
        expect(r.ok).toBe(true);
        expect(r.textoCusto).toContain('ao usar');
        expect(r.textoCusto).not.toContain('ao ativar');
        expect(r.gastos).toHaveLength(1);
        expect(r.gastos[0].key).toBe('mana');
        expect(f.mana.atual).toBe(90 * F);
        expect(f.combate.usosPoderes.i1).toEqual({ n: 1, cena: 'c1' });
        expect(f.poderes[0].recargaRestante).toBe(2);
        expect(f.poderes[0].ativa).toBe(false);
    });
    it('custo percentual acima do que ha na energia barra com o nome da energia', () => {
        const f = ficha([item({ custoPorTurno: { valor: 50, modo: 'percMax', energia: 'aura' } })]);
        const r = usarDireto(f, 'i1');
        expect(r).toMatchObject({ ok: false, motivo: 'Sem aura para o custo.' });
        expect(f.aura.atual).toBe(100 * F);
    });
    it('sem energia: ok=false e nada e gasto (nem uso nem recarga)', () => {
        const f = ficha([item({ custoPorTurno: { valor: 5000, modo: 'fixo', energia: 'mana' }, usosMax: 2, usosPor: 'cena', recargaTurnos: 3 })]);
        const r = usarDireto(f, 'i1');
        expect(r).toMatchObject({ ok: false, motivo: 'Sem mana para o custo.', textoCusto: '' });
        expect(f.mana.atual).toBe(100 * F);
        expect(f.combate).toEqual({});
        expect(f.poderes[0].recargaRestante).toBeUndefined();
    });
    it('custo multiplo: falta de uma energia barra tudo sem gastar a outra', () => {
        const f = ficha([item({ custoPorTurno: [{ valor: 10, modo: 'fixo', energia: 'mana' }, { valor: 9999, modo: 'fixo', energia: 'aura' }] })]);
        const r = usarDireto(f, 'i1');
        expect(r.ok).toBe(false);
        expect(f.mana.atual).toBe(100 * F);
        expect(f.aura.atual).toBe(100 * F);
    });
    it('usos: gasta ate o limite e depois barra', () => {
        const f = ficha([item({ usosMax: 2, usosPor: 'descanso' })]);
        expect(usarDireto(f, 'i1').ok).toBe(true);
        expect(usarDireto(f, 'i1').ok).toBe(true);
        const r = usarDireto(f, 'i1');
        expect(r.ok).toBe(false);
        expect(r.motivo).toContain('Sem usos');
        expect(f.combate.usosPoderes.i1.n).toBe(2);
    });
    it('recarga: usar de novo e barrado enquanto faltar turno', () => {
        const f = ficha([item({ recargaTurnos: 1 })]);
        expect(usarDireto(f, 'i1').ok).toBe(true);
        const r = usarDireto(f, 'i1');
        expect(r.ok).toBe(false);
        expect(r.motivo).toContain('em recarga');
    });
    it('sem custo, usos e recarga: nao escreve nada alem do necessario', () => {
        const f = ficha();
        const r = usarDireto(f, 'i1');
        expect(r).toEqual({ ok: true, motivo: '', textoCusto: '', gastos: [] });
        expect(f.combate).toEqual({});
        expect(f.poderes[0]).not.toHaveProperty('recargaRestante');
    });
    it('requisito faltando barra e nada e cobrado', () => {
        const mae = { id: 'm', nome: 'Mae', ativa: false };
        const f = ficha([mae, item({ custoPorTurno: { valor: 10, modo: 'fixo', energia: 'mana' }, requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: 'm', nome: 'Mae' } }] })]);
        expect(usarDireto(f, 'i1').ok).toBe(false);
        expect(f.mana.atual).toBe(100 * F);
    });
});

describe('descreverDireto', () => {
    it('item nulo: lista vazia', () => { expect(descreverDireto(ficha(), null)).toEqual([]); });
    it('passiva', () => { expect(descreverDireto(ficha(), item({ direto: { passiva: true } }))).toEqual(['🌙 Passiva: vale sozinha']); });
    it('um alvo, dano e usos', () => {
        const p = item({ usosMax: 3, usosPor: 'cena' });
        const s = descreverDireto(ficha([p]), p);
        expect(s).toContain('🎯 Um alvo');
        expect(s).toContain('💥 300');
        expect(s.some(x => x.startsWith('🔁'))).toBe(true);
    });
    it('varios alvos usa maxAlvos; "si" diz so em mim', () => {
        expect(descreverDireto(ficha(), item({ direto: { dano: { valor: '5' }, alvo: 'varios', maxAlvos: 4 } }))).toContain('🎯 Até 4 alvos');
        expect(descreverDireto(ficha(), item({ direto: { estados: [{ id: 'sangrando', stacks: 1 }], alvo: 'si' } }))).toContain('🎯 Só em mim');
    });
    it('dados e efeito de mesa nao mostram o aviso de sem efeitos', () => {
        const a = descreverDireto(ficha(), item({ direto: { dados: '1d6' } }));
        expect(a).toContain('🎲 1d6');
        expect(a.some(x => x.includes('sem efeitos'))).toBe(false);
        const b = descreverDireto(ficha(), item({ direto: { efeitoMesa: 'faz algo' } }));
        expect(b.some(x => x.includes('sem efeitos'))).toBe(false);
    });
    it('vazio avisa para configurar', () => {
        expect(descreverDireto(ficha(), item({ direto: {} }))).toEqual(['⚠️ sem efeitos: configure no cartão']);
    });
    it('empurrao e estado e suporte', () => {
        const s = descreverDireto(ficha(), item({ direto: { estados: [{ id: 'sangrando', stacks: 1 }], suporte: { cura: { fixo: 10 }, buffs: [], alvos: 'aliados' }, empurrao: 3 } }));
        expect(s).toContain('🩸 estado');
        expect(s).toContain('✨ cura/escudo/bônus');
        expect(s.some(x => x.startsWith('👊'))).toBe(true);
    });
});
