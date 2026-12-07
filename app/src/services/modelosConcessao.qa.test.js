import { describe, it, expect, vi, beforeEach } from 'vitest';

const banco = {};
let valorEscutado = null;
vi.mock('firebase/database', async (orig) => ({
    ...(await orig()),
    ref: vi.fn((db, caminho) => caminho),
    set: vi.fn(async () => {}),
    remove: vi.fn(async () => {}),
    onValue: vi.fn((caminho, cb) => { cb({ val: () => valorEscutado }); return () => {}; }),
    runTransaction: vi.fn(async (caminho, fn) => {
        const novo = fn(banco[caminho] ?? null);
        if (novo === undefined) return { committed: false };
        banco[caminho] = novo;
        return { committed: true };
    }),
}));
vi.mock('./firebase-config', () => ({ db: {} }));
vi.mock('./firebase-sync', () => ({
    salvarCamposPersonagem: vi.fn(() => Promise.resolve(true)),
    salvarFichaSilencioso: vi.fn(),
    enviarParaFeed: vi.fn(),
}));

import { set, remove } from 'firebase/database';
import useStore from '../stores/useStore';
import { salvarCamposPersonagem } from './firebase-sync';
import { darCapacidade, ensinarCapacidade, professorDaOferta } from './concessaoCapacidades';
import { salvarModelo, removerModelo, iniciarListenerRegistro } from './registro-sync';
import { montarModelo, capacidadeDoModelo } from '../core/modelosCapacidade';
import { aceitarOferta } from '../core/ensinar';

const fonte = (extra = {}) => ({ nome: 'Chama', categoria: 'habilidade', efeitos: [{ valor: 2 }], formas: [{ nome: 'F1' }], ...extra });
const capModelo = (item = fonte(), tipo = 'poder') => capacidadeDoModelo(montarModelo({ item, tipo, modelos: {}, agora: 1, sorteio: () => 0 }).modelo);
const caminho = (n, c = 'poderes') => `mesas/m1/personagens/${n}/${c}`;
const dar = (cap, nivel = 30, alvos = ['Aluno']) => darCapacidade({ cap, item: JSON.parse(JSON.stringify(cap.item)), nivel, alvos });

beforeEach(() => {
    vi.clearAllMocks();
    valorEscutado = null;
    Object.keys(banco).forEach(k => delete banco[k]);
    useStore.setState({
        isMestre: true, meuNome: 'Narrador', mesaId: 'm1', minhaFicha: { poderes: [] }, cenario: {},
        personagens: { Aluno: { poderes: [] }, Heroi: { poderes: [] } },
    });
});

describe('Dar um modelo', () => {
    it('a cópia diz que veio de um modelo, ensinadoPor "Mestre", com a Maestria escolhida', async () => {
        expect(await dar(capModelo())).toEqual({ dados: ['Aluno'], falhas: [] });
        const [copia] = banco[caminho('Aluno')];
        expect(copia).toMatchObject({ nome: 'Chama', maestria: 30, ensinadoPor: 'Mestre', ativa: false });
        expect(copia.notasIA).toBe('Concedido pelo Mestre (modelo do Grimório Supremo)');
        expect(copia.id).toEqual(expect.any(Number));
        expect(JSON.stringify(copia)).not.toContain('📐');
    });
    it('técnica registra o nível na nota e vai para ataquesElementais', async () => {
        await dar(capModelo({ nome: 'Raio' }, 'tecnica'), 40);
        const [copia] = banco[caminho('Aluno', 'ataquesElementais')];
        expect(copia.notasIA).toBe('Concedido pelo Mestre (modelo do Grimório Supremo) — nível 40%');
        expect(copia.ensinadoPor).toBe('Mestre');
    });
    it('a cópia é independente do modelo nos dois sentidos', async () => {
        const cap = capModelo();
        const antes = JSON.stringify(cap.modelo);
        await dar(cap);
        const copia = banco[caminho('Aluno')][0];
        copia.efeitos[0].valor = 99;
        copia.formas.push({ nome: 'F2' });
        expect(JSON.stringify(cap.modelo)).toBe(antes);
        cap.item.efeitos[0].valor = 7;
        expect(copia.efeitos[0].valor).toBe(99);
    });
    it('quem já tem o mesmo nome não recebe outra', async () => {
        useStore.setState({ personagens: { Aluno: { poderes: [{ nome: 'CHAMA' }] } } });
        const r = await dar(capModelo());
        expect(r.falhas[0].erro).toBe('já tem');
    });
    it('modelo Infinity libera a categoria depois de entregar', async () => {
        await dar(capModelo(fonte({ categoria: 'infinity' })));
        expect(salvarCamposPersonagem).toHaveBeenCalledWith('Aluno', { 'hierarquia/infinity': true });
    });
});

describe('Ensinar um modelo', () => {
    it('a oferta sai como "Mestre" e a cópia aceita é independente', async () => {
        const cap = capModelo();
        const antes = JSON.stringify(cap.modelo);
        const r = await ensinarCapacidade({ cap, item: cap.item, nivel: 25, alvos: ['Aluno'] });
        expect(r.dados).toEqual(['Aluno']);
        const [nome, campos] = salvarCamposPersonagem.mock.calls[0];
        expect(nome).toBe('Aluno');
        const oferta = Object.values(campos)[0];
        expect(oferta).toMatchObject({ de: 'Mestre', nivel: 25, item: { nome: 'Chama' } });
        const ficha = { ensinamentos: { [oferta.id]: oferta } };
        const copia = aceitarOferta(ficha, oferta, 5);
        expect(copia).toMatchObject({ ensinadoPor: 'Mestre', maestria: 25, notasIA: 'Aprendido com Mestre' });
        copia.efeitos[0].valor = 50;
        expect(JSON.stringify(cap.modelo)).toBe(antes);
    });
    it('professorDaOferta: modelo é sempre "Mestre"', () => {
        const cap = capModelo();
        expect(professorDaOferta(cap, cap.item, undefined)).toBe('Mestre');
    });
    it('só o Mestre dá ou ensina um modelo', async () => {
        useStore.setState({ isMestre: false });
        const cap = capModelo();
        expect((await dar(cap)).dados).toEqual([]);
        expect((await ensinarCapacidade({ cap, item: cap.item, nivel: 1, alvos: ['Aluno'] })).dados).toEqual([]);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
});

describe('registro-sync: modelos', () => {
    it('grava e apaga em mesas/<mesa>/registro/modelos/<id>, sem undefined', async () => {
        expect(await salvarModelo({ id: 'mod_1', item: { nome: 'A', x: undefined } })).toBe(true);
        expect(set.mock.calls[0][0]).toBe('mesas/m1/registro/modelos/mod_1');
        expect(set.mock.calls[0][1].item).not.toHaveProperty('x');
        expect(await removerModelo('mod_1')).toBe(true);
        expect(remove).toHaveBeenCalledWith('mesas/m1/registro/modelos/mod_1');
    });
    it('sem id não grava nada (nunca apaga o nó inteiro)', async () => {
        expect(await salvarModelo(null)).toBe(false);
        expect(await salvarModelo({})).toBe(false);
        expect(await removerModelo('')).toBe(false);
        expect(set).not.toHaveBeenCalled();
        expect(remove).not.toHaveBeenCalled();
    });
    it('erro do servidor ou falta de mesa devolve false', async () => {
        set.mockRejectedValueOnce(new Error('PERMISSION_DENIED'));
        expect(await salvarModelo({ id: 'mod_1' })).toBe(false);
        useStore.setState({ mesaId: '' });
        expect(await removerModelo('mod_1')).toBe(false);
    });
    it('o listener entrega modelos (vazio quando o nó não existe)', () => {
        const cb = vi.fn();
        iniciarListenerRegistro(cb);
        expect(cb).toHaveBeenLastCalledWith({ liberacoes: {}, pedidos: {}, modelos: {} });
        valorEscutado = { modelos: { mod_1: { id: 'mod_1' } } };
        iniciarListenerRegistro(cb);
        expect(cb.mock.calls[1][0].modelos).toEqual(valorEscutado.modelos);
    });
});
