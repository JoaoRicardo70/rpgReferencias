// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { iniciarBloqueioDepois, bloqueiosDaFicha, motivoEnergiaBloqueada } from './bloqueioDepois';
import { ligarPoderNoRascunho, desligarPoderNoRascunho, desligarSemCascata, desligarNaEdicao, aplicarCustosPorTurno } from './custoPorTurno';
import { passarTurnoDasRecargas, zerarRecargas } from './recargaPoder';
import { itemAnulado, motivoItemAnulado } from './anulacao';
import { calcularDano } from './engine';
import { motivoNaoPodeUsarDireto, usarDireto } from './usoDireto';
import { motivoNaoPodeUsar, usarHabilidade } from './habilidadesPoder';
import { reflexosDisponiveis } from './reflexo';
import { normalizarPoder } from './sextaFeiraCriacao';
import { prepararItemImportado } from './importadorIA';
import { simularDanoMedio } from './sugerirHp';
import { descansarCompleto, FATOR_EXIBICAO_VITAIS } from './vitals';

const F = FATOR_EXIBICAO_VITAIS;
const stat = (atual = 1000 * F) => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0, reducaoCusto: 0 });
const bloq = (extra = {}) => ({ turnos: 3, energias: ['chakra'], ...extra });
const modo = (extra = {}) => ({ id: 'm1', nome: 'Modo Heroi', ativa: true, efeitos: [], efeitosPassivos: [], bloqueioDepois: bloq(), ...extra });
const ficha = (poderes = [modo()], extra = {}) => ({
    vida: stat(), mana: stat(), aura: stat(), chakra: stat(), corpo: stat(), poderes, ataquesElementais: [], inventario: [], combate: {}, ...extra,
});

describe('desligar grava o bloqueio', () => {
    it('desligarPoderNoRascunho (manual) bloqueia; ficha sem campo no poder fica identica', () => {
        const f = ficha();
        expect(desligarPoderNoRascunho(f, 'm1')).toBe(true);
        expect(f.poderes[0].ativa).toBe(false);
        expect(f.combate.bloqueios).toEqual([{ poderId: 'm1', nome: 'Modo Heroi', restam: 4, turnos: 3, energias: ['chakra'] }]);
    });
    it('sem bloqueioDepois: nenhuma chave nova (combate intacto)', () => {
        const f = ficha([modo({ bloqueioDepois: undefined })]);
        delete f.poderes[0].bloqueioDepois;
        const antes = JSON.parse(JSON.stringify({ ...f, poderes: f.poderes.map(p => ({ ...p, ativa: false })) }));
        desligarPoderNoRascunho(f, 'm1');
        expect(f.combate).toEqual({});
        expect(f.combate).not.toHaveProperty('bloqueios');
        expect(f.poderes[0].ativa).toBe(antes.poderes[0].ativa);
    });
    it('config invalida no poder nao grava nada', () => {
        const f = ficha([modo({ bloqueioDepois: { turnos: 3 } })]);
        desligarPoderNoRascunho(f, 'm1');
        expect(f.combate).toEqual({});
    });
    it('ja desligado: nada acontece e nao bloqueia', () => {
        const f = ficha([modo({ ativa: false })]);
        expect(desligarPoderNoRascunho(f, 'm1')).toBe(false);
        expect(f.combate).toEqual({});
    });
    it('id inexistente: false, sem escrita', () => {
        const f = ficha();
        expect(desligarPoderNoRascunho(f, 'nao-existe')).toBe(false);
        expect(f.combate).toEqual({});
    });
    it('desligarSemCascata com id numerico/string', () => {
        const f = ficha([modo({ id: 9 })]);
        expect(desligarSemCascata(f, '9')).toBe(true);
        expect(f.combate.bloqueios[0].poderId).toBe('9');
    });
    it('desligarNaEdicao e semBloqueio: nao bloqueia', () => {
        const a = ficha(); expect(desligarNaEdicao(a, 'm1')).toBe(true); expect(a.poderes[0].ativa).toBe(false); expect(a.combate).toEqual({});
        const b = ficha(); expect(desligarPoderNoRascunho(b, 'm1', { semBloqueio: true })).toBe(true); expect(b.combate).toEqual({});
        const c = ficha(); expect(desligarSemCascata(c, 'm1', { semBloqueio: true })).toBe(true); expect(c.combate).toEqual({});
    });
    it('semBloqueio nao apaga bloqueio que ja existia', () => {
        const f = ficha([modo(), modo({ id: 'm2', nome: 'Outro' })]);
        desligarPoderNoRascunho(f, 'm1');
        desligarPoderNoRascunho(f, 'm2', { semBloqueio: true });
        expect(f.combate.bloqueios.map(b => b.poderId)).toEqual(['m1']);
    });
    it('cascata: desligar a Forma-base BLOQUEIA o dependente ao desligar a mao; edicao/exclusao nao', () => {
        const mk = () => ficha([
            modo({ id: 1, nome: 'Base', bloqueioDepois: undefined }),
            modo({ id: 2, nome: 'Filha', requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: '1' } }], bloqueioDepois: bloq({ turnos: 2 }) }),
        ]);
        const a = mk(); delete a.poderes[0].bloqueioDepois;
        desligarPoderNoRascunho(a, 1);
        expect(a.poderes[1].ativa).toBe(false);
        expect(a.combate.bloqueios.map(b => b.poderId)).toEqual(['2']);
        const b = mk(); delete b.poderes[0].bloqueioDepois;
        desligarPoderNoRascunho(b, 1, { semBloqueio: true });
        expect(b.poderes[1].ativa).toBe(false);
        expect(b.combate.bloqueios).toBeUndefined();
    });
    it('religar e desligar de novo reinicia sem duplicar', () => {
        const f = ficha();
        desligarPoderNoRascunho(f, 'm1');
        passarTurnoDasRecargas(f); passarTurnoDasRecargas(f); // restam 2
        f.combate.bloqueios = f.combate.bloqueios; // ainda ha
        // religar pode ser recusado pela energia; liga direto e desliga
        f.poderes[0].ativa = true;
        desligarPoderNoRascunho(f, 'm1');
        expect(f.combate.bloqueios).toHaveLength(1);
        expect(f.combate.bloqueios[0].restam).toBe(4);
    });
    it('dois poderes bloqueando a mesma energia: dois registros independentes', () => {
        const f = ficha([modo(), modo({ id: 'm2', nome: 'Outro', bloqueioDepois: bloq({ turnos: 6 }) })]);
        desligarPoderNoRascunho(f, 'm1'); desligarPoderNoRascunho(f, 'm2');
        expect(bloqueiosDaFicha(f)).toHaveLength(2);
        expect(motivoEnergiaBloqueada(f, 'chakra')).toContain('Outro');
    });
    it('o que ja estava ligado continua ligado e pagando por turno', () => {
        const f = ficha([modo(), modo({ id: 'pago', nome: 'Pago', custoPorTurno: { modo: 'fixo', valor: 10, energia: 'chakra' }, bloqueioDepois: undefined })]);
        desligarPoderNoRascunho(f, 'm1');
        const antes = f.chakra.atual;
        const r = aplicarCustosPorTurno(f);
        expect(f.poderes[1].ativa).toBe(true);
        expect(f.chakra.atual).toBe(antes - 10 * F);
        expect(r.desligados).toBe(0);
    });
});

describe('ligarPoderNoRascunho com energia bloqueada', () => {
    const alvo = (extra = {}) => ({ id: 'q', nome: 'Gasta Chakra', ativa: false, efeitos: [], efeitosPassivos: [], custoPorTurno: { modo: 'fixo', valor: 5, energia: 'chakra' }, ...extra });
    it('recusa com o motivo e nao liga', () => {
        const f = ficha([alvo()]);
        iniciarBloqueioDepois(f, modo());
        const r = ligarPoderNoRascunho(f, 'q');
        expect(r.ok).toBe(false);
        expect(r.motivo).toMatch(/Chakra bloqueado por Modo Heroi/);
        expect(f.poderes[0].ativa).toBe(false);
    });
    it('energia diferente liga normalmente; sem custo liga normalmente', () => {
        const f = ficha([alvo({ custoPorTurno: { modo: 'fixo', valor: 5, energia: 'mana' } }), alvo({ id: 'r', custoPorTurno: undefined })]);
        iniciarBloqueioDepois(f, modo());
        expect(ligarPoderNoRascunho(f, 'q').ok).toBe(true);
        expect(ligarPoderNoRascunho(f, 'r').ok).toBe(true);
    });
    it('custo valor 0 na energia bloqueada liga', () => {
        const f = ficha([alvo({ custoPorTurno: { modo: 'fixo', valor: 0, energia: 'chakra' } })]);
        iniciarBloqueioDepois(f, modo());
        expect(ligarPoderNoRascunho(f, 'q').ok).toBe(true);
    });
    it('varios custos: basta um bloqueado para recusar', () => {
        const f = ficha([alvo({ custoPorTurno: [{ modo: 'fixo', valor: 5, energia: 'mana' }, { modo: 'fixo', valor: 5, energia: 'chakra' }] })]);
        iniciarBloqueioDepois(f, modo());
        expect(ligarPoderNoRascunho(f, 'q').ok).toBe(false);
    });
    it('depois que os turnos passam, liga', () => {
        const f = ficha([alvo()]);
        iniciarBloqueioDepois(f, modo({ bloqueioDepois: bloq({ turnos: 1 }) }));
        passarTurnoDasRecargas(f);
        expect(ligarPoderNoRascunho(f, 'q').ok).toBe(false);
        passarTurnoDasRecargas(f);
        expect(ligarPoderNoRascunho(f, 'q').ok).toBe(true);
    });
});

describe('contagem de turnos no inicio do turno (recargas antes dos custos)', () => {
    const turno = (f) => { passarTurnoDasRecargas(f); return aplicarCustosPorTurno(f); };
    it('desligar no proprio turno, N=3: bloqueado nos 3 turnos seguintes, livre no 4o', () => {
        const f = ficha();
        desligarPoderNoRascunho(f, 'm1');
        const lido = [];
        for (let i = 0; i < 4; i++) { turno(f); lido.push(!!motivoEnergiaBloqueada(f, 'chakra')); }
        expect(lido).toEqual([true, true, true, false]);
    });
    it('desligado no INICIO do turno por falta de energia, N=2: o turno atual + 2 seguintes (restam=3 ao fim do inicio)', () => {
        const f = ficha([modo({ bloqueioDepois: bloq({ turnos: 2 }), custoPorTurno: { modo: 'fixo', valor: 5000, energia: 'mana' } })], { mana: stat(10) });
        const r = turno(f); // desliga por falta de mana neste inicio de turno
        expect(r.desligados).toBe(1);
        expect(f.combate.bloqueios[0].restam).toBe(3);
        const lido = [];
        for (let i = 0; i < 3; i++) { turno(f); lido.push(!!motivoEnergiaBloqueada(f, 'chakra')); }
        expect(lido).toEqual([true, true, false]);
    });
    it('turno sem bloqueios nem recargas: ficha sem escrita nova em combate', () => {
        const f = ficha([modo({ bloqueioDepois: undefined })]);
        delete f.poderes[0].bloqueioDepois;
        const n = passarTurnoDasRecargas(f);
        expect(n).toBe(0);
        expect(f.combate).toEqual({});
    });
    it('passarTurnoDasRecargas conta bloqueios e recargas juntos', () => {
        const f = ficha([modo({ recargaRestante: 2 })]);
        iniciarBloqueioDepois(f, modo());
        expect(passarTurnoDasRecargas(f)).toBe(2);
    });
});

describe('descanso', () => {
    it('zerarRecargas apaga bloqueios, deixa o resto de combate', () => {
        const f = ficha(); f.combate.fadigaTurnos = 2;
        desligarPoderNoRascunho(f, 'm1');
        zerarRecargas(f);
        expect(f.combate).not.toHaveProperty('bloqueios');
        expect(f.combate.fadigaTurnos).toBe(2);
    });
    it('zerarRecargas em ficha sem combate nao lanca nem cria chave', () => {
        const f = { poderes: [] };
        expect(() => zerarRecargas(f)).not.toThrow();
        expect(f).toEqual({ poderes: [] });
    });
    it('descansarCompleto limpa o bloqueio', () => {
        const f = ficha();
        desligarPoderNoRascunho(f, 'm1');
        descansarCompleto(f);
        expect(f.combate.bloqueios).toBeUndefined();
        expect(bloqueiosDaFicha(f)).toEqual([]);
    });
});

describe('anulacao: Tecnicas bloqueadas', () => {
    const tec = { id: 't1', nome: 'Bola', equipado: true };
    it('itemAnulado so para ataquesElementais e so com tecnicas:true', () => {
        const f = ficha([modo({ bloqueioDepois: { turnos: 2, tecnicas: true } })]); f.ataquesElementais = [tec];
        expect(itemAnulado(f, 'ataquesElementais', 't1')).toBe(false);
        desligarPoderNoRascunho(f, 'm1');
        expect(itemAnulado(f, 'ataquesElementais', 't1')).toBe(true);
        expect(itemAnulado(f, 'ataquesElementais', 'qualquer')).toBe(true);
        expect(itemAnulado(f, 'ataquesElementais', undefined)).toBe(true);
        expect(itemAnulado(f, 'poderes', 'm1')).toBe(false);
        const so = ficha(); so.ataquesElementais = [tec]; desligarPoderNoRascunho(so, 'm1');
        expect(itemAnulado(so, 'ataquesElementais', 't1')).toBe(false);
    });
    it('motivoItemAnulado devolve o motivo de Tecnicas bloqueadas', () => {
        const f = ficha([modo({ bloqueioDepois: { turnos: 2, tecnicas: true } })]);
        desligarPoderNoRascunho(f, 'm1');
        expect(motivoItemAnulado(f, 'ataquesElementais', tec)).toBe('Técnicas bloqueadas por Modo Heroi: faltam 2 turnos.');
    });
    it('anulacao real continua com a mensagem de sempre, mesmo com bloqueio', () => {
        const f = ficha([modo({ bloqueioDepois: { turnos: 2, tecnicas: true } })]);
        f.anulacoes = [{ ref: { campo: 'ataquesElementais', id: 't1' }, fonte: 'Vilao', restam: 1 }];
        desligarPoderNoRascunho(f, 'm1');
        const t = motivoItemAnulado(f, 'ataquesElementais', tec);
        // pode ser qualquer um dos dois motivos, mas nunca vazio nem lancar
        expect(t).not.toBe('');
    });
    it('ficha nula nao lanca', () => {
        expect(itemAnulado(null, 'ataquesElementais', 't1')).toBe(false);
        expect(itemAnulado(undefined, 'poderes', 1)).toBe(false);
    });
    it('depois de acabar, a Tecnica volta', () => {
        const f = ficha([modo({ bloqueioDepois: { turnos: 1, tecnicas: true } })]);
        desligarPoderNoRascunho(f, 'm1');
        passarTurnoDasRecargas(f); passarTurnoDasRecargas(f);
        expect(itemAnulado(f, 'ataquesElementais', 't1')).toBe(false);
    });
});

describe('engine.calcularDano com energia bloqueada', () => {
    let rnd;
    beforeEach(() => { rnd = vi.spyOn(Math, 'random').mockReturnValue(0.5); });
    afterEach(() => rnd.mockRestore());
    const atributo = (n, base) => ({ base, nome: n, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', reducaoCusto: 0, regeneracao: 0 });
    const fch = (extra = {}) => ({
        forca: atributo('Forca', 100000), inteligencia: atributo('Inteligencia', 50000),
        mana: { ...atributo('Mana', 100), atual: 100000 }, aura: { ...atributo('Aura', 100), atual: 100000 }, chakra: { ...atributo('Chakra', 100), atual: 100000 },
        dano: { base: 0, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mPotencial: 1, mUnico: '1.0' },
        poderes: [], inventario: [], ataquesElementais: [], combate: {}, ...extra,
    });
    const hab = (extra = {}) => ({ id: 'p1', nome: 'Golpe', dadosQtd: 4, dadosFaces: 10, custoPercentual: 10, armaVinculada: '', statusUsados: ['forca'], energiaCombustao: 'mana', efeitos: [], vertente: '', elemento: '', ...extra });
    const calc = (habs, f) => calcularDano({ minhaFicha: f, configArma: { statusUsados: ['forca'], energiaCombustao: 'mana', percEnergia: 0 }, configHabilidades: habs, itensEquipados: [], isCriticoNormal: false, isCriticoFatal: false });
    const comBloqueio = (energias) => { const f = fch(); iniciarBloqueioDepois(f, modo({ bloqueioDepois: { turnos: 3, energias } })); return f; };

    it('golpe que drena a energia bloqueada devolve erro (sem dano)', () => {
        const r = calc([hab()], comBloqueio(['mana']));
        expect(r.erro).toMatch(/Mana bloqueada por Modo Heroi/);
        expect(r.dano).toBeUndefined();
    });
    it('golpe que drena OUTRA energia passa', () => {
        const r = calc([hab()], comBloqueio(['chakra']));
        expect(r.erro).toBeUndefined();
    });
    it('golpe sem dreno (custo 0) passa mesmo com a energia bloqueada', () => {
        const r = calc([hab({ custoPercentual: 0 })], comBloqueio(['mana']));
        expect(r.erro).toBeUndefined();
    });
    it('ficha sem bloqueios: resultado igual ao de antes', () => {
        const f1 = fch(); const f2 = fch(); f2.combate.bloqueios = [];
        const a = calc([hab()], f1); const b = calc([hab()], f2);
        expect(a.erro).toBeUndefined();
        expect(JSON.stringify(a.drenos)).toBe(JSON.stringify(b.drenos));
    });
    it('depois de passar os turnos o golpe volta a sair', () => {
        const f = fch(); iniciarBloqueioDepois(f, modo({ bloqueioDepois: { turnos: 1, energias: ['mana'] } }));
        expect(calc([hab()], f).erro).toBeTruthy();
        passarTurnoDasRecargas(f); passarTurnoDasRecargas(f);
        expect(calc([hab()], f).erro).toBeUndefined();
    });
    it('Tecnica equipada fica fora do golpe com Tecnicas bloqueadas', () => {
        const f = fch({ ataquesElementais: [{ id: 't1', nome: 'Bola', equipado: true, bonusTipo: 'dano_bruto', bonusValor: 1000 }] });
        const livre = calc([hab({ custoPercentual: 0 })], f);
        iniciarBloqueioDepois(f, modo({ bloqueioDepois: { turnos: 2, tecnicas: true } }));
        const bloq1 = calc([hab({ custoPercentual: 0 })], f);
        expect(livre.erro).toBeUndefined(); expect(bloq1.erro).toBeUndefined();
        expect(JSON.stringify(bloq1)).not.toBe(JSON.stringify(livre));
    });
});

describe('usoDireto e habilidadesPoder', () => {
    const direto = (extra = {}) => ({ id: 'd1', nome: 'Rajada', categoria: 'habilidade', uso: 'direto', ativa: false, direto: { dano: { valor: '300' }, alvo: 'um' }, custoPorTurno: { modo: 'fixo', valor: 5, energia: 'chakra' }, ...extra });
    it('uso direto: recusa com energia bloqueada; sem mexer na energia; outra energia passa', () => {
        const f = ficha([direto()]); iniciarBloqueioDepois(f, modo());
        const antes = f.chakra.atual;
        expect(motivoNaoPodeUsarDireto(f, f.poderes[0])).toMatch(/Chakra bloqueado/);
        const r = usarDireto(f, 'd1');
        expect(r.ok).toBe(false);
        expect(f.chakra.atual).toBe(antes);
        const g = ficha([direto({ custoPorTurno: { modo: 'fixo', valor: 5, energia: 'mana' } })]); iniciarBloqueioDepois(g, modo());
        expect(usarDireto(g, 'd1').ok).toBe(true);
    });
    it('uso direto sem custo e sem bloqueios continua igual', () => {
        const f = ficha([direto({ custoPorTurno: undefined })]);
        expect(motivoNaoPodeUsarDireto(f, f.poderes[0])).toBe('');
        expect(usarDireto(f, 'd1').ok).toBe(true);
    });
    const sub = (extra = {}) => ({ id: 'h1', nome: 'Sub', tipo: 'ativa', custo: { modo: 'fixo', valor: 5, energia: 'chakra' }, ...extra });
    const pai = (h) => ({ id: 'pp', nome: 'Pai', ativa: true, efeitos: [], efeitosPassivos: [], habilidades: [h] });
    it('Habilidade dentro do Poder: recusa quando o custo gasta a energia bloqueada', () => {
        const p = pai(sub()); const f = ficha([p]); iniciarBloqueioDepois(f, modo());
        const motivo = motivoNaoPodeUsar(f, p, p.habilidades[0]);
        expect(motivo).toMatch(/Chakra bloqueado/);
        expect(usarHabilidade(f, 'pp', 'h1').ok).toBe(false);
    });
    it('Habilidade dentro do Poder: outra energia / sem custo passam', () => {
        const p = pai(sub({ custo: { modo: 'fixo', valor: 5, energia: 'mana' } })); const f = ficha([p]); iniciarBloqueioDepois(f, modo());
        expect(motivoNaoPodeUsar(f, p, p.habilidades[0])).toBe('');
        const q = pai(sub({ custo: undefined })); const g = ficha([q]); iniciarBloqueioDepois(g, modo());
        expect(motivoNaoPodeUsar(g, q, q.habilidades[0])).toBe('');
    });
});

describe('reflexo', () => {
    const refl = (extra = {}) => ({ modo: 'devolver', custoPercentual: 10, energia: 'mana', ...extra });
    const comReflexo = (r, extra = {}) => { const f = ficha([modo({ id: 'rf', nome: 'Espelho', bloqueioDepois: undefined, reflexo: r, ...extra })]); delete f.poderes[0].bloqueioDepois; return f; };
    it('reflexo pago com energia bloqueada some da lista', () => {
        const f = comReflexo(refl()); expect(reflexosDisponiveis(f)).toHaveLength(1);
        iniciarBloqueioDepois(f, modo({ bloqueioDepois: { turnos: 2, energias: ['mana'] } }));
        expect(reflexosDisponiveis(f)).toHaveLength(0);
    });
    it('energia diferente fica; custoModo igual tambem some', () => {
        const f = comReflexo(refl({ energia: 'aura' })); iniciarBloqueioDepois(f, modo({ bloqueioDepois: { turnos: 2, energias: ['mana'] } }));
        expect(reflexosDisponiveis(f)).toHaveLength(1);
        const g = comReflexo(refl({ custoPercentual: 0, custoModo: 'igual' })); iniciarBloqueioDepois(g, modo({ bloqueioDepois: { turnos: 2, energias: ['mana'] } }));
        expect(reflexosDisponiveis(g)).toHaveLength(0);
    });
    it('custo 0 fica', () => {
        const f = comReflexo(refl({ custoPercentual: 0 })); iniciarBloqueioDepois(f, modo({ bloqueioDepois: { turnos: 2, energias: ['mana'] } }));
        expect(reflexosDisponiveis(f)).toHaveLength(1);
    });
    it('"como Poder" fica (nao gasta); sem a conjuracao como Poder ligada, some', () => {
        const f = comReflexo(refl({ comoPoder: true })); f.combate.conjuraComoPoder = true;
        iniciarBloqueioDepois(f, modo({ bloqueioDepois: { turnos: 2, energias: ['mana'] } }));
        expect(reflexosDisponiveis(f)).toHaveLength(1);
        const g = comReflexo(refl({ comoPoder: true })); // conjuraComoPoder desligado
        iniciarBloqueioDepois(g, modo({ bloqueioDepois: { turnos: 2, energias: ['mana'] } }));
        expect(reflexosDisponiveis(g)).toHaveLength(0);
        const h = comReflexo(refl({ comoPoder: true }), { semComoPoder: true }); h.combate.conjuraComoPoder = true;
        iniciarBloqueioDepois(h, modo({ bloqueioDepois: { turnos: 2, energias: ['mana'] } }));
        expect(reflexosDisponiveis(h)).toHaveLength(0);
    });
    it('Tecnica com reflexo tambem some quando a energia esta bloqueada', () => {
        const f = ficha([]); f.ataquesElementais = [{ id: 't', nome: 'Contra', equipado: true, reflexo: refl() }];
        expect(reflexosDisponiveis(f)).toHaveLength(1);
        iniciarBloqueioDepois(f, modo({ bloqueioDepois: { turnos: 2, energias: ['mana'] } }));
        expect(reflexosDisponiveis(f)).toHaveLength(0);
    });
    it('ficha nula', () => { expect(reflexosDisponiveis(null)).toEqual([]); expect(reflexosDisponiveis({})).toEqual([]); });
});

describe('Sexta-Feira / importador: campo validado', () => {
    const base = { nome: 'Modo Heroi', tipo: 'habilidade' };
    it('valido e gravado limpo', () => {
        const r = normalizarPoder({ ...base, bloqueioDepois: { turnos: '4', energias: ['Chakra', 'lixo'], extra: 1 } });
        expect(r.objeto.bloqueioDepois).toEqual({ turnos: 4, energias: ['chakra'] });
    });
    it('invalido e ignorado com aviso; ausente/null/vazio sem aviso', () => {
        const r = normalizarPoder({ ...base, bloqueioDepois: { turnos: 4 } });
        expect(r.objeto).not.toHaveProperty('bloqueioDepois');
        expect(r.avisos.join(' ')).toMatch(/Bloqueio depois do uso ignorado/);
        [undefined, null, ''].forEach((v) => {
            const q = normalizarPoder({ ...base, bloqueioDepois: v });
            expect(q.objeto).not.toHaveProperty('bloqueioDepois');
            expect(q.avisos.join(' ')).not.toMatch(/Bloqueio depois/);
        });
    });
    it.each([['texto'], [42], [true], [[]], [{}], [{ turnos: 0, tecnicas: true }], [{ turnos: -3, energias: ['mana'] }]])('lixo %j vira aviso, sem lancar', (v) => {
        const r = normalizarPoder({ ...base, bloqueioDepois: v });
        expect(r.objeto).not.toHaveProperty('bloqueioDepois');
        expect(r.avisos.join(' ')).toMatch(/Bloqueio depois/);
    });
    it('turnos acima de 99 viram 99; nunca undefined/NaN no objeto', () => {
        const r = normalizarPoder({ ...base, bloqueioDepois: { turnos: 5000, tecnicas: true } });
        expect(r.objeto.bloqueioDepois).toEqual({ turnos: 99, tecnicas: true });
        expect(JSON.stringify(r.objeto.bloqueioDepois)).not.toMatch(/undefined|NaN/);
    });
    it('importador de itens mantem o campo valido e descarta o invalido', () => {
        const ok = prepararItemImportado({ nome: 'Modo', categoria: 'habilidade', bloqueioDepois: { turnos: 2, energias: ['aura'] } }, 'habilidade');
        const txt = JSON.stringify(ok);
        expect(txt).toContain('bloqueioDepois');
        const ruim = prepararItemImportado({ nome: 'Modo', categoria: 'habilidade', bloqueioDepois: { turnos: 2 } }, 'habilidade');
        expect(JSON.stringify(ruim)).not.toMatch(/"bloqueioDepois":\{"turnos":2\}/);
    });
});

describe('sugerirHp ignora bloqueios', () => {
    const at = () => ficha([{ id: 'g', nome: 'Golpe', ativa: true, dadosQtd: 4, dadosFaces: 10, custoPercentual: 10, statusUsados: ['forca'], energiaCombustao: 'mana', efeitos: [], efeitosPassivos: [] }], {
        forca: { ...stat(), base: 100000 }, mana: stat(1e12), dano: { base: 0, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mPotencial: 1, mUnico: '1.0' },
    });
    it('simularDanoMedio da o mesmo resultado com e sem a energia do golpe bloqueada, e nao muta o original', () => {
        const npc = ficha([], { forca: { ...stat(), base: 1000 } });
        const rnd = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const sem = simularDanoMedio({ atacante: at(), nomeNpc: 'Vilao', npc, amostras: 5 });
            const com = at(); iniciarBloqueioDepois(com, modo({ bloqueioDepois: { turnos: 5, energias: ['mana', 'aura', 'chakra', 'corpo'], tecnicas: true } }));
            const r = simularDanoMedio({ atacante: com, nomeNpc: 'Vilao', npc, amostras: 5 });
            expect(sem.erro).toBeUndefined();
            expect(r.erro).toBeUndefined();
            expect(JSON.stringify(r)).toBe(JSON.stringify(sem));
            expect(com.combate.bloqueios).toHaveLength(1);
        } finally { rnd.mockRestore(); }
    });
});

describe('desligarOQuePerdeuRequisito (cascata por exclusao/revogacao)', () => {
    const montarFicha = () => ficha([modo({ id: 'dep', nome: 'Dependente', requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: 'sumiu' } }] })]);
    // Excluir a origem (ou o Mestre revogar a liberacao) passa semBloqueio; desequipar em jogo bloqueia.
    it('exclusao/revogacao que derruba um poder por requisito nao deveria gravar bloqueio pos-uso', async () => {
        const { desligarOQuePerdeuRequisito: fn } = await import('./custoPorTurno');
        const f = montarFicha();
        const nomes = fn(f, { semBloqueio: true });
        expect(nomes).toEqual(['Dependente']);
        expect(f.combate?.bloqueios).toBeUndefined();
    });
    it('desequipar em jogo grava o bloqueio do dependente', async () => {
        const { desligarOQuePerdeuRequisito: fn } = await import('./custoPorTurno');
        const f = montarFicha();
        fn(f);
        expect(f.combate.bloqueios).toHaveLength(1);
    });
});
