// ==========================================
// 📡 SENTIR PRESENÇA — lógica pura. Efeito `sentir_presenca` (base; o valor é o alcance em CASAS): "Sentido Cego", "En".
//   • quem está Escondido ou Invisível dentro do alcance não pega o portador desprevenido (core/arremessoAutomatico.js);
//   • quando alguém Escondido, Invisível ou com o token oculto entra no alcance, sai um aviso (hooks/useSentirPresenca.js). O de token oculto
//     é SÓ do Mestre: o app nunca revela a um jogador quem o Mestre escondeu.
// Sem posição na mesma cena não há o que sentir. Quem está em outro plano (Expansão Especial) não é sentido.
// ==========================================
import useStore from '../stores/useStore.js';
import { valoresDeEfeitos, montarContextoDeCombate, imuneAoEstado } from './efeitosCondicionais.js';
import { enganaInstinto } from './instintoSuperior.js';
import { nervosDe } from './nervos.js';
import { getPosicaoEntidade } from './alcance.js';
import { escalaDaCena, estaDerrotado, posicaoDentro } from './expansaoDominio.js';
import { stacksDe } from './condicoes.js';
import { assassinOcultando } from './classesMecanicas.js';
import { chavesDePlanosAbertos, emPlanosDiferentes } from './planoExpansao.js';
import { chavesDePlanosAbertosDaMesa } from './alvoCombate.js';

export const ATRIBUTO_SENTIR_PRESENCA = 'sentir_presenca';

const cenarioDaMesa = () => { try { return useStore.getState().cenario || null; } catch (e) { return null; } };

// Alcance em casas (0 = não sente). Com mais de um efeito, vale o maior.
export function alcanceDeSentir(ficha, nome = '') {
    if (!ficha || typeof ficha !== 'object') return 0;
    const maior = valoresDeEfeitos(ficha, ATRIBUTO_SENTIR_PRESENCA, { contexto: montarContextoDeCombate(ficha, null, nome) }).reduce((m, v) => Math.max(m, Number(v) || 0), 0);
    return Math.max(0, Math.floor(maior));
}

export const estaSeEscondendo = (ficha) => !!ficha && (stacksDe(ficha, 'escondido') > 0 || stacksDe(ficha, 'invisivel') > 0 || !!assassinOcultando(ficha));

// `fichaQueSente` percebe `fichaOutro` pela presença, agora?
export function sentePresenca(fichaQueSente, fichaOutro, cenario = cenarioDaMesa(), planos = chavesDePlanosAbertosDaMesa()) {
    if (!fichaQueSente || !fichaOutro || fichaQueSente === fichaOutro) return false;
    const raio = alcanceDeSentir(fichaQueSente);
    if (raio <= 0 || emPlanosDiferentes(fichaQueSente, fichaOutro, planos)) return false;
    const cenaId = (cenario && cenario.ativa) || 'default';
    const eu = getPosicaoEntidade(fichaQueSente, cenaId); const ele = getPosicaoEntidade(fichaOutro, cenaId);
    if (!eu || !ele || (eu.cenaId || 'default') !== cenaId || (ele.cenaId || 'default') !== cenaId) return false;
    return posicaoDentro({ x: Number(eu.x) || 0, y: Number(eu.y) || 0, z: Number(eu.z) || 0, raio }, ele, escalaDaCena(cenario, cenaId));
}

// Quem os `sensores` sentem agora sem ver: [{ quemSente, sentido, soMestre }]. `fichas`: { nome: ficha }; `tokensOcultos`: nomes que o Mestre escondeu.
export function presencasSentidas(sensores, fichas, cenario, tokensOcultos = []) {
    const ocultos = new Set((Array.isArray(tokensOcultos) ? tokensOcultos : Object.values(tokensOcultos || {})).map(String));
    const candidatos = Object.keys(fichas || {}).filter(n => fichas[n] && !estaDerrotado(fichas[n]) && (ocultos.has(n) || estaSeEscondendo(fichas[n])));
    if (candidatos.length === 0) return [];
    const planos = chavesDePlanosAbertos(fichas);
    return (sensores || []).filter(n => fichas[n] && !estaDerrotado(fichas[n]) && alcanceDeSentir(fichas[n], n) > 0)
        .flatMap(quemSente => candidatos.filter(n => n !== quemSente && sentePresenca(fichas[quemSente], fichas[n], cenario, planos))
            .map(sentido => ({ quemSente, sentido, soMestre: ocultos.has(sentido) })));
}

const tem = (ficha, id) => stacksDe(ficha, id) > 0;

// O atacante que o alvo não vê chegar: 'Atacante invisível' | 'Atacante escondido' | ''. Quem não pode ser surpreendido (`imune_surpresa`) não é
// pego assim, a não ser por quem tem `engana_instinto`.
function atacanteOculto(fichaAtacante, fichaAlvo, ignorarImunidade) {
    const motivo = tem(fichaAtacante, 'invisivel') ? 'Atacante invisível'
        : (tem(fichaAtacante, 'escondido') || (fichaAtacante && assassinOcultando(fichaAtacante)) ? 'Atacante escondido' : '');
    if (!motivo || ignorarImunidade) return motivo;
    return imuneAoEstado(fichaAlvo, 'surpreso') && !enganaInstinto(fichaAtacante, fichaAlvo) ? '' : motivo;
}

// Por que o alvo não percebeu o golpe ('' = percebeu). `ignorarImunidade`: conta a TENTATIVA de surpreender mesmo quem não pode ser surpreendido.
export function motivoDeNaoPerceber(fichaAtacante, fichaAlvo, { ignorarImunidade = false } = {}) {
    if (tem(fichaAlvo, 'surpreso')) return 'Surpreso';
    // 📡 Quem sente a presença do atacante (Sentido Cego, En) não depende de enxergar.
    if (sentePresenca(fichaAlvo, fichaAtacante)) return '';
    // 🧠 Quem carrega um Nervo do alvo não se esconde dele (core/nervos.js).
    if (nervosDe(fichaAtacante, fichaAlvo) > 0) return '';
    if (tem(fichaAlvo, 'cego') || tem(fichaAlvo, 'cegosurdo')) return 'Cego';
    return atacanteOculto(fichaAtacante, fichaAlvo, ignorarImunidade);
}

// 😲 Vantagem da surpresa: o motivo pelo qual quem ataca ganha +1 Vantagem neste golpe ('' = não ganha). O alvo Cego já dá (ou não) a Vantagem
// do próprio estado (core/estadosNovos.js > vantContra), então não ver o atacante não soma outra.
export function motivoDaVantagemDeSurpresa(fichaAtacante, fichaAlvo) {
    if (!fichaAlvo) return '';
    const motivo = motivoDeNaoPerceber(fichaAtacante, fichaAlvo);
    return motivo === 'Cego' ? '' : motivo;
}
