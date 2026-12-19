import { describe, it, expect, vi } from 'vitest';
import {
    DECLARACOES_ACOES, NOMES_ACOES, ACOES_SO_MESTRE, acharNoMapa, acharEuNoMapa, lerOpcao,
    executarAcaoMapa, visaoDoMapaParaSexta, chaveDaVisao,
} from './sextaFeiraAcoes.js';

const tokens = [
    { nome: 'Ana', x: 0, y: 0, z: 0 },
    { nome: 'Ananias', x: 3, y: 4, z: 0 },
    { nome: 'Bruno', x: 6, y: 0, z: 3 },
    { nome: 'Brutus', x: 1, y: 1, z: 0 },
];
const mapa = { cenaId: 'c1', cenaNome: 'Praça', escala: 1.5, hora: 'dia', clima: 'limpo', tokens };
const fichaComAlcance = { inventario: [{ tipo: 'arma', equipado: true, alcance: 4 }] };
const estadoJogador = { meuNome: 'Ana', isMestre: false, minhaFicha: fichaComAlcance, personagens: {}, mapa };
const estadoMestre = { ...estadoJogador, meuNome: 'Mestre', isMestre: true, personagens: { Ananias: { inventario: [{ tipo: 'arma', equipado: true, alcance: 2 }] } } };

describe('declarações', () => {
    it('expõe 4 ferramentas e só mudar_clima é do Mestre', () => {
        expect(NOMES_ACOES).toEqual(['posicoes_no_mapa', 'medir_distancia', 'marcar_no_mapa', 'mudar_clima']);
        expect(ACOES_SO_MESTRE).toEqual(['mudar_clima']);
        expect(DECLARACOES_ACOES).toHaveLength(4);
    });
});

describe('acharNoMapa / acharEuNoMapa', () => {
    it('exato ignora acento e caixa', () => {
        expect(acharNoMapa([{ nome: 'João', x: 0, y: 0 }], 'joao').nome).toBe('João');
    });
    it('parcial único acha; ambíguo devolve null', () => {
        expect(acharNoMapa(tokens, 'brun').nome).toBe('Bruno');
        expect(acharNoMapa(tokens, 'bru')).toBeNull();
    });
    it('exato vence parcial ("Ana" vs "Ananias")', () => {
        expect(acharNoMapa(tokens, 'Ana').nome).toBe('Ana');
    });
    it('vazio/inexistente/entrada inválida → null', () => {
        expect(acharNoMapa(tokens, '')).toBeNull();
        expect(acharNoMapa(tokens, 'Zed')).toBeNull();
        expect(acharNoMapa(null, 'Ana')).toBeNull();
    });
    it('acharEuNoMapa só por nome exato', () => {
        expect(acharEuNoMapa(tokens, 'Ana').nome).toBe('Ana');
        expect(acharEuNoMapa([{ nome: 'Ananias', x: 0, y: 0 }], 'Ana')).toBeNull();
        expect(acharEuNoMapa(tokens, '')).toBeNull();
        expect(acharEuNoMapa(undefined, 'Ana')).toBeNull();
    });
});

describe('lerOpcao', () => {
    it('reconhece ids ignorando caixa e vazio/ inválido → null', () => {
        expect(lerOpcao('Noite', ['dia', 'noite'])).toBe('noite');
        expect(lerOpcao('manhã', ['dia', 'noite'])).toBeNull();
        expect(lerOpcao('', ['dia'])).toBeNull();
        expect(lerOpcao(undefined, ['dia'])).toBeNull();
    });
});

describe('executarAcaoMapa', () => {
    it('sem mapa → erro SEM_MAPA', async () => {
        const r = await executarAcaoMapa('posicoes_no_mapa', {}, { ...estadoJogador, mapa: null });
        expect(r.erro).toMatch(/Mapa ainda não carregou/);
    });
    it('ferramenta desconhecida', async () => {
        expect((await executarAcaoMapa('xpto', {}, estadoJogador)).erro).toMatch(/desconhecida/);
    });

    describe('posicoes_no_mapa', () => {
        it('jogador: distâncias a partir de si, alcance só dele', async () => {
            const r = await executarAcaoMapa('posicoes_no_mapa', {}, estadoJogador);
            expect(r.metrosPorCasa).toBe(1.5);
            const ana = r.personagens.find(p => p.nome === 'Ana');
            expect(ana.voce).toBe(true);
            expect(ana.distancia).toBeUndefined();
            const ananias = r.personagens.find(p => p.nome === 'Ananias');
            expect(ananias.distancia.casas).toBe(4);
            expect(ananias.distancia.alcance).toBe(4);
            expect(ananias.distancia.noAlcance).toBe(true);
            const bruno = r.personagens.find(p => p.nome === 'Bruno');
            expect(bruno.distancia.casas).toBe(6);
            expect(bruno.distancia.noAlcance).toBe(false);
            expect(bruno.alturaMetros).toBe(3);
            expect(bruno.distancia.diferencaDeAltura).toBe(3);
            expect(r.observacao).toBeUndefined();
        });
        it('eu fora da cena → observação, sem distâncias', async () => {
            const r = await executarAcaoMapa('posicoes_no_mapa', {}, { ...estadoJogador, meuNome: 'Zed' });
            expect(r.observacao).toMatch(/não está nesta cena/);
            expect(r.personagens.every(p => !p.distancia)).toBe(true);
        });
        it('Ana não é confundida com Ananias', async () => {
            const r = await executarAcaoMapa('posicoes_no_mapa', {}, { ...estadoJogador, meuNome: 'Ana', mapa: { ...mapa, tokens: [tokens[1]] } });
            expect(r.observacao).toBeDefined();
        });
        it('corta em 40 personagens', async () => {
            const muitos = Array.from({ length: 45 }, (_, i) => ({ nome: `P${i}`, x: i, y: 0, z: 0 }));
            const r = await executarAcaoMapa('posicoes_no_mapa', {}, { ...estadoJogador, mapa: { ...mapa, tokens: muitos } });
            expect(r.personagens).toHaveLength(40);
            expect(r.cortado).toMatch(/40 de 45/);
        });
        it('escala inválida cai em 1.5', async () => {
            const r = await executarAcaoMapa('posicoes_no_mapa', {}, { ...estadoJogador, mapa: { ...mapa, escala: 0 } });
            expect(r.metrosPorCasa).toBe(1.5);
        });
    });

    describe('medir_distancia', () => {
        it('de mim até alvo, com alcance', async () => {
            const r = await executarAcaoMapa('medir_distancia', { ate: 'Brutus' }, estadoJogador);
            expect(r).toMatchObject({ de: 'Ana', ate: 'Brutus', casas: 1, noAlcance: true });
            expect(r.texto).toMatch(/até Brutus/);
        });
        it('jogador medindo entre outros dois: sem alcance', async () => {
            const r = await executarAcaoMapa('medir_distancia', { de: 'Bruno', ate: 'Brutus' }, estadoJogador);
            expect(r.alcance).toBeUndefined();
            expect(r.casas).toBe(5);
        });
        it('Mestre usa a ficha de qualquer origem', async () => {
            const r = await executarAcaoMapa('medir_distancia', { de: 'Ananias', ate: 'Brutus' }, estadoMestre);
            expect(r.alcance).toBe(2);
            expect(r.noAlcance).toBe(false);
        });
        it('origem/destino inexistentes ou ambíguos → erro', async () => {
            expect((await executarAcaoMapa('medir_distancia', { ate: 'Zed' }, estadoJogador)).erro).toMatch(/Não vejo "Zed"/);
            expect((await executarAcaoMapa('medir_distancia', { de: 'Zed', ate: 'Bruno' }, estadoJogador)).erro).toMatch(/Não vejo "Zed"/);
            expect((await executarAcaoMapa('medir_distancia', { ate: 'bru' }, estadoJogador)).erro).toMatch(/Não vejo/);
            expect((await executarAcaoMapa('medir_distancia', { ate: 'Bruno' }, { ...estadoJogador, meuNome: 'Zed' })).erro).toMatch(/Quem pergunta não está/);
        });
    });

    describe('marcar_no_mapa', () => {
        it('chama acoes.marcar com as coordenadas do token', async () => {
            const marcar = vi.fn(() => ({ id: 1 }));
            const r = await executarAcaoMapa('marcar_no_mapa', { alvo: 'Bruno' }, estadoJogador, { marcar });
            expect(marcar).toHaveBeenCalledWith({ x: 6, y: 0, z: 3 });
            expect(r).toMatchObject({ ok: true, marcado: 'Bruno' });
        });
        it('rate limit (null) → erro', async () => {
            const r = await executarAcaoMapa('marcar_no_mapa', { alvo: 'Bruno' }, estadoJogador, { marcar: () => null });
            expect(r.erro).toMatch(/espere/);
        });
        it('alvo desconhecido não marca', async () => {
            const marcar = vi.fn();
            const r = await executarAcaoMapa('marcar_no_mapa', { alvo: 'Zed' }, estadoJogador, { marcar });
            expect(r.erro).toMatch(/Não vejo/);
            expect(marcar).not.toHaveBeenCalled();
        });
        it('sem acoes.marcar → SEM_MAPA', async () => {
            expect((await executarAcaoMapa('marcar_no_mapa', { alvo: 'Bruno' }, estadoJogador, {})).erro).toMatch(/Mapa ainda não carregou/);
        });
    });

    describe('mudar_clima', () => {
        const nova = (extra = {}) => ({ confirmar: vi.fn(async () => true), definirClima: vi.fn(() => true), ...extra });
        it('jogador é recusado, sem chamar nada', async () => {
            const acoes = nova();
            const r = await executarAcaoMapa('mudar_clima', { hora: 'noite' }, estadoJogador, acoes);
            expect(r.erro).toMatch(/Só o Mestre/);
            expect(acoes.confirmar).not.toHaveBeenCalled();
        });
        it('opção inválida', async () => {
            const r = await executarAcaoMapa('mudar_clima', { hora: 'meio-dia-azul' }, estadoMestre, nova());
            expect(r.erro).toMatch(/Opções válidas/);
        });
        it('nada informado', async () => {
            const r = await executarAcaoMapa('mudar_clima', {}, estadoMestre, nova());
            expect(r.erro).toMatch(/hora do dia, o clima/);
        });
        it('confirmação recusada: definirClima não é chamado', async () => {
            const acoes = nova({ confirmar: vi.fn(async () => false) });
            const r = await executarAcaoMapa('mudar_clima', { hora: 'noite' }, estadoMestre, acoes);
            expect(r.erro).toMatch(/não confirmou/);
            expect(acoes.definirClima).not.toHaveBeenCalled();
        });
        it('confirmado: usa cenaId capturado e mantém o outro campo', async () => {
            const m = { ...mapa, hora: 'entardecer', clima: 'nublado' };
            let acoes;
            acoes = nova({ confirmar: vi.fn(async () => { m.cenaId = 'outra'; return true; }) });
            const estado = { ...estadoMestre, mapa: { ...m } };
            // captura imutável: o estado entregue à função mantém c1 mesmo se a store mudar depois
            const r = await executarAcaoMapa('mudar_clima', { hora: 'noite' }, estado, acoes);
            expect(acoes.definirClima).toHaveBeenCalledWith('c1', 'noite', 'nublado');
            expect(r).toMatchObject({ ok: true, hora: 'noite', clima: 'nublado' });
            expect(acoes.confirmar.mock.calls[0][0].mensagem).toMatch(/Praça/);
        });
        it('só clima mantém a hora', async () => {
            const acoes = nova();
            await executarAcaoMapa('mudar_clima', { clima: 'Nublado' }, { ...estadoMestre, mapa: { ...mapa, hora: 'noite' } }, acoes);
            expect(acoes.definirClima).toHaveBeenCalledWith('c1', 'noite', 'nublado');
        });
        it('definirClima retorna false → erro', async () => {
            const r = await executarAcaoMapa('mudar_clima', { hora: 'noite' }, estadoMestre, nova({ definirClima: () => false }));
            expect(r.erro).toMatch(/Não consegui mudar/);
        });
        it('sem callbacks → SEM_MAPA', async () => {
            expect((await executarAcaoMapa('mudar_clima', { hora: 'noite' }, estadoMestre, {})).erro).toMatch(/Mapa ainda não carregou/);
        });
        it('exceção vira erro', async () => {
            const r = await executarAcaoMapa('mudar_clima', { hora: 'noite' }, estadoMestre, nova({ confirmar: async () => { throw new Error('boom'); } }));
            expect(r.erro).toMatch(/boom/);
        });
    });
});

describe('visaoDoMapaParaSexta / chaveDaVisao', () => {
    const tokens3D = [
        { nome: 'Ana', x: 1.4, y: 2.6, z: -1 },
        { nome: 'Vulto Outro', x: 0, y: 0, vulto: true },
        { nome: 'Bruno', x: 2, y: 2, z: 1.5 },
        null,
    ];
    it('remove vultos de outros, mantém o próprio e normaliza', () => {
        const v = visaoDoMapaParaSexta({ tokens3D: [...tokens3D, { nome: 'Eu', x: 1, y: 1, vulto: true }], meuNome: 'Eu', cenaId: 'c9', cena: { nome: 'Cena', escala: 2, hora: 'noite', clima: 'chuva' } });
        expect(v.tokens.map(t => t.nome)).toEqual(['Ana', 'Bruno', 'Eu']);
        expect(v.tokens[0]).toEqual({ nome: 'Ana', x: 1, y: 3, z: 0 });
        expect(v).toMatchObject({ cenaId: 'c9', cenaNome: 'Cena', escala: 2, hora: 'noite' });
    });
    it('defaults sem argumentos', () => {
        expect(visaoDoMapaParaSexta()).toMatchObject({ cenaId: 'default', escala: 1.5, hora: 'dia', clima: 'limpo', tokens: [] });
    });
    it('chave muda ao mover e é "" sem visão', () => {
        const a = visaoDoMapaParaSexta({ tokens3D, meuNome: 'Ana', cenaId: 'c' });
        const b = visaoDoMapaParaSexta({ tokens3D: [{ nome: 'Ana', x: 5, y: 3, z: 0 }, tokens3D[2]], meuNome: 'Ana', cenaId: 'c' });
        expect(chaveDaVisao(a)).not.toBe(chaveDaVisao(b));
        expect(chaveDaVisao(a)).toBe(chaveDaVisao(visaoDoMapaParaSexta({ tokens3D, meuNome: 'Ana', cenaId: 'c' })));
        expect(chaveDaVisao(null)).toBe('');
    });
});
