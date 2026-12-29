// ==========================================
// 🎯 ALVO DE COMBATE — quem pode ser atingido pelo Ataque/Acerto de quem está logado.
// Dá pra mirar num PERSONAGEM de verdade (outro jogador ou NPC com ficha própria): o alvoSelecionado
// do store guarda 'pj:<nome>' e este módulo monta, a partir da ficha dele, um objeto de alvo
// (nome, hpAtual/hpMax brutos, valorDefesa, poderCalculado, posicao...) — assim o cálculo de acerto,
// a Disputa de Poder e o dano proporcional à Vida usam sempre o mesmo formato.
// O personagem tem Reduções/Resistências/Domínio na ficha, aplicados em sequência
// sobre o dano (core/reducaoDano.js), e a Vida é gravada na ficha dele (services/danoAlvo.js).
// ==========================================
import { calcularCA } from './engine.js';
import { BASE_CA } from './utils.js';
import { getPoderParaDisputa } from './disputaPoder.js';
import { getVidaMaxBrutaNpc } from './gavetaNpc.js';
import { getPassosReducaoDano, aplicarReducoesSequenciais, descreverReducoes, ehDanoVerdadeiro, TEXTO_DANO_VERDADEIRO, acrescentarPassoDominio, passosDoCenario, textoAtravessadas } from './reducaoDano.js';
import { rotuloAlvoDano } from './alvoDano.js';
import { getNivelDominio, calcularReducaoDanoElemental } from './dominios.js';
import { passosSobDominioSimples } from './dominioSimples.js';
import { PASSO_LOGIA, atravessouOCorpo, logiaLigada, ehFisicoSemEnergia, textoAtravessou } from './modoLogia.js';
import { passosDaVantagemElemental } from './vantagemElemental.js';
import { emVoltaNaMesa } from './elementosEmVolta.js';
import { avisoDeEnergia, passosDaVantagemDeEnergia } from './vantagemEnergia.js';
import { PREFIXO_ALVO_PERSONAGEM, idAlvoPersonagem, ehAlvoPersonagem, nomeAlvoPersonagem } from './idAlvo.js';
import { motivoOutroPlano, chavesDePlanosAbertos } from './planoExpansao.js';
import useStore from '../stores/useStore.js';
import { ehNpc, getTipoPersonagem, TIPO_JOGADOR } from './tipoPersonagem.js';

// Planos abertos na mesa (para ignorar marcas velhas). Sem store (testes), confia na marca. Cache pelas referências do store.
let cachePlanos = null;
export function chavesDePlanosAbertosDaMesa() {
    try {
        const st = useStore.getState ? useStore.getState() : null;
        if (!st || !st.personagens) return null;
        if (cachePlanos && cachePlanos.p === st.personagens && cachePlanos.m === st.minhaFicha) return cachePlanos.v;
        const v = chavesDePlanosAbertos({ ...st.personagens, ...(st.meuNome && st.minhaFicha ? { [String(st.meuNome).replace(/[.#$\[\]\/]/g, '_').trim()]: st.minhaFicha } : {}) });
        cachePlanos = { p: st.personagens, m: st.minhaFicha, v };
        return v;
    } catch (e) { return null; }
}

const cenarioDaMesa = () => { try { return (useStore.getState && useStore.getState().cenario) || null; } catch (e) { return null; } };

export { PREFIXO_ALVO_PERSONAGEM, idAlvoPersonagem, ehAlvoPersonagem, nomeAlvoPersonagem };

// Alvo a partir da ficha de um personagem. Defesa = a maior entre Evasiva e Resistência
// (mesma regra da Gaveta de NPCs). Devolve null sem ficha.
export function montarAlvoPersonagem(nome, ficha, divisorPoderMesa) {
    if (!ficha) return null;
    let evasiva = BASE_CA;
    let resistencia = BASE_CA;
    try { evasiva = calcularCA(ficha, 'evasiva'); resistencia = calcularCA(ficha, 'resistencia'); } catch (e) { /* CA padrão */ }
    const usaResistencia = (Number(resistencia) || 0) > (Number(evasiva) || 0);
    const hpMax = getVidaMaxBrutaNpc(ficha) || 0;
    const atual = Number(ficha.vida && ficha.vida.atual);
    const poder = getPoderParaDisputa(ficha, divisorPoderMesa);
    const posicao = ficha.posicao || null;
    return {
        nome,
        isPersonagem: true,
        tipoPersonagem: getTipoPersonagem(ficha),
        personagemNome: nome,
        ficha,
        hpMax,
        hpAtual: Number.isFinite(atual) ? atual : hpMax,
        tipoDefesa: usaResistencia ? 'resistencia' : 'evasiva',
        valorDefesa: (usaResistencia ? Number(resistencia) : Number(evasiva)) || BASE_CA,
        visibilidadeHp: 'todos',
        cenaId: (posicao && posicao.cenaId) || 'default',
        posicao,
        ...(poder !== null ? { poderCalculado: Math.round(poder * 100) / 100 } : {}),
    };
}

// CA que vale no acerto contra o alvo. O alvo-personagem já traz a CA calculada com os efeitos `valeParaInimigos` (calcularCA), então vem como está.
export function defesaEfetivaDoAlvo(alvo) {
    if (!alvo) return 0;
    return Number(alvo.valorDefesa);
}

// 🛡️ Regra de PvP: um JOGADOR só causa dano a outro JOGADOR durante um combate (os dois na ordem de
// iniciativa, iniciativa > 0). O Mestre e os NPCs (como ator ou como alvo) nunca são limitados.
// Devolve o motivo do bloqueio ou null se está liberado. `fichaAtor` ausente = sem checagem.
export function motivoBloqueioAlvo({ fichaAtor, atorEhMestre = false, alvo }) {
    if (!alvo || !alvo.isPersonagem || !fichaAtor) return null;
    // O Mestre agindo com a própria ficha nunca é barrado (nem pelo plano); controlando um NPC, o NPC obedece ao plano.
    if (atorEhMestre && !ehNpc(fichaAtor)) return null;
    // 🌀 Plano de uma Expansão Especial (Alma): só se alcança quem está no mesmo plano.
    const outroPlano = motivoOutroPlano(fichaAtor, alvo.ficha, chavesDePlanosAbertosDaMesa());
    if (outroPlano) return outroPlano;
    if (atorEhMestre) return null;
    if (ehNpc(fichaAtor) || alvo.tipoPersonagem !== TIPO_JOGADOR) return null;
    const atorEmCombate = Number(fichaAtor.iniciativa) > 0;
    const alvoEmCombate = Number(alvo.ficha && alvo.ficha.iniciativa) > 0;
    if (atorEmCombate && alvoEmCombate) return null;
    return 'Jogadores só podem atacar outros jogadores durante um combate (os dois precisam estar na ordem de iniciativa).';
}

// Resolve o alvoSelecionado ('pj:<nome>') no objeto do alvo, ou null. Nunca devolve
// o próprio jogador logado (não dá pra mirar em si mesmo). Com `fichaAtor`, um alvo-personagem que
// a regra de PvP não permite vem com `bloqueado` (texto do motivo): quem dispara o golpe deve parar.
export function resolverAlvoCombate(idAlvo, { personagens, meuNome, divisorPoderMesa, fichaAtor, atorEhMestre } = {}) {
    if (!idAlvo) return null;
    if (ehAlvoPersonagem(idAlvo)) {
        const nome = nomeAlvoPersonagem(idAlvo);
        if (!nome || nome === meuNome) return null;
        const alvo = montarAlvoPersonagem(nome, personagens ? personagens[nome] : null, divisorPoderMesa);
        if (!alvo) return null;
        const bloqueado = motivoBloqueioAlvo({ fichaAtor, atorEhMestre, alvo });
        return bloqueado ? { ...alvo, bloqueado } : alvo;
    }
    return null;
}

// Reduções/Resistências do PERSONAGEM atingido (ficha) + Domínio elemental, em sequência.
// Sem redução nenhuma devolve o dano como veio. nivelAtacante = Domínio de quem golpeou.
// `dominioSimples` = o golpe vem do dono de um Domínio Simples que alcança o alvo (core/dominioSimples.js): Resistências ignoradas.
// `nivelInteracao` = Domínio de quem devolve o golpe, só para as vantagens entre elementos (core/vantagemElemental.js); sem ele vale o nivelAtacante.
// `energiaOculta` = o golpe esconde a energia dele. `avisoEnergia` no resultado: core/vantagemEnergia.js (só para quem distingue as energias).
// `energias` = as gastas no golpe (undefined = não se sabe), para o Modo Logia e as vantagens entre energias.
export function reduzirDanoNoAlvo(alvo, dano, elemento, { nivelAtacante = 0, nivelInteracao = null, nivelDefensorOverride = null, verdadeiro = false, tipoGolpe = '', tiposDano = [], cenario = null, ajuste = 0, dominioSimples = false, armaRaridade = '', energias, energiaOculta = false, defesaElemental = '' } = {}) {
    const inicial = Math.max(0, Number(dano) || 0);
    const ehPersonagem = !!alvo && !!alvo.isPersonagem;
    const nomeAlvo = ehPersonagem ? alvo.personagemNome || alvo.nome : '';
    const cenarioAgora = cenario || (ehPersonagem ? cenarioDaMesa() : null);
    if (ehDanoVerdadeiro(verdadeiro)) {
        // 🌫️ Nem o Dano Verdadeiro acerta um corpo em Modo Logia com um golpe Físico sem energia.
        if (ehPersonagem && logiaLigada(alvo.ficha, nomeAlvo, cenarioAgora) && ehFisicoSemEnergia({ elemento, energias, tiposDano })) {
            if (!dominioSimples) return { final: 0, detalhe: [], atravessou: true, texto: textoAtravessou(nomeAlvo) };
            const r = aplicarReducoesSequenciais(inicial, passosSobDominioSimples([{ ...PASSO_LOGIA }]));
            return { final: r.final, detalhe: r.detalhe, texto: descreverReducoes(r) };
        }
        return { final: inicial, detalhe: [], texto: TEXTO_DANO_VERDADEIRO };
    }
    if (!ehPersonagem) return { final: inicial, detalhe: [], texto: '' };
    let passos = getPassosReducaoDano(alvo.ficha, elemento, undefined, tipoGolpe, tiposDano, { armaRaridade, energias, logia: !!logiaLigada(alvo.ficha, nomeAlvo, cenarioAgora) });
    if (elemento) {
        const elementoDaDefesa = passos.convertido ? rotuloAlvoDano(passos.convertido) : elemento;
        const nivelDefensor = nivelDefensorOverride !== null && nivelDefensorOverride !== undefined && nivelDefensorOverride !== ''
            ? Number(nivelDefensorOverride) || 0
            : getNivelDominio(alvo.ficha, elementoDaDefesa);
        const reducaoDominio = calcularReducaoDanoElemental(nivelDefensor, Number(nivelAtacante) || 0);
        acrescentarPassoDominio(passos, `Domínio (${elementoDaDefesa})`, reducaoDominio * 100, tiposDano);
    }
    if (dominioSimples) passos = passosSobDominioSimples(passos);
    // A configuração e as marcas do Mestre valem mesmo quando a Cena não entra na conta (golpe devolvido).
    passos.push(...passosDaVantagemElemental({
        elemento: passos.convertido || elemento, nivelAtacante: nivelInteracao ?? nivelAtacante, fichaAlvo: alvo.ficha, nomeAlvo, cenario: cenarioAgora, emVolta: emVoltaNaMesa(alvo.ficha, cenarioAgora), defesa: defesaElemental,
    }), ...passosDaVantagemDeEnergia({ energias, fichaAlvo: alvo.ficha, cenario: cenarioAgora, oculta: energiaOculta }));
    const avisoEnergia = avisoDeEnergia(passos);
    passos.push(...passosDoCenario(cenario, { elemento, tipoGolpe, tiposDano, ajuste }));
    const atravessou = textoAtravessadas(passos, tiposDano);
    if (passos.length === 0) return { final: inicial, detalhe: [], texto: atravessou };
    const r = aplicarReducoesSequenciais(inicial, passos);
    return { final: r.final, detalhe: r.detalhe, ...(atravessouOCorpo(passos) ? { atravessou: true } : {}), ...(avisoEnergia ? { avisoEnergia } : {}), texto: [descreverReducoes(r), atravessou].filter(Boolean).join(' · ') };
}
