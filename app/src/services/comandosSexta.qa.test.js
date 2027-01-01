import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('./firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('./firebase-sync', async (orig) => ({ ...(await orig()), salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(() => Promise.resolve(true)), enviarParaFeed: vi.fn(), aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn() }));

import useStore from '../stores/useStore';
import { salvarFichaSilencioso, salvarCamposPersonagem, enviarParaFeed } from './firebase-sync';
import { entenderComando } from '../core/comandosSexta';
import { preverOrdens, executarOrdens, desfazerUltima, limparFeitos } from './comandosSexta';
import { getTetoExibidoComFator, FATOR_EXIBICAO_VITAIS as F } from '../core/vitals';
import { getVidaMaxBrutaNpc } from '../core/gavetaNpc';

const poder = (id, nome, extra = {}) => ({ id, nome, categoria: 'poder', ativa: false, efeitos: [], efeitosPassivos: [], ...extra });
const ficha = (extra = {}) => ({
    vida: { base: 10000000, atual: 5000000 }, mana: { base: 1000000, atual: 600000 }, aura: { base: 1000000, atual: 600000 }, chakra: { base: 1000000, atual: 600000 }, corpo: { base: 1000000, atual: 600000 },
    poderes: [poder(1, 'Fênix Verde'), poder(2, 'Aura Negra', { ativa: true })], inventario: [], ataquesElementais: [], ...extra,
});
const st = () => useStore.getState();
const ler = (t) => entenderComando(t, { ficha: st().minhaFicha, personagens: st().personagens, nomes: [st().meuNome, ...Object.keys(st().personagens)], meuNome: st().meuNome, isMestre: st().isMestre, semIA: true });
const fazer = (t) => executarOrdens(ler(t).ordens);
const copia = (v) => JSON.parse(JSON.stringify(v));
// Faz o papel do Firebase: o que foi gravado na ficha do outro volta para o store.
const ecoar = () => salvarCamposPersonagem.mockImplementation((nome, campos) => {
    const f = copia(st().personagens[nome]);
    Object.entries(campos).forEach(([caminho, v]) => {
        const p = caminho.split('/');
        const pai = p.slice(0, -1).reduce((o, k) => (o[k] ??= {}), f);
        if (v === null) delete pai[p.at(-1)]; else pai[p.at(-1)] = v;
    });
    useStore.setState({ personagens: { ...st().personagens, [nome]: f } });
    return Promise.resolve(true);
});

beforeEach(() => {
    vi.clearAllMocks(); limparFeitos();
    salvarCamposPersonagem.mockImplementation(() => Promise.resolve(true));
    useStore.setState({ meuNome: 'Natsu', isMestre: false, mesaId: 'M', minhaFicha: ficha(), personagens: { Kage: ficha({ isNPC: true }) }, cenario: { ativa: 'default', tokensOcultos: [] }, resumoTurnoMapa: { ordem: [], turnoAtualIndex: 0 }, acaoAvancarTurnoMapa: null, acoesOrdemTurnoMapa: null });
});
afterEach(() => vi.restoreAllMocks());

describe('desfazer', () => {
    it('em cadeia: três ordens separadas voltam uma a uma, na ordem inversa', () => {
        const antes = copia(st().minhaFicha);
        const teto = getTetoExibidoComFator('mana', st().minhaFicha);
        fazer('gasta 10% de mana');
        const gasto = 600000 - teto * 0.1;
        fazer('liga a Fênix Verde');
        fazer('perdi 500 de vida');
        expect(desfazerUltima().texto).toContain('Vida');
        expect([st().minhaFicha.vida.atual, st().minhaFicha.poderes[0].ativa]).toEqual([5000000, true]);
        expect(desfazerUltima().texto).toContain('Fênix Verde');
        expect(st().minhaFicha.poderes[0].ativa).toBe(false);
        expect(st().minhaFicha.mana.atual).toBeCloseTo(gasto, 3);
        expect(desfazerUltima().texto).toContain('Mana');
        expect(st().minhaFicha.mana.atual).toBeCloseTo(antes.mana.atual, 3);
        expect(desfazerUltima()).toEqual({ erro: 'Não tenho nada meu para desfazer agora.' });
    });
    it('mudança externa no mesmo campo: não mexe e avisa', () => {
        fazer('liga a Fênix Verde');
        st().updateFicha((f) => { f.poderes[0].ativa = false; }); // desligou pelo botão
        const r = desfazerUltima();
        expect(r.texto).toContain('já tinha mudado');
        expect(st().minhaFicha.poderes[0].ativa).toBe(false);
    });
    it('energia gasta por fora depois: o desfazer devolve só o que ela gastou', () => {
        const teto = getTetoExibidoComFator('mana', st().minhaFicha);
        fazer('gasta 10% de mana');
        st().updateFicha((f) => { f.mana.atual -= 50000; });
        desfazerUltima();
        expect(st().minhaFicha.mana.atual).toBeCloseTo(600000 - 50000, 3);
        expect(teto).toBeGreaterThan(0);
    });
    it('troca de mesa ou de personagem: não desfaz; voltando, desfaz', () => {
        fazer('perdi 500 de vida');
        useStore.setState({ mesaId: 'OUTRA' });
        expect(desfazerUltima().erro).toBeTruthy();
        expect(st().minhaFicha.vida.atual).toBe(4500000);
        useStore.setState({ mesaId: 'M', meuNome: 'Gray' });
        expect(desfazerUltima().erro).toBeTruthy();
        useStore.setState({ meuNome: 'Natsu' });
        desfazerUltima();
        expect(st().minhaFicha.vida.atual).toBe(5000000);
    });
    it.each([['passa', 0.99, true], ['falha', 0, false]])('poder com teste de dado que %s não tem desfazer', (_, dado, ligou) => {
        vi.spyOn(Math, 'random').mockReturnValue(dado);
        useStore.setState({ minhaFicha: ficha({ poderes: [poder(1, 'Risco', { testeAtivar: { teste: 'puro', cd: 11 } })] }) });
        expect(preverOrdens(ler('liga o Risco').ordens)[0].texto).toContain('tem teste para ligar');
        const r = fazer('liga o Risco');
        expect(r.podeDesfazer).toBe(false);
        expect(st().minhaFicha.poderes[0].ativa).toBe(ligou);
        expect(r.linhas[0]).toContain(ligou ? 'ligado' : 'não ligou');
        expect(enviarParaFeed).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'skill', total: ligou ? 20 : 1 }));
        expect(desfazerUltima().erro).toContain('não tem volta');
        expect(st().minhaFicha.poderes[0].ativa).toBe(ligou);
    });
    const tita = () => {
        useStore.setState({ minhaFicha: ficha({ poderes: [poder(1, 'Titã', { categoria: 'forma', efeitos: [{ atributo: 'vida', propriedade: 'base', valor: 10000000 }] })] }) });
        const max0 = getVidaMaxBrutaNpc(st().minhaFicha);
        fazer('liga a Titã');
        const max1 = getVidaMaxBrutaNpc(st().minhaFicha);
        expect(max1).toBe(max0 * 2);
        return { max0, max1 };
    };
    it('Forma que aumenta a Vida máxima: a Vida não muda ao ligar (como no botão) e volta igual', () => {
        tita();
        expect(st().minhaFicha.vida.atual).toBe(5000000);
        desfazerUltima();
        expect(st().minhaFicha.poderes[0].ativa).toBe(false);
        expect(st().minhaFicha.vida.atual).toBe(5000000);
    });
    it('Forma que aumenta a Vida máxima, curado até o novo máximo: desfazer não deixa a Vida acima do máximo', () => {
        const { max0, max1 } = tita();
        st().updateFicha((f) => { f.vida.atual = max1; }); // curou pelo botão enquanto a Forma estava ligada
        desfazerUltima();
        expect(st().minhaFicha.poderes[0].ativa).toBe(false);
        expect(st().minhaFicha.vida.atual).toBeLessThanOrEqual(max0);
    });
    it('liga com custo, escudo e uso: desfazer devolve energia, tira o escudo e o uso', () => {
        useStore.setState({ minhaFicha: ficha({ poderes: [poder(1, 'Casca', { usosMax: 1, cobrarAoAtivar: true, custoPorTurno: { modo: 'fixo', valor: 100, energia: 'mana' }, escudoAoLigar: { nome: 'Casca', valor: 500, tipo: 'escudo' } })] }) });
        fazer('liga a Casca');
        expect(st().minhaFicha.mana.atual).toBe(600000 - 100 * F);
        expect(st().minhaFicha.escudos).toHaveLength(1);
        desfazerUltima();
        expect(st().minhaFicha.mana.atual).toBe(600000);
        expect(st().minhaFicha.escudos || []).toEqual([]);
        expect(preverOrdens(ler('liga a Casca').ordens)[0].texto).toContain('Ligar');
    });
});

describe('várias ordens e motivos de recusa', () => {
    it('a que não dá vai para erros e as outras são feitas', () => {
        const r = fazer('liga a Aura Negra e perdi 500 de vida');
        expect(r.erros).toEqual([expect.stringContaining('já está ligado')]);
        expect(r.linhas).toHaveLength(1);
        expect(st().minhaFicha.vida.atual).toBe(4500000);
    });
    it('grupo exclusivo na mesma frase: só o último fica; desfazer volta tudo', () => {
        useStore.setState({ minhaFicha: ficha({ poderes: [poder(1, 'Garça', { grupoExclusivo: 'P' }), poder(2, 'Tigre', { grupoExclusivo: 'P' })] }) });
        fazer('liga a Garça e liga o Tigre');
        expect(st().minhaFicha.poderes.map(p => p.ativa)).toEqual([false, true]);
        desfazerUltima();
        expect(st().minhaFicha.poderes.map(p => p.ativa)).toEqual([false, false]);
    });
    it.each([
        ['item quebrado', { inventario: [{ id: 1, nome: 'Lança', tipo: 'arma', equipado: false, durabilidade: { atual: 0, max: 5 } }] }, 'equipa a Lança', 'está quebrado'],
        ['recarga', { poderes: [poder(1, 'Golpe', { recargaRestante: 2 })] }, 'liga o Golpe', 'faltam 2 turnos'],
        ['requisito', { poderes: [poder(1, 'Base'), poder(2, 'Avançada', { requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: 1, nome: 'Base' } }] })] }, 'liga a Avançada', 'precisa de'],
        ['sem energia', { poderes: [poder(1, 'Raio', { cobrarAoAtivar: true, custoPorTurno: { modo: 'fixo', valor: 999999999, energia: 'mana' } })] }, 'liga o Raio', 'sem mana'],
        ['imunidade', {}, 'tira meu sangrando', 'não está'],
    ])('%s: diz o motivo e não grava', (_, extra, frase, motivo) => {
        useStore.setState({ minhaFicha: ficha(extra) });
        const antes = copia(st().minhaFicha);
        const r = fazer(frase);
        expect(r.erros[0]).toContain(motivo);
        expect(r.linhas).toEqual([]);
        expect(st().minhaFicha).toEqual(antes);
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
});

describe('Mestre na ficha de outro', () => {
    beforeEach(() => { useStore.setState({ isMestre: true }); ecoar(); });
    it('ligar grava só o campo do poder e desfazer grava só a volta dele', () => {
        const meu = copia(st().minhaFicha);
        fazer('liga a Fênix Verde do Kage');
        expect(salvarCamposPersonagem.mock.calls).toEqual([['Kage', { 'poderes/0/ativa': true }]]);
        desfazerUltima();
        expect(salvarCamposPersonagem.mock.calls.at(-1)).toEqual(['Kage', { 'poderes/0/ativa': false }]);
        expect(st().personagens.Kage.poderes[0].ativa).toBe(false);
        expect(st().minhaFicha).toEqual(meu);
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('energia e estado na mesma frase; desfazer devolve os dois', () => {
        const teto = getTetoExibidoComFator('mana', st().personagens.Kage);
        fazer('gasta 10% de mana do Kage e põe sangrando no Kage');
        expect(st().personagens.Kage.mana.atual).toBeCloseTo(600000 - teto * 0.1, 3);
        expect(st().personagens.Kage.condicoes.map(c => c.id)).toEqual(['sangrando']);
        desfazerUltima();
        expect(st().personagens.Kage.mana.atual).toBeCloseTo(600000, 3);
        expect(st().personagens.Kage.condicoes || []).toEqual([]);
    });
    it('desliga tudo do outro e desfaz', () => {
        fazer('desliga tudo do Kage');
        expect(st().personagens.Kage.poderes.map(p => p.ativa)).toEqual([false, false]);
        desfazerUltima();
        expect(st().personagens.Kage.poderes.map(p => p.ativa)).toEqual([false, true]);
    });
    it('cura no outro para no máximo', () => {
        fazer('cura o Kage em 100%');
        expect(st().personagens.Kage.vida.atual).toBe(getVidaMaxBrutaNpc(st().personagens.Kage));
        expect(preverOrdens(ler('cura o Kage em 500').ordens)[0].erro).toContain('já está cheia');
    });
    it('dano em % que não é perda direta é recusado', () => {
        const r = executarOrdens([{ op: 'dano', alvo: 'Kage', qtd: { perc: 20 } }]);
        expect(r.erros[0]).toContain('só tiro direto da Vida');
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('ficha que não existe', () => {
        expect(preverOrdens([{ op: 'cura', alvo: 'Zed', qtd: { valor: 1 } }])[0]).toEqual({ erro: 'Não achei a ficha de Zed.' });
    });
});
