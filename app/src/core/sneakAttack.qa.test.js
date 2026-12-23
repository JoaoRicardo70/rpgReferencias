import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
    normalizarQuando, normalizarQuandoMultiplicador, passaQuando, passaQuandoMultiplicador, opcoesQuandoPara, OPCOES_QUANDO, montarContextoDeCombate,
    temAcertoAutomatico, multiplicadoresCriticoExtra,
} from './efeitosCondicionais.js';
import { combateAtivo, iniciarCombateNoCenario, marcarQueAgiu, aindaNaoAgiu, avancarRodadaSeVoltou } from './combateEstado.js';
import { calcularAcerto, calcularDano } from './engine.js';
import { CAMPOS_VALOR_DO_ACERTO, ocultarValorDoAcerto } from './dadosMestre.js';
import { prepararItemImportado, montarPromptImportacao } from './importadorIA.js';
import { normalizarPoder } from './sextaFeiraCriacao.js';
import { alvoAindaNaoAgiuNaMesa } from './alvoNaoAgiu.js';
import useStore from '../stores/useStore.js';

// QA - condicoes novas: ataque_com_vantagem, sneak_attack, alvo_nao_agiu (do `quando` ate o calculo do golpe).

const NOVAS = ['ataque_com_vantagem', 'sneak_attack', 'alvo_nao_agiu'];
const q = (quando) => ({ quando });

describe('normalizarQuando / opcoes das condicoes novas', () => {
    it.each(NOVAS)('%s e aceita, tambem com outra caixa e espacos', (id) => {
        expect(normalizarQuando(id)).toBe(id);
        expect(normalizarQuando(`  ${id.toUpperCase()} `)).toBe(id);
    });
    it.each(NOVAS)('%s ignora argumento depois dos dois pontos', (id) => {
        expect(normalizarQuando(`${id}:lixo`)).toBe(id);
    });
    it('condicao parecida mas desconhecida e invalida', () => {
        expect(normalizarQuando('sneak')).toBeNull();
        expect(normalizarQuando('ataque_com_vantagens')).toBeNull();
        expect(normalizarQuando('alvo_nao_agiu_ainda')).toBeNull();
    });
    it('OPCOES_QUANDO lista as tres, sem argumento', () => {
        NOVAS.forEach((id) => {
            const o = OPCOES_QUANDO.find(x => x.id === id);
            expect(o).toBeTruthy();
            expect(o.argumento).toBeUndefined();
            expect(typeof o.rotulo).toBe('string');
        });
    });
    it('opcoesQuandoPara: efeito comum oferece as tres; multiplicador nao', () => {
        const ids = (p) => opcoesQuandoPara(p).map(o => o.id);
        NOVAS.forEach(id => expect(ids('base')).toContain(id));
        ['mbase', 'mgeral', 'mformas', 'mabs', 'munico'].forEach(p => NOVAS.forEach(id => expect(ids(p)).not.toContain(id)));
    });
});

describe('multiplicadores nao aceitam as condicoes novas', () => {
    it.each(NOVAS)('normalizarQuandoMultiplicador(%s) = null', (id) => {
        expect(normalizarQuandoMultiplicador(id)).toBeNull();
    });
    it.each(NOVAS)('passaQuandoMultiplicador(%s) falha fechada mesmo com contexto favoravel', (id) => {
        const ctx = { ataqueComVantagem: true, sneakSempre: true, alvoNaoAgiu: () => true };
        expect(passaQuandoMultiplicador(q(id), ctx)).toBe(false);
    });
    it('as permitidas continuam valendo', () => {
        expect(normalizarQuandoMultiplicador('em_combate')).toBe('em_combate');
        expect(passaQuandoMultiplicador(q('em_combate'), { emCombate: true })).toBe(true);
    });
});

describe('passaQuando (contexto cru)', () => {
    it('ataque_com_vantagem: so com ataqueComVantagem === true', () => {
        expect(passaQuando(q('ataque_com_vantagem'), { ataqueComVantagem: true })).toBe(true);
        [false, undefined, null, 1, 'true', {}].forEach(v => expect(passaQuando(q('ataque_com_vantagem'), { ataqueComVantagem: v })).toBe(false));
        expect(passaQuando(q('ataque_com_vantagem'), {})).toBe(false);
        expect(passaQuando(q('ataque_com_vantagem'))).toBe(false);
        expect(passaQuando(q('ataque_com_vantagem'), null)).toBe(false);
    });
    it('sneak_attack: vantagem OU Assassino', () => {
        expect(passaQuando(q('sneak_attack'), { ataqueComVantagem: true })).toBe(true);
        expect(passaQuando(q('sneak_attack'), { sneakSempre: true })).toBe(true);
        expect(passaQuando(q('sneak_attack'), { ataqueComVantagem: false, sneakSempre: false })).toBe(false);
        expect(passaQuando(q('sneak_attack'), {})).toBe(false);
        expect(passaQuando(q('sneak_attack'), { sneakSempre: 'sim' })).toBe(false);
    });
    it('alvo_nao_agiu: exige funcao que devolva exatamente true', () => {
        expect(passaQuando(q('alvo_nao_agiu'), { alvoNaoAgiu: () => true })).toBe(true);
        expect(passaQuando(q('alvo_nao_agiu'), { alvoNaoAgiu: () => false })).toBe(false);
        expect(passaQuando(q('alvo_nao_agiu'), { alvoNaoAgiu: () => 1 })).toBe(false);
        expect(passaQuando(q('alvo_nao_agiu'), { alvoNaoAgiu: true })).toBe(false);
        expect(passaQuando(q('alvo_nao_agiu'), { alvoNaoAgiu: null })).toBe(false);
        expect(passaQuando(q('alvo_nao_agiu'), {})).toBe(false);
    });
    it('caixa diferente gravada a mao ainda vale', () => {
        expect(passaQuando(q('Sneak_Attack'), { ataqueComVantagem: true })).toBe(true);
    });
});

const fichaDe = (classe, extra = {}) => ({ bio: { classe }, iniciativa: 0, ...extra });

describe('montarContextoDeCombate com golpe', () => {
    it('vantagemLiquida > 0 liga ataqueComVantagem', () => {
        expect(montarContextoDeCombate(fichaDe('saber'), null, '', { vantagemLiquida: 1 }).ataqueComVantagem).toBe(true);
        expect(montarContextoDeCombate(fichaDe('saber'), null, '', { vantagemLiquida: 3 }).ataqueComVantagem).toBe(true);
        expect(montarContextoDeCombate(fichaDe('saber'), null, '', { vantagemLiquida: '2' }).ataqueComVantagem).toBe(true);
    });
    it.each([[0], [-1], [-5], [undefined], [null], ['lixo'], [NaN], [{}], [[]]])('vantagemLiquida %j = sem vantagem', (v) => {
        expect(montarContextoDeCombate(fichaDe('saber'), null, '', { vantagemLiquida: v }).ataqueComVantagem).toBe(false);
    });
    it('golpe vazio, null, ausente: sem vantagem', () => {
        expect(montarContextoDeCombate(fichaDe('saber'), null, '', {}).ataqueComVantagem).toBe(false);
        expect(montarContextoDeCombate(fichaDe('saber'), null, '', null).ataqueComVantagem).toBe(false);
        expect(montarContextoDeCombate(fichaDe('saber')).ataqueComVantagem).toBe(false);
    });
    it('Assassino com golpe: sneakSempre; sem golpe: nunca (esquiva, teste, movimento)', () => {
        const f = fichaDe('assassin');
        expect(montarContextoDeCombate(f, null, '', { vantagemLiquida: 0 }).sneakSempre).toBe(true);
        expect(montarContextoDeCombate(f, null, '', {}).sneakSempre).toBe(true);
        expect(montarContextoDeCombate(f).sneakSempre).toBe(false);
        expect(montarContextoDeCombate(f, null, '', null).sneakSempre).toBe(false);
        expect(passaQuando(q('sneak_attack'), montarContextoDeCombate(f))).toBe(false);
    });
    it('Alter Ego vestindo Assassino conta como Assassino', () => {
        const f = { bio: { classe: 'alterego', subClasse: 'assassin' } };
        expect(montarContextoDeCombate(f, null, '', { vantagemLiquida: 0 }).sneakSempre).toBe(true);
    });
    it('outras classes nao ficam com sneakSempre; ficha nula nao quebra', () => {
        expect(montarContextoDeCombate(fichaDe('saber'), null, '', { vantagemLiquida: 0 }).sneakSempre).toBe(false);
        expect(montarContextoDeCombate(null, null, '', { vantagemLiquida: 1 }).sneakSempre).toBe(false);
        expect(montarContextoDeCombate(null, null, '', { vantagemLiquida: 1 }).ataqueComVantagem).toBe(true);
    });
    it('sneak_attack no contexto montado: vantagem sim, sem vantagem nao, Assassino sempre com golpe', () => {
        const ok = (f, golpe) => passaQuando(q('sneak_attack'), montarContextoDeCombate(f, null, '', golpe));
        expect(ok(fichaDe('saber'), { vantagemLiquida: 1 })).toBe(true);
        expect(ok(fichaDe('saber'), { vantagemLiquida: 0 })).toBe(false);
        expect(ok(fichaDe('saber'), null)).toBe(false);
        expect(ok(fichaDe('assassin'), { vantagemLiquida: -2 })).toBe(true);
        expect(ok(fichaDe('assassin'), null)).toBe(false);
    });
    it('alvoNaoAgiu e funcao so quando ha alvo; sem alvo = null (condicao falha)', () => {
        expect(montarContextoDeCombate(fichaDe('saber')).alvoNaoAgiu).toBeNull();
        expect(passaQuando(q('alvo_nao_agiu'), montarContextoDeCombate(fichaDe('saber')))).toBe(false);
        expect(typeof montarContextoDeCombate(fichaDe('saber'), { personagemNome: 'Vilao' }).alvoNaoAgiu).toBe('function');
    });
});

// ---------- combateEstado ----------
const cenaAtiva = (extra = {}) => iniciarCombateNoCenario({ ativa: 'default', ...extra }, 'default', 1);

describe('combateEstado: marcarQueAgiu / aindaNaoAgiu', () => {
    it('combate recem iniciado (sem registro agiram): aindaNaoAgiu = false (falha fechada)', () => {
        expect(aindaNaoAgiu(cenaAtiva(), 'default', 'Vilao')).toBe(false);
    });
    it('marcar um nome faz os outros contarem como "nao agiu"; o marcado nao', () => {
        const c = marcarQueAgiu(cenaAtiva(), 'default', 'Heroi');
        expect(aindaNaoAgiu(c, 'default', 'Heroi')).toBe(false);
        expect(aindaNaoAgiu(c, 'default', 'Vilao')).toBe(true);
    });
    it('e pura: nao muda o objeto recebido', () => {
        const base = cenaAtiva();
        const copia = JSON.parse(JSON.stringify(base));
        const novo = marcarQueAgiu(base, 'default', 'Heroi');
        expect(base).toEqual(copia);
        expect(novo).not.toBe(base);
        expect(base.combates.default.agiram).toBeUndefined();
    });
    it('marcar varios acumula', () => {
        let c = cenaAtiva();
        c = marcarQueAgiu(c, 'default', 'Heroi');
        c = marcarQueAgiu(c, 'default', 'Vilao');
        expect(c.combates.default.agiram).toEqual({ Heroi: true, Vilao: true });
        expect(aindaNaoAgiu(c, 'default', 'Terceiro')).toBe(true);
    });
    it('marcar duas vezes e idempotente', () => {
        const c = marcarQueAgiu(marcarQueAgiu(cenaAtiva(), 'default', 'Heroi'), 'default', 'Heroi');
        expect(c.combates.default.agiram).toEqual({ Heroi: true });
    });
    it('nome com . # $ [ ] / e sanitizado para a chave (marcar e ler casam)', () => {
        const nome = 'Dr. Vilao [A]/B#1$';
        const c = marcarQueAgiu(cenaAtiva(), 'default', nome);
        const chaves = Object.keys(c.combates.default.agiram);
        expect(chaves).toHaveLength(1);
        expect(chaves[0]).not.toMatch(/[.#$\[\]/]/);
        expect(aindaNaoAgiu(c, 'default', nome)).toBe(false);
        expect(aindaNaoAgiu(c, 'default', 'Outro')).toBe(true);
    });
    it('sem combate ativo: marcar devolve copia igual e ler = false', () => {
        const sem = { ativa: 'default' };
        expect(marcarQueAgiu(sem, 'default', 'Heroi')).toEqual(sem);
        expect(aindaNaoAgiu(sem, 'default', 'Heroi')).toBe(false);
        const inativo = { combates: { default: { ativo: false, rodada: 1, agiram: {} } } };
        expect(marcarQueAgiu(inativo, 'default', 'Heroi')).toEqual(inativo);
        expect(aindaNaoAgiu(inativo, 'default', 'Heroi')).toBe(false);
    });
    it('combate em outra cena nao conta para a cena consultada', () => {
        const c = marcarQueAgiu(iniciarCombateNoCenario({}, 'outra', 1), 'outra', 'Heroi');
        expect(marcarQueAgiu(c, 'default', 'Vilao')).toEqual(c);
        expect(aindaNaoAgiu(c, 'default', 'Vilao')).toBe(false);
        expect(aindaNaoAgiu(c, 'outra', 'Vilao')).toBe(true);
    });
    it.each([[''], [null], [undefined], [0]])('nome vazio %j: marcar nao muda, ler = false', (n) => {
        const c = marcarQueAgiu(cenaAtiva(), 'default', 'Heroi');
        expect(marcarQueAgiu(c, 'default', n)).toEqual(c);
        expect(aindaNaoAgiu(c, 'default', n)).toBe(false);
    });
    it('combate antigo sem agiram (ou agiram invalido) = falso para todos', () => {
        const antigo = { combates: { default: { ativo: true, rodada: 2, iniciadoEm: 1 } } };
        expect(aindaNaoAgiu(antigo, 'default', 'Vilao')).toBe(false);
        [null, 'x', 5].forEach(a => expect(aindaNaoAgiu({ combates: { default: { ativo: true, agiram: a } } }, 'default', 'Vilao')).toBe(false));
    });
    it('cenaId ausente cai em default', () => {
        const c = marcarQueAgiu(cenaAtiva(), undefined, 'Heroi');
        expect(c.combates.default.agiram).toEqual({ Heroi: true });
        expect(aindaNaoAgiu(c, undefined, 'Vilao')).toBe(true);
    });
    it('cenario nulo/indefinido nao quebra', () => {
        expect(marcarQueAgiu(null, 'default', 'Heroi')).toEqual({});
        expect(aindaNaoAgiu(null, 'default', 'Heroi')).toBe(false);
        expect(aindaNaoAgiu(undefined, 'default', 'Heroi')).toBe(false);
    });
    it('avancarRodadaSeVoltou preserva agiram ao subir a rodada e quando nao sobe', () => {
        const c = marcarQueAgiu(cenaAtiva(), 'default', 'Heroi');
        const r = avancarRodadaSeVoltou(c, 'default', 1, 0, 2);
        expect(r.combates.default.rodada).toBe(2);
        expect(r.combates.default.agiram).toEqual({ Heroi: true });
        const sem = avancarRodadaSeVoltou(c, 'default', 0, 1, 2);
        expect(sem.combates.default.agiram).toEqual({ Heroi: true });
    });
    it('iniciarCombateNoCenario zera o registro de um combate anterior', () => {
        const c = marcarQueAgiu(cenaAtiva(), 'default', 'Heroi');
        const novo = iniciarCombateNoCenario(c, 'default', 9);
        expect(novo.combates.default.agiram).toBeUndefined();
        expect(combateAtivo(novo, 'default')).toBe(true);
        expect(aindaNaoAgiu(novo, 'default', 'Heroi')).toBe(false);
    });
    it('iniciar + marcar o primeiro da ordem (como o Mapa) deixa so ele como agiu', () => {
        const c = marcarQueAgiu(iniciarCombateNoCenario({ ativa: 'default' }, 'default', 1), 'default', 'Heroi');
        expect(aindaNaoAgiu(c, 'default', 'Heroi')).toBe(false);
        expect(aindaNaoAgiu(c, 'default', 'Vilao')).toBe(true);
    });
});

describe('alvoAindaNaoAgiuNaMesa (le o store, cena ativa)', () => {
    afterEach(() => { vi.restoreAllMocks(); });
    const comStore = (cenario) => vi.spyOn(useStore, 'getState').mockReturnValue({ cenario });
    it('usa a cena ATIVA e responde pelo registro', () => {
        let c = iniciarCombateNoCenario({ ativa: 'cena2' }, 'cena2', 1);
        c = marcarQueAgiu(c, 'cena2', 'Heroi');
        comStore(c);
        expect(alvoAindaNaoAgiuNaMesa('Heroi')).toBe(false);
        expect(alvoAindaNaoAgiuNaMesa('Vilao')).toBe(true);
    });
    it('combate so na cena nao ativa = false', () => {
        comStore({ ativa: 'a', combates: { b: { ativo: true, agiram: { X: true } } } });
        expect(alvoAindaNaoAgiuNaMesa('Vilao')).toBe(false);
    });
    it('sem `ativa` cai em default; cenario ausente = false; store que lanca = false', () => {
        comStore(marcarQueAgiu(iniciarCombateNoCenario({}, 'default', 1), 'default', 'Heroi'));
        expect(alvoAindaNaoAgiuNaMesa('Vilao')).toBe(true);
        vi.restoreAllMocks();
        comStore(undefined);
        expect(alvoAindaNaoAgiuNaMesa('Vilao')).toBe(false);
        vi.restoreAllMocks();
        vi.spyOn(useStore, 'getState').mockImplementation(() => { throw new Error('boom'); });
        expect(alvoAindaNaoAgiuNaMesa('Vilao')).toBe(false);
    });
    it('sem nome = false', () => {
        comStore(marcarQueAgiu(cenaAtiva(), 'default', 'Heroi'));
        expect(alvoAindaNaoAgiuNaMesa('')).toBe(false);
        expect(alvoAindaNaoAgiuNaMesa(undefined)).toBe(false);
    });
    it('integrado ao contexto: alvo que ainda nao agiu satisfaz a condicao; quem ja agiu nao', () => {
        comStore(marcarQueAgiu(cenaAtiva(), 'default', 'Heroi'));
        const ctx = (nome) => montarContextoDeCombate(fichaDe('saber'), { personagemNome: nome });
        expect(passaQuando(q('alvo_nao_agiu'), ctx('Vilao'))).toBe(true);
        expect(passaQuando(q('alvo_nao_agiu'), ctx('Heroi'))).toBe(false);
    });
});

// ---------- engine ----------
const r20 = (v) => (v - 0.5) / 20;
const attr = (base) => ({ base, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', reducaoCusto: 0, regeneracao: 0 });
const ef = (atributo, valor, extra = {}) => ({ nome: 'e', atributo, propriedade: 'base', valor, ...extra });
const fichaAcerto = (efeitos = [], extra = {}) => ({
    forca: { base: 1000 }, destreza: { base: 1000 }, poderes: [], inventario: [], seresSelados: [], passivas: [{ efeitos }], ...extra,
});
const atacar = (f, extra = {}) => calcularAcerto({ qD: 1, fD: 20, prof: 0, bonus: 0, sels: ['forca'], minhaFicha: f, itensEquipados: [], ...extra });

describe('calcularAcerto: vantagemLiquida', () => {
    beforeEach(() => { vi.spyOn(Math, 'random').mockReturnValue(r20(10)); });
    afterEach(() => { vi.restoreAllMocks(); });

    it('sem vantagem nem desvantagem: chave ausente', () => {
        expect('vantagemLiquida' in atacar(fichaAcerto())).toBe(false);
    });
    it('vantagens marcadas viram saldo positivo', () => {
        expect(atacar(fichaAcerto(), { vantagens: 1 }).vantagemLiquida).toBe(1);
        expect(atacar(fichaAcerto(), { vantagens: 3 }).vantagemLiquida).toBe(3);
    });
    it('desvantagens viram saldo negativo; vantagem anula desvantagem (saldo 0 = chave ausente)', () => {
        expect(atacar(fichaAcerto(), { desvantagens: 2 }).vantagemLiquida).toBe(-2);
        expect('vantagemLiquida' in atacar(fichaAcerto(), { vantagens: 2, desvantagens: 2 })).toBe(false);
        expect(atacar(fichaAcerto(), { vantagens: 3, desvantagens: 1 }).vantagemLiquida).toBe(2);
    });
    it('efeito `vantagem` incondicional soma ao saldo', () => {
        expect(atacar(fichaAcerto([ef('vantagem', 1)])).vantagemLiquida).toBe(1);
    });
    it('efeito `desvantagem` reduz o saldo', () => {
        expect(atacar(fichaAcerto([ef('desvantagem', 1)])).vantagemLiquida).toBe(-1);
    });
    it('lixo em vantagens/desvantagens nao gera NaN', () => {
        const r = atacar(fichaAcerto(), { vantagens: 'abc', desvantagens: null });
        expect('vantagemLiquida' in r).toBe(false);
    });
    it('acerto condicionado a ataque_com_vantagem: so soma com saldo > 0', () => {
        const base = atacar(fichaAcerto()).acertoBonus;
        const f = fichaAcerto([ef('acerto', 500, { quando: 'ataque_com_vantagem' })]);
        expect(atacar(f).acertoBonus).toBe(base);
        expect(atacar(f, { desvantagens: 1 }).acertoBonus).toBe(base);
        expect(atacar(f, { vantagens: 1 }).acertoBonus).toBeGreaterThan(base);
    });
    it('acerto condicionado a sneak_attack: com vantagem sim; sem, nao; Assassino sempre', () => {
        const base = atacar(fichaAcerto()).acertoBonus;
        const efs = [ef('acerto', 500, { quando: 'sneak_attack' })];
        expect(atacar(fichaAcerto(efs)).acertoBonus).toBe(base);
        expect(atacar(fichaAcerto(efs), { vantagens: 1 }).acertoBonus).toBeGreaterThan(base);
        const assassino = fichaAcerto(efs, { bio: { classe: 'assassin' } });
        const baseAss = atacar(fichaAcerto([], { bio: { classe: 'assassin' } })).acertoBonus;
        expect(atacar(assassino).acertoBonus).toBeGreaterThan(baseAss);
    });
    it('acerto_automatico com ataque_com_vantagem vale so com vantagem', () => {
        const f = fichaAcerto([ef('acerto_automatico', 1, { quando: 'ataque_com_vantagem' })]);
        expect(atacar(f).acertoAutomatico).toBeUndefined();
        expect(atacar(f, { desvantagens: 1 }).acertoAutomatico).toBeUndefined();
        expect(atacar(f, { vantagens: 1 }).acertoAutomatico).toBe(true);
        expect(atacar(f, { vantagens: 1 }).acertoAutomaticoGeral).toBe(true);
    });
    it('acerto_automatico com sneak_attack: vantagem sim, sem nao', () => {
        const f = fichaAcerto([ef('acerto_automatico', 1, { quando: 'sneak_attack' })]);
        expect(atacar(f).acertoAutomatico).toBeUndefined();
        expect(atacar(f, { vantagens: 2 }).acertoAutomatico).toBe(true);
    });
    it('`vantagem` condicionado a ataque_com_vantagem / sneak_attack nao se autoalimenta', () => {
        ['ataque_com_vantagem', 'sneak_attack'].forEach((cond) => {
            const f = fichaAcerto([ef('vantagem', 1, { quando: cond })]);
            expect('vantagemLiquida' in atacar(f)).toBe(false);
        });
    });
    it('`vantagem` condicionado a sneak_attack nao se autoalimenta nem para o Assassino', () => {
        const f = fichaAcerto([ef('vantagem', 1, { quando: 'sneak_attack' })], { bio: { classe: 'assassin' } });
        const semEfeito = atacar(fichaAcerto([], { bio: { classe: 'assassin' } }));
        expect(atacar(f).vantagemLiquida).toBe(semEfeito.vantagemLiquida);
    });
    it('`vantagem` condicionado nao soma nem quando outra fonte ja deu vantagem (contexto da vantagem nao leva golpe)', () => {
        const f = fichaAcerto([ef('vantagem', 1, { quando: 'ataque_com_vantagem' })]);
        expect(atacar(f, { vantagens: 1 }).vantagemLiquida).toBe(1);
    });
    it('temAcertoAutomatico/multiplicadoresCriticoExtra: sem golpe nao disparam; com golpe disparam', () => {
        const f = fichaAcerto([ef('acerto_automatico', 1, { quando: 'sneak_attack' }), ef('mult_critico', 2, { quando: 'sneak_attack' })]);
        expect(temAcertoAutomatico(f)).toBe(false);
        expect(multiplicadoresCriticoExtra(f).normal).toBe(0);
        expect(temAcertoAutomatico(f, null, { vantagemLiquida: 1 })).toBe(true);
        expect(multiplicadoresCriticoExtra(f, null, { vantagemLiquida: 1 }).normal).toBe(2);
    });
});

// ---------- calcularDano ----------
const fichaDano = (efeitos = [], extra = {}) => ({
    forca: attr(100000), destreza: attr(95000), inteligencia: attr(50000),
    mana: { ...attr(50), atual: 1000 }, aura: { ...attr(50), atual: 1000 },
    dano: { base: 0, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mPotencial: 1, mUnico: '1.0' },
    poderes: [], inventario: [], ataquesElementais: [], passivas: [{ efeitos }], ...extra,
});
const hab = () => ({ id: 'h1', nome: 'Golpe', dadosQtd: 4, dadosFaces: 10, custoPercentual: 0, armaVinculada: '', statusUsados: [], energiaCombustao: 'mana', efeitos: [], vertente: '' });
const dano = (ficha, extra = {}) => calcularDano({ minhaFicha: ficha, configArma: { statusUsados: ['forca'], energiaCombustao: 'mana', percEnergia: 0 }, configHabilidades: [hab()], itensEquipados: [], ...extra });
const dd = (valor, quando) => ({ nome: 'Furtivo', atributo: 'dano_dados', propriedade: 'base', valor, ...(quando ? { quando } : {}) });

describe('calcularDano: dano_dados com sneak_attack / ataque_com_vantagem', () => {
    beforeEach(() => { vi.spyOn(Math, 'random').mockReturnValue(0.5); });
    afterEach(() => { vi.restoreAllMocks(); });
    const BASE = 24; // 4d10 com random 0.5 = 4 x 6
    const EXTRA_6D8 = 6 * 5; // 6d8 com random 0.5 = 6 x 5

    it('sem o efeito: so o dano base', () => {
        expect(dano(fichaDano()).dano).toBe(BASE);
    });
    it('6d8 incondicional sempre soma (controle)', () => {
        expect(dano(fichaDano([dd('6d8')])).dano).toBe(BASE + EXTRA_6D8);
    });
    it('6d8 sneak_attack: com vantagemLiquida 1 soma; 0, negativo, ausente e lixo nao', () => {
        const f = () => fichaDano([dd('6d8', 'sneak_attack')]);
        expect(dano(f(), { vantagemLiquida: 1 }).dano).toBe(BASE + EXTRA_6D8);
        expect(dano(f(), { vantagemLiquida: 0 }).dano).toBe(BASE);
        expect(dano(f(), { vantagemLiquida: -2 }).dano).toBe(BASE);
        expect(dano(f()).dano).toBe(BASE);
        expect(dano(f(), { vantagemLiquida: 'lixo' }).dano).toBe(BASE);
    });
    it('Assassino: sneak_attack soma sempre, mesmo com saldo 0 ou negativo', () => {
        const f = () => fichaDano([dd('6d8', 'sneak_attack')], { bio: { classe: 'assassin' } });
        const semEfeito = dano(fichaDano([], { bio: { classe: 'assassin' } })).dano;
        expect(dano(f()).dano).toBe(semEfeito + EXTRA_6D8);
        expect(dano(f(), { vantagemLiquida: -3 }).dano).toBe(semEfeito + EXTRA_6D8);
    });
    it('ataque_com_vantagem: Assassino NAO ganha de graca (so com saldo > 0)', () => {
        const f = () => fichaDano([dd('6d8', 'ataque_com_vantagem')], { bio: { classe: 'assassin' } });
        const semEfeito = dano(fichaDano([], { bio: { classe: 'assassin' } })).dano;
        expect(dano(f()).dano).toBe(semEfeito);
        expect(dano(f(), { vantagemLiquida: 1 }).dano).toBe(semEfeito + EXTRA_6D8);
    });
    it('ataque_com_vantagem em dano_dados', () => {
        const f = () => fichaDano([dd('6d8', 'ataque_com_vantagem')]);
        expect(dano(f(), { vantagemLiquida: 2 }).dano).toBe(BASE + EXTRA_6D8);
        expect(dano(f(), { vantagemLiquida: 0 }).dano).toBe(BASE);
    });
    it('os dados condicionados entram antes do critico e sao multiplicados por ele', () => {
        const f = () => fichaDano([dd('6d8', 'sneak_attack')]);
        expect(dano(f(), { vantagemLiquida: 1 }).dano).toBe(BASE + EXTRA_6D8);
        expect(dano(f(), { vantagemLiquida: 1, isCriticoNormal: true }).dano).toBe((BASE + EXTRA_6D8) * 2);
        expect(dano(f(), { vantagemLiquida: 0, isCriticoNormal: true }).dano).toBe(BASE * 2);
    });
    it('mult_critico condicionado a sneak_attack so soma com vantagem (x2 + 1 = x3)', () => {
        const f = () => fichaDano([ef('mult_critico', 1, { quando: 'sneak_attack' })]);
        expect(dano(f(), { vantagemLiquida: 1, isCriticoNormal: true }).dano).toBe(BASE * 3);
        expect(dano(f(), { vantagemLiquida: 0, isCriticoNormal: true }).dano).toBe(BASE * 2);
        expect(dano(f(), { isCriticoNormal: true }).dano).toBe(BASE * 2);
        expect(dano(f(), { vantagemLiquida: 1 }).dano).toBe(BASE);
    });
    it('mult_critico_fatal condicionado a ataque_com_vantagem (x4 + 2 = x6)', () => {
        const f = () => fichaDano([ef('mult_critico_fatal', 2, { quando: 'ataque_com_vantagem' })]);
        expect(dano(f(), { vantagemLiquida: 1, isCriticoFatal: true }).dano).toBe(BASE * 6);
        expect(dano(f(), { vantagemLiquida: 0, isCriticoFatal: true }).dano).toBe(BASE * 4);
    });
    it('mult_critico sneak_attack para Assassino vale sem vantagem', () => {
        const f = fichaDano([ef('mult_critico', 1, { quando: 'sneak_attack' })], { bio: { classe: 'assassin' } });
        const semEfeito = dano(fichaDano([], { bio: { classe: 'assassin' } }), { isCriticoNormal: true }).dano;
        expect(dano(f, { isCriticoNormal: true }).dano).toBeGreaterThan(semEfeito);
    });
    it('dois efeitos (um por condicao) somam so os que passam (alvo_nao_agiu sem alvo falha)', () => {
        const f = () => fichaDano([dd('2d6', 'sneak_attack'), dd('1d4', 'alvo_nao_agiu')]);
        expect(dano(f(), { vantagemLiquida: 1 }).dano).toBe(BASE + 2 * 4);
    });
    it('alvo_nao_agiu com alvo na mesa que ainda nao agiu soma; quem ja agiu nao; sem alvo nao', () => {
        const cen = marcarQueAgiu(iniciarCombateNoCenario({ ativa: 'default' }, 'default', 1), 'default', 'Heroi');
        vi.spyOn(useStore, 'getState').mockReturnValue({ cenario: cen });
        const f = () => fichaDano([dd('2d6', 'alvo_nao_agiu')]);
        expect(dano(f(), { alvo: { personagemNome: 'Vilao' } }).dano).toBe(BASE + 2 * 4);
        expect(dano(f(), { alvo: { personagemNome: 'Heroi' } }).dano).toBe(BASE);
        expect(dano(f()).dano).toBe(BASE);
    });
});

// ---------- dadosMestre ----------
describe('ocultarValorDoAcerto / CAMPOS_VALOR_DO_ACERTO', () => {
    it('lista de campos inclui vantagemLiquida', () => {
        expect(CAMPOS_VALOR_DO_ACERTO).toContain('vantagemLiquida');
    });
    it('ocultarValorDoAcerto tira vantagemLiquida (positiva ou negativa) e preserva o resto, sem mutar a entrada', () => {
        [2, -1].forEach((v) => {
            const entrada = { tipo: 'acerto', valorOculto: true, nome: 'Heroi', vantagemLiquida: v, acertoTotal: 99, rolagem: 'x', texto: 'ok' };
            const r = ocultarValorDoAcerto(entrada);
            expect('vantagemLiquida' in r).toBe(false);
            expect('acertoTotal' in r).toBe(false);
            expect(r.nome).toBe('Heroi');
            expect(r.texto).toBe('ok');
            expect(entrada.vantagemLiquida).toBe(v);
        });
    });
    it('sem valorOculto a entrada passa intacta (vantagemLiquida fica)', () => {
        const entrada = { tipo: 'acerto', vantagemLiquida: 2 };
        expect(ocultarValorDoAcerto(entrada)).toBe(entrada);
    });
});

// ---------- importador / Sexta-Feira ----------
describe('importadorIA e Sexta-Feira aceitam as condicoes em dano_dados', () => {
    const importar = (efeito) => prepararItemImportado({ nome: 'Golpe', danoQtd: 1, danoFaces: 4, efeitos: [efeito] }, 'habilidade');
    it.each(NOVAS)('importador: dano_dados com quando %s (outra caixa) e mantido em forma canonica', (cond) => {
        const r = importar({ nome: 'E', atributo: 'dano_dados', propriedade: 'base', valor: '6d8', quando: cond.toUpperCase() });
        const e = (r.objeto.efeitos || []).find(x => x.atributo === 'dano_dados');
        expect(e).toBeTruthy();
        expect(e.quando).toBe(cond);
        expect(e.valor).toBe('6d8');
    });
    it('importador: condicao invalida continua descartando o efeito', () => {
        const r = importar({ nome: 'E', atributo: 'dano_dados', propriedade: 'base', valor: '6d8', quando: 'sneak_atack' });
        expect((r.objeto.efeitos || []).filter(x => x.atributo === 'dano_dados')).toHaveLength(0);
    });
    it('importador: acerto com sneak_attack tambem passa', () => {
        const r = importar({ nome: 'E', atributo: 'acerto', propriedade: 'base', valor: 5, quando: 'sneak_attack' });
        expect((r.objeto.efeitos || []).find(x => x.atributo === 'acerto').quando).toBe('sneak_attack');
    });
    it('importador: o prompt cita as tres condicoes', () => {
        const p = montarPromptImportacao('poder');
        NOVAS.forEach(id => expect(p).toContain(id));
    });
    it.each(NOVAS)('Sexta-Feira: dano_dados com quando %s e normalizado e mantido', (cond) => {
        const r = normalizarPoder({ nome: 'X', categoria: 'habilidade', dadosQtd: 1, dadosFaces: 4, efeitos: [{ nome: 'E', atributo: 'dano_dados', propriedade: 'base', valor: 0, dado: '6d8', quando: cond }] });
        const e = r.objeto.efeitos.find(x => x.atributo === 'dano_dados');
        expect(e).toBeTruthy();
        expect(e.valor).toBe('6d8');
        expect(e.quando).toBe(cond);
    });
    it('Sexta-Feira: multiplicador com sneak_attack e descartado', () => {
        const r = normalizarPoder({ nome: 'X', categoria: 'habilidade', dadosQtd: 1, dadosFaces: 4, efeitos: [{ nome: 'M', atributo: 'forca', propriedade: 'mgeral', valor: 2, quando: 'sneak_attack' }] });
        expect(r.objeto.efeitos.filter(x => x.propriedade === 'mgeral')).toHaveLength(0);
    });
    it('Sexta-Feira: condicao desconhecida em dano_dados descarta o efeito', () => {
        const r = normalizarPoder({ nome: 'X', categoria: 'habilidade', dadosQtd: 1, dadosFaces: 4, efeitos: [{ nome: 'E', atributo: 'dano_dados', propriedade: 'base', valor: 0, dado: '6d8', quando: 'sneak_atack' }] });
        expect(r.objeto.efeitos.filter(x => x.atributo === 'dano_dados')).toHaveLength(0);
    });
});
