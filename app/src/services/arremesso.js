// ==========================================
// 💥 ARREMESSO — executa o voo (manual ou automático), registra o que aconteceu e desfaz.
// Roda só no aparelho do Mestre. O registro (com os valores dos testes secretos) fica SÓ neste aparelho: nada dele vai para o servidor.
// Regras puras em core/obstaculos.js e core/arremessoAutomatico.js.
// ==========================================
import useStore from '../stores/useStore';
import { salvarFichaSilencioso, enviarParaFeed, salvarCenarioCompleto, salvarCamposPersonagem, aplicarDanoDireto, aplicarFadigaDireta } from './firebase-sync';
import { aplicarDanoRapidoNaMesa } from './danoRapidoMesa';
import { fatorDaFicha } from './vidaCombate';
import { gravarNoCenario, removerEmpurrao } from './empurrao';
import { aplicarDestruicao, calcularArremesso, obstaculosDaCena, chaveCasa } from '../core/obstaculos';
import { tamanhoDaCena } from '../core/cenariosGerados';
import { motivoDoArremesso, forcaDoArremesso, resolverTesteDeArremesso, trajetoriaAutomatica, limitarImpacto, podeDescreverTentativa, IMPACTO_TETO } from '../core/arremessoAutomatico';
import { ehNpc } from '../core/tipoPersonagem';
import { agarrePor, destinoDoAgarrao, casasDoAgarrao, forcaDoAgarrao } from '../core/agarrao';
import { soltar, reagarrar } from './agarrao';
import { posicaoDaFicha } from '../core/empurrao';
import { camposPosicaoNaCena, getVidaMaxBrutaNpc } from '../core/gavetaNpc';
import { getVidaMaxExibidaFicha } from '../core/danoProporcional';
import { calcularGanhoFadigaDinamico } from '../core/fadiga';
import { temImunidadeTotal } from '../core/gatilhosAplicar';
import { paraPontos } from '../core/vidaCombate';

export const LIMITE_REGISTRO = 30;
const chaveRegistro = () => `rpgArremessos_${useStore.getState().mesaId || 'local'}`;
const copiar = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
// Comparação que ignora a ordem das chaves e os vazios que o Firebase não guarda.
const assinatura = (v) => JSON.stringify(v ?? [], (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));

export function lerRegistro() {
    try {
        const lista = JSON.parse(localStorage.getItem(chaveRegistro()) || '[]');
        return Array.isArray(lista) ? lista : [];
    } catch (e) { return []; }
}

export function gravarRegistro(lista) {
    const curta = lista.slice(-LIMITE_REGISTRO);
    try { localStorage.setItem(chaveRegistro(), JSON.stringify(curta)); } catch (e) { /* sem armazenamento: vale só nesta sessão */ }
    useStore.getState().setRegistroArremessos?.(curta);
}

function registrar(entrada) {
    const ts = Date.now();
    gravarRegistro([...lerRegistro(), { id: `arr_${ts.toString(36)}_${Math.floor(Math.random() * 1e4).toString(36)}`, ts, ...entrada }]);
}

const fichaDe = (nome) => {
    const st = useStore.getState();
    return nome === st.meuNome ? st.minhaFicha : st.personagens?.[nome];
};

function moverToken(nome, cenaId, destino) {
    const st = useStore.getState();
    if (nome !== st.meuNome) { salvarCamposPersonagem(nome, camposPosicaoNaCena(cenaId, destino)); return; }
    st.updateFicha((f) => {
        if (!f.posicoes) f.posicoes = {};
        f.posicoes[cenaId] = { ...destino, cenaId };
        f.posicao = { ...(f.posicao || {}), ...destino, cenaId };
    });
    salvarFichaSilencioso();
}

function gravarObstaculos(cenaId, mudar) {
    const cenario = useStore.getState().cenario || {};
    const cena = cenario.lista?.[cenaId];
    if (!cena) return;
    salvarCenarioCompleto({ ...cenario, lista: { ...cenario.lista, [cenaId]: { ...cena, obstaculos: mudar(cena.obstaculos) } } });
}

// Aplica um voo já calculado. `ficha` = a ficha atual de quem voa; `pct` = % da Vida do impacto. No automático não há aviso
// do voo no Feed (o resultado aparece no próprio combate). `detalhes` vai para o registro do Mestre.
export function arremessarNaMesa({ nome, ficha, resultado, pct, cenaId, auto = false, detalhes = {} }) {
    const { destino, impacto = null, atravessou = [], destruidas = [], casas = [] } = resultado || {};
    if (!nome || !destino || !ficha) return false;
    const st = useStore.getState();
    const cenario = st.cenario || {};
    const de = posicaoDaFicha(ficha, cenaId);
    // Token escondido, ou cena que o Mestre está só preparando (não é a publicada): os jogadores não são avisados.
    const oculto = !!cenario.tokensOcultos?.includes(nome) || cenaId !== (cenario.ativa || 'default');

    moverToken(nome, cenaId, destino);
    // ✊ Quem sai voando deixa de estar agarrado, seja quem for que arremessou (o Reverter devolve o agarre).
    const saiuDoLugar = !de || de.x !== destino.x || de.y !== destino.y || de.z !== destino.z;
    // Exceção: puxado para o lado de quem o segura (uma corrente que puxa e agarra), o agarre continua.
    const agarrador = (ficha.condicoes || []).find(c => c?.id === 'agarrado')?.fonte;
    const posAgarrador = agarrador ? posicaoDaFicha(fichaDe(agarrador), cenaId) : null;
    const ficaComEle = detalhes.motivo !== 'agarrao' && !impacto && !!posAgarrador && Math.max(Math.abs(posAgarrador.x - destino.x), Math.abs(posAgarrador.y - destino.y)) <= 1;
    const solto = (saiuDoLugar || impacto) && !ficaComEle ? soltar(nome) : null; // contra o chão ele não sai do lugar, mas bate
    // 💣 O que foi atravessado vira escombros na cena, para todos.
    const obstaculosAntes = cenario.lista?.[cenaId]?.obstaculos || {};
    const quebradas = destruidas.map(({ x, y }) => ({ x, y, antes: copiar(obstaculosAntes[chaveCasa(x, y)]) ?? null }));
    if (destruidas.length > 0) gravarObstaculos(cenaId, (marcas) => aplicarDestruicao(marcas, destruidas));
    // ✨ Animação para todos (MapaGrelha.jsx). De quem está escondido só aparecem as estruturas quebrando.
    if (!oculto || destruidas.length > 0) {
        gravarNoCenario({
            efeitoArremesso: {
                id: `ef_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e4).toString(36)}`,
                cenaId,
                ts: Date.now(),
                quebradas: destruidas.map(c => [c.x, c.y]),
                rota: oculto ? [] : casas,
                impacto: !oculto && impacto?.casa ? [impacto.casa.x, impacto.casa.y] : null,
                // 🎬 Para o 3D fazer o token sair voando em linha reta (core/arremesso3D.js); de quem está escondido, nada.
                ...(oculto ? {} : { nome, destino: [destino.x, destino.y, destino.z || 0] }),
            },
        });
    }
    if (!auto) {
        const batida = [
            atravessou.length > 0 ? `atravessou: ${atravessou.map(a => a.nome).join(', ')}` : '',
            !impacto ? '' : (impacto.tipo === 'chao' ? 'se chocou contra o chão' : `se chocou contra: ${impacto.nome}`),
        ].filter(Boolean).join(' e ');
        enviarParaFeed({
            tipo: 'sistema', nome: 'SISTEMA',
            texto: batida ? `💥 ${nome} voou pelos ares e ${batida}!` : `💨 ${nome} voou pelos ares!`,
            ...(oculto ? { privado: true } : {}),
        });
    }

    // Dano de impacto como Dano Físico (contundente): Resistências, escudos e gatilhos valem como em qualquer golpe.
    let dano = null;
    const percentual = Math.min(100, Math.max(0, Number(pct) || 0));
    if ((impacto || atravessou.length > 0) && percentual > 0) {
        const vidaMax = getVidaMaxExibidaFicha(ficha);
        if (!vidaMax) alert(`Não sei a Vida máxima de ${nome}: aplique o dano de impacto pelo Dano Rápido.`);
        else {
            const escudosAntes = copiar(ficha.escudos);
            const pontos = Math.max(1, Math.floor(paraPontos((vidaMax * percentual) / 100, fatorDaFicha(ficha))));
            const r = aplicarDanoRapidoNaMesa({ meuNome: st.meuNome, minhaFicha: st.minhaFicha, updateFicha: st.updateFicha },
                { nome, ficha }, pontos, null, '', 0, null, false, false, { tiposDano: ['contundente'], privado: oculto, soMestre: true });
            if (r && Number.isFinite(r.vidaDepois)) {
                const simulada = { ...ficha, vida: { ...(ficha.vida || {}), atual: r.vidaDepois }, combate: { ...(ficha.combate || {}), ultimoElementoRecebido: null, ultimoElementoRecebidoNivel: null } };
                dano = {
                    pct: percentual,
                    perdida: Math.max(0, r.vidaAntes - r.vidaDepois),
                    fadiga: Math.max(0, Number(calcularGanhoFadigaDinamico(simulada)) || 0),
                    ...(escudosAntes?.length && r.escudosDepois && assinatura(escudosAntes) !== assinatura(r.escudosDepois) ? { escudosAntes, escudosDepois: copiar(r.escudosDepois) } : {}),
                };
            }
        }
    }

    registrar({
        cenaId, nome, auto, ...detalhes, ...(solto ? { solto } : {}), de, destino, quebradas,
        estruturas: atravessou.map(a => a.nome),
        impacto: impacto ? impacto.nome : null,
        dano,
    });
    return true;
}

// ↩️ Desfaz um arremesso do registro: posição, Vida/Fadiga/escudos do impacto e as estruturas quebradas.
// Gatilhos que o dano de impacto disparou não voltam sozinhos.
export function reverterArremesso(id) {
    const lista = lerRegistro();
    const entrada = lista.find(e => e.id === id);
    if (!entrada || entrada.desfeito || entrada.resistiu) return false;
    const { nome, cenaId, de, dano, quebradas = [] } = entrada;
    const st = useStore.getState();
    const ficha = fichaDe(nome);
    if (!ficha) return false;
    if (de) moverToken(nome, cenaId, de);
    if (entrada.solto) reagarrar(nome, entrada.solto);
    if (quebradas.length > 0) {
        gravarObstaculos(cenaId, (marcas) => {
            const novo = { ...(marcas || {}) };
            quebradas.forEach(({ x, y, antes }) => {
                if (antes) novo[chaveCasa(x, y)] = antes;
                else delete novo[chaveCasa(x, y)];
            });
            return novo;
        });
    }
    if (dano) {
        // Escudos só voltam se continuam como o impacto os deixou; se mudaram depois, devolver apagaria o que veio depois.
        const devolverEscudos = !!dano.escudosAntes && assinatura(ficha.escudos) === assinatura(dano.escudosDepois);
        if (dano.escudosAntes && !devolverEscudos) st.adicionarAviso?.(`Os escudos de ${nome} mudaram depois do arremesso: ajuste-os à mão.`, 'alerta');
        const vida = Number(ficha.vida?.atual) || 0;
        const fadiga = Math.max(0, Number(ficha.combate?.fadigaExtra) || 0);
        if (nome === st.meuNome) {
            st.updateFicha((f) => {
                if (f.vida) f.vida.atual = (Number(f.vida.atual) || 0) + dano.perdida;
                if (f.combate) f.combate.fadigaExtra = Math.max(0, (Number(f.combate.fadigaExtra) || 0) - dano.fadiga);
                if (devolverEscudos) f.escudos = copiar(dano.escudosAntes);
            });
            salvarFichaSilencioso();
        } else {
            // Somas/subtrações por transação: não apagam um golpe que chegou depois do arremesso.
            if (dano.perdida > 0) aplicarDanoDireto(nome, vida + dano.perdida, { base: vida, max: getVidaMaxBrutaNpc(ficha) });
            if (dano.fadiga > 0) aplicarFadigaDireta(nome, Math.max(0, fadiga - dano.fadiga), { base: fadiga });
            if (devolverEscudos) salvarCamposPersonagem(nome, { escudos: copiar(dano.escudosAntes) });
        }
    }
    const cenario = st.cenario || {};
    enviarParaFeed({
        tipo: 'sistema', nome: 'SISTEMA', texto: `↩️ O Mestre desfez o arremesso de ${nome}.`,
        ...(cenario.tokensOcultos?.includes(nome) || cenaId !== (cenario.ativa || 'default') ? { privado: true } : {}),
    });
    gravarRegistro(lista.map(e => (e.id === id ? { ...e, desfeito: true } : e)));
    return true;
}

// 💨 Decide e executa um pedido automático (cenario.empurroes[id].auto). O teste é rolado aqui e não sai deste aparelho.
// Caso difícil contra um personagem de jogador: o voo espera ele descrever como resiste (`empurroes[id].tentativa`).
// `decisao` = o que o Mestre resolveu: 'recusar' (segue as regras) | 'vantagem' | 'facil' | 'sucesso'.
export function processarPedido(pedido, { decisao = null } = {}) {
    const st = useStore.getState();
    const { id, atacante, alvo, cenaId, fonte, agarrao = false } = pedido;
    let casas = pedido.casas;
    const fichaAlvo = fichaDe(alvo);
    const para = posicaoDaFicha(fichaAlvo, cenaId);
    if (!para || temImunidadeTotal(fichaAlvo)) { removerEmpurrao(id); return null; }
    const cena = st.cenario?.lista?.[cenaId];
    const fichaAtacante = fichaDe(atacante);
    const de = posicaoDaFicha(fichaAtacante, cenaId);
    const puxa = !!pedido.tec?.puxa;
    const vantagem = Number(pedido.vantagem) || 0;
    // Arremesso do agarrado: só vale se o agarre continua; a distância sai da Força e a direção é a escolhida.
    if (agarrao) {
        if (!agarrePor(fichaAlvo, atacante)) { removerEmpurrao(id); return null; }
        casas = casasDoAgarrao({ fichaAtacante, fichaAlvo, vantagem });
    }
    const destino = agarrao
        ? destinoDoAgarrao({ posAtacante: de, posAlvo: para, direcao: pedido.direcao, casas, escala: cena?.escala })
        : trajetoriaAutomatica(de, para, casas, cena?.escala, puxa);
    // Puxão em quem já está ao lado: não há o que fazer.
    if (!destino && puxa && de) { removerEmpurrao(id); return null; }
    // Sem direção (atacante fora do Mapa ou na mesma casa): o Mestre escolhe no Mapa.
    if (!destino) { gravarNoCenario({ [`empurroes/${id}/manual`]: true }); return null; }

    const pctVida = Number(pedido.pct) || 0;
    const motivo = agarrao ? 'agarrao' : motivoDoArremesso({ empurrao: pedido.empurra ? casas : 0, pctVida, vantagem, dano: 1 });
    const dados = { fichaAtacante, fichaAlvo, vantagem, tecnica: pedido.tec, deTecnica: !!pedido.empurra, nomeAtacante: atacante };
    if (decisao === null && alvo !== st.meuNome && !ehNpc(fichaAlvo)) {
        if (pedido.tentativa) return null; // ainda esperando o jogador ou o Mestre
        if (podeDescreverTentativa(dados, { sempre: st.cenario?.tentativaSempre === true })) {
            gravarNoCenario({ [`empurroes/${id}/tentativa`]: { estado: 'aguardando' } });
            return null;
        }
    }
    const teste = resolverTesteDeArremesso({ ...dados, ajuda: decisao === 'recusar' ? '' : decisao || '' });
    const detalhes = { atacante, fonte, motivo, casas, puxa, pctGolpe: pctVida, teste, resistiu: teste.resistiu, ...(pedido.tentativa?.texto ? { tentativa: pedido.tentativa.texto, decisao: decisao || 'recusar' } : {}) };
    if (teste.resistiu) {
        registrar({ cenaId, nome: alvo, auto: true, ...detalhes });
    } else {
        const resultado = calcularArremesso({
            de: para, para: destino, obstaculos: obstaculosDaCena(cena), escala: cena?.escala, lado: tamanhoDaCena(cena),
            quebrar: true, forca: agarrao ? forcaDoAgarrao({ casas, vantagem }) : forcaDoArremesso({ pctVida, vantagem }),
        });
        // Agarrão não vem de um golpe que já machucou: o impacto é todo o dano (só com o teto).
        const pct = agarrao ? Math.min(IMPACTO_TETO, resultado.pctTotal) : limitarImpacto(resultado.pctTotal, pctVida);
        arremessarNaMesa({ nome: alvo, ficha: fichaAlvo, resultado, pct, cenaId, auto: true, detalhes });
    }
    removerEmpurrao(id);
    return teste;
}
