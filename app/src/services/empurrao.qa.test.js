import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('./firebase-sync', () => ({ salvarCaminhosDoCenario: vi.fn(), enviarParaFeed: vi.fn() }));

import useStore from '../stores/useStore';
import { salvarCaminhosDoCenario, enviarParaFeed } from './firebase-sync';
import { pedirEmpurrao, removerEmpurrao } from './empurrao';
import { LIMITE_PEDIDOS } from '../core/empurrao';
import { MARCA_FANTASMA } from '../core/ilusoes';

const em = (x, y, cenaId = 'default') => ({ posicao: { x, y, z: 0, cenaId } });
const montar = ({ cenario = { ativa: 'default' }, personagens, minhaFicha = em(0, 0) } = {}) => {
    useStore.setState({
        meuNome: 'Alice', minhaFicha, cenario,
        personagens: personagens || { Alice: minhaFicha, Bruno: em(1, 0), Carla: em(2, 0), SemMapa: {}, Longe: em(3, 3, 'outra') },
    });
};
// o que o Firebase teria depois de aplicar os caminhos gravados
const aplicar = (alteracoes) => {
    const c = { ...(useStore.getState().cenario || {}) };
    const empurroes = { ...(c.empurroes || {}) };
    Object.entries(alteracoes).forEach(([caminho, v]) => {
        const id = caminho.replace(/^empurroes\//, '');
        if (v === null) delete empurroes[id]; else empurroes[id] = v;
    });
    if (Object.keys(empurroes).length) c.empurroes = empurroes; else delete c.empurroes;
    useStore.setState({ cenario: c });
    return Promise.resolve(true);
};
const salvo = () => useStore.getState().cenario;
const pedidos = () => Object.values(salvo().empurroes || {});

beforeEach(() => {
    vi.clearAllMocks();
    // imita o eco do Firebase: o que foi salvo volta para o store
    salvarCaminhosDoCenario.mockImplementation(aplicar);
    montar();
});
afterEach(() => { vi.restoreAllMocks(); useStore.setState({ personagens: {}, cenario: {} }); });

describe('pedirEmpurrao', () => {
    it('grava um pedido por alvo no Mapa e devolve os nomes', () => {
        expect(pedirEmpurrao({ atacante: 'Alice', alvos: ['Bruno', 'Carla'], casas: 4, fonte: 'Palma' })).toEqual(['Bruno', 'Carla']);
        expect(salvarCaminhosDoCenario).toHaveBeenCalledTimes(1);
        expect(pedidos()).toHaveLength(2);
        expect(pedidos()[0]).toMatchObject({ atacante: 'Alice', alvo: 'Bruno', casas: 4, fonte: 'Palma', cenaId: 'default' });
        Object.entries(salvo().empurroes).forEach(([k, p]) => expect(p.id).toBe(k));
    });
    it('preserva o resto do cenário e os pedidos que já existiam', () => {
        montar({ cenario: { ativa: 'default', lista: { default: { nome: 'Cena' } }, empurroes: { velho: { id: 'velho', alvo: 'Carla', casas: 1, cenaId: 'default', criadoEm: 1 } } } });
        pedirEmpurrao({ atacante: 'Alice', alvos: ['Bruno'], casas: 2 });
        expect(salvo().lista.default.nome).toBe('Cena');
        expect(salvo().empurroes.velho).toBeTruthy();
        expect(pedidos()).toHaveLength(2);
    });
    it('usa a cena ativa: quem não está nela fica de fora', () => {
        montar({ cenario: { ativa: 'outra' } });
        expect(pedirEmpurrao({ atacante: 'Alice', alvos: ['Bruno', 'Longe'], casas: 2 })).toEqual(['Longe']);
        expect(pedidos()[0].cenaId).toBe('outra');
    });
    it('ignora o próprio atacante, quem não está no Mapa, desconhecidos, fantasmas, vazios e repetidos', () => {
        useStore.setState(s => ({ personagens: { ...s.personagens, [`Vulto${MARCA_FANTASMA}`]: em(4, 4) } }));
        const r = pedirEmpurrao({ atacante: 'Alice', alvos: ['Alice', 'Bruno', 'Bruno', 'SemMapa', 'Longe', 'Ninguem', `Vulto${MARCA_FANTASMA}`, '', null], casas: 2 });
        expect(r).toEqual(['Bruno']);
        expect(pedidos()).toHaveLength(1);
    });
    it('quando o alvo sou eu (NPC atacando), usa a minha ficha', () => {
        montar({ personagens: { Golem: em(5, 5) } });
        expect(pedirEmpurrao({ atacante: 'Golem', alvos: ['Alice'], casas: 2 })).toEqual(['Alice']);
    });
    it('sem ninguém válido não grava nem avisa', () => {
        expect(pedirEmpurrao({ atacante: 'Alice', alvos: ['Alice', 'SemMapa'], casas: 3 })).toEqual([]);
        expect(salvarCaminhosDoCenario).not.toHaveBeenCalled();
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it.each([[0], [-1], [''], [undefined], ['abc']])('casas %j: nada acontece', (casas) => {
        expect(pedirEmpurrao({ atacante: 'Alice', alvos: ['Bruno'], casas })).toEqual([]);
        expect(salvarCaminhosDoCenario).not.toHaveBeenCalled();
    });
    it('sem atacante ou sem lista de alvos: nada', () => {
        expect(pedirEmpurrao({ atacante: '', alvos: ['Bruno'], casas: 2 })).toEqual([]);
        expect(pedirEmpurrao({ atacante: 'Alice', casas: 2 })).toEqual([]);
        expect(salvarCaminhosDoCenario).not.toHaveBeenCalled();
    });
    it('aplica o teto de casas e corta fonte longa; sem fonte vira "Golpe"', () => {
        pedirEmpurrao({ atacante: 'Alice', alvos: ['Bruno'], casas: 500, fonte: 'x'.repeat(200) });
        expect(pedidos()[0].casas).toBe(30);
        expect(pedidos()[0].fonte).toHaveLength(60);
        useStore.setState({ cenario: { ativa: 'default' } });
        pedirEmpurrao({ atacante: 'Alice', alvos: ['Bruno'], casas: 1 });
        expect(pedidos()[0].fonte).toBe('Golpe');
    });
    it('com o automático desligado, manda um aviso privado no feed', () => {
        montar({ cenario: { ativa: 'default', arremessoManual: true } });
        pedirEmpurrao({ atacante: 'Alice', alvos: ['Bruno', 'Carla'], casas: 3, fonte: 'Palma' });
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        const msg = enviarParaFeed.mock.calls[0][0];
        expect(msg).toMatchObject({ tipo: 'sistema', nome: 'SISTEMA', privado: true });
        expect(msg.rotuloPrivado).toContain('Empurrão');
        expect(msg.texto).toContain('Alice empurra Bruno, Carla por 3 casa(s) (Palma)');
    });
    it(`guarda no máximo ${LIMITE_PEDIDOS}: os mais antigos saem`, () => {
        const empurroes = {};
        for (let i = 0; i < LIMITE_PEDIDOS; i++) empurroes[`v${i}`] = { id: `v${i}`, alvo: 'Carla', casas: 1, cenaId: 'default', criadoEm: i + 1 };
        montar({ cenario: { ativa: 'default', empurroes } });
        pedirEmpurrao({ atacante: 'Alice', alvos: ['Bruno', 'Carla'], casas: 2 });
        expect(pedidos()).toHaveLength(LIMITE_PEDIDOS);
        expect(salvo().empurroes.v0).toBeUndefined();
        expect(salvo().empurroes.v1).toBeUndefined();
        expect(salvo().empurroes.v2).toBeTruthy();
        expect(pedidos().filter(p => p.atacante === 'Alice')).toHaveLength(2);
    });
    it('não muta o cenário que estava no store', () => {
        const empurroes = {};
        const cenario = { ativa: 'default', empurroes };
        montar({ cenario });
        pedirEmpurrao({ atacante: 'Alice', alvos: ['Bruno'], casas: 2 });
        expect(cenario.empurroes).toBe(empurroes);
        expect(Object.keys(empurroes)).toHaveLength(0);
    });
    it('nunca lança: gravação que explode devolve [] e só registra no console', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        salvarCaminhosDoCenario.mockImplementation(() => { throw new Error('boom'); });
        let r;
        expect(() => { r = pedirEmpurrao({ atacante: 'Alice', alvos: ['Bruno'], casas: 2 }); }).not.toThrow();
        expect(r).toEqual([]);
        expect(console.warn).toHaveBeenCalled();
    });
    it('nunca lança: feed que explode também', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        enviarParaFeed.mockImplementationOnce(() => { throw new Error('boom'); });
        expect(() => pedirEmpurrao({ atacante: 'Alice', alvos: ['Bruno'], casas: 2 })).not.toThrow();
    });
    it('gravação rejeitada não vira rejeição solta', async () => {
        salvarCaminhosDoCenario.mockImplementation(() => Promise.reject(new Error('sem rede')));
        expect(pedirEmpurrao({ atacante: 'Alice', alvos: ['Bruno'], casas: 2 })).toEqual(['Bruno']);
        await new Promise(r => setTimeout(r, 0));
    });
});

describe('gravação por caminho', () => {
    it('o primeiro pedido grava só o próprio caminho, nunca o nó inteiro', () => {
        pedirEmpurrao({ atacante: 'Alice', alvos: ['Bruno'], casas: 2 });
        const chaves = Object.keys(salvarCaminhosDoCenario.mock.calls[0][0]);
        expect(chaves).toHaveLength(1);
        expect(chaves[0]).toMatch(/^empurroes\/emp_/);
    });
    it('alvo com Imunidade total não é empurrado', () => {
        useStore.setState(s => ({ personagens: { ...s.personagens, Bruno: { ...em(1, 0), combate: { imunidadeTotal: { turnosRestantes: 2 } } } } }));
        expect(pedirEmpurrao({ atacante: 'Alice', alvos: ['Bruno', 'Carla'], casas: 2 })).toEqual(['Carla']);
    });
});

describe('removerEmpurrao', () => {
    const p = (id) => ({ id, alvo: 'Bruno', casas: 1, cenaId: 'default' });
    it('apaga só o pedido indicado', () => {
        montar({ cenario: { ativa: 'default', empurroes: { a: p('a'), b: p('b') } } });
        removerEmpurrao('a');
        expect(Object.keys(salvo().empurroes)).toEqual(['b']);
    });
    it('ao apagar o último, a chave empurroes some do cenário', () => {
        montar({ cenario: { ativa: 'default', empurroes: { a: p('a') } } });
        removerEmpurrao('a');
        expect('empurroes' in salvo()).toBe(false);
        expect(salvo().ativa).toBe('default');
    });
    it.each([['zzz'], [undefined], ['']])('id %j inexistente não grava nada', (id) => {
        montar({ cenario: { ativa: 'default', empurroes: { a: p('a') } } });
        removerEmpurrao(id);
        expect(salvarCaminhosDoCenario).not.toHaveBeenCalled();
    });
    it('sem cenário não lança', () => {
        useStore.setState({ cenario: null });
        expect(() => removerEmpurrao('a')).not.toThrow();
    });
});
