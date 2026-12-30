// ==========================================
// ⚡ EFEITOS AUTOMÁTICOS DE UMA HABILIDADE (core/habilidadesPoder.js) — Dano, Estados e Cura/Escudo/Bônus nos alvos escolhidos.
// Usa as MESMAS regras do resto do app: Dano pelo cálculo do Dano Rápido (Disputa de Poder, Reduções, Domínio, escudo e gatilhos),
// Estados com teste de resistência e Imunidade, Cura/Escudo/Bônus pelo Suporte. Não há teste de Acerto nem Reflexo.
// Quem é "local" grava pela própria ficha; os outros recebem só os campos que mudam.
// ==========================================
import { normalizarTiposDano } from '../core/tiposDano';
import { ehExpansao } from '../core/expansaoDominio';
import { ajustarEstadosPelaEnergia, ajustarPenalidadesPelaEnergia, enfraquece } from '../core/efeitoEnergia';
import { energiasDaHabilidade, textoAtravessou } from '../core/modoLogia';
import { separarEnergias } from '../core/energiaEscondida';
import { habilidadeEhSecreta } from '../core/habilidadesPoder';
import useStore from '../stores/useStore';
import { salvarCamposPersonagem, salvarFichaSilencioso, aplicarDanoDireto } from './firebase-sync';
import { aplicarDanoEmPersonagem, cargasPerdidasComDano } from './danoAlvo';
import { aplicarDanoNaVidaDaFicha, textoDosGatilhos, perguntarGatilhosDeDano, criarEscolhaDoDono } from './danoVida';
import { gravarEstadosNoAlvo, danoComEstadosDoAlvo } from './posGolpe';
import { pedirEmpurrao } from './empurrao';
import { dadosDoGolpe, arremessoAutomaticoLigado, vantagemDePoder } from '../core/arremessoAutomatico';
import { planejarUsoSuporte, somarEnergia, ROTULO_ENERGIA_SUPORTE } from './suporte';
import { fatorDaFicha } from './vidaCombate';
import { calcularDanoRapido } from '../core/danoRapido';
import { getPontosVidaTotal } from '../core/danoProporcional';
import { getNivelDominio } from '../core/dominios';
import { descreverDisputa, getPoderDeEntidade } from '../core/disputaPoder';
import { montarAlvoPersonagem, motivoBloqueioAlvo } from '../core/alvoCombate';
import { resolverEstadosNoAlvo, descreverResolucao, juntarAplicados, fixarTestesResistidos } from '../core/estadosGolpe';
import { aplicarEstadoComDuracao } from '../core/duracaoEstados';
import { temImunidadeTotal } from '../core/gatilhosAplicar';
import { textoNaBarra } from '../core/vidaCombate';
import { calcularGanhoFadigaDinamico } from '../core/fadiga';
import { getVidaMaxBrutaNpc } from '../core/gavetaNpc';
import { descreverBuff } from '../core/combos';
import { chaveDaHabilidade, rolarDanoDaHabilidade } from '../core/habilidadesPoder';
import { bloqueioPorImunidade, normalizarMarcas } from '../core/marcas';
import { adicionarAnulacao, descreverAnulacao } from '../core/anulacao';


// A Habilidade faz mal a quem recebe? (Dano, Estado ou bônus negativo = penalidade)
const temPenalidade = (hab) => !!(hab.suporte && (hab.suporte.buffs || []).some(enfraquece));
export const habilidadeAgride = (hab) => !!(hab && (hab.dano || (hab.estados && hab.estados.length) || hab.empurrao || hab.anula || temPenalidade(hab)));

// 🛡️ Regra de PvP: por que `usuario` não pode agredir `alvo` agora ('' = pode).
// `comoMestre`: quem age é o Mestre desta tela? A aura por turno passa false: vale a regra do dono dela, não a de quem passou o turno.
export function motivoNaoAgredir(usuario, alvo, comoMestre = !!useStore.getState().isMestre) {
    const st = useStore.getState();
    const fichaDe = (n) => (n === st.meuNome ? st.minhaFicha : (st.personagens || {})[n]);
    if (usuario === alvo || !fichaDe(alvo)) return '';
    return motivoBloqueioAlvo({ fichaAtor: fichaDe(usuario), atorEhMestre: comoMestre, alvo: montarAlvoPersonagem(alvo, fichaDe(alvo), st.divisorPoderMesa) }) || '';
}

// Cura/escudo em % da Vida do alvo revelam o tamanho da barra dele: o número vai só para o Mestre.
function descreverSuporte(plano, usuario, textos, textosMestre) {
    const s = plano.suporte;
    const escondeNumero = !!((s.cura && s.cura.percVida > 0) || (s.escudo && s.escudo.percVida > 0));
    const duracao = s.duracao > 0 ? ` por ${s.duracao} turno(s)` : (s.duracaoModo === 'combate' ? ' até o fim do combate' : '');
    plano.receptores.forEach((r) => {
        const partes = [];
        const secretas = [];
        const secreto = escondeNumero && r.nome !== usuario;
        if (r.cura) { partes.push(secreto ? 'curado' : `curou ${r.cura.total.toLocaleString('pt-BR')}`); if (secreto) secretas.push(`cura ${r.cura.total.toLocaleString('pt-BR')}`); }
        const energias = r.energias.filter(e => e.exibido > 0);
        if (energias.length > 0) {
            // A % do máximo entregaria a energia total de quem recebe: só o Mestre vê o número.
            const oculta = s.restaura.perc > 0 && r.nome !== usuario;
            partes.push(`recuperou ${energias.map(e => `${oculta ? '' : `${e.exibido.toLocaleString('pt-BR')} de `}${ROTULO_ENERGIA_SUPORTE[e.key]}`).join(', ')}`);
            if (oculta) secretas.push(energias.map(e => `${ROTULO_ENERGIA_SUPORTE[e.key]} +${e.exibido.toLocaleString('pt-BR')}`).join(', '));
        }
        if (r.escudo) {
            const tipo = r.escudo.tipo === 'vidaTemporaria' ? 'Vida temporária' : 'escudo';
            if (r.escudo.semEspaco) partes.push('sem espaço para o escudo');
            else { partes.push(secreto ? tipo : `${tipo} de ${r.escudo.total.toLocaleString('pt-BR')}`); if (secreto) secretas.push(`${tipo} ${r.escudo.total.toLocaleString('pt-BR')}`); }
        }
        if (r.buffsNovos && s.buffs.length > 0) partes.push(`${(r.buffsAplicados || s.buffs).map(descreverBuff).join('; ')}${r.duracaoAplicada > 0 ? ` por ${r.duracaoAplicada} turno(s)` : duracao}`);
        if (partes.length) textos.push(`✨ ${r.nome}: ${partes.join(' + ')}`);
        if (secretas.length) textosMestre.push(`${r.nome}: ${secretas.join(', ')}`);
    });
}

// `usuario` = { nome, souEuMesmo, updateFicha, salvar } (a ficha ativa de quem usa).
// Devolve { textos, textosMestre }: o que vai no aviso de uso e o que só o Mestre lê (números que revelam a régua do alvo).
// `anulacao` = { ref?, atributo? }: o que quem usou escolheu negar no alvo (Habilidade com `anula`, core/anulacao.js).
// `semArremesso`: o dano não joga ninguém longe (aura por turno, services/auraTurno.js).
export function aplicarEfeitosDaHabilidade({ hab, poder, alvos = [], usuario, rng, anulacao = null, semArremesso = false }) {
    const textos = [];
    const textosMestre = [];
    const avisosEnergia = [];
    const estado = () => useStore.getState();
    const meuNome = estado().meuNome;

    const fichaDe = (n) => {
        if (n === meuNome) return estado().minhaFicha;
        return (estado().personagens || {})[n];
    };
    // Como gravar numa ficha: a de quem usa, a minha (Mestre conduzindo um NPC que mira em mim) ou a de outro (só os campos).
    const mutar = (n, mutacao, campos) => {
        if (n === usuario.nome) { usuario.updateFicha(mutacao); usuario.salvar(); return; }
        if (n === meuNome) { estado().updateFicha(mutacao); salvarFichaSilencioso(); return; }
        salvarCamposPersonagem(n, campos());
    };

    const fichaUsuario = fichaDe(usuario.nome);
    const lista = [...new Set(alvos)].filter(n => fichaDe(n));
    const estadosDepoisDoDano = new Map(); // alvo remoto que perdeu stacks com o dano (Dormindo): os estados desta Habilidade somam sobre isto
    const vidaDepoisDoDano = new Map(); // alvo remoto: a gravação do dano é transacional e o store só muda depois
    const dadosArremesso = {};

    // 🛡️ Regra de PvP: jogador não machuca jogador fora de combate.
    // 🔏 Marcas do golpe (core/marcas.js): as do Poder de onde a Habilidade vem (ex.: Selo).
    const marcasGolpe = normalizarMarcas(poder && poder.marcas);
    let liberados = lista.filter((n) => {
        const motivo = habilidadeAgride(hab) ? (motivoNaoAgredir(usuario.nome, n, usuario.comoMestre) || (n !== usuario.nome ? bloqueioPorImunidade(fichaDe(n), marcasGolpe, n) : '')) : '';
        if (motivo) textos.push(motivo.startsWith(n) ? motivo : `${n}: ${motivo}`);
        return !motivo;
    });

    const atravessados = new Set(); // 🌫️ Modo Logia: o golpe Físico passou por eles, nada mais desta Habilidade pega
    const energias = energiasDaHabilidade(hab, poder, semArremesso || ehExpansao(poder));
    const energiaOculta = habilidadeEhSecreta(hab) || habilidadeEhSecreta(poder) || separarEnergias(fichaUsuario, energias).escondidas.length > 0;
    // 🔋 Contexto da força dos efeitos em cada alvo (core/efeitoEnergia.js). Em quem usa, a energia não muda nada.
    const energiaEm = (n) => ({ energias: n === usuario.nome ? [] : energias, fichaAlvo: fichaDe(n), nomeAlvo: n, cenario: estado().cenario, oculta: energiaOculta });
    if (hab.dano) {
        const rolagem = rolarDanoDaHabilidade(hab.dano, rng);
        if (rolagem && rolagem.total > 0) {
            textos.push(`💥 Dano: ${rolagem.texto}`);
            liberados.forEach((n) => {
                const ficha = fichaDe(n);
                const proprio = n === usuario.nome;
                const elemento = hab.dano.elemento || null;
                const golpe = { nivel: 'normal', elemento: elemento || '', tiposDano: normalizarTiposDano(hab.dano.tiposDano) };
                // 💥 Estados do alvo que somam dano a todo golpe que o atinge (nunca no que a pessoa causa a si).
                const comEstados = proprio ? { dano: rolagem.total, texto: '' } : danoComEstadosDoAlvo(rolagem.total, ficha, n);
                const calculo = calcularDanoRapido({
                    alvo: { nome: n, ficha }, fichaDoAlvo: ficha, dano: comEstados.dano, danoDeDado: rolagem.ehDado, elemento,
                    verdadeiro: hab.dano.verdadeiro === true, tiposDano: hab.dano.tiposDano,
                    atacante: proprio ? null : { nome: usuario.nome, ficha: fichaUsuario }, energias: proprio ? null : energias, energiaOculta,
                    nivelDominioAtacante: elemento && fichaUsuario ? getNivelDominio(fichaUsuario, elemento) : 0,
                    divisorMesa: estado().divisorPoderMesa, pontosVida: getPontosVidaTotal(estado().cenario), fatorVida: fatorDaFicha(ficha), cenario: estado().cenario,
                });
                if (calculo && calculo.atravessouOCorpo) { atravessados.add(n); textos.push(textoAtravessou(n)); return; }
                if (!calculo || calculo.anulado || calculo.valor <= 0) {
                    if (!calculo || calculo.anulado) dadosArremesso[n] = { anulado: true }; // anulado pelo Poder não arremessa, mesmo com Empurra
                    textos.push(`${n}: o golpe não surtiu efeito`);
                    if (calculo && calculo.textoDisputa) textosMestre.push(`${n}: ${calculo.textoDisputa}`);
                    return;
                }
                const { valor, valorRaw, disputa } = calculo;
                if (comEstados.texto) textos.push(`💥 ${comEstados.texto}`);
                const vidaAntes = Number(ficha?.vida?.atual) || 0;
                const contar = (vidaDepois) => { dadosArremesso[n] = dadosDoGolpe({ ficha, disputa, dano: valor, vidaAntes, vidaDepois }); };
                let extra = '';
                let barra = '';
                if (n === usuario.nome || n === meuNome) {
                    let r = null;
                    const ctx = { nome: n, nomeEscudo: n, golpe, ...(proprio ? { autoInfligido: true } : {}) };
                    // Gatilhos que perguntam ao dono só perguntam quando o dono é quem está nesta tela.
                    const pergunta = n === meuNome ? { decisoes: perguntarGatilhosDeDano(ficha, valor, ctx), escolher: criarEscolhaDoDono() } : {};
                    mutar(n, (f) => {
                        r = aplicarDanoNaVidaDaFicha(f, valor, { ...ctx, ...pergunta });
                        if (!f.combate) f.combate = {};
                        f.combate.ultimoElementoRecebido = elemento;
                        f.combate.ultimoElementoRecebidoNivel = null;
                        f.combate.fadigaExtra = Math.max(0, (Number(f.combate.fadigaExtra) || 0) + calcularGanhoFadigaDinamico(f));
                    });
                    if (r) {
                        contar(Number(fichaDe(n)?.vida?.atual));
                        extra = [r.textoEscudo ? `🛡️ ${r.textoEscudo}` : '', textoDosGatilhos(r)].filter(Boolean).join(' ');
                        barra = r.imune || r.anulado ? '' : textoNaBarra(r.restante, r.danoNaBarra);
                    }
                } else {
                    const perdeu = temImunidadeTotal(ficha) ? null : cargasPerdidasComDano(ficha);
                    if (perdeu) estadosDepoisDoDano.set(n, perdeu.campos);
                    const r = aplicarDanoEmPersonagem(n, ficha, valor, valorRaw, { elemento, golpe });
                    if (Number.isFinite(r.vidaFinalBruta)) { vidaDepoisDoDano.set(n, r.vidaFinalBruta); contar(r.vidaFinalBruta); }
                    extra = [r.texto ? `🛡️ ${r.texto}` : '', r.textos.length ? `🔔 ${r.textos.join(' · ')}` : ''].filter(Boolean).join(' ');
                    barra = r.anulado ? '' : textoNaBarra(r.sobra, r.naBarra);
                }
                // Com Disputa de Poder ou dado proporcional o número que chegou no alvo é só do Mestre (como no Dano Rápido).
                // A vantagem de energia também: só quem distingue as energias sabe dela (avisosEnergia).
                const escondido = !!(disputa && disputa.ativa) || rolagem.ehDado || !!calculo.avisoEnergia;
                if (calculo.avisoEnergia) avisosEnergia.push({ ...calculo.avisoEnergia, texto: `${n}: ${calculo.avisoEnergia.texto}` });
                textos.push(`${n} ${escondido ? 'sofreu o golpe' : `sofreu ${valor} de dano${calculo.textoReducao}`}${extra ? ` ${extra}` : ''}`);
                const mestre = [escondido ? `${n}: ${valor}${calculo.textoReducao}` : '', disputa && disputa.ativa ? descreverDisputa(disputa) : '', barra].filter(Boolean).join(' | ');
                if (mestre) textosMestre.push(mestre);
            });
        }
    }

    if (atravessados.size > 0) liberados = liberados.filter(n => !atravessados.has(n));

    if (hab.estados && hab.estados.length) {
        const estadosDoUso = fixarTestesResistidos(hab.estados, fichaUsuario); // ⚔️ teste resistido: quem usa rola uma vez para todos
        liberados.forEach((n) => {
            const ficha = fichaDe(n);
            if (n !== usuario.nome && temImunidadeTotal(ficha)) { textos.push(`${n} está com Imunidade total: nenhum estado entrou`); return; }
            const r = resolverEstadosNoAlvo(estadosDoUso, ficha, { critico: false });
            const ajuste = ajustarEstadosPelaEnergia(r.aplicados, energiaEm(n));
            r.aplicados = ajuste.aplicados;
            avisosEnergia.push(...ajuste.avisos);
            if (r.aplicados.length > 0) {
                if (n === usuario.nome || n === meuNome) mutar(n, (f) => { juntarAplicados(r.aplicados).forEach(a => aplicarEstadoComDuracao(f, a.id, a.stacks, usuario.nome, a.duracao, a.forca)); });
                else gravarEstadosNoAlvo(null, { isPersonagem: true, personagemNome: n, ficha: { ...ficha, ...estadosDepoisDoDano.get(n) } }, r.aplicados, usuario.nome);
            }
            const texto = descreverResolucao(r, n);
            if (texto) textos.push(texto);
        });
    }

    // 🚫 Anulação: nega no alvo a habilidade e/ou o atributo escolhidos até o próximo turno dele (core/anulacao.js).
    if (hab.anula) {
        liberados.filter(n => n !== usuario.nome).forEach((n) => {
            const ficha = fichaDe(n);
            if (temImunidadeTotal(ficha)) { textos.push(`${n} está com Imunidade total: nada foi anulado`); return; }
            // A habilidade escolhida é a do alvo de onde ela veio (alvoRef); nos outros alvos só o atributo vale.
            const ref = anulacao && anulacao.ref && (!anulacao.alvoRef || anulacao.alvoRef === n) ? anulacao.ref : null;
            if (!ref && !(anulacao && anulacao.atributo)) return; // só a habilidade de outro alvo foi escolhida: nada a anular neste
            const r = adicionarAnulacao(ficha && ficha.anulacoes, { fonte: usuario.nome, ref, atributo: anulacao && anulacao.atributo, permitir: hab.anula });
            if (r.erro) { textos.push(`${n}: ${r.erro}`); return; }
            mutar(n, (f) => { f.anulacoes = r.lista; }, () => ({ anulacoes: r.lista }));
            // Habilidade secreta do alvo: o nome fica só com o Mestre.
            if (ref && ref.secreta) {
                textosMestre.push(`${n}: ${descreverAnulacao(r.nova)} até o próximo turno`);
                textos.push(`${n}: 🚫 algo foi anulado até o próximo turno`);
            } else textos.push(`${n}: ${descreverAnulacao(r.nova)} até o próximo turno`);
        });
    }

    // 💨 Arremesso: Habilidade que Empurra, ou cujo Dano arremessa (core/arremessoAutomatico.js).
    if (!semArremesso && (hab.empurrao || Object.keys(dadosArremesso).length > 0)) {
        const vitimas = liberados.filter(n => n !== usuario.nome && !temImunidadeTotal(fichaDe(n)));
        // Sem Dano não há conta do golpe: a vantagem de Poder ainda vale (dobro ou mais = sem teste).
        vitimas.filter(n => !dadosArremesso[n]).forEach((n) => {
            const divisor = estado().divisorPoderMesa;
            dadosArremesso[n] = { vantagem: vantagemDePoder(getPoderDeEntidade(fichaUsuario, divisor), getPoderDeEntidade(fichaDe(n), divisor)) };
        });
        const empurrados = pedirEmpurrao({ atacante: usuario.nome, alvos: vitimas, casas: hab.empurrao || 0, fonte: hab.nome, dados: dadosArremesso, tecnica: hab.arremesso, marcas: marcasGolpe });
        // No automático não há aviso: o resultado aparece no próprio combate.
        if (empurrados.length > 0 && !arremessoAutomaticoLigado(estado().cenario)) textos.push(`👊 ${empurrados.join(', ')}: ${hab.arremesso?.puxa ? 'puxão' : 'empurrão'} de ${hab.empurrao} casa(s), o Mestre confirma no Mapa`);
    }

    if (hab.suporte) {
        const escolhidos = hab.suporteEmMim || hab.alvo === 'si' ? [usuario.nome] : lista;
        // Penalidade é agressão: respeita o PvP e a Imunidade total como o Dano e os Estados.
        const destinos = temPenalidade(hab) ? escolhidos.filter(n => n === usuario.nome || (liberados.includes(n) && !temImunidadeTotal(fichaDe(n)))) : escolhidos;
        // Quem a Imunidade total livrou da penalidade (o PvP já avisou acima).
        if (!hab.dano && !(hab.estados && hab.estados.length)) escolhidos.filter(n => liberados.includes(n) && !destinos.includes(n)).forEach(n => textos.push(`${n} está com Imunidade total: a penalidade não entrou`));
        const aliados = destinos.filter(n => n !== usuario.nome);
        const comigo = destinos.includes(usuario.nome);
        const item = {
            id: chaveDaHabilidade(poder.id, hab.id), nome: hab.nome,
            suporte: { ...hab.suporte, modo: 'uso', custoPercentual: 0, acao: 'nenhuma', maxAlvos: 10, alvos: comigo ? (aliados.length ? 'ambos' : 'si') : 'aliados' },
        };
        const fichas = {};
        destinos.concat(usuario.nome).forEach((n) => {
            const f = fichaDe(n);
            // A cura parte da Vida já com o Dano desta mesma Habilidade.
            fichas[n] = f && vidaDepoisDoDano.has(n) ? { ...f, vida: { ...f.vida, atual: vidaDepoisDoDano.get(n) } } : f;
        });
        const rolarCura = rng ? (faces) => 1 + Math.floor(rng() * faces) : undefined;
        const ajustarBuffs = (n, buffs, duracao) => { const a = ajustarPenalidadesPelaEnergia(buffs, duracao, energiaEm(n)); avisosEnergia.push(...a.avisos); return a; };
        const plano = destinos.length ? planejarUsoSuporte({ item, meuNome: usuario.nome, fichas, aliados, rolar: rolarCura, ajustarBuffs }) : { erro: 'Sem destinatário.' };
        if (!plano.erro) {
            plano.receptores.forEach((r) => {
                const local = r.nome === usuario.nome || r.nome === meuNome;
                // Em outro personagem a Vida vai como soma (transação), para não apagar um dano ainda a caminho.
                if (!local && r.vidaNova !== null) aplicarDanoDireto(r.nome, r.vidaNova, { base: Number(fichas[r.nome].vida.atual), max: getVidaMaxBrutaNpc(fichas[r.nome]) });
                const campos = { ...(r.buffsNovos ? { buffsTemporarios: r.buffsNovos } : {}), ...(r.escudosNovos ? { escudos: r.escudosNovos } : {}), ...Object.fromEntries(r.energias.map(e => [`${e.key}/atual`, e.novo])) };
                if (local) {
                    mutar(r.nome, (f) => {
                        if (r.vidaNova !== null && f.vida) f.vida.atual = r.vidaNova;
                        r.energias.forEach(e => { if (f[e.key]) f[e.key].atual = somarEnergia(Number(f[e.key].atual) || 0, e.ganho, e.teto); });
                        if (r.buffsNovos) f.buffsTemporarios = r.buffsNovos;
                        if (r.escudosNovos) f.escudos = r.escudosNovos;
                    });
                } else if (Object.keys(campos).length > 0) salvarCamposPersonagem(r.nome, campos);
            });
            descreverSuporte(plano, usuario.nome, textos, textosMestre);
        }
    }

    return { textos, textosMestre, ...(avisosEnergia.length > 0 ? { avisosEnergia } : {}) };
}
