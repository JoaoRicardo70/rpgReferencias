import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('./firebase-sync', async (orig) => ({ ...(await orig()), salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(() => Promise.resolve(true)), enviarParaFeed: vi.fn(), aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn() }));

import useStore from '../stores/useStore';
import { salvarFichaSilencioso, salvarCamposPersonagem, enviarParaFeed, aplicarDanoDireto } from './firebase-sync';
import { entenderComando } from '../core/comandosSexta';
import { preverOrdens, executarOrdens, desfazerUltima, limparFeitos } from './comandosSexta';
import { getTetoExibidoComFator } from '../core/vitals';
import { getAcoesExibicao } from '../core/acoes';
import { getVidaMaxBrutaNpc } from '../core/gavetaNpc';

const ficha = (extra = {}) => ({
    vida: { base: 10000000, atual: 5000000 }, mana: { base: 1000000, atual: 1000000 }, aura: { base: 1000000, atual: 1000000 }, chakra: { base: 1000000, atual: 1000000 }, corpo: { base: 1000000, atual: 1000000 },
    poderes: [{ id: 1, nome: 'Fênix Verde', categoria: 'forma', ativa: false, efeitos: [], efeitosPassivos: [] }, { id: 2, nome: 'Aura Negra', categoria: 'poder', ativa: true, efeitos: [], efeitosPassivos: [] }],
    inventario: [{ id: 3, nome: 'Kusanagi', tipo: 'arma', armaTipo: 'espada', equipado: false, efeitos: [], efeitosPassivos: [] }, { id: 4, nome: 'Faca', tipo: 'arma', armaTipo: 'adaga', equipado: true, efeitos: [], efeitosPassivos: [] }],
    ataquesElementais: [{ id: 5, nome: 'Bola Ardente', elemento: 'Fogo', equipado: false }], ...extra,
});
const st = () => useStore.getState();
const ler = (t) => entenderComando(t, { ficha: st().minhaFicha, personagens: st().personagens, nomes: [st().meuNome, ...Object.keys(st().personagens)], meuNome: st().meuNome, isMestre: st().isMestre, semIA: true });
const fazer = (t) => executarOrdens(ler(t).ordens);
beforeEach(() => {
    vi.clearAllMocks(); limparFeitos();
    useStore.setState({ meuNome: 'Natsu', isMestre: false, mesaId: 'M', minhaFicha: ficha(), personagens: { Kage: ficha({ isNPC: true }) }, cenario: { ativa: 'default', tokensOcultos: [] }, resumoTurnoMapa: { ordem: [], turnoAtualIndex: 0 }, acaoAvancarTurnoMapa: null, acoesOrdemTurnoMapa: null });
});
const assinado = (f) => JSON.parse(JSON.stringify(f));

describe('comandos na própria ficha', () => {
    it('ligar, equipar (troca a arma) e desfazer devolvem a ficha como estava', () => {
        const antes = assinado(st().minhaFicha);
        expect(fazer('liga a Fênix Verde').linhas[0]).toContain('ligado');
        expect(st().minhaFicha.poderes[0].ativa).toBe(true);
        fazer('equipa a Kusanagi');
        expect(st().minhaFicha.inventario.map(i => i.equipado)).toEqual([true, false]);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(2);
        expect(desfazerUltima().texto).toContain('Kusanagi');
        expect(desfazerUltima().texto).toContain('Fênix Verde');
        expect(st().minhaFicha.poderes).toEqual(antes.poderes);
        expect(st().minhaFicha.inventario.map(i => i.equipado)).toEqual([false, true]);
        expect(desfazerUltima().erro).toBeTruthy();
    });
    it('já ligado, requisito e uso direto: diz o motivo e não grava', () => {
        expect(preverOrdens(ler('liga a Aura Negra').ordens)[0].erro).toContain('já está ligado');
        useStore.setState({ minhaFicha: ficha({ poderes: [{ id: 1, nome: 'Raio', categoria: 'poder', uso: 'direto', ativa: false }] }) });
        expect(preverOrdens(ler('liga o Raio').ordens)[0].erro).toContain('uso direto');
        expect(fazer('liga o Raio').erros).toHaveLength(1);
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('desliga tudo', () => { fazer('desliga tudo'); expect(st().minhaFicha.poderes.some(p => p.ativa)).toBe(false); });
    it('energia: % do máximo, sem saldo não gasta, recuperar para no teto', () => {
        const teto = getTetoExibidoComFator('mana', st().minhaFicha);
        useStore.setState({ minhaFicha: ficha({ mana: { base: 1000000, atual: teto } }) });
        fazer('gasta 10% de mana');
        expect(st().minhaFicha.mana.atual).toBeCloseTo(teto * 0.9, 3);
        expect(preverOrdens(ler('gasta 95% de mana').ordens)[0].erro).toContain('não dá');
        fazer('recupera 50% de mana');
        expect(st().minhaFicha.mana.atual).toBe(teto);
        expect(preverOrdens(ler('enche minha mana').ordens)[0].erro).toContain('cheia');
    });
    it('dano recebido passa pelo escudo; perda direta, não; cura para no máximo', () => {
        useStore.setState({ minhaFicha: ficha({ escudos: [{ id: 'e', nome: 'Muralha', tipo: 'escudo', valor: 200, valorMax: 200 }] }) });
        fazer('tomei 500 de dano');
        expect(st().minhaFicha.vida.atual).toBe(5000000 - 300000);
        desfazerUltima();
        expect(st().minhaFicha.vida.atual).toBe(5000000);
        expect(st().minhaFicha.escudos).toHaveLength(1);
        fazer('perdi 500 de vida');
        expect(st().minhaFicha.vida.atual).toBe(4500000);
        expect(st().minhaFicha.escudos[0].valor).toBe(200);
        fazer('enche minha vida');
        expect(st().minhaFicha.vida.atual).toBe(getVidaMaxBrutaNpc(st().minhaFicha));
    });
    it('desfazer não apaga o que veio depois', () => {
        fazer('perdi 500 de vida');
        st().updateFicha((f) => { f.vida.atual -= 100000; }); // outro golpe no meio
        desfazerUltima();
        expect(st().minhaFicha.vida.atual).toBe(4900000);
    });
    it('estados com turnos e cargas', () => {
        fazer('coloca 2 stacks de sangrando em mim por 3 turnos');
        expect(st().minhaFicha.condicoes).toMatchObject([{ id: 'sangrando', stacks: 2 }]);
        expect(st().minhaFicha.duracaoEstados).toEqual({ sangrando: 3 });
        fazer('tira meu sangrando');
        expect(st().minhaFicha.condicoes || []).toEqual([]);
        desfazerUltima();
        expect(st().minhaFicha.condicoes).toMatchObject([{ id: 'sangrando', stacks: 2 }]);
        expect(preverOrdens(ler('tira meu queimado').ordens)[0].erro).toBeTruthy();
    });
    it('várias ordens de uma vez desfazem juntas', () => {
        const antes = st().minhaFicha.mana.atual;
        expect(fazer('gasta 10% de mana e liga a Fênix Verde').linhas).toHaveLength(2);
        desfazerUltima();
        expect([st().minhaFicha.mana.atual, st().minhaFicha.poderes[0].ativa]).toEqual([antes, false]);
    });
    it('em combate, ligar cobra a Ação da técnica', () => {
        useStore.setState({ minhaFicha: ficha({ iniciativa: 10, poderes: [{ id: 1, nome: 'Fênix Verde', categoria: 'forma', tipoAcao: 'acao', ativa: false, efeitos: [] }] }) });
        const acoes = () => getAcoesExibicao(st().minhaFicha).padrao.atual;
        const antes = acoes();
        expect(preverOrdens(ler('liga a Fênix Verde').ordens)[0].texto).toContain('gasta 1 Ação');
        fazer('liga a Fênix Verde');
        expect(acoes()).toBe(antes - 1);
        desfazerUltima();
        expect(acoes()).toBe(antes);
    });
});

describe('outros personagens', () => {
    it('jogador não mexe, nem com a ordem montada à mão', () => {
        expect(ler('tira 300 de vida do Kage').aviso).toContain('só o Mestre');
        expect(executarOrdens([{ op: 'dano', alvo: 'Kage', qtd: { valor: 300 }, direto: true }, { op: 'ligar', alvo: 'Kage', campo: 'poderes', id: 1, nome: 'x' }]).erros).toHaveLength(2);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('Mestre: só os campos que mudaram são gravados', () => {
        useStore.setState({ isMestre: true });
        fazer('põe sangrando no Kage por 2 turnos');
        expect(salvarCamposPersonagem).toHaveBeenLastCalledWith('Kage', { condicoes: [expect.objectContaining({ id: 'sangrando' })], duracaoEstados: { sangrando: 2 } });
        fazer('tira 300 de vida do Kage');
        expect(salvarCamposPersonagem).toHaveBeenLastCalledWith('Kage', { 'vida/atual': 4700000 });
        fazer('desliga a Aura Negra do Kage');
        expect(salvarCamposPersonagem.mock.calls.at(-1)[1]).toMatchObject({ 'poderes/1/ativa': false });
        expect(st().minhaFicha.poderes[1].ativa).toBe(true);
    });
    it('Mestre: ordens seguidas na mesma frase usam a ficha já mudada', () => {
        useStore.setState({ isMestre: true });
        fazer('tira 300 de vida do Kage e tira 200 de vida do Kage');
        expect(salvarCamposPersonagem).toHaveBeenLastCalledWith('Kage', { 'vida/atual': 4500000 });
    });
    it('Mestre: dano vai pelo Dano Rápido (Feed) e o desfazer devolve a Vida', () => {
        useStore.setState({ isMestre: true });
        const r = fazer('dá 300 de dano no Kage');
        expect(r.linhas[0]).toContain('4.700');
        expect(aplicarDanoDireto).toHaveBeenLastCalledWith('Kage', 4700000, expect.objectContaining({ base: 5000000 }));
        expect(enviarParaFeed).toHaveBeenCalled();
        useStore.setState({ personagens: { Kage: ficha({ vida: { base: 10000000, atual: 4700000 } }) } });
        desfazerUltima();
        expect(aplicarDanoDireto).toHaveBeenLastCalledWith('Kage', 5000000, expect.objectContaining({ base: 4700000 }));
    });
});

describe('desfazer com a Vida mexida no meio', () => {
    const anel = (equipado) => ({ id: 7, nome: 'Anel', tipo: 'acessorio', equipado, efeitos: [{ atributo: 'vida', propriedade: 'mformas', valor: 2 }], efeitosPassivos: [] });
    const max = () => getVidaMaxBrutaNpc(st().minhaFicha);
    it('guardar o item corta no máximo: o golpe de depois continua valendo, em pontos', () => {
        useStore.setState({ minhaFicha: ficha({ vida: { base: 99999999, atual: 1 }, inventario: [anel(true)] }) });
        const cheio = max();
        st().updateFicha((f) => { f.vida.atual = cheio; });
        fazer('guarda o Anel');
        const menor = max();
        expect([cheio, menor]).toEqual([cheio, cheio / 2]);
        st().updateFicha((f) => { f.vida.atual = 100000; });
        desfazerUltima();
        const v = st().minhaFicha.vida.atual;
        expect(v).toBe(100000 + cheio - menor);
    });
    it('equipar, curar até o máximo novo e desfazer: a Vida não fica acima do máximo', () => {
        useStore.setState({ minhaFicha: ficha({ vida: { base: 99999999, atual: 1 }, inventario: [anel(false)] }) });
        fazer('equipa o Anel');
        st().updateFicha((f) => { f.vida.atual = max(); });
        desfazerUltima();
        expect(st().minhaFicha.inventario[0].equipado).toBe(false);
        expect(st().minhaFicha.vida.atual).toBe(max());
    });
    it('Mestre: cura e dano no mesmo alvo voltam numa gravação só', () => {
        useStore.setState({ isMestre: true });
        fazer('cura o Kage em 1000 e dá 300 de dano no Kage');
        useStore.setState({ personagens: { Kage: ficha({ vida: { base: 10000000, atual: 5700000 } }) } });
        vi.clearAllMocks();
        desfazerUltima();
        expect(aplicarDanoDireto).not.toHaveBeenCalled();
        expect(salvarCamposPersonagem).toHaveBeenLastCalledWith('Kage', expect.objectContaining({ 'vida/atual': 5000000 }));
    });
});

describe('turno', () => {
    const ordem = [{ nome: 'Natsu' }, { nome: 'Kage' }];
    it('quem está na vez passa; quem não está, não; sem combate, avisa', () => {
        const acao = vi.fn();
        expect(preverOrdens([{ op: 'turno' }])[0].erro).toBeTruthy();
        useStore.setState({ resumoTurnoMapa: { ordem, turnoAtualIndex: 0, combateAtivo: true }, acaoAvancarTurnoMapa: acao });
        expect(fazer('passa o turno')).toMatchObject({ linhas: [expect.stringContaining('Kage')], podeDesfazer: false });
        useStore.setState({ resumoTurnoMapa: { ordem, turnoAtualIndex: 1, combateAtivo: true } });
        expect(fazer('passa o turno').erros[0]).toContain('vez de Kage');
        expect(acao).toHaveBeenCalledTimes(1);
    });
    it('a vez mudou entre a pergunta e o sim: não passa a do outro; token oculto não é anunciado ao jogador', () => {
        const acao = vi.fn();
        useStore.setState({ isMestre: true, resumoTurnoMapa: { ordem, turnoAtualIndex: 0, combateAtivo: true }, acaoAvancarTurnoMapa: acao });
        const guardada = preverOrdens([{ op: 'turno' }])[0].ordem;
        useStore.setState({ resumoTurnoMapa: { ordem, turnoAtualIndex: 1, combateAtivo: true } });
        expect(executarOrdens([guardada]).erros[0]).toContain('já mudou');
        expect(acao).not.toHaveBeenCalled();
        useStore.setState({ isMestre: false, cenario: { ativa: 'default', tokensOcultos: ['Kage'] }, resumoTurnoMapa: { ordem, turnoAtualIndex: 0, combateAtivo: true } });
        expect(preverOrdens([{ op: 'turno' }])[0].texto).not.toContain('Kage');
        useStore.setState({ resumoTurnoMapa: { ordem, turnoAtualIndex: 1, combateAtivo: true } });
        expect(preverOrdens([{ op: 'turno' }])[0].erro).not.toContain('Kage');
    });
    it('desfazer depois do turno avisa que ele não volta, e só então volta a ordem de antes', () => {
        useStore.setState({ resumoTurnoMapa: { ordem, turnoAtualIndex: 0, combateAtivo: true }, acaoAvancarTurnoMapa: vi.fn() });
        const antes = st().minhaFicha.mana.atual;
        fazer('gasta 10% de mana');
        fazer('passa o turno');
        expect(desfazerUltima().erro).toContain('não tem volta');
        expect(st().minhaFicha.mana.atual).toBeLessThan(antes);
        expect(desfazerUltima().texto).toContain('Mana');
        expect(st().minhaFicha.mana.atual).toBe(antes);
        fazer('gasta 10% de mana e passa o turno');
        expect(desfazerUltima().texto).toMatch(/Mana[\s\S]*não volta: Turno/);
    });
    it('iniciar o combate é do Mestre', () => {
        const iniciarCombate = vi.fn();
        useStore.setState({ resumoTurnoMapa: { ordem, turnoAtualIndex: 0, combateAtivo: false }, acoesOrdemTurnoMapa: { iniciarCombate } });
        expect(fazer('inicia o combate').erros[0]).toContain('Mestre');
        useStore.setState({ isMestre: true });
        fazer('inicia o combate');
        expect(iniciarCombate).toHaveBeenCalledTimes(1);
    });
});
